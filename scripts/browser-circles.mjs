import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/home/diego/Documents/laviste/node_modules/playwright/index.mjs');
const base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3484';
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const pages=[];const errors=[];
async function open(){const context=await browser.newContext({viewport:{width:1440,height:1050},timezoneId:'America/Argentina/Buenos_Aires'});const page=await context.newPage();pages.push(page);page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(120000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/circles',{waitUntil:'domcontentloaded'});return page;}
async function capture(page,name){await page.setViewportSize({width:1440,height:1050});await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`artifacts/circles-${name}-desktop.png`,fullPage:true});await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Mobile overflow');await page.screenshot({path:`artifacts/circles-${name}-mobile.png`,fullPage:true});await page.setViewportSize({width:320,height:720});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Small mobile overflow');await page.setViewportSize({width:390,height:844});}
try{
 const owner=await open();await owner.getByLabel('Nombre del círculo').fill('Los del café');await owner.getByRole('button',{name:'Crear círculo',exact:false}).click();
 const invitation=await owner.getByLabel('Enlace para invitar').inputValue();await capture(owner,'owner');
 for(let i=0;i<2;i++){
   const friend=await open();await friend.getByLabel('Enlace de invitación').fill(invitation);await friend.getByRole('button',{name:'Confirmar y entrar',exact:false}).click();await friend.getByRole('heading',{name:'Los del café',exact:true}).waitFor();
 }
 for(const page of pages){
   await page.getByRole('link',{name:'Hoy',exact:true}).click();await page.getByRole('radio',{name:'En calma',exact:true}).check();
   const circle=page.getByLabel('Sumar mi mood a Los del café, solo para el círculo.');await circle.waitFor();assert.equal(await circle.isChecked(),false);
   assert.equal(await page.getByLabel('Sumar mi emoción y ciudad al mapa, sin nombre ni nota.').isChecked(),false);
   await circle.check();assert.equal(await page.getByLabel('Tu ciudad',{exact:true}).count(),0);
   await page.getByRole('button',{name:'Hacer check-in',exact:false}).click();await page.getByRole('heading',{name:'Así empieza tu mezcla.'}).waitFor();
   await page.getByText('Fuera del mapa público.',{exact:false}).waitFor();
 }
 await capture(owner,'reward');await owner.getByRole('link',{name:'Pulso',exact:true}).click();await owner.getByText('1/3 días',{exact:true}).waitFor();await capture(owner,'passport');
 await owner.getByRole('link',{name:'Círculos',exact:true}).click();await owner.getByRole('heading',{name:'Los del café',exact:true}).waitFor();
 // Presentation of a closed round; server timing and threshold are independently tested in SQL.
 const state=await owner.evaluate(async()=> (await fetch('/api/circles')).json());
 state.circle.rounds=[{day:'2026-10-28',revealed:true,counts:[{mood:'calm',count:2},{mood:'low',count:1}]}];
 await owner.route('**/api/circles',route=>route.request().method()==='GET'?route.fulfill({json:state}):route.continue());
 await owner.reload({waitUntil:'domcontentloaded'});await owner.getByRole('heading',{name:'Así se mezcló el día.'}).waitFor();await capture(owner,'reveal');await owner.unroute('**/api/circles');
 await owner.getByRole('link',{name:'Hoy',exact:true}).click();await owner.getByRole('button',{name:'Cambiar mi aporte'}).click();
 await owner.getByLabel('Sumar mi emoción y ciudad al mapa, sin nombre ni nota.').check();await owner.getByLabel('Tu ciudad',{exact:true}).selectOption('buenos-aires');await owner.getByRole('button',{name:'Actualizar mi aporte',exact:false}).click();await owner.getByText('En el mapa de Buenos Aires.',{exact:false}).waitFor();
 await owner.getByRole('button',{name:'Retirar mi aporte',exact:true}).click();await owner.getByText('Aporte retirado de sus destinos.',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS browser circles: create, explicit join, 3 contributors, circle-only consent, reward, weekly progress, reveal presentation, audience change, withdrawal, mobile/desktop.');
}finally{
 for(const page of pages)await page.evaluate(()=>fetch('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:'BORRAR'})})).catch(()=>{});
 await browser.close();
}
