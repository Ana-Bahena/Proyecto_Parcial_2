const { test, expect } = require('@playwright/test');

test.describe('Frontend Login / Register', () => {
  test('página de login carga', async ({ page }) => {
    await page.goto('/');
    //await expect(page.locator('h1')).toContainText('Iniciar sesión');
    await expect(page.locator('h1')).toContainText('Bienvenido al sistema');
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
  });

  test('página de registro carga', async ({ page }) => {
    await page.goto('/register.html');
    await expect(page.locator('h1')).toContainText('Crear cuenta');
  });

  test('registro + login + ver usuarios', async ({ page }) => {
    const email = `e2e${Date.now()}@parcial2.com`;

    await page.goto('/register.html');
    await page.fill('#name', 'E2E User');
    await page.fill('#email', email);
    await page.fill('#password', '123456');
    await page.click('button[type="submit"]');
    await page.waitForURL('/', { timeout: 10000 });

    await page.fill('#email', email);
    await page.fill('#password', '123456');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/users.html', { timeout: 10000 });

    await expect(page.locator('h1')).toContainText('CRUD Usuarios');
    await expect(page.locator('#tbody')).toBeVisible();
  });
});
