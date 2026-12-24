/* Tidy a hand-painted 3MF through the tool, headless.
   IN3MF=<painted file> SAVE=<out file> [TICK=<regex of piece names to tidy; default all>] [UNTICK=<regex left exactly as painted>] node tidy.js */
const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({args:['--js-flags=--max-old-space-size=12000','--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});const pg=await b.newPage({viewport:{width:1500,height:1100}});
 pg.on('pageerror',e=>console.log('ERR',e.message));pg.on('console',m=>{if(/^PS|Error/.test(m.text()))console.log(m.text().slice(0,300));});
 await pg.goto('file://'+(process.env.INDEX||require('path').resolve(__dirname,'../../index.html')));await pg.waitForTimeout(1500);
 await pg.setInputFiles('#spcFileT',process.env.IN3MF);
 for(let i=0;i<120;i++){await pg.waitForTimeout(1000);if(/Reopened/.test(await pg.$eval('#spcLog',e=>e.innerText)))break;}
 console.log('LOG',(await pg.$eval('#spcLog',e=>e.innerText)).slice(-200));
 await pg.evaluate(([tick,untick])=>{[...document.querySelectorAll('#spcPieces label')].forEach(l=>{const c=l.querySelector('input[data-i]');if(!c||c.disabled)return;const nm=l.textContent;const want=(!tick||new RegExp(tick,'i').test(nm))&&!(untick&&new RegExp(untick,'i').test(nm));if(c.checked!==want){c.checked=want;c.onchange();}});},[process.env.TICK||'',process.env.UNTICK||'']);
 await pg.waitForTimeout(500);
 console.log('TICKED',await pg.evaluate(()=>[...document.querySelectorAll('#spcPieces label')].filter(l=>{const c=l.querySelector('input[data-i]');return c&&c.checked;}).map(l=>l.textContent.trim().slice(0,40)).join(' | ')));
 const t0=Date.now();const [dl]=await Promise.all([pg.waitForEvent('download',{timeout:1800000}),pg.evaluate(()=>document.getElementById('spcSave').click())]);await dl.saveAs(process.env.SAVE);
 console.log('saved in',Math.round((Date.now()-t0)/1000)+'s',await pg.evaluate(()=>JSON.stringify(window.SPC.paintStrings.lines||[])));
 await b.close();})();
