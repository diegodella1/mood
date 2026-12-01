import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3483';
await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const context = await browser.newContext({ viewport: { width: 1365, height: 1050 } });
const page = await context.newPage();
page.setDefaultTimeout(60000);
page.setDefaultNavigationTimeout(60000);
page.on('requestfailed', (request) => console.log('Request failed:', request.url(), request.failure()?.errorText));
page.on('response', async (response) => {
  if (response.url().includes('/api/') && response.status() >= 400) {
    console.log('API response:', response.status(), response.url(), (await response.text().catch(() => '')).slice(0, 250));
  }
});
const errors = []; page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(base + '/journal', { waitUntil: 'domcontentloaded' });
  await page.getByRole('radio', { name: 'En calma', exact: true }).check();
  await page.getByLabel('¿Qué hay detrás?').fill('Una pausa para mirar por la ventana.');
  await page.getByRole('button', { name: 'Guardar mi momento' }).click();
  await page.getByText('¡Guardado! Esta nota queda solo para vos.').waitFor();
  await page.getByText('Una pausa para mirar por la ventana.', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Una pausa para mirar por la ventana.', { exact: true }).waitFor();
  await page.screenshot({ path: 'artifacts/mood-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Compartir emoción', exact: true }).click();
  await page.getByRole('button', { name: 'Crear enlace', exact: true }).click();
  await page.getByLabel('Enlace a tu emoción').waitFor();
  const shared = await page.getByLabel('Enlace a tu emoción').inputValue();
  const visitor = await browser.newContext(); const publicPage = await visitor.newPage();
  await publicPage.goto(new URL(shared).pathname.startsWith('/s/') ? base + new URL(shared).pathname : shared, { waitUntil: 'domcontentloaded' });
  assert.equal(await publicPage.getByText('Una pausa para mirar por la ventana.', { exact: true }).count(), 0);
  await publicPage.getByRole('heading', { name: 'En calma', exact: true }).waitFor();
  await publicPage.getByRole('link', { name: 'Dejar mi pulso' }).click();
  await publicPage.getByLabel('Sumar mi emoción y ciudad al mapa, sin nombre ni nota.').check();
  await publicPage.getByLabel('Tu ciudad',{exact:true}).selectOption('buenos-aires');
  await publicPage.evaluate(()=>fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:'BORRAR'})}));
  await visitor.close();
  await page.getByRole('link', { name: 'Ver mi semana', exact: false }).click();
  await page.getByText('Una pausa para mirar por la ventana.', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/journal', { waitUntil: 'domcontentloaded' });
  await page.getByText('Una pausa para mirar por la ventana.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, 'Mobile overflow');
  await page.screenshot({ path: 'artifacts/mood-mobile.png', fullPage: true });
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('button', { name: 'Crear clave de recuperación' }).click();
  await page.getByRole('button', { name: 'Crear nueva clave', exact: true }).click();
  await page.getByLabel('Tu clave privada').waitFor();
  assert.match(await page.getByLabel('Tu clave privada').inputValue(), /^[a-f0-9]{64}$/);
  await page.getByRole('button', { name: 'Ya la guardé', exact: true }).click();
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile, save/reload, sharing, history, recovery key and no browser errors.');
} catch (error) {
  console.log('Browser URL:', page.url());
  console.log('Browser errors:', errors);
  console.log((await page.locator('body').innerText({ timeout: 5000 }).catch(() => 'Body unavailable')).slice(0,1500));
  await page.screenshot({ path: 'artifacts/mood-failure.png', timeout: 10000 }).catch(() => {});
  throw error;
} finally {
  await page.evaluate(()=>fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:'BORRAR'})})).catch(()=>{});
  await browser.close();
}
