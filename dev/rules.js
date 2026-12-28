/* ---- sculpt rules ----------------------------------------------------------------------------------------
   The paint edges that matter are sculpted: a boot's top band, a glove's cuff ring, a belt, the hem of the
   trunks on a hip dome, a feathered cap. These rules read them off the mesh itself and put the paint there,
   using the photos only to decide WHICH paint each sculpted region gets. They run last, after the photo
   passes, and own the pieces they handle (named by Rob's part names: calf, leg, thigh, arm, torso).

   Rules (from the hand-edited references):
   R1  band between two crest loops round a limb: the paint edge sits 0.4 mm past each crest, at its foot,
       never on the crest itself. Lip and lower crest are found per 5 degrees round the limb.
   R2  the trunks on a leg end at the valley ring where the hip dome meets the thigh.
   R3  a feathered cap or chest piece is the dense-relief region, grown 1.2 mm to the feather tips but never
       into the valley under them; the piece is solid above its lowest tip at each angle.
   R4  a band's, cap's or trunk's paint is whichever photo color is seen most inside that sculpted region;
       the two sides of a band take the photo color of their own side.                                       */
const RULES={
  /* local height of each face above the area-weighted mean of the faces within R (own normal) */
  localHeight(g,A,o,R){const n=g.n,c=g.c,fn=g.fn,cell=R,R2=R*R,key=(x,y,z)=>((Math.floor(x/cell)+2048)*4096+(Math.floor(y/cell)+2048))*4096+(Math.floor(z/cell)+2048),H=new Map();
    for(let t=0;t<n;t++){const k=key(c[t*3],c[t*3+1],c[t*3+2]);let a=H.get(k);if(!a)H.set(k,a=[]);a.push(t);}
    const h=new Float32Array(n);
    for(let t=0;t<n;t++){const x=c[t*3],y=c[t*3+1],z=c[t*3+2];let sx=0,sy=0,sz=0,w=0;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k2=-1;k2<=1;k2++){const a=H.get(key(x+i*cell,y+j*cell,z+k2*cell));if(!a)continue;
        for(const u of a){if(u===t)continue;const dx=c[u*3]-x,dy=c[u*3+1]-y,dz=c[u*3+2]-z;if(dx*dx+dy*dy+dz*dz>R2)continue;const a2=A[o+u];sx+=c[u*3]*a2;sy+=c[u*3+1]*a2;sz+=c[u*3+2]*a2;w+=a2;}}
      if(w>1e-9)h[t]=(x-sx/w)*fn[t*3]+(y-sy/w)*fn[t*3+1]+(z-sz/w)*fn[t*3+2];}
    return h;},
  /* the fraction of the area within r of each face (in the mask `where`) that is `rel` */
  density(g,A,o,rel,where,r){const n=g.n,c=g.c,cell=r,R2=r*r,key=(x,y,z)=>((Math.floor(x/cell)+2048)*4096+(Math.floor(y/cell)+2048))*4096+(Math.floor(z/cell)+2048),H=new Map();
    for(let t=0;t<n;t++){if(!where[t])continue;const k=key(c[t*3],c[t*3+1],c[t*3+2]);let a=H.get(k);if(!a)H.set(k,a=[]);a.push(t);}
    const fr=new Float32Array(n);
    for(let t=0;t<n;t++){if(!where[t])continue;const x=c[t*3],y=c[t*3+1],z=c[t*3+2];let s=0,w=0;
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k2=-1;k2<=1;k2++){const a=H.get(key(x+i*cell,y+j*cell,z+k2*cell));if(!a)continue;
        for(const u of a){const dx=c[u*3]-x,dy=c[u*3+1]-y,dz=c[u*3+2]-z;if(dx*dx+dy*dy+dz*dz>R2)continue;w+=A[o+u];if(rel[u])s+=A[o+u];}}
      fr[t]=w>0?s/w:0;}
    return fr;},
  geo(g,nb,seed,maxd){return geoDist(g,nb,g.n,seed,maxd);},
  /* geodesic close (rc) then open (ro) of a mask, inside vis */
  smooth(g,nb,mask,vis,rc,ro){const n=g.n;const not=m=>{const r=new Uint8Array(n);for(let t=0;t<n;t++)r[t]=vis[t]&&!m[t]?1:0;return r;};
    let d=RULES.geo(g,nb,mask,rc);const dil=new Uint8Array(n);for(let t=0;t<n;t++)dil[t]=vis[t]&&d[t]<=rc?1:0;
    d=RULES.geo(g,nb,not(dil),rc);const closed=new Uint8Array(n);for(let t=0;t<n;t++)closed[t]=dil[t]&&!(d[t]<=rc)?1:0;
    if(!ro)return closed;
    d=RULES.geo(g,nb,not(closed),ro);const er=new Uint8Array(n);for(let t=0;t<n;t++)er[t]=closed[t]&&!(d[t]<=ro)?1:0;
    d=RULES.geo(g,nb,er,ro);const out=new Uint8Array(n);for(let t=0;t<n;t++)out[t]=vis[t]&&d[t]<=ro?1:0;return out;},
  /* connected components of a mask: returns [labels, areas] */
  comps(g,nb,A,o,mask){const n=g.n,lab=new Int32Array(n).fill(-1),ar=[];let k=0;const q=[];
    for(let s=0;s<n;s++){if(!mask[s]||lab[s]>=0)continue;lab[s]=k;q.length=0;q.push(s);let a=0;
      for(let h=0;h<q.length;h++){const t=q[h];a+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0||!mask[u]||lab[u]>=0)continue;lab[u]=k;q.push(u);}}
      ar.push(a);k++;}
    return [lab,ar];},
  fillHoles(g,nb,A,o,mask,maxA){const n=g.n,inv=new Uint8Array(n);for(let t=0;t<n;t++)inv[t]=mask[t]?0:1;const [lab,ar]=RULES.comps(g,nb,A,o,inv);
    const out=Uint8Array.from(mask);for(let t=0;t<n;t++)if(inv[t]&&ar[lab[t]]<maxA)out[t]=1;return out;},
  largest(g,nb,A,o,mask,minA){const n=g.n,[lab,ar]=RULES.comps(g,nb,A,o,mask);let best=-1;for(let i=0;i<ar.length;i++)if(best<0||ar[i]>ar[best])best=i;
    const out=new Uint8Array(n);for(let t=0;t<n;t++)if(mask[t]&&(minA!=null?ar[lab[t]]>=minA:lab[t]===best))out[t]=1;return out;},
  /* a per-angle curve round an axis: bins of 5 degrees, gaps interpolated, then median-of-5 and a 3-tap mean */
  angleBins(g,sel,nb_){const n=g.n,c=g.c;let cx=0,cy=0,m=0;for(let t=0;t<n;t++)if(sel[t]){cx+=c[t*3];cy+=c[t*3+1];m++;}cx/=m||1;cy/=m||1;
    const th=new Float32Array(n),bi=new Int32Array(n);for(let t=0;t<n;t++){th[t]=Math.atan2(c[t*3+1]-cy,c[t*3]-cx);bi[t]=Math.floor((th[t]+Math.PI)/(2*Math.PI)*nb_)%nb_;}
    return {cx,cy,th,bi,nb:nb_};},
  fillCurve(v){const nb=v.length,ok=[];for(let k=0;k<nb;k++)if(Number.isFinite(v[k]))ok.push(k);if(ok.length<3)return null;
    const out=new Float64Array(nb);for(let k=0;k<nb;k++){if(Number.isFinite(v[k])){out[k]=v[k];continue;}
      let a=-1,b=-1,da=nb,db=nb;for(const j of ok){let d=(k-j+nb)%nb;if(d<da){da=d;a=j;}d=(j-k+nb)%nb;if(d<db){db=d;b=j;}}out[k]=(v[a]*db+v[b]*da)/(da+db);}
    const med=new Float64Array(nb);for(let k=0;k<nb;k++){const w=[];for(let i=-2;i<=2;i++)w.push(out[(k+i+nb)%nb]);w.sort((a,b)=>a-b);med[k]=w[2];}
    const sm=new Float64Array(nb);for(let k=0;k<nb;k++)sm[k]=(med[(k-1+nb)%nb]+med[k]+med[(k+1)%nb])/3;return sm;},
  curveAt(curve,th){const nb=curve.length;let a=(th+Math.PI)/(2*Math.PI)*nb-0.5;a=((a%nb)+nb)%nb;const i=Math.floor(a),f=a-i;return curve[i%nb]*(1-f)+curve[(i+1)%nb]*f;},
  /* R1: the band between the two crest loops nearest `zGuess` along z (the limb turned so its axis is z).
     Returns per-face: 0 below the band, 1 band, 2 above; or null when no two loops are found. */
  band(g,nb,A,o,h,zGuess,opt){const n=g.n,c=g.c,fn=g.fn,lo=opt.lo||2.2,hi=opt.hi||0.5,foot=opt.foot==null?0.4:opt.foot;
    const zone=new Uint8Array(n);for(let t=0;t<n;t++)zone[t]=(c[t*3+2]>zGuess-5&&c[t*3+2]<zGuess+4&&Math.abs(fn[t*3+2])<0.85)?1:0;
    const ab=RULES.angleBins(g,zone,72),lip=new Float64Array(72).fill(NaN),low=new Float64Array(72).fill(NaN);
    for(let k=0;k<72;k++){const zz=[];for(let t=0;t<n;t++)if(zone[t]&&ab.bi[t]===k&&h[t]>0.03)zz.push(c[t*3+2]);if(zz.length<4)continue;
      /* the lip: the topmost crest loop under the guess (within +3/-1 of it); the lower loop: the crest 0.5-2.2 mm under the lip */
      const up=zz.filter(z=>z<=zGuess+3&&z>=zGuess-1.5);if(up.length>=3){up.sort((a,b)=>b-a);lip[k]=up[Math.floor(up.length*0.1)];}
      if(Number.isFinite(lip[k])){const dn=zz.filter(z=>z<=lip[k]-hi&&z>=lip[k]-lo);if(dn.length>=3){dn.sort((a,b)=>b-a);low[k]=dn[Math.floor(dn.length*0.2)];}}}
    const L=RULES.fillCurve(lip);if(!L)return null;const Lo=RULES.fillCurve(low)||L.map(z=>z-1.2);
    const side=new Uint8Array(n),fB=new Float32Array(n);
    /* R5 (from the hand edits): the ridge above a band is limb colour, so the band ends at the foot of the lip crest on
       its own side; the lower crest stays with the band */
    for(let t=0;t<n;t++){const z=c[t*3+2],zl=RULES.curveAt(L,ab.th[t])-foot,zo=RULES.curveAt(Lo,ab.th[t])-foot;side[t]=z>zl?2:z>zo?1:0;fB[t]=Math.min(z-zo,zl-z);}
    return {side,fB,lip:L,low:Lo};},
  /* scan for the crest loop with the best angular coverage in a z window: where the band is */
  findLoop(g,h,z0,z1){const n=g.n,c=g.c,rows=[];
    for(let zs=z0;zs<z1;zs+=0.3){const sel=new Uint8Array(n);let m=0;for(let t=0;t<n;t++)if(c[t*3+2]>=zs&&c[t*3+2]<zs+0.3){sel[t]=1;m++;}if(m<20){rows.push([zs,0]);continue;}
      const ab=RULES.angleBins(g,sel,36),seen=new Set();for(let t=0;t<n;t++)if(sel[t]&&h[t]>0.03)seen.add(ab.bi[t]);rows.push([zs,seen.size/36]);}
    /* the lowest well-closed loop in the window, then the best row of that loop's run */
    let i0=rows.findIndex(r=>r[1]>=0.55);if(i0<0){let b=[NaN,0];for(const r of rows)if(r[1]>b[1])b=r;return b;}
    let best=rows[i0];for(let i=i0;i<rows.length&&rows[i][1]>=0.45;i++)if(rows[i][1]>best[1])best=rows[i];return best;},
  /* R2: the trunks on a leg top: everything above the valley ring at the hip dome's base */
  trunk(g,nb,A,o,h,zTop){const n=g.n,c=g.c,fn=g.fn,zone=new Uint8Array(n);for(let t=0;t<n;t++)zone[t]=c[t*3+2]>zTop-16?1:0;
    const ab=RULES.angleBins(g,zone,72),val=new Float64Array(72).fill(NaN);
    for(let k=0;k<72;k++){const zz=[];for(let t=0;t<n;t++)if(zone[t]&&ab.bi[t]===k&&h[t]<-0.035&&Math.abs(fn[t*3])<0.98&&Math.abs(fn[t*3+2])<0.98&&c[t*3+2]<zTop-2)zz.push(c[t*3+2]);
      if(zz.length<4)continue;const bins=new Map();for(const z of zz){const b=Math.floor((z-(zTop-16))/0.4);bins.set(b,(bins.get(b)||0)+1);}let pk=-1,pc=0;for(const [b,cnt] of bins)if(cnt>pc){pc=cnt;pk=b;}
      if(pc>=3)val[k]=zTop-16+(pk+0.5)*0.4;}
    const V=RULES.fillCurve(val)||new Float64Array(72).fill(zTop-8);const trunk=new Uint8Array(n),fT=new Float32Array(n);
    for(let t=0;t<n;t++){const e=RULES.curveAt(V,ab.th[t]);fT[t]=c[t*3+2]-e;trunk[t]=zone[t]&&c[t*3+2]>e?1:0;}return {trunk,fT};},
  /* R3: feathered region in `where`: dense relief grown to the tips */
  feathers(g,nb,A,o,h,where,vis){const n=g.n,rel=new Uint8Array(n);for(let t=0;t<n;t++)rel[t]=Math.abs(h[t])>0.05?1:0;
    const fr=RULES.density(g,A,o,rel,where,1.2),core=new Uint8Array(n);for(let t=0;t<n;t++)core[t]=where[t]&&fr[t]>0.25?1:0;
    const d=RULES.geo(g,nb,core,1.2);let fea=new Uint8Array(n);for(let t=0;t<n;t++)fea[t]=where[t]&&d[t]<=1.2&&h[t]>-0.04?1:0;
    fea=RULES.fillHoles(g,nb,A,o,fea,20);fea=RULES.smooth(g,nb,fea,vis,0.6,0.5);return fea;},
  /* R11: line features. A raised ridge (h above +thr) or a cut groove (h below -thr) that forms a thin, long run is a
     line the sculptor drew to be painted: thinner than `wmax` and longer than `lmin`. Broad relief (feather texture,
     scales) fails the shape test and is left alone. Returns the mask of faces on such lines. */
  lines(g,nb,A,o,h,sign,thr,vis,wmax,lmin){const n=g.n,c=g.c,m=new Uint8Array(n);for(let t=0;t<n;t++)m[t]=vis[t]&&(sign>0?h[t]>thr:h[t]<-thr)?1:0;
    const [lab,ar]=RULES.comps(g,nb,A,o,m);const K=ar.length,sx=new Float64Array(K),sy=new Float64Array(K),sz=new Float64Array(K),cnt=new Int32Array(K);
    for(let t=0;t<n;t++)if(m[t]){const k=lab[t];sx[k]+=c[t*3];sy[k]+=c[t*3+1];sz[k]+=c[t*3+2];cnt[k]++;}
    /* length: the component's extent along its principal direction (a 2-pass power iteration on its covariance) */
    const cov=new Float64Array(K*6);for(let t=0;t<n;t++)if(m[t]){const k=lab[t],x=c[t*3]-sx[k]/cnt[k],y=c[t*3+1]-sy[k]/cnt[k],z=c[t*3+2]-sz[k]/cnt[k];cov[k*6]+=x*x;cov[k*6+1]+=x*y;cov[k*6+2]+=x*z;cov[k*6+3]+=y*y;cov[k*6+4]+=y*z;cov[k*6+5]+=z*z;}
    const dir=new Float64Array(K*3);for(let k=0;k<K;k++){let v=[1,0.3,0.2];for(let it=0;it<12;it++){const a=cov[k*6]*v[0]+cov[k*6+1]*v[1]+cov[k*6+2]*v[2],b=cov[k*6+1]*v[0]+cov[k*6+3]*v[1]+cov[k*6+4]*v[2],d=cov[k*6+2]*v[0]+cov[k*6+4]*v[1]+cov[k*6+5]*v[2],l=Math.hypot(a,b,d)||1;v=[a/l,b/l,d/l];}dir[k*3]=v[0];dir[k*3+1]=v[1];dir[k*3+2]=v[2];}
    const lo=new Float64Array(K).fill(1e9),hi=new Float64Array(K).fill(-1e9);for(let t=0;t<n;t++)if(m[t]){const k=lab[t],p=c[t*3]*dir[k*3]+c[t*3+1]*dir[k*3+1]+c[t*3+2]*dir[k*3+2];if(p<lo[k])lo[k]=p;if(p>hi[k])hi[k]=p;}
    const keep=new Uint8Array(K),patch=new Uint8Array(K);for(let k=0;k<K;k++){const len=hi[k]-lo[k],w=ar[k]/Math.max(len,0.1);keep[k]=(len>=lmin&&w<=wmax&&ar[k]>=1.0)?1:0;
      /* a raised patch: not a line, but a shape of its own (an emblem, a visor band) — moderate area, not a whole panel */
      patch[k]=(!keep[k]&&ar[k]>=4&&ar[k]<=250&&w>wmax)?1:0;}
    const out=new Uint8Array(n),pt=new Uint8Array(n);for(let t=0;t<n;t++)if(m[t]){if(keep[lab[t]])out[t]=1;else if(patch[lab[t]])pt[t]=1;}out.patches=pt;return out;},
  /* geodesic flood from one face over faces allowed by `ok`, up to maxd */
  flood(g,nb,ok,seed,maxd){const n=g.n,gg={n,c:g.c},mask=new Uint8Array(n);const nb2=new Int32Array(nb.length);for(let i=0;i<nb.length;i++){const u=nb[i];nb2[i]=(u>=0&&ok[u])?u:-1;}
    const sd=new Uint8Array(n);sd[seed]=1;const d=geoDist(gg,nb2,n,sd,maxd);for(let t=0;t<n;t++)if(ok[t]&&d[t]<=maxd)mask[t]=1;return mask;},
  /* R4: the photo's favourite paint inside a mask (area-weighted votes), or -1 */
  vote(photo,o,A,mask,R){if(!photo)return -1;const s=new Float64Array(R);let any=0;for(let t=0;t<mask.length;t++){if(!mask[t])continue;const i=o+t,w=photo.w[i];if(!(w>0))continue;any=1;
      for(let L=0;L<R;L++)s[L]+=A[i]*w*Math.max(0,40-photo.dist[i*R+L]);}
    if(!any)return -1;let b=0;for(let L=1;L<R;L++)if(s[L]>s[b])b=L;return s[b]>0?b:-1;},
  /* the long axis of a piece turned to z, with the narrow end (hand) or the sole at the bottom */
  upright(g,A,o,want){const n=g.n,c=g.c;const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(let t=0;t<n;t++)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],c[t*3+k]);mx[k]=Math.max(mx[k],c[t*3+k]);}
    const ext=[mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]];let ax=0;for(let k=1;k<3;k++)if(ext[k]>ext[ax])ax=k;const oth=[0,1,2].filter(k=>k!==ax);
    /* which end is "down": the narrower end for an arm (hand), the end with the sole (flat faces facing along the axis) for a leg */
    const width=(p0,p1)=>{const lo=[1e9,1e9],hi=[-1e9,-1e9];for(let t=0;t<n;t++){const p=c[t*3+ax];if(p<p0||p>p1)continue;for(let k=0;k<2;k++){lo[k]=Math.min(lo[k],c[t*3+oth[k]]);hi[k]=Math.max(hi[k],c[t*3+oth[k]]);}}return Math.max(hi[0]-lo[0],hi[1]-lo[1]);};
    let flip;if(want==='narrow')flip=width(mn[ax],mn[ax]+2)>width(mx[ax]-2,mx[ax]);
    else{let lo=0,hi=0;for(let t=0;t<n;t++){const p=c[t*3+ax];if(Math.abs(g.fn[t*3+ax])<0.9)continue;if(p<mn[ax]+3)lo+=A[o+t];if(p>mx[ax]-3)hi+=A[o+t];}flip=hi>lo;}
    const v=new Float32Array(n*3),fn=new Float32Array(n*3);
    for(let t=0;t<n;t++){v[t*3]=c[t*3+oth[0]];v[t*3+1]=c[t*3+oth[1]];v[t*3+2]=flip?mx[ax]-c[t*3+ax]:c[t*3+ax]-mn[ax];
      fn[t*3]=g.fn[t*3+oth[0]];fn[t*3+1]=g.fn[t*3+oth[1]];fn[t*3+2]=flip?-g.fn[t*3+ax]:g.fn[t*3+ax];}
    return {pi:g.pi,n,c:v,fn,ax,flip,height:ext[ax]};},
};
/* ---- the stage: runs over the active pieces it knows, writes S.label for them, reports what it did ---- */
async function sculptRules(active,regM,hid,photo){const rep=[],A=S.area,dbg=(window._spcDbg=window._spcDbg||{});dbg.rules=[];
  const kindOf=nm=>{nm=nm.toLowerCase();if(/pin|peg|wing/.test(nm))return null;if(/calf|leg|lower/.test(nm))return 'boot';if(/thigh|upper/.test(nm))return 'thigh';if(/arm/.test(nm))return 'arm';if(/torso|body|chest/.test(nm))return 'torso';if(/head|helmet/.test(nm))return 'head';return null;};
  /* ---- a piece whose name says it is one color takes one color. The photo passes split a piece wherever the
     reference art and the sculpt disagree in outline, and that is worst on the small ones: Big Bear's gloves came
     out 48% suit yellow, 40% flesh and 12% mane, and no choice of filament mends a glove that is three colors.
     The color seen most over the piece's visible faces wins, the same test R4 uses inside a sculpted band. ---- */
  if(!window._spcNoSolid){const solid=[];
    for(const pi of active){const p=S.parts[pi];if(!/glove|gauntlet|bracer|hand(?![a-z])/i.test(p.name))continue;
      const o=S.offs[pi],n=p.m.f.length/3,c=new Map();
      for(let t=0;t<n;t++){if(hid[o+t])continue;const L=S.label[o+t];if(L<0)continue;
        c.set(L,(c.get(L)||0)+(A?A[o+t]:1));}
      if(!c.size)continue;
      let bl=-1,bv=-1,tot=0;for(const [L,v] of c){tot+=v;if(v>bv){bv=v;bl=L;}}
      let ch=0;for(let t=0;t<n;t++)if(S.label[o+t]>=0&&S.label[o+t]!==bl){S.label[o+t]=bl;ch++;}
      solid.push([p.name,bl,+(100*bv/tot).toFixed(0),ch]);}
    if(solid.length){dbg.solid=solid;
      solid.forEach(x=>log(`${x[0]} is one color all over (${x[2]}% of it already was).`));}}
  /* ---- pass 1: the sculpted regions of every piece (no paint decided yet) ---- */
  const jobs=[];
  for(const pi of active){const p=S.parts[pi],kind=kindOf(p.name);if(!kind)continue;const o=S.offs[pi],nb=S.nb[pi],n=p.m.f.length/3;
    logS(`Sculpt rules: ${p.name}…`);await tick();const t0=performance.now();const J={pi,o,n,kind,name:p.name,masks:{},note:[]};
    try{
      const g0=pieceGeo(pi,null);const vis=new Uint8Array(n);for(let t=0;t<n;t++)vis[t]=hid[o+t]?0:1;J.vis=vis;
      const M=(f)=>{const m=new Uint8Array(n);for(let t=0;t<n;t++)m[t]=f(t)?1:0;return m;};
      if(kind==='boot'||kind==='arm'){
        const isCalf=/calf/.test(p.name.toLowerCase()),g=RULES.upright(g0,A,o,kind==='arm'?'narrow':'sole'),h=RULES.localHeight(g,A,o,0.7);
        /* the band: the lowest well-closed crest loop in the window (the knee crease sits above a boot band, the knuckles below a cuff) */
        const [zL,cov]=RULES.findLoop(g,h,kind==='arm'?0.3*g.height:isCalf?0.2*g.height:0.25*g.height,kind==='arm'?0.65*g.height:isCalf?0.8*g.height:0.55*g.height);
        if(!(cov>0.5))throw new Error('no crest loop found (coverage '+cov.toFixed(2)+')');
        const b=RULES.band(g,nb,A,o,h,zL+0.6,{lo:2.2,hi:0.5});if(!b)throw new Error('band not found');
        J.masks.below=M(t=>b.side[t]===0);J.masks.band=M(t=>b.side[t]===1);J.masks.above=M(t=>b.side[t]===2);J.note.push(`band at ${zL.toFixed(1)} mm (loop coverage ${cov.toFixed(2)})`);
        let zt=-1e9;for(let t=0;t<n;t++)zt=Math.max(zt,g.c[t*3+2]);
        if(kind==='arm'){/* R8 (from the hand edits): a ridge along the glove from the cuff toward the knuckles takes the band colour */
          const gl=new Uint8Array(n);for(let t=0;t<n;t++)gl[t]=b.side[t]===0&&h[t]>0.035?1:0;const [lg,ag]=RULES.comps(g,nb,A,o,gl);
          const dBand=RULES.geo(g,nb,J.masks.band,1.0);const keepC=new Set();for(let t=0;t<n;t++)if(gl[t]&&dBand[t]<=1.0&&ag[lg[t]]>=3&&ag[lg[t]]<=40)keepC.add(lg[t]);
          const st_=new Uint8Array(n);for(let t=0;t<n;t++)st_[t]=gl[t]&&keepC.has(lg[t])?1:0;const stripe=RULES.smooth(g,nb,st_,vis,0.3,0.2);
          let ls=0;for(let t=0;t<n;t++)if(stripe[t])ls+=A[o+t];if(ls>0){J.masks.stripe=M(t=>stripe[t]&&b.side[t]===0);for(let t=0;t<n;t++)if(stripe[t])J.masks.below[t]=0;J.note.push(`glove stripe ${ls.toFixed(0)} mm²`);}
          const top=new Uint8Array(n);for(let t=0;t<n;t++)top[t]=g.c[t*3+2]>zt-18&&Math.abs(g.fn[t*3+2])<0.9?1:0;const fea=RULES.feathers(g,nb,A,o,h,top,vis);J.masks.cap=M(t=>fea[t]&&b.side[t]===2);}
        if(kind==='boot'&&!isCalf){const {trunk}=RULES.trunk(g,nb,A,o,h,zt);J.masks.trunk=M(t=>trunk[t]&&b.side[t]===2);}
      }else if(kind==='thigh'){
        const g=RULES.upright(g0,A,o,'hip'),h=RULES.localHeight(g,A,o,0.7);let zt=-1e9;for(let t=0;t<n;t++)zt=Math.max(zt,g.c[t*3+2]);
        const {trunk}=RULES.trunk(g,nb,A,o,h,zt);J.masks.trunk=M(t=>trunk[t]);J.masks.above=M(t=>!trunk[t]);
      }else if(kind==='torso'){
        const g=g0,h=RULES.localHeight(g,A,o,0.7),c=g.c;let zt=-1e9,zb=1e9,xs=0,m=0;for(let t=0;t<n;t++){zt=Math.max(zt,c[t*3+2]);zb=Math.min(zb,c[t*3+2]);xs+=c[t*3];m++;}const xc=xs/m;
        const [zL,cov]=RULES.findLoop(g,h,zb+0.2*(zt-zb),zb+0.55*(zt-zb));let belt=null;if(cov>0.5)belt=RULES.band(g,nb,A,o,h,zL+0.6,{lo:6,hi:1.5});
        const side=t=>belt?belt.side[t]:2;J.masks.above=M(t=>side(t)===2);if(belt){J.masks.belt=M(t=>side(t)===1);J.masks.trunk=M(t=>side(t)===0);J.note.push(`belt at ${zL.toFixed(1)} mm`);}
        const upper=new Uint8Array(n);for(let t=0;t<n;t++)upper[t]=c[t*3+2]>zb+0.55*(zt-zb)?1:0;
        let fea=RULES.feathers(g,nb,A,o,h,upper,vis);fea=RULES.largest(g,nb,A,o,fea,20);
        const ab=RULES.angleBins(g,upper,72),lowZ=new Float64Array(72).fill(NaN);
        for(let k=0;k<72;k++){const zz=[];for(let t=0;t<n;t++)if(fea[t]&&ab.bi[t]===k)zz.push(c[t*3+2]);if(zz.length>=10){zz.sort((a,b)=>a-b);lowZ[k]=zz[Math.floor(zz.length*0.2)];}}
        const LZ=RULES.fillCurve(lowZ);let afea=0;for(let t=0;t<n;t++)if(fea[t])afea+=A[o+t];
        /* R6 (from the hand edits): the piece is a yoke — solid above the last full row of feathers at each angle, and the
           stray tips below that row are suit colour */
        if(LZ&&afea>100){for(let t=0;t<n;t++)fea[t]=(upper[t]&&c[t*3+2]>RULES.curveAt(LZ,ab.th[t]))?1:0;
          /* the outside of each shoulder down to the middle of the arm socket boss */
          for(const sgn of [-1,1]){const zs=[];for(let t=0;t<n;t++)if(Math.abs(g.fn[t*3])<0.15&&sgn*(c[t*3]-xc)>8.5)zs.push(c[t*3+2]);if(zs.length<20)continue;zs.sort((a,b)=>a-b);const zc=zs[zs.length>>1];for(let t=0;t<n;t++)if(sgn*(c[t*3]-xc)>6&&c[t*3+2]>zc-2)fea[t]=1;}
          J.masks.cap=M(t=>fea[t]&&side(t)===2);}
        /* a raised disc on the chest front, bounded by the valley round it; the engraved emblem inside it */
        {const zm=(zt+zb)/2;let seed=-1,ymin=1e9;for(let t=0;t<n;t++){const z=c[t*3+2];if(z>zm&&z<zm+9&&Math.abs(c[t*3]-xc)<2.5&&c[t*3+1]<ymin){ymin=c[t*3+1];seed=t;}}
          if(seed>=0){const ok=new Uint8Array(n);for(let t=0;t<n;t++)ok[t]=h[t]>-0.03?1:0;let disc=RULES.flood(g,nb,ok,seed,6);disc=RULES.fillHoles(g,nb,A,o,disc,15);
            let ad=0,ext=[1e9,-1e9];for(let t=0;t<n;t++)if(disc[t]){ad+=A[o+t];ext[0]=Math.min(ext[0],c[t*3+2]);ext[1]=Math.max(ext[1],c[t*3+2]);}
            if(ad>8&&ad<120&&ext[1]-ext[0]<14){const gv=new Uint8Array(n);for(let t=0;t<n;t++)gv[t]=disc[t]&&h[t]<=-0.012?1:0;const dg=RULES.geo(g,nb,gv,0.08),inner=new Uint8Array(n);for(let t=0;t<n;t++)inner[t]=disc[t]&&!(dg[t]<=0.08)?1:0;
              const emb=RULES.largest(g,nb,A,o,inner);J.masks.disc=M(t=>disc[t]&&!emb[t]);J.masks.emblem=M(t=>emb[t]);if(J.masks.cap)for(let t=0;t<n;t++)if(disc[t])J.masks.cap[t]=0;}}}
      }else if(kind==='head'){
        const g=g0,h=RULES.localHeight(g,A,o,0.7),c=g.c,fn=g.fn;let zt=-1e9,zb=1e9,xs=0,m=0;for(let t=0;t<n;t++){zt=Math.max(zt,c[t*3+2]);zb=Math.min(zb,c[t*3+2]);xs+=c[t*3];m++;}const xc=xs/m,zm=(zt+zb)/2;
        let seed=-1,ymin=1e9;for(let t=0;t<n;t++){const z=c[t*3+2];if(z>zm-5&&z<zm-2&&Math.abs(c[t*3]-xc)<1.5&&fn[t*3+1]<-0.7&&Math.abs(h[t])<0.03&&c[t*3+1]<ymin){ymin=c[t*3+1];seed=t;}}
        if(seed<0)throw new Error('no mouth seed');
        const ok=new Uint8Array(n);for(let t=0;t<n;t++)ok[t]=(h[t]>-0.035&&h[t]<0.045)?1:0;
        let skin0=RULES.flood(g,nb,ok,seed,10);skin0=RULES.fillHoles(g,nb,A,o,skin0,25);skin0=RULES.smooth(g,nb,skin0,vis,0.6,0.6);
        let a0=0;for(let t=0;t<n;t++)if(skin0[t])a0+=A[o+t];if(a0<20)throw new Error('face opening not found ('+a0.toFixed(0)+' mm²)');
        const dS=RULES.geo(g,nb,skin0,4.0),cr=new Uint8Array(n);for(let t=0;t<n;t++)cr[t]=(h[t]>0.03&&dS[t]>0.05&&dS[t]<2.0&&!skin0[t])?1:0;
        const crD=RULES.density(g,A,o,cr,cr,0.8),crest=new Uint8Array(n);for(let t=0;t<n;t++)crest[t]=cr[t]&&crD[t]>0.3?1:0;
        const d05=RULES.geo(g,nb,crest,0.5),near=new Uint8Array(n);for(let t=0;t<n;t++)near[t]=d05[t]<=0.5?1:0;const rim=RULES.largest(g,nb,A,o,near);for(let t=0;t<n;t++)rim[t]=rim[t]&&crest[t]?1:0;
        const dR=RULES.geo(g,nb,rim,6.0);let skin=new Uint8Array(n);for(let t=0;t<n;t++)skin[t]=(skin0[t]||(dS[t]<dR[t]&&dR[t]>0.4&&dS[t]<3.0))?1:0;skin=RULES.smooth(g,nb,skin,vis,0.5,0.3);
        let zs=[];for(let t=0;t<n;t++)if(skin[t])zs.push(c[t*3+2]);zs.sort((a,b)=>a-b);const zTop=zs[Math.floor(zs.length*0.95)];
        const dsk=RULES.geo(g,nb,skin,6.0),sock=new Uint8Array(n);for(let t=0;t<n;t++)sock[t]=(dsk[t]<=6&&!skin[t]&&c[t*3+2]>zTop-2&&c[t*3+2]<zTop+7&&fn[t*3+1]<-0.2)?1:0;
        const vv=new Uint8Array(n);for(let t=0;t<n;t++)vv[t]=h[t]<=-0.03?1:0;const dw=RULES.geo(g,nb,vv,0.1),wall=new Uint8Array(n);for(let t=0;t<n;t++)wall[t]=dw[t]<=0.1?1:0;
        const cand=new Uint8Array(n);for(let t=0;t<n;t++)cand[t]=sock[t]&&!wall[t]?1:0;const [lab,ar]=RULES.comps(g,nb,A,o,cand);
        let eyes=new Uint8Array(n);for(const sgn of [-1,1]){const sc=new Map();for(let t=0;t<n;t++){if(!cand[t]||sgn*(c[t*3]-xc)<=0.5||h[t]>=0)continue;const k=lab[t];if(ar[k]>12||ar[k]<1)continue;if(fn[t*3+1]<-0.4)sc.set(k,(sc.get(k)||0)+A[o+t]);}
          let bk=-1,bv=0;for(const [k,v] of sc)if(v>bv){bv=v;bk=k;}if(bk>=0)for(let t=0;t<n;t++)if(cand[t]&&lab[t]===bk)eyes[t]=1;}
        {const de=RULES.geo(g,nb,eyes,0.15);for(let t=0;t<n;t++)eyes[t]=(de[t]<=0.15&&(eyes[t]||wall[t])&&sock[t])?1:0;eyes=RULES.smooth(g,nb,eyes,vis,0.2,0.1);
          let aL=0,aR=0;for(let t=0;t<n;t++)if(eyes[t]){if(c[t*3]<xc)aL+=A[o+t];else aR+=A[o+t];}const useL=aL>=aR;const best=new Uint8Array(n);for(let t=0;t<n;t++)best[t]=eyes[t]&&((c[t*3]<xc)===useL)?1:0;
          const cell=0.5,key=(x,y,z)=>((Math.floor(x/cell)+2048)*4096+(Math.floor(y/cell)+2048))*4096+(Math.floor(z/cell)+2048),H=new Map();for(let t=0;t<n;t++){const k=key(c[t*3],c[t*3+1],c[t*3+2]);let a=H.get(k);if(!a)H.set(k,a=[]);a.push(t);}
          const mir=new Uint8Array(n);for(let t=0;t<n;t++){if(!best[t])continue;const x=2*xc-c[t*3],y=c[t*3+1],z=c[t*3+2];let bu=-1,bd=0.09;
            for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k2=-1;k2<=1;k2++){const a=H.get(key(x+i*cell,y+j*cell,z+k2*cell));if(!a)continue;for(const u of a){const d2=(c[u*3]-x)**2+(c[u*3+1]-y)**2+(c[u*3+2]-z)**2;if(d2<bd){bd=d2;bu=u;}}}
            if(bu>=0)mir[bu]=1;}
          const mm=RULES.smooth(g,nb,mir,vis,0.25,0.1);for(let t=0;t<n;t++)eyes[t]=(best[t]||mm[t])?1:0;}
        /* R9 (from the hand edits): the hair is the strand-textured mass — dense relief outside the face, on the back and sides
           and under the chin; the helmet is the smooth remainder */
        const notFace=new Uint8Array(n);for(let t=0;t<n;t++)notFace[t]=(!skin[t]&&!eyes[t])?1:0;const zBot=zs[Math.floor(zs.length*0.05)];const below=new Uint8Array(n);   /* under the brow line, never the front of the helmet; the crown and its wings are helmet; under the chin counts */
        for(let t=0;t<n;t++)below[t]=notFace[t]&&c[t*3+2]<zTop+6&&(fn[t*3+1]>-0.25||c[t*3+2]<zBot)?1:0;
        let hairM=RULES.feathers(g,nb,A,o,h,below,vis);hairM=RULES.fillHoles(g,nb,A,o,hairM,40);hairM=RULES.largest(g,nb,A,o,hairM,30);
        J.masks.eyes=M(t=>eyes[t]);J.masks.face=M(t=>skin[t]&&!eyes[t]);J.masks.hairM=M(t=>hairM[t]&&notFace[t]);J.masks.helmet=M(t=>notFace[t]&&!hairM[t]);J.masks.back=M(t=>notFace[t]&&fn[t*3+1]>0.3);
      }
      J.ms=Math.round(performance.now()-t0);jobs.push(J);
    }catch(e){dbg.rules.push([p.name,Math.round(performance.now()-t0),'skipped: '+String(e&&e.message||e)]);rep.push(`${p.name}: left to the photo passes (${String(e&&e.message||e)})`);}
  }
  /* ---- pass 1b: the lines the sculptor drew — raised piping and cut grooves — on every piece, one role per piece and kind,
     so each can be given its own paint (one figure's piping is rarely all one colour) ---- */
  for(const pi of active){const p=S.parts[pi],o=S.offs[pi],nb=S.nb[pi],n=p.m.f.length/3;if(/pin|peg/i.test(p.name))continue;
    logS(`Sculpt rules: lines on ${p.name}…`);await tick();const t0=performance.now();
    try{const g=pieceGeo(pi,null),vis=new Uint8Array(n).fill(1);let J=jobs.find(j=>j.pi===pi);   /* every face: the hidden-face pass is not trusted to be symmetric */
      if(!J){J={pi,o,n,kind:'lines',name:p.name,masks:{},note:[],vis,ms:0};jobs.push(J);}
      const h=RULES.localHeight(g,A,o,0.7),TH=window._spcLineH||0.035,W=window._spcLineW||1.4,L=window._spcLineL||3;
      const pip=RULES.lines(g,nb,A,o,h,+1,TH,vis,W,L),grv=RULES.lines(g,nb,A,o,h,-1,TH,vis,W,L);let ap=0,ag=0;for(let t=0;t<n;t++){if(pip[t])ap+=A[o+t];if(grv[t])ag+=A[o+t];}
      let apt=0;for(let t=0;t<n;t++)if(pip.patches[t])apt+=A[o+t];if(apt>0)J.masks.patches=pip.patches;
      if(ap>0)J.masks.piping=pip;if(ag>0)J.masks.grooves=grv;J.note.push(`piping ${ap.toFixed(0)} mm², grooves ${ag.toFixed(0)} mm², raised patches ${apt.toFixed(0)} mm²`);J.ms+=Math.round(performance.now()-t0);
    }catch(e){dbg.rules.push([p.name,Math.round(performance.now()-t0),'lines skipped: '+String(e&&e.message||e)]);}}
  /* ---- pass 2: which paint each region gets. Votes from the photos are pooled over every piece with the same kind of
     region (all boots, all bands, all caps), so one badly placed piece cannot mislead the set; where the photos cannot
     tell, the palette's reading of the figure decides: the suit is what most of the limbs wear, boots and gloves are
     the darkest other paint, bands and caps the brightest other paint. ---- */
  const R=S.regions.length,RP=photo?photo.R:0,rl=S.regions.map(r=>C.lab(...r.rgb));
  /* two kinds of vote: 'label' = the paint the earlier passes settled on (smoothed, robust for broad areas);
     'photo' = the raw photo reading (the only thing that can see a narrow band or a small eye) */
  const pooled=(sel,mode)=>{const s=new Float64Array(R);let any=false;for(const J of jobs){const m=sel(J);if(!m)continue;for(let t=0;t<J.n;t++){if(!m[t])continue;const i=J.o+t;
      if(mode==='photo'){if(photo&&photo.w[i]>0){any=true;for(let L=0;L<RP;L++)s[L]+=A[i]*photo.w[i]*Math.max(0,40-photo.dist[i*RP+L]);}}
      else if(S.label[i]>=0&&!hid[i]){any=true;s[S.label[i]]+=A[i];}}}
    const order=[...Array(R).keys()].sort((a,b)=>s[b]-s[a]);return {s,order,any};};
  const notIn=(order,s,ex)=>{for(const L of order)if(!ex.includes(L)&&s[L]>0)return L;return -1;};
  /* a sculpted region gets its own paint only when the votes clearly read a different paint there (at least 0.6 of what
     they read for its surroundings); otherwise it is left as it is and only listed in the roles panel for the person to
     set — an all-black figure with sculpted cuffs stays black at the cuffs */
  const distinct=(v,ex)=>{const L=notIn(v.order,v.s,ex);if(L<0)return -1;let ref=0;for(const e of ex)if(e>=0)ref=Math.max(ref,v.s[e]);return v.s[L]>0.6*ref?L:-1;};
  const darkest=ex=>{let b=-1;for(let L=0;L<R;L++)if(!ex.includes(L)&&(b<0||rl[L][0]<rl[b][0]))b=L;return b;};
  const brightest=ex=>{let b=-1,bv=-1;for(let L=0;L<R;L++){if(ex.includes(L))continue;const v=rl[L][0]+0.5*Math.hypot(rl[L][1],rl[L][2]);if(v>bv){bv=v;b=L;}}return b;};
  const isLimb=J=>J.kind==='boot'||J.kind==='arm'||J.kind==='thigh';
  const plain=J=>{const a=J.masks.above;if(!a)return null;const m=Uint8Array.from(a);for(const k of ['cap','disc','emblem','belt','trunk'])if(J.masks[k])for(let t=0;t<J.n;t++)if(J.masks[k][t])m[t]=0;return m;};
  const vS=pooled(J=>isLimb(J)||J.kind==='torso'?plain(J):null,'label'),suit=vS.order[0];
  const vD=pooled(J=>isLimb(J)?J.masks.below:null,'label');let dark=distinct(vD,[suit]);
  const vB=pooled(J=>J.masks.band||J.masks.cap||null,'photo');let accent=distinct(vB,[suit,dark]);
  const vT=pooled(J=>J.masks.trunk||null,'label');let trunk=distinct(vT,[suit]);
  const vBelt=pooled(J=>J.masks.belt||null,'photo');let belt=distinct(vBelt,[suit]);
  const vDisc=pooled(J=>J.masks.disc||null,'photo');let disc=distinct(vDisc,[suit,accent]);
  const vEmb=pooled(J=>J.masks.emblem||null,'photo');let emblem=disc>=0?distinct(vEmb,[disc]):-1;
  /* the head from the photos alone (the earlier passes' labels on a head are not trusted); a helmet the photos cannot
     read takes the accent paint, a face the lightest other paint */
  const vH=pooled(J=>J.masks.helmet||null,'label');let helmet=vH.any?vH.order[0]:-1;const vF=pooled(J=>J.masks.face||null,'photo');let face=distinct(vF,[helmet]);
  const vE=pooled(J=>J.masks.eyes||null,'photo');let eyes=distinct(vE,[helmet,face]);
  const vHair=pooled(J=>J.masks.hairM||null,'label');let hair=notIn(vHair.order,vHair.s,[helmet,face]);if(hair>=0&&!(vHair.s[hair]>0.3*(vHair.s[helmet]+vHair.s[hair])))hair=-1;
  
  const nm=L=>{const r=L>=0&&S.regions[L];if(!r)return 'unset';const hx=x=>Math.round(x*255).toString(16).padStart(2,'0');return '#'+hx(r.rgb[0])+hx(r.rgb[1])+hx(r.rgb[2]);};
  dbg.rulesVotes={suit:Array.from(vS.s),dark:Array.from(vD.s),accent:Array.from(vB.s),helmet:Array.from(vH.s)};rep.push(`roles found — set each one's filament in the roles panel (the photos suggest): suit ${nm(suit)}, boots/gloves ${nm(dark)}, bands/caps ${nm(accent)}, trunks ${nm(trunk)}`+(jobs.some(J=>J.masks.belt)?`, belt ${nm(belt)}`:'')+(jobs.some(J=>J.masks.helmet)?`, helmet ${nm(helmet)}, face ${nm(face)}, eyes ${nm(eyes)}, hair ${hair>=0?nm(hair):'none'}`:''));
  /* the roles panel: every sculpted region by role, with the paint it was given, so the person can change a role's paint in one move */
  const roles=new Map();const role=(name,o,mask,L)=>{if(!mask)return;let r=roles.get(name);if(!r)roles.set(name,r={role:name,faces:[],region:-1,suggest:L,area:0});r.faces.push([o,mask]);};
  for(const J of jobs){const o=J.o,n=J.n,m=J.masks,/* the stage never paints on its own: the photos' reading of a role is only a suggestion shown in the roles panel, and a
       role is repainted when the person sets its filament there (the photos misread dark figures badly) */
    set=(mask,L,rname)=>{if(!mask)return 0;let a=0;for(let t=0;t<n;t++)if(mask[t])a+=A[o+t];if(rname&&a>0)role(rname,o,mask,L);return a;};
    const parts=[];
    if(J.kind==='head'){set(m.helmet,helmet,'helmet');if(hair>=0&&m.hairM)parts.push(`hair ${set(m.hairM,hair,'hair').toFixed(0)}`);
      parts.push(`face ${set(m.face,face,'face').toFixed(0)}`,`eyes ${set(m.eyes,eyes,'eyes').toFixed(1)}`);}
    else if(J.kind!=='lines'){set(plain(J),suit,'suit');parts.push(`boot/glove ${set(m.below,dark,'boots and gloves').toFixed(0)}`,`band ${set(m.band,accent,'bands').toFixed(0)}`,`stripe ${set(m.stripe,accent,'bands').toFixed(0)}`,`cap ${set(m.cap,accent,'caps and chest piece').toFixed(0)}`,`trunks ${set(m.trunk,trunk,'trunks').toFixed(0)}`,`belt ${set(m.belt,belt,'belt').toFixed(0)}`,`disc ${set(m.disc,disc,'emblem field').toFixed(0)}`,`emblem ${set(m.emblem,emblem,'emblem').toFixed(0)}`);}
    {const vP=pooled(j=>j===J?J.masks.piping:null,'photo'),vG=pooled(j=>j===J?J.masks.grooves:null,'photo');const sug=v=>distinct(v,[suit]);
      if(J.masks.piping)set(J.masks.piping,sug(vP),'piping · '+J.name);if(J.masks.grooves)set(J.masks.grooves,sug(vG),'grooves · '+J.name);
      if(J.masks.patches){const vQ=pooled(j=>j===J?J.masks.patches:null,'photo');set(J.masks.patches,sug(vQ),'raised patches · '+J.name);}}
    const line=J.note.concat(parts.filter(x=>!/ 0(\.0)?$/.test(x))).join(', ');dbg.rules.push([J.name,J.ms,line]);rep.push(`${J.name}: ${line} mm²`);}
  /* the head's sculpted regions paint themselves when the evidence is plain: a face opening, an eye lens or the hair whose
     own color (the photo's true color, or the model's) is clearly not the color of the paint it wears takes its own paint.
     Measured against the spread of both, so shading on one paint never splits it. Same rule for photos and a model. */
  if(!window._spcNoRoleTrue){try{
    const ev=(S.photoTrue&&S.seen&&S.seen===S.photoSeen)?S.photoTrue:S.raw,sn=S.seen,inRole=new Uint8Array(S.nFaces),rt=[];
    const wmed=(x,w,ix)=>{ix.sort((a,b)=>x[a]-x[b]);let tot=0;for(const i of ix)tot+=w[i];let c=0;for(const i of ix){c+=w[i];if(c>=tot/2)return x[i];}return 0;};
    const statOf=(ev,sn)=>each=>{const L=[],a=[],b=[],w=[];each(i=>{if(hid[i]||(sn&&!sn[i]))return;const l=C.lab(ev[i*3],ev[i*3+1],ev[i*3+2]);L.push(l[0]);a.push(l[1]);b.push(l[2]);w.push(A[i]);});
      if(!w.length)return null;const ix=()=>Array.from(w.keys()),m=[wmed(L,w,ix()),wmed(a,w,ix()),wmed(b,w,ix())],sd=[L,a,b].map((x,k)=>1.4826*wmed(x.map(v=>Math.abs(v-m[k])),w,ix()));
      let ar=0;for(const v of w)ar+=v;return {lab:m,sd,a:ar};};
    const stat=statOf(ev,sn);
    const far=(x,y)=>{const s=k=>Math.max(2.5,Math.hypot(x.sd[k],y.sd[k])/Math.SQRT2);
      const z=Math.hypot((x.lab[0]-y.lab[0])/(2*Math.max(5,s(0))),(x.lab[1]-y.lab[1])/s(1),(x.lab[2]-y.lab[2])/s(2)),d=Math.hypot(0.5*(x.lab[0]-y.lab[0]),x.lab[1]-y.lab[1],x.lab[2]-y.lab[2]);return {z,d,far:z>=2&&d>=6};};
    const lab2rgb=l=>{const fy=(l[0]+16)/116,fx=fy+l[1]/500,fz=fy-l[2]/200,f=t=>t>6/29?t*t*t:3*(6/29)*(6/29)*(t-4/29),X=0.95047*f(fx),Y=f(fy),Z=1.08883*f(fz);
      const g=v=>{v=Math.max(0,Math.min(1,v));return v<=0.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-0.055;};return [g(3.2406*X-1.5372*Y-0.4986*Z),g(-0.9689*X+1.8758*Y+0.0415*Z),g(0.0557*X-0.2040*Y+1.0570*Z)];};
    const regStat=new Map(),ofReg=k=>{if(!regStat.has(k))regStat.set(k,stat(f=>{for(const J of jobs)for(let t=0;t<J.n;t++){const i=J.o+t;if(S.label[i]===k&&!inRole[i])f(i);}}));return regStat.get(k);};
    /* a clear gap between two readings: another hue, or far apart outright (a lit black beside a black is the same paint) */
    const gap=(x,q)=>{const f=far(x,q),c1=Math.hypot(x.lab[1],x.lab[2]),c2=Math.hypot(q.lab[1],q.lab[2]);let dh=Math.abs(Math.atan2(x.lab[2],x.lab[1])-Math.atan2(q.lab[2],q.lab[1]))*180/Math.PI;if(dh>180)dh=360-dh;return f.far&&(f.d>=18||(c1>=10&&c2>=10&&dh>=25));};
    const made=[];
    for(const [name,minA] of [['face',10],['hair',10],['eyes',0.8]]){const r=roles.get(name);if(!r)continue;
      const each=f=>{for(const [o,mask] of r.faces)for(let t=0;t<mask.length;t++)if(mask[t])f(o+t);};
      const st=stat(each);if(!st||st.a<minA){rt.push([name,'unseen']);continue;}
      const cnt=new Map();each(i=>{const l=S.label[i];if(l>=0&&!hid[i])cnt.set(l,(cnt.get(l)||0)+A[i]);});let cur=-1,cv=0,ct=0;for(const [k,v] of cnt){ct+=v;if(v>cv){cv=v;cur=k;}}
      if(cur<0)continue;inRole.fill(0);each(i=>{inRole[i]=1;});regStat.clear();
      const ref=ofReg(cur);if(!ref||ref.a<Math.max(2,0.25*st.a)){rt.push([name,'own paint already',st.lab.map(Math.round)]);continue;}
      const f0=far(st,ref);if(!f0.far){rt.push([name,'as painted',st.lab.map(Math.round),ref.lab.map(Math.round),+f0.z.toFixed(2),+f0.d.toFixed(1)]);continue;}
      /* a paint this run already made, or one already on the figure, that reads the same; else a new one in the role's own color */
      let L=-1,bd=8;for(const m of made){const f=far(st,m.st);if(!f.far&&f.d<bd){bd=f.d;L=m.L;}}
      if(L<0)for(let k=0;k<S.regions.length;k++){if(k===cur||!(S.regions[k].area>0))continue;const q=ofReg(k);if(!q||q.a<2)continue;const f=far(st,q);if(!f.far&&f.d<bd){bd=f.d;L=k;}}
      if(L<0){L=S.regions.length;const reg={id:L,rgb:lab2rgb(st.lab),fil:-1,area:0,dE:0,patch:false,role:name};
        if(name==='face'&&st.lab[0]>45&&st.lab[1]>0&&st.lab[2]>0&&Math.hypot(st.lab[1],st.lab[2])>=8){const j=C.PAL.findIndex(f=>f.skin&&f.owned!==false);if(j>=0){reg.fil=j;reg.skin=true;}if(!(S.skinReg>=0))S.skinReg=L;}
        S.regions.push(reg);}
      made.push({L,st});
      r.prev=r.faces.map(([o,mask])=>{const lab=[];for(let t=0;t<mask.length;t++)if(mask[t])lab.push(S.label[o+t]);return [o,mask,Int32Array.from(lab)];});
      /* the face opening is painted whole; hair keeps the edge the earlier passes gave it: every face of the head that wore the hair's old paint */
      if(name==='hair'){const os=new Set(r.faces.map(x=>x[0]));for(const J of jobs)if(os.has(J.o))for(let t=0;t<J.n;t++){const i=J.o+t;if(S.label[i]===cur&&!(S.keepHard&&S.keepHard[i]))S.label[i]=L;}}
      else each(i=>{S.label[i]=L;});
      r.region=L;r.suggest=L;
      rt.push([name,'own paint',st.lab.map(Math.round),ref.lab.map(Math.round),+f0.z.toFixed(2),+f0.d.toFixed(1),+st.a.toFixed(1)]);
      rep.push(`${name}: reads ${C.rgb2hex(lab2rgb(st.lab))} where its paint reads ${C.rgb2hex(lab2rgb(ref.lab))} elsewhere — given its own paint`);}
    /* the body's sculpted regions the same way: a feathered cap, a belt, an emblem and its field are each one paint. The
       region takes the paint on the figure that reads like it; with none, the paint that lives in it; else a new one */
    /* a region's edge follows the sculpt's own parts (the areas the creases divide the surface into). A cap never reaches
       onto a broad smooth part it barely covers (the suit under the feather tips); a belt takes in the small parts along
       its edges (its lips, within 1 mm) and stops at the broad ones (suit above, trunks below). */
    const snapMask=(J,mask,kind)=>{const pi=J.pi,p=S.parts[pi],n=J.n,o=J.o;S.areaC=S.areaC||{};
      if(!S.areaC[pi]){const fn=C.faceNormals(p.m,p.M),v=C.xf(p.M,p.m.v);S.areaC[pi]=sculptAreas(pi,surfaceShape(p,S.nb[pi],fn,v));}
      const ar=S.areaC[pi],tot=new Map(),cov=new Map();for(let t=0;t<n;t++){const a=ar[t];tot.set(a,(tot.get(a)||0)+A[o+t]);if(mask[t])cov.set(a,(cov.get(a)||0)+A[o+t]);}
      let ch=0;
      if(kind==='cap'){for(let t=0;t<n;t++)if(mask[t]){const a=ar[t];if(tot.get(a)>=20&&(cov.get(a)||0)<0.2*tot.get(a)){mask[t]=0;ch++;}}}
      else{const g=pieceGeo(pi,null),dz=RULES.geo(g,S.nb[pi],Uint8Array.from(mask),1.0);for(let t=0;t<n;t++)if(!mask[t]&&dz[t]<=1.0&&tot.get(ar[t])<20){mask[t]=1;ch++;}}
      return ch;};
    if(!window._spcNoBodyRoles&&!window._spcNoRoleSnap)for(const [name,kind] of [['caps and chest piece','cap'],['belt','belt']]){const r=roles.get(name);if(!r)continue;let ch=0;
      try{for(const [o,mask] of r.faces){const J=jobs.find(j=>j.o===o);if(J)ch+=snapMask(J,mask,kind);}}catch(e){console.warn('roleSnap',e);}rt.push([name,'edge to sculpted parts',ch]);}
    /* a colored model and photos both: on the torso the photos are the better witness. A generated model repeats the front's
       markings on the back and blurs them; the photos show each plate as it is, and they land on a torso squarely. Every
       torso face a photo sees squarely takes, of the main paints the torso wears, the one its photo color is nearest (a
       stray third paint there goes too); a fleck closed in by one paint (the glint inside a star) takes that paint.
       Photo-only runs are painted from the photos already. */
    S.printZone=null;
    if(!window._spcNoPlatePhotos&&S.photoTrue&&S.photoSeen&&S.photoOnlyRun===false){try{
      const statP=statOf(S.photoTrue,S.photoSeen),pt=S.photoTrue,ps=S.photoSeen,pw=S.photoWt;
      /* (the head too: a helmet's ear discs and visor are plain in the side photos) */
      for(const J of jobs){if(!/torso|chest|body|head|helmet/i.test(J.name))continue;const o=J.o,n=J.n,nb=S.nb[J.pi];const dm=new Uint8Array(n);
        const sh=new Map();let tot=0;for(let t=0;t<n;t++){const i=o+t;if(hid[i]||!ps[i]||(pw&&pw[i]<0.5))continue;dm[t]=1;const l=S.label[i];if(l<0)continue;sh.set(l,(sh.get(l)||0)+A[i]);tot+=A[i];}
        const K=[...sh].filter(([k,a])=>a>=0.02*tot).sort((x,y)=>y[1]-x[1]).map(([k])=>k);if(K.length<2){rt.push(['torso and head','one paint in view',J.name,[...sh].map(([k,x])=>k+':'+Math.round(x)).join(' ')]);continue;}
        /* how each paint reads in the photos: from this piece's own squarely seen faces when it wears enough of the paint there
           (a white read over the whole figure is dragged toward blue by every misplaced fleck on the limbs), else from the whole figure */
        /* (of the two reads, the one nearer the paint's own color stands: on a piece where the paint sits in the wrong place —
           a model's stray red on a white helmet — its read there is the color of what it wrongly covers) */
        const Q=new Map();for(const k of K){const q1=statP(f=>{for(let t=0;t<n;t++)if(dm[t]&&S.label[o+t]===k)f(o+t);}),q2=statP(f=>{for(const J2 of jobs)for(let t=0;t<J2.n;t++)if(S.label[J2.o+t]===k)f(J2.o+t);});
          const ok1=q1&&q1.a>=5,ok2=q2&&q2.a>=5,own=C.lab(...S.regions[k].rgb),dz=q=>Math.hypot(0.5*(q.lab[0]-own[0]),q.lab[1]-own[1],q.lab[2]-own[2]);
          const q=ok1&&ok2?(dz(q1)<=dz(q2)?q1:q2):(ok1?q1:(ok2?q2:null));if(q)Q.set(k,q);}
        const KK=[];for(const k of K){if(!Q.has(k))continue;if(KK.every(j=>gap(Q.get(k),Q.get(j))))KK.push(k);}if(KK.length<2){rt.push(['torso and head','photos cannot tell its paints apart',J.name,K.map(k=>k+':'+(Q.has(k)?Q.get(k).lab.map(x=>Math.round(x)).join('/')+' a'+Math.round(Q.get(k).a):'unseen')).join(' ')]);continue;}
        /* a paint the piece wears that the photos cannot tell from the others (hair beside skin) would be painted out:
           unless it is only the blur between two of them, the piece is left as the model colored it */
        {const LBk=k=>C.lab(...S.regions[k].rgb);let lost=false;for(const k of K){if(KK.includes(k))continue;const x=LBk(k);let mix=false;
            for(let a=0;a<KK.length&&!mix;a++)for(let b=a+1;b<KK.length&&!mix;b++){const y=LBk(KK[a]),z=LBk(KK[b]),d=[0,1,2].map(q=>z[q]-y[q]),dd=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];if(dd<400)continue;
              const t=[0,1,2].reduce((q,j)=>q+(x[j]-y[j])*d[j],0)/dd;if(t<0.05||t>0.95)continue;if(Math.hypot(...[0,1,2].map(j=>x[j]-y[j]-t*d[j]))<=12)mix=true;}
            if(!mix)lost=true;}
          if(lost){rt.push(['torso and head','left as the model colored it: a paint the photos cannot tell apart',J.name]);continue;}}
        let n2=0;for(let t=0;t<n;t++){const i=o+t;if(!dm[t])continue;const l=C.lab(pt[i*3],pt[i*3+1],pt[i*3+2]);let b=-1,bd=Infinity;
          /* (lightness at half weight: a shadow under a ledge is dark, not red) */
          for(const k of KK){const q=Q.get(k).lab,d=Math.hypot(0.5*(l[0]-q[0]),l[1]-q[1],l[2]-q[2]);if(d<bd){bd=d;b=k;}}if(b>=0&&S.label[i]!==b){S.label[i]=b;if(S.keep)S.keep[i]=0;n2++;}}
        let n3=0;{const seenF=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seenF[s0]||!dm[s0])continue;const L=S.label[o+s0],q=[s0];seenF[s0]=1;let a=0,open=false;const bord=new Map();
            for(let h=0;h<q.length;h++){const t=q[h];a+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0)continue;const M=S.label[o+u];if(M===L){if(!dm[u])open=true;else if(!seenF[u]){seenF[u]=1;q.push(u);}}else if(M>=0)bord.set(M,(bord.get(M)||0)+1);}}
            if(!open&&a<8&&bord.size===1){const M=[...bord.keys()][0];for(const t of q){S.label[o+t]=M;n3++;}}}}
        rt.push(['torso and head','painted from the photos',J.name,KK.length,n2,n3]);if(n2+n3)rep.push(`${J.name.replace(/^.*?_\d+_/,"")}: painted from the photos, ${n2+n3} faces repainted`);}
      /* a limb that carries a print (marks painted on, nothing sculpted): a generated model blurs a print into blobs, the photos
         show each mark. Between the print's two paints only, every face a photo sees squarely takes the one its photo color
         is nearer; how the two read is taken from the torso and head, which are painted from the photos already */
      /* (a figure wears a print when three pieces or more carry the same marks; then every piece that wears both paints of it
         is part of the print, whether or not enough of its own marks survived to be counted) */
      if(S.printPairs&&!window._spcNoPrintPhotos){const cnt=new Map();for(const [pi,pp] of S.printPairs){const k=pp[0]+'|'+pp[1];cnt.set(k,(cnt.get(k)||0)+1);}
        let fig=null;for(const [k,c] of cnt)if(c>=3&&(!fig||c>fig.c))fig={k,c};
        if(fig){const pp0=[...S.printPairs.values()].find(pp=>pp[0]+'|'+pp[1]===fig.k);
          for(const J of jobs){if(S.printPairs.has(J.pi)||/pin|peg/i.test(J.name))continue;let aw=0,ab=0;for(let t=0;t<J.n;t++){const i=J.o+t;if(hid[i])continue;const l=S.label[i];if(l===pp0[0]||l===pp0[2])aw+=A[i];else if(l===pp0[1])ab+=A[i];}
            if(aw>=2&&ab>=2)S.printPairs.set(J.pi,pp0.slice());}}
        const printFig=!!fig;const body=jobs.filter(J=>/torso|chest|body|head|helmet/i.test(J.name));
        const readOf=k=>{let q=statP(f=>{for(const J2 of body)for(let t=0;t<J2.n;t++){const i=J2.o+t;if(S.label[i]===k&&(!pw||pw[i]>=0.5))f(i);}});
          if(!q||!(q.a>=5))q=statP(f=>{for(const J2 of jobs)for(let t=0;t<J2.n;t++)if(S.label[J2.o+t]===k)f(J2.o+t);});return q&&q.a>=5?q:null;};
        for(const J of jobs){const pp=S.printPairs.get(J.pi);if(!pp)continue;const [W,B,W0]=pp,o=J.o,n=J.n,nb=S.nb[J.pi];if(!printFig||pp[0]+'|'+pp[1]!==fig.k)continue;/* the print's paints: the mark paint, the field paint, and any paint that is only a shade of one or a blur of the two (the
             model's soft texture leaves several; they are merged later, and a face wearing one is print all the same) */
          const PS=new Set([W,B,W0]);{const lb=S.regions.map(r=>C.lab(...r.rgb)),d=[0,1,2].map(j=>lb[W][j]-lb[B][j]),dd=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];
            for(let X=0;X<S.regions.length;X++){if(PS.has(X))continue;if(C.dE(lb[X],lb[B])<15||C.dE(lb[X],lb[W])<15){PS.add(X);continue;}if(dd<400)continue;
              const t=[0,1,2].reduce((q,j)=>q+(lb[X][j]-lb[B][j])*d[j],0)/dd;if(t>0.05&&t<0.95&&Math.hypot(...[0,1,2].map(j=>lb[X][j]-lb[B][j]-t*d[j]))<=12)PS.add(X);}}
          const inP0=l=>PS.has(l);let n2=0;
          /* the print is the field that carries marks: a stretch of the field paint with no mark on it (a boot stripe, a band) is
             not print, and a glint on it is not a mark */
          const zone=new Uint8Array(n);{const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||!inP0(S.label[o+s0]))continue;const q=[s0];seen[s0]=1;let aw=0;
              for(let h=0;h<q.length;h++){const t=q[h];if(S.label[o+t]!==B&&!hid[o+t])aw+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u>=0&&!seen[u]&&inP0(S.label[o+u])){seen[u]=1;q.push(u);}}}
              if(aw>=1)for(const t of q)zone[t]=1;}}
          const inP=(l,t)=>zone[t]&&inP0(l);S.printZone=S.printZone||new Uint8Array(S.nFaces);for(let t=0;t<n;t++)if(zone[t])S.printZone[o+t]=1;
          if(!/torso|chest|body|head|helmet/i.test(J.name)){const qW=readOf(W),qB=readOf(B);
            if(qW&&qB&&gap(qW,qB)){for(let t=0;t<n;t++){const i=o+t;if(hid[i]||!ps[i]||(pw&&pw[i]<(window._spcPrintPw||0.25))||!inP(S.label[i],t))continue;const l=C.lab(pt[i*3],pt[i*3+1],pt[i*3+2]);
                const dW=Math.hypot(0.5*(l[0]-qW.lab[0]),l[1]-qW.lab[1],l[2]-qW.lab[2]),dB=Math.hypot(0.5*(l[0]-qB.lab[0]),l[1]-qB.lab[1],l[2]-qB.lab[2]),b=dW<dB?W:B;if(S.label[i]!==b){S.label[i]=b;if(S.keep)S.keep[i]=0;n2++;}}}
            else rt.push(['print','photos cannot tell its paints apart',J.name]);}
          /* and every mark is one clean shape: gaps and spurs finer than the nozzle can lay are closed and cut, flecks dropped */
          let n3=0;if(!window._spcNoPrintClean){const g=pieceGeo(J.pi,null),vis=new Uint8Array(n),m=new Uint8Array(n);for(let t=0;t<n;t++){const l=S.label[o+t];if(inP(l,t)){vis[t]=1;if(l!==B)m[t]=1;}}
            /* (the marks only: a broad field of the mark paint — a scarf, a belt, a chest plate — keeps its own edge) */
            {const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||!m[s0])continue;const q=[s0];seen[s0]=1;let a=0;for(let h=0;h<q.length;h++){const t=q[h];a+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u>=0&&m[u]&&!seen[u]){seen[u]=1;q.push(u);}}}
                if(a>60)for(const t of q){m[t]=0;vis[t]=0;}}}
            /* (a mark's stroke is half a millimetre wide and its neighbour as near: only what is finer than a nozzle line goes) */
            const sm=RULES.smooth(g,nb,m,vis,window._spcPrintRc||0.12,window._spcPrintRo||0.1);
            const drop=(val,minA)=>{const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||!vis[s0]||sm[s0]!==val)continue;const q=[s0];seen[s0]=1;let a=0,open=false;
                for(let h=0;h<q.length;h++){const t=q[h];a+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0)continue;if(!vis[u]){open=true;continue;}if(sm[u]===val&&!seen[u]){seen[u]=1;q.push(u);}}}
                if(a<minA&&!open)for(const t of q)sm[t]=1-val;}};
            drop(1,window._spcPrintMin||0.6);drop(0,window._spcPrintMin||0.6);
            for(let t=0;t<n;t++){if(!vis[t])continue;const b=sm[t]?W:B;if(S.label[o+t]!==b){S.label[o+t]=b;if(S.keep)S.keep[o+t]=0;n3++;}}}
          rt.push(['print','painted from the photos and cleaned',J.name,n2,n3]);}}
      /* a leg's stripes and bands have clean edges: against the leg's main paint, a bite or a spur finer than the nozzle
         lays is closed or cut (a print's marks are left to the print rule) */
      if(!window._spcNoLegTidy)for(const J of jobs){if(!/leg|calf|thigh|shin/i.test(J.name)||/pin|peg/i.test(J.name))continue;const o=J.o,n=J.n,nb=S.nb[J.pi],pp=S.printPairs&&S.printPairs.get(J.pi);
        const ar=new Map();for(let t=0;t<n;t++){const i=o+t;if(hid[i])continue;const l=S.label[i];if(l>=0)ar.set(l,(ar.get(l)||0)+A[i]);}
        let M=-1,mv=0;for(const [l,a] of ar)if(a>mv){mv=a;M=l;}if(M<0)continue;let g=null,nT=0;
        for(const [P,a] of [...ar].sort((x,y)=>x[1]-y[1])){if(P===M||a<3||(pp&&(P===pp[0]||P===pp[2])))continue;g=g||pieceGeo(J.pi,null);
          const vis=new Uint8Array(n),m=new Uint8Array(n);for(let t=0;t<n;t++){const l=S.label[o+t];if(l===P||l===M){vis[t]=1;if(l===P)m[t]=1;}}
          const sm=RULES.smooth(g,nb,m,vis,0.3,0.2);for(let t=0;t<n;t++){if(!vis[t])continue;const b=sm[t]?P:M;if(S.label[o+t]!==b){S.label[o+t]=b;if(S.keep)S.keep[o+t]=0;nT++;}}}
        if(nT)rt.push(['legs','stripe edges cleaned',J.name,nT]);}
      /* the head, finished by its sculpt (a colored model with photos): a model's texture is too soft for a head's small parts.
         - a raised shape on the cap or helmet (an emblem) is one paint: the main paint its photo color reads nearest;
         - hair is the strand-textured relief: a textured stretch that is hair in good part is hair all through (a beard's
           stubble along the jaw), slivers of hair paint on smooth skin go, and the hair's edge is drawn clean. */
      if(!window._spcNoHeadFinish){const arF=S.regions.map(()=>0);let totF=0;for(let i=0;i<S.nFaces;i++){const l=S.label[i];if(l>=0&&!hid[i]){arF[l]+=A[i];totF+=A[i];}}
        const body=jobs.filter(J=>/torso|chest|body|head|helmet/i.test(J.name));const rd=new Map();
        const readP=k=>{if(rd.has(k))return rd.get(k);let q=statP(f=>{for(const J2 of body)for(let t=0;t<J2.n;t++){const i=J2.o+t;if(S.label[i]===k&&(!pw||pw[i]>=0.5))f(i);}});
          if(!q||!(q.a>=5))q=statP(f=>{for(const J2 of jobs)for(let t=0;t<J2.n;t++)if(S.label[J2.o+t]===k)f(J2.o+t);});q=q&&q.a>=5?q:null;rd.set(k,q);return q;};
        for(const J of jobs){if(!/head|helmet/i.test(J.name))continue;const o=J.o,n=J.n,nb=S.nb[J.pi],g=pieceGeo(J.pi,null),vis=new Uint8Array(n);for(let t=0;t<n;t++)vis[t]=hid[o+t]?0:1;
          /* strand texture: fine relief, dense — many small ridges and grooves side by side. A face's features are relief too, but broad */
          const tR=window._spcTexR||0.35,tH=window._spcTexH||0.015,tD=window._spcTexD||0.6,tF=window._spcTexF||0.2;
          const hh=RULES.localHeight(g,A,o,tR),relP=new Uint8Array(n),relN=new Uint8Array(n);for(let t=0;t<n;t++){relP[t]=vis[t]&&hh[t]>tH?1:0;relN[t]=vis[t]&&hh[t]<-tH?1:0;}
          /* (ridges and grooves both, side by side: a nose is a ridge, a mouth a groove, strands are both within half a millimetre) */
          const frP=RULES.density(g,A,o,relP,vis,tD),frN=RULES.density(g,A,o,relN,vis,tD);let tex=new Uint8Array(n);for(let t=0;t<n;t++)tex[t]=vis[t]&&Math.min(frP[t],frN[t])>tF?1:0;tex=RULES.smooth(g,nb,tex,vis,0.3,0.3);
          if(window._spcTexDebug){let a1=0,a0=0;for(let t=0;t<n;t++){if(!vis[t])continue;if(tex[t])a1+=A[o+t];else a0+=A[o+t];}rt.push(['head','texture',+a1.toFixed(0),+a0.toFixed(0)]);const two=[...new Map([...Array(S.regions.length).keys()].map(k=>[k,0])).keys()];
            const big=S.regions.map((r,i)=>i).sort((x,y)=>arF[y]-arF[x]);for(let t=0;t<n;t++)if(vis[t])S.label[o+t]=tex[t]?big[2]:big[0];continue;}
          const arH=new Map(),arT=new Map();let totH=0;for(let t=0;t<n;t++){if(!vis[t])continue;const l=S.label[o+t];if(l<0)continue;arH.set(l,(arH.get(l)||0)+A[o+t]);totH+=A[o+t];if(tex[t])arT.set(l,(arT.get(l)||0)+A[o+t]);}
          /* hair: the paint that lies most on the texture; skin: the largest smooth paint of a skin color (a warm hue, not vivid) */
          let K=-1,ka=0;for(const [l,a] of arH){if(a<0.05*totH)continue;const c=C.lab(...S.regions[l].rgb),ch=Math.hypot(c[1],c[2]),hue=Math.atan2(c[2],c[1])*180/Math.PI;if(ch>=8&&ch<=45&&hue>=15&&hue<=85&&c[0]>=25&&a>ka){ka=a;K=l;}}
          let H=-1,hf=0;for(const [l,a] of arH){if(l===K||a<0.02*totH)continue;const f=(arT.get(l)||0)/a;if(f>hf){hf=f;H=l;}}if(hf<0.15)H=-1;
          /* raised shapes */
          let nE=0;{const rs=new Uint8Array(n),mp=J.masks.piping,mq=J.masks.patches;for(let t=0;t<n;t++)rs[t]=vis[t]&&((mp&&mp[t])||(mq&&mq[t]))?1:0;const [lab,ar]=RULES.comps(g,nb,A,o,rs);
            for(let k=0;k<ar.length;k++){if(ar[k]<3||ar[k]>60)continue;const fs=[],bord=new Map();let bl=0;for(let t=0;t<n;t++){if(lab[t]!==k)continue;fs.push(t);for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0||lab[u]===k)continue;const M=S.label[o+u];if(M>=0){bord.set(M,(bord.get(M)||0)+1);bl++;}}}
              let X=-1,bv=0;for(const [m,v] of bord)if(m!==K&&m!==H&&v>bv){bv=v;X=m;}if(X<0||bv<0.3*bl)continue;
              const q=statP(f=>{for(const t of fs)f(o+t);}),qX=readP(X);if(!q||!(q.a>=1)||!qX)continue;
              let best=X,bd=Math.hypot(0.5*(q.lab[0]-qX.lab[0]),q.lab[1]-qX.lab[1],q.lab[2]-qX.lab[2]);
              for(let Z=0;Z<S.regions.length;Z++){if(Z===X||arF[Z]<0.05*totF)continue;const qZ=readP(Z);if(!qZ||!gap(qZ,qX))continue;const d=Math.hypot(0.5*(q.lab[0]-qZ.lab[0]),q.lab[1]-qZ.lab[1],q.lab[2]-qZ.lab[2]);if(d<bd){bd=d;best=Z;}}
              for(const t of fs)if(S.label[o+t]!==best){S.label[o+t]=best;if(S.keep)S.keep[o+t]=0;nE++;}
              rt.push(['head','raised shape',+ar[k].toFixed(1),X,best,q.lab.map(x=>Math.round(x)).join('/')]);
              /* and a blot of skin or hair paint left around it on the cap goes back to the cap's paint */
              {const near=RULES.geo(g,nb,Uint8Array.from({length:n},(_,t)=>lab[t]===k?1:0),1.5),seen=new Uint8Array(n);
                for(const s0 of fs)for(let e=0;e<3;e++){const u0=nb[s0*3+e];if(u0<0||seen[u0]||lab[u0]===k)continue;const P=S.label[o+u0];if(P!==K&&P!==H)continue;const qq=[u0];seen[u0]=1;let a=0,far=false;
                  for(let h2=0;h2<qq.length;h2++){const t=qq[h2];a+=A[o+t];if(!(near[t]<=1.5))far=true;for(let e2=0;e2<3;e2++){const u=nb[t*3+e2];if(u>=0&&!seen[u]&&lab[u]!==k&&S.label[o+u]===P){seen[u]=1;qq.push(u);}}}
                  if(!far&&a<30)for(const t of qq){S.label[o+t]=X;nE++;}}}}}
          /* skin paint closed in by the cap's paint is not skin (a pale emblem the palette had no better paint for when it
             was colored): it takes the main paint nearest the model's own color there */
          if(K>=0){const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||!vis[s0]||S.label[o+s0]!==K)continue;const q=[s0];seen[s0]=1;let a=0,bl=0;const bord=new Map(),m=[0,0,0];
              for(let h2=0;h2<q.length;h2++){const t=q[h2],i=o+t;a+=A[i];const l=C.lab(S.raw[i*3],S.raw[i*3+1],S.raw[i*3+2]);for(let j=0;j<3;j++)m[j]+=l[j]*A[i];
                for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0)continue;const M=S.label[o+u];if(M===K){if(!seen[u]){seen[u]=1;q.push(u);}}else if(M>=0){bord.set(M,(bord.get(M)||0)+1);bl++;}}}
              if(a<1||a>60||!bl)continue;let X=-1,bv=0;for(const [mm,v] of bord)if(v>bv){bv=v;X=mm;}if(X===H||bv<0.9*bl)continue;
              let best=-1,bd=Infinity;for(let Z=0;Z<S.regions.length;Z++){if(Z===K||Z===H||arF[Z]<0.05*totF)continue;const z=C.lab(...S.regions[Z].rgb),d=Math.hypot(m[0]/a-z[0],m[1]/a-z[1],m[2]/a-z[2]);if(d<bd){bd=d;best=Z;}}
              if(best>=0){for(const t of q){S.label[o+t]=best;if(S.keep)S.keep[o+t]=0;nE++;}rt.push(['head','island of skin paint',+a.toFixed(1),X,best]);}}}
          /* a raised shape on the cap that the photos show in another of the figure's main paints (an emblem): where the cap's
             faces read as that paint and most of the patch stands proud of the surface, it is that paint. A glint reads
             white too, but lies on the smooth cap */
          {const h7=RULES.localHeight(g,A,o,0.7);for(const [X,aX] of arH){if(X===K||X===H||aX<0.1*totH)continue;const qX=readP(X);if(!qX)continue;
              const cand=[];for(let Z=0;Z<S.regions.length;Z++){if(Z===X||Z===K||Z===H||arF[Z]<0.05*totF)continue;const qZ=readP(Z);if(qZ&&gap(qZ,qX))cand.push([Z,qZ]);}if(!cand.length)continue;
              const to=new Int32Array(n).fill(-1);for(let t=0;t<n;t++){const i=o+t;if(!vis[t]||S.label[i]!==X||!ps[i]||(pw&&pw[i]<0.4))continue;const l=C.lab(pt[i*3],pt[i*3+1],pt[i*3+2]);
                let b=-1,bd=Math.hypot(0.5*(l[0]-qX.lab[0]),l[1]-qX.lab[1],l[2]-qX.lab[2]);for(const [Z,qZ] of cand){const d=Math.hypot(0.5*(l[0]-qZ.lab[0]),l[1]-qZ.lab[1],l[2]-qZ.lab[2]);if(d<bd){bd=d;b=Z;}}to[t]=b;}
              const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||to[s0]<0)continue;const Z=to[s0],q=[s0];seen[s0]=1;let a=0,up=0;
                for(let h2=0;h2<q.length;h2++){const t=q[h2];a+=A[o+t];if(h7[t]>(window._spcEmbH||0.03))up+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u>=0&&!seen[u]&&to[u]===Z){seen[u]=1;q.push(u);}}}
                if(a<2)continue;rt.push(['head','photo shows another paint on the cap',+a.toFixed(1),+(up/a).toFixed(2),X,Z]);
                if(a>80)continue;if(up>=(window._spcEmbUp||0.5)*a){for(const t of q){S.label[o+t]=Z;if(S.keep)S.keep[o+t]=0;nE++;}continue;}
                /* the photo sits a little off the sculpt: a raised shape of the cap within 2 mm of the patch, and of its size, is what the photo saw */
                const rs=new Uint8Array(n),mp=J.masks.piping,mq=J.masks.patches;for(let t=0;t<n;t++)rs[t]=vis[t]&&S.label[o+t]===X&&(((mp&&mp[t])||(mq&&mq[t]))||h7[t]>0.05)?1:0;
                const [lr,arr]=RULES.comps(g,nb,A,o,rs),dn=RULES.geo(g,nb,Uint8Array.from({length:n},(_,t)=>seen[t]&&to[t]===Z&&q.includes(t)?1:0),2);let bk=-1,bdist=Infinity;
                for(let t=0;t<n;t++){const k=lr[t];if(k<0||!(dn[t]<=2)||arr[k]<0.5*a||arr[k]>6*a)continue;if(dn[t]<bdist){bdist=dn[t];bk=k;}}
                rt.push(['head','raised shape near it',bk,bk>=0?+arr[bk].toFixed(1):0,+bdist.toFixed(2)]);
                if(bk>=0)for(let t=0;t<n;t++)if(lr[t]===bk){S.label[o+t]=Z;if(S.keep)S.keep[o+t]=0;nE++;}}}}
          /* hair by its texture */
          let nH=0;if(H>=0&&K>=0){const [lab,ar]=RULES.comps(g,nb,A,o,tex);const aH=new Float64Array(ar.length),aK=new Float64Array(ar.length);
            for(let t=0;t<n;t++){const k=lab[t];if(k<0||!vis[t])continue;const l=S.label[o+t];if(l===H)aH[k]+=A[o+t];else if(l===K)aK[k]+=A[o+t];}
            for(let t=0;t<n;t++){const k=lab[t];if(k<0||ar[k]<3)continue;/* (a broad textured stretch is a beard on little evidence; a small one — an eye socket under a brow — needs to be hair mostly) */
              if(S.label[o+t]===K&&aH[k]>=(ar[k]>=10?0.15:0.5)*(aH[k]+aK[k])){S.label[o+t]=H;if(S.keep)S.keep[o+t]=0;nH++;}}
            const vHK=new Uint8Array(n),m=new Uint8Array(n);for(let t=0;t<n;t++){const l=S.label[o+t];if(l===H||l===K){vHK[t]=1;if(l===H)m[t]=1;}}
            const sm=RULES.smooth(g,nb,m,vHK,0.2,0.15);
            {const seen=new Uint8Array(n);for(let s0=0;s0<n;s0++){if(seen[s0]||!vHK[s0]||!sm[s0])continue;const q=[s0];seen[s0]=1;let a=0;for(let h2=0;h2<q.length;h2++){const t=q[h2];a+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u>=0&&vHK[u]&&sm[u]&&!seen[u]){seen[u]=1;q.push(u);}}}if(a<1.5)for(const t of q)sm[t]=0;}}
            for(let t=0;t<n;t++){if(!vHK[t])continue;const b=sm[t]?H:K;if(S.label[o+t]!==b){S.label[o+t]=b;if(S.keep)S.keep[o+t]=0;nH++;}}}
          rt.push(['head','finished by its sculpt',J.name,H,K,+hf.toFixed(2),nE,nH]);}}
    }catch(e){console.warn('platePhotos',e);(dbg.platePhotosErr=String(e&&e.stack||e));}}
    if(!window._spcNoBodyRoles)for(const [name,minA] of [['caps and chest piece',10],['belt',5],['emblem field',2],['emblem',2]]){const r=roles.get(name);if(!r)continue;
      /* shoulder caps on the arms and the chest piece on the torso are judged apart: red pads beside a white chest plate
         are two answers, and read together the bigger one hid the smaller */
      const armF=r.faces.filter(([o])=>{const J=jobs.find(j=>j.o===o);return J&&/(^|[^a-z])arm([^a-z]|$)/i.test(J.name);}),restF=r.faces.filter(x=>!armF.includes(x));
      const groups=name==='caps and chest piece'&&armF.length&&restF.length&&!window._spcNoCapSplit?[restF,armF]:[r.faces];let prev0=null;
      for(const F_ of groups){
      const skip=new Set();if(name==='caps and chest piece')for(const en of ['emblem field','emblem']){const e=roles.get(en);if(e)for(const [o,mask] of e.faces)for(let t=0;t<mask.length;t++)if(mask[t])skip.add(o+t);}
      /* (a print's field is not a cap or a plate to be given one paint: its marks were just read from the photos) */
      const pz=S.printZone;const each=f=>{for(const [o,mask] of F_)for(let t=0;t<mask.length;t++)if(mask[t]&&!skip.has(o+t)&&!(pz&&pz[o+t]))f(o+t);};
      const st=stat(each);if(!st||st.a<minA){rt.push([name,'unseen']);continue;}
      const cnt=new Map();each(i=>{const l=S.label[i];if(l>=0&&!hid[i])cnt.set(l,(cnt.get(l)||0)+A[i]);});let cur=-1,cv=0,ct=0;for(const [k,v] of cnt){ct+=v;if(v>cv){cv=v;cur=k;}}
      if(cur<0)continue;inRole.fill(0);each(i=>{inRole[i]=1;});regStat.clear();
      /* only a region that reads plainly unlike what its pieces mostly wear is a part of its own: relief on a plain suit stays the suit */
      let plain=false,toSur=-1;{const os=new Set(F_.map(x=>x[0])),sc=new Map();for(const J of jobs)if(os.has(J.o))for(let t=0;t<J.n;t++){const i=J.o+t,l=S.label[i];if(l>=0&&!inRole[i]&&!hid[i])sc.set(l,(sc.get(l)||0)+A[i]);}
        let sur=-1,sv=0;for(const [k,v] of sc)if(v>sv){sv=v;sur=k;}const q=sur>=0?ofReg(sur):null;plain=!q||!gap(st,q);
        /* it reads like what its pieces mostly wear, yet wears a paint that reads plainly otherwise: it takes the pieces' paint */
        if(plain&&q&&sur!==cur){const qc=ofReg(cur);if(qc&&gap(st,qc)&&!far(st,q).far)toSur=sur;}}
      let T=-1,bd=Infinity,info=null;if(toSur>=0){T=toSur;plain=false;}else if(plain)T=cur;else for(let k=0;k<S.regions.length;k++){if(!(S.regions[k].area>0)&&!made.some(m=>m.L===k))continue;const q=ofReg(k);if(!q||q.a<5)continue;const f=far(st,q);if(!f.far&&f.d<bd){bd=f.d;T=k;info=[q.lab.map(Math.round),+f.z.toFixed(2),+f.d.toFixed(1)];}}
      let how='reads like a paint on the figure';
      if(T<0){const q=ofReg(cur);if(!q||q.a<0.25*st.a){T=cur;how='its own paint';}
        else{T=S.regions.length;S.regions.push({id:T,rgb:lab2rgb(st.lab),fil:-1,area:0,dE:0,patch:false,role:name});how='new paint';}}
      made.push({L:T,st});
      /* the photos can sit a little off the sculpt: a color seen on and right around the region (within 3 mm) that none of
         the paints bordering it explains is the region's own color, displaced by the fit */
      if(T===cur&&name!=='caps and chest piece'){try{const zone=[];
        for(const J of jobs){const pr=F_.find(x=>x[0]===J.o);if(!pr)continue;const g=pieceGeo(J.pi,null),dz=RULES.geo(g,S.nb[J.pi],pr[1],3.0);for(let t=0;t<J.n;t++){const i=J.o+t;if(dz[t]<=3.0&&!hid[i]&&(!sn||sn[i]))zone.push(i);}}
        const inZ=new Uint8Array(S.nFaces);let za=0;const zc=new Map();for(const i of zone){inZ[i]=1;za+=A[i];const l=S.label[i];if(l>=0)zc.set(l,(zc.get(l)||0)+A[i]);}
        const bord=[];for(const [k,v] of zc)if(v>=0.1*za){const q=stat(f=>{for(const J of jobs)for(let t=0;t<J.n;t++){const i=J.o+t;if(S.label[i]===k&&!inZ[i])f(i);}});if(q&&q.a>=5)bord.push(q);}
        if(bord.length){const zf=(i,q)=>{const l=C.lab(ev[i*3],ev[i*3+1],ev[i*3+2]);return Math.hypot((l[0]-q.lab[0])/(2*Math.max(5,q.sd[0])),(l[1]-q.lab[1])/Math.max(2.5,q.sd[1]),(l[2]-q.lab[2])/Math.max(2.5,q.sd[2]));};
          const odd=zone.filter(i=>bord.every(q=>zf(i,q)>2.5)),os=stat(f=>{for(const i of odd)f(i);});
          if(os&&os.a>=Math.max(5,0.4*st.a)&&bord.every(q=>{const f=far(os,q),c1=Math.hypot(os.lab[1],os.lab[2]),c2=Math.hypot(q.lab[1],q.lab[2]);let dh=Math.abs(Math.atan2(os.lab[2],os.lab[1])-Math.atan2(q.lab[2],q.lab[1]))*180/Math.PI;if(dh>180)dh=360-dh;
            /* a clear gap: another hue, or far apart outright — a redder red beside a red is the same paint */
            return f.far&&(f.d>=18||(c1>=10&&c2>=10&&dh>=25));})){
            let T2=-1,b2=Infinity;inRole.fill(0);for(const i of zone)inRole[i]=1;regStat.clear();
            for(let k=0;k<S.regions.length;k++){if(!(S.regions[k].area>0)&&!made.some(m=>m.L===k))continue;const q=ofReg(k);if(!q||q.a<5)continue;const f=far(os,q);if(!f.far&&f.d<b2){b2=f.d;T2=k;}}
            if(T2<0){T2=S.regions.length;S.regions.push({id:T2,rgb:lab2rgb(os.lab),fil:-1,area:0,dE:0,patch:false,role:name});}
            T=T2;how='its color seen beside it';made[made.length-1]={L:T,st:os};info=[os.lab.map(Math.round),+os.a.toFixed(1)];}}}catch(e){console.warn('roleZone',e);}}
      if(T===cur&&(plain||cv>=0.97*ct)){rt.push([name,plain?'reads like its surroundings':'as painted',st.lab.map(Math.round),info]);continue;}
      prev0=(prev0||[]).concat(F_.map(([o,mask])=>{const lab=[];for(let t=0;t<mask.length;t++)if(mask[t])lab.push(S.label[o+t]);return [o,mask,Int32Array.from(lab)];}));r.prev=prev0;
      let n2=0;
      if(toSur>=0){ /* the part's outline here is a guess from its shape: the paint goes on whole sculpted parts that lie mostly in it and read like it */
        for(const [o,mask] of F_){const J=jobs.find(j=>j.o===o);if(!J)continue;const pi=J.pi,p=S.parts[pi],n=mask.length;S.areaC=S.areaC||{};
          if(!S.areaC[pi]){const fn=C.faceNormals(p.m,p.M),v=C.xf(p.M,p.m.v);S.areaC[pi]=sculptAreas(pi,surfaceShape(p,S.nb[pi],fn,v));}
          const ar=S.areaC[pi],tot=new Map(),cov=new Map(),mem=new Map();for(let t=0;t<n;t++){const a=ar[t];if(a<0)continue;tot.set(a,(tot.get(a)||0)+A[o+t]);if(mask[t]&&!skip.has(o+t))cov.set(a,(cov.get(a)||0)+A[o+t]);let m=mem.get(a);if(!m){m=[];mem.set(a,m);}m.push(o+t);}
          for(const [a,c] of cov){const ta=tot.get(a);if(c<0.3*ta)continue;const m=mem.get(a),q=stat(f=>{for(const i of m)f(i);});
            if(q&&q.a>=2?far(q,st).far:c<0.6*ta)continue;
            for(const i of m)if(S.label[i]!==T&&!hid[i]&&!skip.has(i)&&!(S.keepHard&&S.keepHard[i])){S.label[i]=T;n2++;}}}
        how='reads like its pieces';}
      else each(i=>{if(S.label[i]!==T&&!(S.keepHard&&S.keepHard[i])){S.label[i]=T;n2++;}});r.region=T;r.suggest=T;
      rt.push([name,how,st.lab.map(Math.round),info,+st.a.toFixed(1),n2,T]);rep.push(`${name}: one paint (${how}), ${n2} faces repainted`);}
      if(groups.length>1&&r.prev){/* undo data covers every part of the role */}}
    /* a glove or a boot does not wear the sleeve's color: below its cuff, patches of the suit's paint (a hand photographed
       against the thigh reads the thigh) take the paint most of that glove or boot wears. Trim in any other paint stays. */
    if(!window._spcNoGloveSuit&&suit>=0){const r=roles.get('boots and gloves');if(r)for(const [o,mask] of r.faces){const cnt=new Map();let tot=0;
        for(let t=0;t<mask.length;t++){if(!mask[t]||hid[o+t])continue;const l=S.label[o+t];if(l<0)continue;cnt.set(l,(cnt.get(l)||0)+A[o+t]);tot+=A[o+t];}
        let maj=-1,mv=0;for(const [k,v] of cnt)if(v>mv){mv=v;maj=k;}const sv=cnt.get(suit)||0;
        if(maj<0||maj===suit||mv<0.6*tot||sv<=0||sv>=0.3*tot)continue;
        /* only on sculpted parts that belong to the glove (at least half of the part lies below the cuff): the sleeve's own
           surface reaching a little under the cuff line keeps the line the earlier steps drew */
        const J=jobs.find(j=>j.o===o);if(!J)continue;const n=mask.length,pi=J.pi,p=S.parts[pi];S.areaC=S.areaC||{};
        if(!S.areaC[pi]){const fn=C.faceNormals(p.m,p.M),v=C.xf(p.M,p.m.v);S.areaC[pi]=sculptAreas(pi,surfaceShape(p,S.nb[pi],fn,v));}
        const ar=S.areaC[pi],at=new Map(),am=new Map();for(let t=0;t<n;t++){const a=ar[t];at.set(a,(at.get(a)||0)+A[o+t]);if(mask[t])am.set(a,(am.get(a)||0)+A[o+t]);}
        let n2=0;for(let t=0;t<n;t++)if(mask[t]&&S.label[o+t]===suit&&(am.get(ar[t])||0)>=0.5*at.get(ar[t])&&!(S.keepHard&&S.keepHard[o+t])){S.label[o+t]=maj;n2++;}
        rt.push(['boots and gloves',J.name,'suit paint below the cuff',+sv.toFixed(1),n2]);}}
    /* a patch on the helmet that differs from the helmet's paint in lightness alone is shine or shadow, not a second paint */
    {const r=roles.get('helmet');if(r){const each=f=>{for(const [o,mask] of r.faces)for(let t=0;t<mask.length;t++)if(mask[t])f(o+t);};
      const cnt=new Map();each(i=>{const l=S.label[i];if(l>=0&&!hid[i])cnt.set(l,(cnt.get(l)||0)+A[i]);});let cur=-1,cv=0;for(const [k,v] of cnt)if(v>cv){cv=v;cur=k;}
      if(cur>=0){const main=stat(f=>each(i=>{if(S.label[i]===cur)f(i);}));
        if(main)for(const [k,v] of cnt){const rg=S.regions[k];if(k===cur||v<0.5||!rg||rg.hair||rg.eye||rg.skin||rg.role||rg.piping)continue;
          const q=stat(f=>each(i=>{if(S.label[i]===k)f(i);}));if(!q)continue;const s2=c=>Math.max(2.5,Math.hypot(q.sd[c],main.sd[c])/Math.SQRT2);
          const z=Math.hypot((q.lab[1]-main.lab[1])/s2(1),(q.lab[2]-main.lab[2])/s2(2)),dab=Math.hypot(q.lab[1]-main.lab[1],q.lab[2]-main.lab[2]);
          if(z<2&&dab<8){let n2=0;const em=new Set();{const e=roles.get('eyes'),fc=roles.get('face');for(const rr of [e,fc])if(rr)for(const [o,mask] of rr.faces)for(let t=0;t<mask.length;t++)if(mask[t])em.add(o+t);}
            /* and its slivers along the helmet's edge on the same head; the eyes keep theirs */
            const os=new Set(r.faces.map(x=>x[0]));for(const J of jobs)if(os.has(J.o))for(let t=0;t<J.n;t++){const i=J.o+t;if(S.label[i]===k&&!em.has(i)&&!(S.keepHard&&S.keepHard[i])){S.label[i]=cur;n2++;}}rt.push(['helmet','shine',q.lab.map(Math.round),main.lab.map(Math.round),+z.toFixed(2),n2]);}}
        /* a patch of another paint on the helmet that the photos show in the helmet's own color (a colored model can carry
           a marking the figure does not have: a second visor on the back of the head) takes the helmet's paint. It must read
           like the helmet and plainly unlike the paint it wears elsewhere on the figure. */
        /* (read from the photos themselves, also when a colored model supplies the paint) */
        if(main&&!window._spcNoHelmetPatch&&S.photoTrue&&S.photoSeen){const statP=statOf(S.photoTrue,S.photoSeen),mainP=statP(f=>each(i=>{if(S.label[i]===cur)f(i);}));if(mainP){const os=new Set(r.faces.map(x=>x[0])),em=new Set();{const e=roles.get('eyes'),fc=roles.get('face');for(const rr of [e,fc])if(rr)for(const [o,mask] of rr.faces)for(let t=0;t<mask.length;t++)if(mask[t])em.add(o+t);}
          const own=new Map(),ownOf=k=>{if(!own.has(k))own.set(k,statP(f=>{for(const J of jobs)if(!os.has(J.o))for(let t=0;t<J.n;t++)if(S.label[J.o+t]===k)f(J.o+t);}));return own.get(k);};
          for(const J of jobs){if(!os.has(J.o))continue;const pi=J.pi,p=S.parts[pi],n=J.n,o=J.o,nb=S.nb[pi];S.areaC=S.areaC||{};
            if(!S.areaC[pi]){const fn=C.faceNormals(p.m,p.M),v=C.xf(p.M,p.m.v);S.areaC[pi]=sculptAreas(pi,surfaceShape(p,S.nb[pi],fn,v));}
            const ar=S.areaC[pi],seenU=new Uint8Array(n);let n2=0,nu=0;
            for(let t0=0;t0<n;t0++){const k=S.label[o+t0];if(seenU[t0]||k<0||k===cur||hid[o+t0]||em.has(o+t0))continue;const rg=S.regions[k];if(!rg||rg.hair||rg.eye||rg.skin||rg.role||rg.piping){seenU[t0]=1;continue;}
              const U=[t0];seenU[t0]=1;let ua=0;for(let h=0;h<U.length;h++){const t=U[h];ua+=A[o+t];for(let e=0;e<3;e++){const u=nb[t*3+e];if(u<0||seenU[u]||S.label[o+u]!==k||ar[u]!==ar[t0]||hid[o+u]||em.has(o+u))continue;seenU[u]=1;U.push(u);}}
              if(ua<4)continue;const q=statP(f=>{for(const t of U)f(o+t);});const ow=ownOf(k);(dbg.helmetUnits=dbg.helmetUnits||[]).push([k,+ua.toFixed(1),q&&+q.a.toFixed(1),q&&q.lab.map(Math.round),ow&&ow.lab.map(Math.round),ow&&+ow.a.toFixed(1),q&&ow&&gap(q,ow),mainP.lab.map(Math.round)]);if(!q||q.a<Math.max(2,0.3*ua))continue;if(!ow||ow.a<5)continue;
              /* like the helmet: far nearer the helmet's color than its own paint's (a helmet's shaded back reads a little off its lit front) */
              const dl=(x,y)=>Math.hypot(x.lab[0]-y.lab[0],x.lab[1]-y.lab[1],x.lab[2]-y.lab[2]);if(!gap(q,ow)||dl(q,mainP)>0.4*dl(q,ow))continue;
              for(const t of U)if(!(S.keepHard&&S.keepHard[o+t])){S.label[o+t]=cur;n2++;}nu++;}
            if(nu)rt.push(['helmet','patch the photos show in the helmet color',J.name,nu,n2]);}}}}}}
    dbg.allRoles=[...roles.values()];
    /* ---- accents (from the owner's edits to a finished figure) ---- */
    {const labR=k=>C.lab(...S.regions[k].rgb),chr=l=>Math.hypot(l[1],l[2]);
      const share=(faces)=>{const m=new Map();let tot=0;for(const [o,mask] of faces)for(let t=0;t<mask.length;t++){if(!mask[t]||hid[o+t])continue;const l=S.label[o+t];if(l<0)continue;m.set(l,(m.get(l)||0)+A[o+t]);tot+=A[o+t];}
        let k=-1,v=0;for(const [x,y] of m)if(y>v){v=y;k=x;}return {maj:k,share:tot?v/tot:0,tot,m};};
      /* (tried and withdrawn: giving a suit-colored cuff ring the glove's paint. Scored against two hand-painted figures it was
         wrong on both — the owner's own cuff edits were a 0.3 mm shift of the line, not a recolored ring) */
      /* a belt whose own color is a pale tint with no filament near it (a model's washed-out pink for a purple belt) matches the
         gloves, as accents on these figures do; failing gloves of their own color, the boots */
      if(!window._spcNoBeltAccent&&suit>=0){const rb=roles.get('belt'),rg=roles.get('boots and gloves');
        if(rb&&rg){const isArm=o=>{const J=jobs.find(j=>j.o===o);return !!J&&/(^|[^a-z])arm([^a-z]|$)/i.test(J.name);};
          let G=share(rg.faces.filter(x=>isArm(x[0])));if(G.maj<0||G.maj===suit||G.share<0.6)G=share(rg.faces.filter(x=>!isArm(x[0])));
          const B=share(rb.faces);
          if(B.maj>=0&&G.maj>=0&&B.maj!==G.maj&&B.maj!==suit&&G.maj!==suit&&G.share>=0.6){const lb=labR(B.maj),lg=labR(G.maj);
            let figA=0;for(let i=0;i<S.nFaces;i++)if(S.label[i]===B.maj&&!hid[i])figA+=A[i];
            let near=Infinity;for(const f of C.PAL){if(!f||!f.hex||f.owned===false)continue;const d=C.dE(lb,C.labHex(f.hex));if(d<near)near=d;}
            rt.push(['belt','accent test',lb.map(Math.round),lg.map(Math.round),+near.toFixed(1),+((B.m.get(B.maj)||0)/Math.max(1e-9,figA)).toFixed(2)]);
            if(lb[0]>=60&&chr(lb)<=25&&chr(lg)>15&&(B.m.get(B.maj)||0)>=0.7*figA&&near>12){let n2=0;for(let i=0;i<S.nFaces;i++)if(S.label[i]===B.maj){S.label[i]=G.maj;n2++;}
              for(const [o,mask] of rb.faces)for(let t=0;t<mask.length;t++)if(mask[t]&&S.label[o+t]===suit&&!(S.keepHard&&S.keepHard[o+t])){S.label[o+t]=G.maj;n2++;}
              rt.push(['belt','takes the gloves\' paint',n2]);}}}}
      /* eyes under a mask: a mask across a face (a patch of a real color that is neither skin nor hair) covers two eyes: a pair
         of small pale patches the model shows inside it, alike in size and a few millimetres apart. They are white */
      if(!window._spcNoMaskEyes)for(const J of jobs){if(!/head/i.test(J.name))continue;const o=J.o,n=J.n,nb=S.nb[J.pi];const ar=new Map();
        for(let t=0;t<n;t++){if(hid[o+t])continue;const l=S.label[o+t];if(l>=0)ar.set(l,(ar.get(l)||0)+A[o+t]);}let g=null,h7=null;
        for(const [X,aX] of ar){const R=S.regions[X];if(!R||R.skin||R.hair||R.crown||R.eye||X===S.skinReg||aX<10||aX>200||chr(labR(X))<=15)continue;
          /* (measured on a hand-painted head: masked eyes are not sculpted as bumps, so the sculpt cannot place them. The model's own
             colors can: two small pale patches inside the mask. Where the model paints the mask plain, there is nothing to go by
             and the eyes are left to the owner) */
          if(!S.raw||!S.colored)continue;g=g||pieceGeo(J.pi,null);
          const bump=new Uint8Array(n);for(let t=0;t<n;t++){const i=o+t;if(hid[i]||S.label[i]!==X)continue;const l=C.lab(S.raw[i*3],S.raw[i*3+1],S.raw[i*3+2]);bump[t]=l[0]>75&&Math.hypot(l[1],l[2])<15?1:0;}
          const [lab,arr]=RULES.comps(g,nb,A,o,bump),cs=[];for(let k=0;k<arr.length;k++){if(arr[k]<0.8||arr[k]>9)continue;const c=[0,0,0];let w=0;for(let t=0;t<n;t++)if(lab[t]===k){for(let j=0;j<3;j++)c[j]+=g.c[t*3+j]*A[o+t];w+=A[o+t];}cs.push({k,a:arr[k],c:c.map(x=>x/w)});}
          let best=null;for(let i=0;i<cs.length;i++)for(let j=i+1;j<cs.length;j++){const d=Math.hypot(cs[i].c[0]-cs[j].c[0],cs[i].c[1]-cs[j].c[1],cs[i].c[2]-cs[j].c[2]),ra=Math.max(cs[i].a,cs[j].a)/Math.min(cs[i].a,cs[j].a);
            if(d<2.5||d>10||ra>2.2)continue;const sc=cs[i].a+cs[j].a;if(!best||sc>best.sc)best={sc,i,j,d};}
          rt.push(['eyes','pale patches in the mask',J.name,cs.map(x=>+x.a.toFixed(1)).join(' '),best?+best.d.toFixed(1):null]);if(!best)continue;
          let W=-1;for(let k=0;k<S.regions.length;k++){const r=S.regions[k];if(!r||!r.rgb||!(r.area>0))continue;const l=labR(k);if(l[0]>85&&chr(l)<10){W=k;break;}}
          if(W<0){W=S.regions.length;S.regions.push({id:W,rgb:[0.98,0.98,0.96],fil:-1,area:0,dE:0,patch:false,role:'eyes',eye:true});}
          let n2=0;for(let t=0;t<n;t++)if(lab[t]===cs[best.i].k||lab[t]===cs[best.j].k){S.label[o+t]=W;if(S.keep)S.keep[o+t]=0;n2++;}
          rt.push(['eyes','white under the mask',J.name,+best.sc.toFixed(1),n2]);}}}
    dbg.roleTrue=rt;}catch(e){console.warn('roleTrue',e);dbg.roleTrue=String(e&&e.message||e);}}
  for(const r of roles.values())for(const [o,mask] of r.faces)for(let t=0;t<mask.length;t++)if(mask[t])r.area+=A[o+t];
  /* the panel lists what this figure has: the lines and patches read off every piece, and a figure-type role (bands,
     caps, trunks, belt, helmet, face, eyes, hair, emblem) only when the photos read a distinct paint for it — a figure
     with no feathers or medallion never shows those rows */
  S.roles=[...roles.values()].filter(r=>r.area>0&&(/^(piping|grooves|raised patches) · /.test(r.role)||r.suggest>=0));
  return rep;
}
/* ---- the roles panel ---- */
function renderRoles(){const box=q("spcRoles");if(!box)return;if(!S.roles||!S.roles.length||!S.label){box.innerHTML="";return;}
  const tot=S.roles.reduce((s,r)=>s+r.area,0)||1;
  box.innerHTML=`<div class="spc-reg" style="display:block"><b>Roles</b> <small>the sculpted regions found on the pieces — pick a filament for a role to paint every piece of it (nothing is painted until you do)</small></div>`+S.roles.map((r,i)=>{const reg=r.region>=0?S.regions[r.region]:null,fil=reg?reg.fil:-1;
    const opts=filOptions(fil);
    const sg=r.suggest>=0&&S.regions[r.suggest]?` · photos suggest ${C.rgb2hex(S.regions[r.suggest].rgb)}`:"";
    return `<div class="spc-reg" data-role="${i}"><i style="background:${fil>=0?C.PAL[fil].hex:'#888'}" title="filament"></i><select data-role="${i}"><option value="-1"${fil<0?" selected":""}>— as painted</option>${opts}</select><small>${esc(r.role)} · ${(100*r.area/tot).toFixed(1)}%${sg}</small></div>`;}).join("");
  box.querySelectorAll("select").forEach(s=>s.addEventListener("change",()=>{const r=S.roles[+s.dataset.role],j=+s.value;
    if(j<0){/* back to how it was painted before the role was set */
      if(r.prev){for(const [o,mask,lab] of r.prev){let k=0;for(let t=0;t<mask.length;t++)if(mask[t])S.label[o+t]=lab[k++];}r.prev=null;r.region=-1;sumAreas();paint();renderRegions();renderRoles();}return;}
    if(!r.prev)r.prev=r.faces.map(([o,mask])=>{const lab=[];for(let t=0;t<mask.length;t++)if(mask[t])lab.push(S.label[o+t]);return [o,mask,Int32Array.from(lab)];});
    let L=S.regions.findIndex(x=>x.fil===j&&!x.piping);if(L<0){L=S.regions.length;S.regions.push({id:L,rgb:C.hex2rgb(C.PAL[j].hex),fil:j,area:0,manual:true});}
    for(const [o,mask] of r.faces)for(let t=0;t<mask.length;t++)if(mask[t])S.label[o+t]=L;r.region=L;sumAreas();paint();renderRegions();renderRoles();}));}
window._spcRules=sculptRules;window._spcRenderRoles=renderRoles;
