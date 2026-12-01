import assert from 'node:assert/strict';
import {appendFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3483';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1440,height:1100},timezoneId:'America/Argentina/Buenos_Aires'});
await context.route('**/cdn-cgi/rum*',route=>route.abort('blockedbyclient'));
await context.route('**/beacon.min.js*',route=>route.abort('blockedbyclient'));
// Reproduce a stale/foreign parent-domain cookie without clearing user data.
await context.addCookies([{name:'gp_session',value:'foreign-app-invalid-signature',domain:new URL(base).hostname,path:'/'}]);
const page=await context.newPage();page.setDefaultTimeout(base.endsWith(':3485')?180000:60000);page.setDefaultNavigationTimeout(120000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function capture(name){
  await page.setViewportSize({width:1440,height:1100});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:`artifacts/redesign-${name}-desktop.png`,fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: mobile overflow`);
  await page.screenshot({path:`artifacts/redesign-${name}-mobile.png`,fullPage:true});
}
try {
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'¿Con qué mood arrancás?'}).waitFor();
  await page.getByText('Abriendo tu espacio…',{exact:true}).waitFor({state:'hidden'});
  await page.getByLabel('Sumar mi emoción y ciudad al mapa, sin nombre ni nota.').check();
  await page.getByLabel('Tu ciudad',{exact:true}).selectOption('buenos-aires');
  const testUser=await page.evaluate(async()=> (await (await fetch('/api/users/me')).json()).id);
  await appendFile('artifacts/test-accounts.jsonl',JSON.stringify({id:testUser,createdAt:new Date().toISOString(),test:'checkins'})+'\n');
  await page.getByRole('radio',{name:'En calma',exact:true}).check();
  await page.getByLabel('Sumar mi emoción y ciudad al mapa, sin nombre ni nota.').check();
  await page.getByRole('button',{name:'Hacer check-in'}).click();
  await page.getByText('¡Tu pieza ya está adentro!',{exact:false}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Retirar mi aporte'}).waitFor();
  const cookie=(await context.cookies()).find(c=>c.name.includes('mood_session'));
  assert.ok(cookie?.httpOnly);if(!base.endsWith(':3485'))assert.ok(cookie?.secure);
  await capture('hoy');
  await page.getByRole('link',{name:'Ciudad',exact:true}).click();
  await page.getByRole('button',{name:'Sudamérica',exact:true}).click();
  await page.getByLabel('Explorar ciudad',{exact:true}).selectOption('rosario');
  await page.getByLabel('Comparar con',{exact:true}).selectOption('tokyo');
  await page.getByLabel('Explorar ciudad',{exact:true}).selectOption('madrid');
  await page.getByRole('button',{name:'Seguir esta ciudad',exact:true}).click();
  await page.getByText('Ciudad guardada.',{exact:false}).waitFor();
  await capture('ciudad');
  await page.getByRole('link',{name:'Pulso',exact:true}).click();
  await page.locator('.mood-donut strong').filter({hasText:'1'}).waitFor();
  await page.getByText('Estás siguiendo Madrid.',{exact:false}).waitFor();
  await capture('pulso');
  await page.getByRole('link',{name:'Ajustes',exact:true}).click();
  await page.getByRole('heading',{name:'Mood, a tu manera.'}).waitFor();
  await capture('ajustes');
  assert.equal(await page.getByText('Cero Servidores',{exact:false}).count(),0);
  await page.getByRole('link',{name:'Hoy',exact:true}).click();
  await page.getByRole('button',{name:'Retirar mi aporte'}).click();
  await page.getByText('Aporte retirado de sus destinos.',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  const blocked=await browser.newContext();
  try {
    const blockedPage=await blocked.newPage();blockedPage.setDefaultTimeout(60000);
    await blockedPage.route('**/api/users/bootstrap',route=>route.fulfill({status:200,contentType:'application/json',body:'{}'}));
    await blockedPage.goto(base,{waitUntil:'domcontentloaded'});
    await blockedPage.getByText('No se pudo conservar tu sesión.',{exact:false}).waitFor();
    await blockedPage.unroute('**/api/users/bootstrap');
    await blockedPage.getByRole('button',{name:'Volver a intentar',exact:true}).click();
    await blockedPage.getByText('No se pudo conservar tu sesión.',{exact:false}).waitFor({state:'hidden'});
    await blockedPage.waitForFunction(()=>!document.querySelector('[role="alert"]'));
    assert.equal(await blockedPage.evaluate(async()=> (await fetch('/api/users/me')).status),200,'Retry should establish a session without a page reload');
    await blockedPage.evaluate(()=>fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:'BORRAR'})}));
  } finally {await blocked.close();}
  console.log('PASS: check-in, explicit consent, cookie collision, reload persistence, map regions, comparison, withdrawal, desktop/mobile.');
} catch(error){console.log('Failure:',error);console.log((await page.locator('body').innerText().catch(()=>'' )).slice(0,3000));await page.screenshot({path:'artifacts/checkin-failure.png',fullPage:true}).catch(()=>{});throw error;}
finally {await page.evaluate(()=>fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:'BORRAR'})})).catch(()=>{});await browser.close();}
