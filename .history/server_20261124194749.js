require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { initDatabase, getDb, saveDatabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 80;
const JWT_SECRET = process.env.JWT_SECRET || 'clave-secreta-parcial-2';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const response = (statusCode, data) => ({ statusCode, data });

// Middleware: verificar token
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json(response(401, { mensaje: 'Token requerido' }));
  }
  try {
    const token = header.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json(response(401, { mensaje: 'Token inválido' }));
  }
}

async function startServer() {
  await initDatabase();
  const db = getDb();

  // ========== HEALTH ==========
  app.get('/api/health', (req, res) => {
    res.json(response(200, {
      status: 'ok',
      service: 'proyecto-parcial-2',
      version: '1.0.0',
      timestamp: new Date().toISOString()
    }));
  });

  // ========== REGISTER ==========
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json(response(400, { mensaje: 'Faltan campos' }));
      }
      if (password.length < 6) {
        return res.status(400).json(response(400, { mensaje: 'Password mínimo 6 caracteres' }));
      }

      const exists = db.exec('SELECT id FROM users WHERE email = ?', [email]);
      if (exists.length && exists[0].values.length) {
        return res.status(409).json(response(409, { mensaje: 'Email ya registrado' }));
      }

      const hash = await bcrypt.hash(password, 10);
      db.run('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', [name, email, hash]);
      saveDatabase();
      const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];

      res.status(201).json(response(201, { id, name, email }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: 'Error interno', error: err.message }));
    }
  });

  // ========== LOGIN ==========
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

      res.json(response(200, {
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
      }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: 'Error interno', error: err.message }));
    }
  });

  // ========== CRUD USERS (protegido) ==========

  // Listar usuarios
  app.get('/api/users', authMiddleware, (req, res) => {
    const result = db.exec('SELECT id, name, email, role, created_at FROM users ORDER BY id');
    const data = result.length
      ? result[0].values.map(r => ({
          id: r[0], name: r[1], email: r[2], role: r[3], created_at: r[4]
        }))
      : [];
    res.json(response(200, data));
  });

  // Obtener uno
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

  // Crear usuario
  app.post('/api/users', authMiddleware, async (req, res) => {
    try {
      const { name, email, password, role } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json(response(400, { mensaje: 'Faltan campos' }));
      }
      const hash = await bcrypt.hash(password, 10);
      db.run(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [name, email, hash, role || 'user']
      );
      saveDatabase();
      const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
      res.status(201).json(response(201, { id, name, email, role: role || 'user' }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: 'Error', error: err.message }));
    }
  });

  // Actualizar usuario
  app.put('/api/users/:id', authMiddleware, async (req, res) => {
    try {
      const { name, email, role } = req.body;
      const id = Number(req.params.id);
      db.run(
        'UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?',
        [name, email, role || 'user', id]
      );
      saveDatabase();
      res.json(response(200, { id, name, email, role: role || 'user' }));
    } catch (err) {
      res.status(500).json(response(500, { mensaje: 'Error', error: err.message }));
    }
  });

  // Eliminar usuario
  app.delete('/api/users/:id', authMiddleware, (req, res) => {
    db.run('DELETE FROM users WHERE id = ?', [Number(req.params.id)]);
    saveDatabase();
    res.json(response(200, { mensaje: 'Usuario eliminado' }));
  });

  // Frontend (SPA simple)
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  if (process.env.NODE_ENV !== 'test') {
    app.listen(PORT, () => {
      console.log(`API corriendo en http://localhost:${PORT}`);
    });
  }
}

module.exports = { app, startServer };

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

