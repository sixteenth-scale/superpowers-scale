/* Stage harness: run a figure through the whole paint and report, pass by pass, whether the paint moved
   TOWARD the colors the source model actually carries or away from them.

   Why it exists: there are 66 finishing passes and none of them checked its own work. quiltPanels spent months
   overwriting correct paint with camouflage because nothing ever compared a stage's output against the source.
   The snapshot hook needed to see it was already in the code and had never been pointed at the source colors.

   The measure, per stage: the area-weighted mean dE2000 between the color each face has been PAINTED and the
   color the source model says that face IS (S.raw, sampled off the colored model). Lower is better. A pass that
   raises it is destroying information, whatever it was meant to do.

     IN3MF=/path/model.3mf COLORED=/path/model.glb node dev/harness/stages.js
     INDEX=http://localhost:8742/index.html   (default: the repo's own index.html over file://)
     STEP=16                                  (face sampling stride; lower is slower and more exact)
*/
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const IN3MF=process.env.IN3MF, COLORED=process.env.COLORED;
const INDEX=process.env.INDEX||('file://'+path.join(__dirname,'..','..','index.html'));
const STEP=+(process.env.STEP||16);
if(!IN3MF||!COLORED){console.error('need IN3MF= and COLORED=');process.exit(2);}
/* IN3MF and COLORED are URLs the page can fetch (serve the folder: python3 -m http.server) */

(async()=>{
 const br=await chromium.launch({args:['--no-sandbox','--js-flags=--max-old-space-size=12000']});
 const pg=await br.newPage();
 pg.on('console',m=>{const t=m.text();if(t.startsWith('ST '))console.log(t.slice(3));});
 pg.on('pageerror',e=>console.log('ERR',String(e).slice(0,200)));
 await pg.goto(INDEX,{waitUntil:'domcontentloaded'});
 await pg.waitForFunction(()=>window.SPC,{timeout:60000});

 /* a part-out GLB runs to tens of megabytes: handed through evaluate() as base64 it costs three or four times
    that in page memory and the renderer is killed before the drop lands. A URL is fetched in the page instead. */
 const put=async(id,name,src)=>{await pg.evaluate(async({id,name,src})=>{
   const blob=await (await fetch(src)).blob();
   const dt=new DataTransfer();dt.items.add(new File([blob],name));
   document.getElementById(id).dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
 },{id,name,src});};

 /* decoded: these are URLs, so basename alone hands the page "Big%20Bear%20Ultimate.3mf" and the figure
    auto-detect, which matches a part name against the file stem, never matches. */
 await put('spcDropT',decodeURIComponent(path.basename(IN3MF)),IN3MF);
 await new Promise(r=>setTimeout(r,35000));
 await put('spcDropI',decodeURIComponent(path.basename(COLORED)),COLORED);
 await new Promise(r=>setTimeout(r,25000));
 /* Tick the pieces -- but NOT the one the tool has already marked as the whole figure. It unticks that one itself,
    and force-ticking everything put it back in the active set, which is the very fault being chased: with no figure
    the pieces are never registered onto the body and each is painted by where it sits on the plate. The harness was
    profiling the broken path. FIGURE=off reproduces that on purpose. */
 await pg.evaluate(off=>{const S=window._spcS;
   [...document.querySelectorAll('#spcPieces input[data-plate]')].forEach((c,i)=>{
     if(!c.checked){c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));}});
   /* The plate boxes already skip the marked figure, so nothing here re-ticks it, and dropping the colored model
      does not clear it either -- both were checked. What DOES decide it is the file name: the auto-detect matches a
      part name against the file stem (nmKey at ui.js:134), so "Big Bear Ultimate.3mf" finds the part "Big Bear
      Ultimate" and a copy served as "bigbear.3mf" finds nothing, leaves figPart at -1, and the pieces are never
      registered onto the body. Serve the file under its real name. FIGURE=off reproduces the fault on purpose. */
   if(off&&S&&S.figPart>=0){const b=document.querySelector(`#spcPieces button[data-fig="${S.figPart}"]`);if(b)b.click();}},
   process.env.FIGURE==='off');
 const figState=await pg.evaluate(()=>{const S=window._spcS;return {figPart:S?S.figPart:'?',on:S?[...S.on].length:'?'};});
 console.log(`figPart=${figState.figPart}  ticked=${figState.on}${figState.figPart<0?'   (NO FIGURE -- pieces will not be registered onto the body)':''}`);

 /* the probe: installed before the run, fires at every stage the tool already announces */
 await pg.evaluate(STEP=>{
  const C=window.SPC,S=window._spcS;window.__st=[];let frozen=null;
  window._spcSnap=(tag,lab,colFn,hid0)=>{
   try{
    /* Freeze the hidden mask at the first snapshot and use that copy for every stage after it.
       fillHidden seeds hidden faces from a neighbouring piece and then clears their hid flag IN PLACE, so with the
       live mask those faces join the count partway through the run -- and they have no trustworthy source color,
       because they were hidden from the color model in the first place. That made fillHidden look like the biggest
       fault in the pipeline (off, it "improved" the end from 13.4% to 10.2%) when all it does is let 3% more area be
       measured. A copy is needed, not a reference: the array is mutated, so holding the same object changes with it.
       The first snapshot is kmeans, well before fillHidden, so the frozen mask is the honest one. */
    if(!frozen&&hid0)frozen=Uint8Array.from(hid0);
    const hid=frozen||hid0;
    /* How many of the measured faces actually changed label since the last stage. Without this a score can move for
       reasons that are not repainting at all -- a region's color redefined under a label, a mask opening up -- and a
       pass gets blamed for arithmetic. A stage that changes nothing and still moves the score is an artifact. */
    let chg=0;
    if(window.__prevLab){const pv=window.__prevLab;
      for(let i=0;i<S.nFaces;i+=STEP){if(hid&&hid[i])continue;if(lab[i]!==pv[i])chg++;}}
    window.__prevLab=Int32Array.from(lab);
    if(!S.raw||!lab)return;
    /* Mean dE to the source counts quantising into printable regions as damage, when quantising is the job, so it
       flattens out at the pipeline's own attractor and hides a real misassignment inside it. The measure that tells
       the two apart: given the regions this stage HAS, which one is nearest each face's source color? Paint that went
       to a different one is misassigned. Quantising scores zero on that, because it keeps every face on its nearest
       region; only paint put on the wrong region shows. */
    const regLab=new Map();
    for(let i=0;i<S.nFaces;i+=STEP){const L=lab[i];if(L==null||L<0||regLab.has(L))continue;
      let rgb=null;try{rgb=colFn&&colFn(L);}catch(e){}
      if(rgb)regLab.set(L,C.lab(rgb[0],rgb[1],rgb[2]));}
    let sum=0,area=0,miss=0;const per=new Map();
    for(let i=0;i<S.nFaces;i+=STEP){
      if(hid&&hid[i])continue;const L=lab[i];if(L==null||L<0)continue;
      /* only faces the color source actually covered. S.raw starts as a 0.8 grey fill and transferColors leaves a
         face at 0 when it found no colored point near it, so both mean "the source says nothing here". Counting
         them punished the passes whose whole job is to paint what the source cannot see -- the flat bottom on the
         plate, hidden faces, pins -- and flattered the ones that repaint visible geometry badly. */
      {const r0=S.raw[i*3],g0=S.raw[i*3+1],b0=S.raw[i*3+2];
       if(r0===0&&g0===0&&b0===0)continue;
       if(Math.abs(r0-0.8)<1e-6&&Math.abs(g0-0.8)<1e-6&&Math.abs(b0-0.8)<1e-6)continue;}
      let rgb=null;try{rgb=colFn&&colFn(L);}catch(e){}
      if(!rgb)continue;
      const a=S.area?S.area[i]:1;
      const d=C.dE(C.lab(rgb[0],rgb[1],rgb[2]),C.lab(S.raw[i*3],S.raw[i*3+1],S.raw[i*3+2]));
      if(!isFinite(d))continue;
      sum+=d*a;area+=a;
      /* nearest of the regions this stage actually has */
      {const sl=C.lab(S.raw[i*3],S.raw[i*3+1],S.raw[i*3+2]);let bk=null,bv=Infinity;
       for(const [k,rl] of regLab){const dd=C.dE(rl,sl);if(dd<bv){bv=dd;bk=k;}}
       if(bk!==null&&bk!==L)miss+=a;}
      /* which piece each sampled face belongs to, so a bad pass can be named by piece */
      let pi=0;while(pi+1<S.offs.length&&S.offs[pi+1]<=i)pi++;
      const e=per.get(pi)||[0,0];e[0]+=d*a;e[1]+=a;per.set(pi,e);}
    if(!area)return;
    window.__st.push({tag,chg,dE:sum/area,miss:100*miss/area,per:[...per].map(([pi,e])=>[S.parts[pi]?S.parts[pi].name:pi,e[0]/e[1]])});
   }catch(e){}};
 },STEP);

 if(process.env.OFF)await pg.evaluate(fs=>{fs.split(',').forEach(f=>{window[f.trim()]=1;});},process.env.OFF);
 await pg.evaluate(()=>document.getElementById('spcGo').click());
 for(let i=0;i<260;i++){await new Promise(r=>setTimeout(r,5000));
   const d=await pg.evaluate(()=>document.getElementById('spcLog').innerText.slice(0,40)).catch(()=>'');
   if(/Done|could not|Error/.test(d))break;}

/* the tool's own log, so a warning it is supposed to raise can be checked instead of assumed */
 const lg=await pg.evaluate(()=>{const e=document.getElementById('spcLog');return e?e.innerText:'';}).catch(()=>'');
 if(lg)console.log('--- tool log ---\n'+lg.split('\n').filter(l=>l.trim()).slice(-6).join('\n')+'\n--- end log ---');
 const out=await pg.evaluate(()=>window.__st||[]);
 const f=x=>x.toFixed(2).padStart(6);
 console.log(`\n   dE   misassigned   pass  (dE: mean to source, inflated by honest quantising.`+
   `\n                             misassigned: area NOT on its nearest available region.`+
   `\n                             changed: sampled faces repainted since the last stage -- 0 with a moving score means an artifact)\n`);
 /* the step: snapshots fire BEFORE the pass they are named for, while kmeans, merged and solved fire after theirs.
    So a rise between two entries is the work of what ran BETWEEN them, and the report names both ends rather than
    pinning it on one pass -- an off-by-one here sends you chasing the wrong code, which it did on the first run. */
 let prev=null,prevTag=null,worst=[];
 for(const s of out){
   const d=prev==null?0:s.dE-prev;
   const mark=prev==null?'      ':(d>0.25?`  WORSE +${d.toFixed(2)}`:d<-0.25?`  better ${d.toFixed(2)}`:'      ');
   console.log(`${f(s.dE)}  ${(s.miss||0).toFixed(1).padStart(5)}%  ${String(s.chg||0).padStart(7)}${mark}   ${s.tag.slice(0,52)}`);
   if(prev!=null&&d>0.25){
     const byPiece=(s.per||[]).map(([n,v])=>{const p0=(worstPrev||[]).find(x=>x[0]===n);return [n,v-(p0?p0[1]:v)];})
       .filter(x=>x[1]>0.3).sort((a,b)=>b[1]-a[1]).slice(0,4);
     if(byPiece.length)console.log(`         hit: ${byPiece.map(x=>x[0].replace(/^.*?_/,'')+' +'+x[1].toFixed(1)).join(', ')}`);
     worst.push([(prevTag?prevTag.slice(0,46)+'  ->  ':'')+s.tag.slice(0,46),d]);}
   var worstPrev=s.per;prev=s.dE;prevTag=s.tag;}
 console.log(`\ndE ${out.length?out[0].dE.toFixed(2):'-'} -> ${out.length?out[out.length-1].dE.toFixed(2):'-'}`+
   `   misassigned ${out.length?(out[0].miss||0).toFixed(1):'-'}% -> ${out.length?(out[out.length-1].miss||0).toFixed(1):'-'}%`);
 /* the passes that put paint on the wrong region, which is the fault worth chasing */
 let pm=null,pmTag=null,mw=[];
 for(const s2 of out){if(pm!=null&&(s2.miss-pm)>0.5)mw.push([(pmTag||'').slice(0,42)+'  ->  '+s2.tag.slice(0,42),s2.miss-pm]);pm=s2.miss;pmTag=s2.tag;}
 if(mw.length){console.log(`\nwhere paint went onto the WRONG region, biggest first:`);
   mw.sort((a,b)=>b[1]-a[1]).forEach(([t,d])=>console.log(`  +${d.toFixed(1)}%  ${t}`));}
 else console.log(`\nno pass put paint onto a wrong region.`);
 if(worst.length){console.log(`\nwhere it got worse, biggest first (the change happened BETWEEN the two named points):`);
   worst.sort((a,b)=>b[1]-a[1]).forEach(([t,d])=>console.log(`  +${d.toFixed(2)}  ${t.slice(0,72)}`));}
 else console.log(`\nno pass made it worse.`);
 await br.close();
})();
