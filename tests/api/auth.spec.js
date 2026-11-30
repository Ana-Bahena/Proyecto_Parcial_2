const { test, expect } = require('@playwright/test');

const unique = Date.now();
const user = {
  name: 'Test User',
  email: `test${unique}@parcial2.com`,
  password: '123456',
};

test.describe('API Auth', () => {
  test('GET /api/health debe responder ok', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.statusCode).toBe(200);
    expect(body.data.status).toBe('ok');
  });

  test('POST /api/auth/register crea usuario', async ({ request }) => {
    const res = await request.post('/api/auth/register', { data: user });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.statusCode).toBe(201);
    expect(body.data.email).toBe(user.email);
  });

  test('POST /api/auth/register email duplicado → 409', async ({ request }) => {
    const res = await request.post('/api/auth/register', { data: user });
    expect(res.status()).toBe(409);
  });

  test('POST /api/auth/login con credenciales válidas', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { email: user.email, password: user.password },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.token).toBeTruthy();
    expect(body.data.user.email).toBe(user.email);
  });

  test('POST /api/auth/login credenciales inválidas → 401', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { email: user.email, password: 'wrong-pass' },
    });
    expect(res.status()).toBe(401);
  });

  /*
  test('Fallo prueba', async ({ request }) => {
    expect(1).toBe(2); 
  });
  */

});
