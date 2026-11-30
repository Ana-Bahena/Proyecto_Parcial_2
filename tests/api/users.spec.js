const { test, expect } = require('@playwright/test');

let token;
const unique = Date.now();

test.describe('API Users CRUD', () => {
  test.beforeAll(async ({ request }) => {
    const email = `crud${unique}@parcial2.com`;
    await request.post('/api/auth/register', {
      data: { name: 'CRUD Admin', email, password: '123456' },
    });
    const login = await request.post('/api/auth/login', {
      data: { email, password: '123456' },
    });
    const body = await login.json();
    token = body.data.token;
  });

  test('GET /api/users sin token → 401', async ({ request }) => {
    const res = await request.get('/api/users');
    expect(res.status()).toBe(401);
  });

  test('GET /api/users con token → lista', async ({ request }) => {
    const res = await request.get('/api/users', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('POST /api/users crea usuario', async ({ request }) => {
    const res = await request.post('/api/users', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        name: 'Nuevo',
        email: `nuevo${unique}@test.com`,
        password: '123456',
        role: 'user',
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.data.name).toBe('Nuevo');
  });

  test('flujo crear → editar → eliminar', async ({ request }) => {
    const headers = { Authorization: `Bearer ${token}` };
    const email = `tmp${unique}@test.com`;

    const create = await request.post('/api/users', {
      headers,
      data: { name: 'Temp', email, password: '123456', role: 'user' },
    });
    const created = await create.json();
    const id = created.data.id;

    const update = await request.put(`/api/users/${id}`, {
      headers,
      data: { name: 'Temp Editado', email, role: 'admin' },
    });
    expect(update.status()).toBe(200);
    const updated = await update.json();
    expect(updated.data.name).toBe('Temp Editado');

    const del = await request.delete(`/api/users/${id}`, { headers });
    expect(del.status()).toBe(200);
  });

  /*
  test('Fallo pruebas', async ({ request }) => {
    expect(1).toBe(2); 
  });
  */

});
