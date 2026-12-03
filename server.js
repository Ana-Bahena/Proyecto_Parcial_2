require('./tracing');
require('dotenv').config();
const { sendLog } = require('./logger');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { initDatabase, getDb, saveDatabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'parcial2-secreto';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Middleware para registrar cada petición
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    
    sendLog('info', 'Petición HTTP', {
      method: req.method,
      endpoint: req.path,
      statusCode: res.statusCode,
      duration_ms: duration,
      timestamp: new Date().toISOString(),
      source: 'backend',           // puedes cambiarlo a 'frontend' si aplica
      userAgent: req.get('user-agent') || 'unknown'
    });

    // Métrica de latencia
    const metricsUrl = process.env.OO_METRICS_URL || 'http://openobserve:5080/api/default/ingest/metrics/_json';
    const auth = process.env.OTEL_AUTH || 'Basic YWRtaW5AcGFyY2lhbDIuY29tOkFkbWluMTIzIQ==';

    fetch(metricsUrl, {
      method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([{
        __name__: 'http_request_duration_ms',
        __type__: 'histogram',
        endpoint: req.path,
        method: req.method,
        statusCode: String(res.statusCode),
        _timestamp: Date.now(),
        value: duration
      }])
    }).catch(() => {});
  });

  next();
});

const response = (statusCode, data) => ({ statusCode, data });

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json(response(401, { mensaje: 'Token requerido' }));
  }
  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    return res.status(401).json(response(401, { mensaje: 'Token inválido' }));
  }
}

async function startServer() {
  await initDatabase();
  const db = getDb();
  await sendLog('info', 'Servidor iniciado', { port: PORT });

  // HEALTH
  app.get('/api/health', (req, res) => {
    res.json(response(200, {
      status: 'ok',
      service: 'proyecto-parcial-2',
      version: '1.0.0',
      timestamp: new Date().toISOString()
    }));
  });

  /*
  app.get('/api/health', (req, res) => {
    res.status(500).json({ statusCode: 500, data: { status: 'error', message: 'Fallo intencional' } });
 });
 */

  // REGISTER
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json(response(400, { mensaje: 'Faltan campos' }));
      }
      if (password.length < 6) {
        return res.status(400).json(response(400, { mensaje: 'Password mínimo 6 caracteres' }));
      }

      const check = db.exec('SELECT id FROM users WHERE email = ?', [email]);
      if (check.length && check[0].values.length > 0) {
        return res.status(409).json(response(409, { mensaje: 'Email ya registrado' }));
      }

      const hash = await bcrypt.hash(password, 10);
      db.run('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [name, email, hash]);
      saveDatabase();
      const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];

      sendLog('info', 'Usuario registrado', { email });

      res.status(201).json(response(201, { id, name, email }));
    } catch (err) {
        sendLog('error', 'Error en registro', { error: err.message });
        res.status(500).json(response(500, { mensaje: err.message }));
    }
  });

  // LOGIN
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json(response(400, { mensaje: 'Email y password requeridos' }));
      }

      const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
      stmt.bind([email]);
      if (!stmt.step()) {
        stmt.free();
        return res.status(401).json(response(401, { mensaje: 'Credenciales inválidas' }));
      }
      const user = stmt.getAsObject();
      stmt.free();

      const ok = await bcrypt.compare(password, user.password);
      if (!ok) {
        return res.status(401).json(response(401, { mensaje: 'Credenciales inválidas' }));
      }

      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '8h' }
      );
      sendLog('info', 'Login exitoso', { email: req.body.email });

      res.json(response(200, {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: err.message }));
    }
  });

  // CRUD USERS
  app.get('/api/users', authMiddleware, (req, res) => {
    const result = db.exec('SELECT id, name, email, role, created_at FROM users ORDER BY id');
    const data = result.length
      ? result[0].values.map(r => ({ id: r[0], name: r[1], email: r[2], role: r[3], created_at: r[4] }))
      : [];
    res.json(response(200, data));
  });

  app.get('/api/users/:id', authMiddleware, (req, res) => {
    const stmt = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?');
    stmt.bind([Number(req.params.id)]);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return res.json(response(200, row));
    }
    stmt.free();
    res.status(404).json(response(404, { mensaje: 'Usuario no encontrado' }));
  });

  app.post('/api/users', authMiddleware, async (req, res) => {
    try {
      const { name, email, password, role } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json(response(400, { mensaje: 'Faltan campos' }));
      }
      const hash = await bcrypt.hash(password, 10);
      db.run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, hash, role || 'user']);
      saveDatabase();
      const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
      res.status(201).json(response(201, { id, name, email, role: role || 'user' }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: err.message }));
    }
  });

  app.put('/api/users/:id', authMiddleware, (req, res) => {
    const { name, email, role } = req.body;
    const id = Number(req.params.id);
    db.run('UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?',
      [name, email, role || 'user', id]);
    saveDatabase();
    res.json(response(200, { id, name, email, role: role || 'user' }));
  });

  app.delete('/api/users/:id', authMiddleware, (req, res) => {
    db.run('DELETE FROM users WHERE id = ?', [Number(req.params.id)]);
    saveDatabase();
    res.json(response(200, { mensaje: 'Usuario eliminado' }));
  });

  if (process.env.NODE_ENV !== 'test') {
    app.listen(PORT, () => console.log(`API en http://localhost:${PORT}`));
  }
}

module.exports = { app, startServer };

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

