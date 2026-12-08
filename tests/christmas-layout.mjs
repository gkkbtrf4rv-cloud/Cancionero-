import {readFileSync, existsSync, mkdirSync} from 'node:fs';
import {resolve, extname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium, webkit} from 'playwright';
import {passwordResetPage} from '../lib/password-reset-page.js';
const browser = await (process.env.LAYOUT_BROWSER === 'webkit' ? webkit : chromium).launch();
const source = readFileSync('christmas.js','utf8');
const root = resolve('.');
mkdirSync('responsive-artifacts',{recursive:true});
async function fixture(file, {width=375,height=812, reducedMotion='no-preference', saved=null, month=11}={}) {
  const page=await browser.newPage({viewport:{width,height}, reducedMotion});
  const errors=[];page.on('pageerror', e=>errors.push(e.message));
  await page.addInitScript(({saved,month})=>{
    const OriginalDate=Date;
    class SeasonDate extends OriginalDate {constructor(...args){super(...(args.length?args:[2026,month,8,12]));}}
    window.Date=SeasonDate;
    if(saved) localStorage.setItem('cancionero_christmas_effects_v1',saved);
  },{saved,month});
  await page.route('**/*', route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='christmas.test')return route.abort();
    if(url.pathname==='/fixture'){
      const html=(file==='reset'?passwordResetPage:readFileSync(file,'utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
      return route.fulfill({contentType:'text/html',body:html});
    }
    const path=resolve(root,'.'+url.pathname);
    if(!path.startsWith(root+'/')||!existsSync(path)||!['.css','.png','.webp'].includes(extname(path)))return route.abort();
    return route.fulfill({body:readFileSync(path),contentType:extname(path)==='.css'?'text/css':extname(path)==='.png'?'image/png':'image/webp'});
  });
  await page.goto('https://christmas.test/fixture');
  await page.evaluate(()=>{
    document.querySelectorAll('.splash-screen,.admin-splash').forEach(el=>el.remove());
    document.querySelector('#accessGate')?.classList.add('hidden');
    document.documentElement.style.setProperty('--app-safe-top','59px');
  });
  await page.addScriptTag({content:source});
  if(file==='index.html')await page.addScriptTag({content:readFileSync('app-icon-help.js','utf8')});
  return {page, errors};
}
try {
  const pages=['index.html','ia.html','reader.html','admin.html','terminos.html','privacidad.html','asistencias.html','mi-ficha.html','offline.html','reset'];
  for(const file of pages)for(const [width,height] of [[280,800],[375,812],[768,1024],[1440,900],[667,375]]){
    const {page,errors}=await fixture(file,{width,height});
    const toggle=page.getByRole('button',{name:'Efectos navideños',exact:true});
    await toggle.scrollIntoViewIfNeeded();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true',file);
    const box=await toggle.boundingBox();assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=width+1,`${file} ${width}x${height}: toggle clipped ${JSON.stringify(box)}`);
    await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    assert.equal(await page.evaluate(()=>localStorage.getItem('cancionero_christmas_effects_v1')),'off');
    await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${file} ${width}: overflow`);
    if(file==='index.html'&&width===375){
      assert.equal(await page.locator('.app-icon-help').count(),1);
      await page.evaluate(()=>document.body.classList.add('has-featured-event'));
      assert.equal(await page.locator('#inicioPremium').isVisible(),false);
      assert.equal(await page.locator('.app-icon-help').isVisible(),true,'Featured events must not hide icon guidance');
      await page.locator('.app-icon-help').screenshot({path:'responsive-artifacts/icon-help-with-featured-event.png'});
      await page.locator('.app-icon-help summary').click();
      assert.match(await page.locator('.app-icon-help').innerText(),/Safari.*Compartir/);
      assert.match(await page.locator('.app-icon-help').innerText(),/Chrome/);
      await page.locator('.app-icon-help button').click();assert.equal(await page.locator('.app-icon-help').count(),0);
      await page.evaluate(()=>document.querySelector('#settingsPanel').classList.add('open'));
      await page.getByRole('button',{name:'Icono navideño · Instrucciones',exact:true}).click();
      assert.equal(await page.locator('.app-icon-help').isVisible(),true);
      await page.locator('.app-icon-help button').click();
      await page.evaluate(()=>{document.querySelector('#settingsPanel').classList.remove('open');document.body.classList.remove('has-featured-event');});
      const delays=await page.locator('.holiday-bulb').evaluateAll(els=>els.map(el=>getComputedStyle(el).animationDelay));
      assert.equal(new Set(delays).size,15,'Each light must start at a distinct step');
      await page.evaluate(()=>window.scrollTo(0,0));
      assert.equal(await page.locator('.holiday-snow').isVisible(),true);
      await page.screenshot({path:'responsive-artifacts/christmas-home-mobile.png',fullPage:false});
      await page.evaluate(()=>{document.querySelector('#vista-detalle').classList.add('activa');document.querySelector('#vista-detalle').style.display='block';});
      await page.waitForFunction(()=>document.querySelector('.holiday-snow').hidden);
      await page.evaluate(()=>{document.querySelector('#vista-detalle').classList.remove('activa');document.querySelector('#vista-detalle').style.display='none';});
      await page.waitForFunction(()=>!document.querySelector('.holiday-snow').hidden);
      // Permission dialogs are created lazily after seasonal initialization.
      await page.evaluate(()=>{const dialog=document.createElement('dialog');dialog.innerHTML='<button>Cerrar permiso</button>';document.body.append(dialog);dialog.showModal();});
      await page.waitForFunction(()=>document.querySelector('.holiday-snow').hidden);
      await page.evaluate(()=>document.querySelector('dialog[open]').close());
      await page.waitForFunction(()=>!document.querySelector('.holiday-snow').hidden);
    }
    if(file==='ia.html'&&width===375){
      await page.locator('#query').focus();await page.waitForFunction(()=>document.querySelector('.holiday-snow').hidden);
      await toggle.click();await toggle.click();
      await page.evaluate(()=>document.querySelector('#reader').showModal());
      await page.waitForFunction(()=>document.querySelector('.holiday-snow').hidden);
    }
    assert.deepEqual(errors,[],file);await page.close();
  }
  for(const options of [{saved:'off'},{reducedMotion:'reduce'},{month:6}]){
    const {page}=await fixture('ia.html',options);
    if(options.month===6)assert.equal(await page.locator('.holiday-toggle').count(),0);
    else assert.equal(await page.locator('.holiday-snow').isVisible(),false);
    await page.close();
  }
  for(const [month,expected] of [[11,'Un icono navideño'],[0,'Volvamos al icono'],[6,null]]){
    const {page}=await fixture('index.html',{month});
    if(expected)assert.match(await page.locator('.app-icon-help').innerText(),new RegExp(expected));
    else assert.equal(await page.locator('.app-icon-help').count(),0);
    await page.close();
  }
  console.log('Christmas: all active pages fit five mobile/tablet/desktop/landscape sizes; preference, reduced motion, reading, lazy dialogs and season verified.');
} finally {await browser.close();}
