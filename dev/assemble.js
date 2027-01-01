/* Pieces laid out on the plate, put together as the figure — with no one-piece sculpt to place them on.

   What makes it possible: a part-out keeps every piece in the figure's own orientation (up is up, front is front); the
   slicer only centers each piece and stores how it was turned for printing beside it. So the pieces need no turning,
   only sliding, and the connectors say where to: a peg goes in the bore of its own size, a knee tongue's pin hole sits
   on the fork's. A piece the plate shows mirrored (one mesh used for both legs) is mirrored left-to-right here too.

   spcAssemble(pieces) -> {ok, T[], role[], variantOf[], placed[], notes[]}
     pieces: [{name, v:Float32Array (local), f:Uint32Array, M:4x4 column-major local->plate}]
     T[i]: 4x4 local->figure for a placed piece (front faces -y, feet at z=0), else null */
function spcAssemble(pieces){
  const notes=[],N=pieces.length;
  const det3=M=>M[0]*(M[5]*M[10]-M[9]*M[6])-M[4]*(M[1]*M[10]-M[9]*M[2])+M[8]*(M[1]*M[6]-M[5]*M[2]);
  /* underscores are word characters, so \barm never matched _arm_ and \bleg never matched _leg_: every arm and every
     rigid leg on a part-out named the standard way fell through to 'extra' and was never treated as a limb. */
  const roleOf=n0=>{const n=String(n0).replace(/[_\-]+/g,' ');return /pin\b|coupon|\bpeg\b/i.test(n)?'pin':/head/i.test(n)&&!/hand/i.test(n)?'head':/torso|chest|body/i.test(n)&&!/fitted to|for torso/i.test(n)?'torso':/\barm|forearm/i.test(n)&&!/for arm/i.test(n)?'arm':/upper leg|thigh/i.test(n)?'thigh':/lower leg|calf|shin/i.test(n)?'calf':/\bleg/i.test(n)?'leg':'extra';};
  /* hoisted: the reverse-join pass above needs it too, and it was block-scoped to one fallback */
  const sideOf=n=>{const t=String(n).replace(/[_\-]+/g," ");return /\b(left|l)\b/i.test(t)?-1:/\b(right|r)\b/i.test(t)?1:0;};
  /* each piece in the figure's frame, not yet slid into place */
  const P=pieces.map((p,i)=>{const d=det3(p.M),s=Math.cbrt(Math.abs(d))||1,mx=d<0?-1:1,n=p.v.length/3,v=new Float32Array(p.v.length);
    for(let k=0;k<n;k++){v[k*3]=mx*s*p.v[k*3];v[k*3+1]=s*p.v[k*3+1];v[k*3+2]=s*p.v[k*3+2];}
    const f=p.f,nf=f.length/3,c=new Float32Array(nf*3),nr=new Float32Array(nf*3),ar=new Float32Array(nf);
    for(let t=0;t<nf;t++){const a=f[t*3]*3,b=f[t*3+1]*3,cc=f[t*3+2]*3;const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[cc]-v[a],wy=v[cc+1]-v[a+1],wz=v[cc+2]-v[a+2];
      let nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;const l=Math.hypot(nx,ny,nz)||1e-12;nx*=mx/l;ny*=mx/l;nz*=mx/l; /* a mirrored piece is wound the other way */
      nr[t*3]=nx;nr[t*3+1]=ny;nr[t*3+2]=nz;ar[t]=l/2;c[t*3]=(v[a]+v[b]+v[cc])/3;c[t*3+1]=(v[a+1]+v[b+1]+v[cc+1])/3;c[t*3+2]=(v[a+2]+v[b+2]+v[cc+2])/3;}
    const bb=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let k=0;k<n;k++)for(let j=0;j<3;j++){const x=v[k*3+j];if(x<bb[j])bb[j]=x;if(x>bb[3+j])bb[3+j]=x;}
    return {i,name:p.name,role:roleOf(p.name),v,f,c,nr,ar,nf,bb,mx,s,t:null};});

  /* cylinders along a direction: pegs (surface faces away from the axis) and bores (faces toward it).
     Every face says where the axis would be for each radius; where many faces round a full turn agree, there is one. */
  function cylinders(p,ax,rMin,rMax,zone,coarse){
    const rs=0.05,cs=0.1,nr=Math.round((rMax-rMin)/rs)+1;
    /* a basis across the axis */
    let ux=1,uy=0,uz=0;if(Math.abs(ax[0])>0.9){ux=0;uy=1;}
    {const d=ux*ax[0]+uy*ax[1]+uz*ax[2];ux-=d*ax[0];uy-=d*ax[1];uz-=d*ax[2];const l=Math.hypot(ux,uy,uz);ux/=l;uy/=l;uz/=l;}
    const wx=ax[1]*uz-ax[2]*uy,wy=ax[2]*ux-ax[0]*uz,wz=ax[0]*uy-ax[1]*ux;
    let u0=Infinity,u1=-Infinity,w0=Infinity,w1=-Infinity;const nv=p.v.length/3;
    for(let k=0;k<nv;k++){const x=p.v[k*3],y=p.v[k*3+1],z=p.v[k*3+2],u=x*ux+y*uy+z*uz,w=x*wx+y*wy+z*wz;if(u<u0)u0=u;if(u>u1)u1=u;if(w<w0)w0=w;if(w>w1)w1=w;}
    const nu=Math.ceil((u1-u0)/cs)+3,nw=Math.ceil((w1-w0)/cs)+3;if(nu*nw*nr*2>6e7)return [];
    const acc=[new Float32Array(nu*nw*nr),new Float32Array(nu*nw*nr)],sec=[new Uint16Array(nu*nw*nr),new Uint16Array(nu*nw*nr)];
    const step=Math.max(1,Math.floor(p.nf/150000));
    for(let t=0;t<p.nf;t+=step){const nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2],da=nx*ax[0]+ny*ax[1]+nz*ax[2];if(Math.abs(da)>0.25)continue;
      const x=p.c[t*3],y=p.c[t*3+1],z=p.c[t*3+2];if(zone&&!zone(x,y,z))continue;
      let n1=nx*ux+ny*uy+nz*uz,n2=nx*wx+ny*wy+nz*wz;const l=Math.hypot(n1,n2);n1/=l;n2/=l;const u=x*ux+y*uy+z*uz-u0,w=x*wx+y*wy+z*wz-w0,a=p.ar[t]*step;
      const sb=1<<(((Math.atan2(n2,n1)+Math.PI)/(2*Math.PI)*16)&15);
      for(let ri=0;ri<nr;ri++){const r=rMin+ri*rs;
        for(let k=0;k<2;k++){const sg=k?1:-1,iu=Math.round((u+sg*r*n1)/cs)+1,iw=Math.round((w+sg*r*n2)/cs)+1;if(iu<0||iu>=nu||iw<0||iw>=nw)continue;const o=(iw*nu+iu)*nr+ri;acc[k][o]+=a;sec[k][o]|=sb;}}}
    const bits=x=>{let n=0;while(x){n+=x&1;x>>=1;}return n;};
    const out=[],W2=coarse?3:1; /* a peg drawn with a dozen flat sides: its faces agree on the axis only to a few tenths */
    for(let k=0;k<2;k++){const A=acc[k],Sx=sec[k],cand=[];
      for(let iw=1;iw<nw-1;iw++)for(let iu=1;iu<nu-1;iu++)for(let ri=1;ri<nr-1;ri++){const o=(iw*nu+iu)*nr+ri;if(A[o]<(coarse?0.15:0.6))continue;
        let s=0,m=0;for(let dw=-W2;dw<=W2;dw++){const iw2=iw+dw;if(iw2<0||iw2>=nw)continue;for(let du=-W2;du<=W2;du++){const iu2=iu+du;if(iu2<0||iu2>=nu)continue;for(let dr=-1;dr<=1;dr++){const q=(iw2*nu+iu2)*nr+ri+dr;s+=A[q];m|=Sx[q];}}}
        const r=rMin+ri*rs;if(bits(m)<12||s<2*Math.PI*r*1.5)continue;cand.push([s,iu,iw,ri,A[o]]);}
      cand.sort((a,b)=>b[0]-a[0]||b[4]-a[4]);const kept=[];
      for(const q of cand){if(kept.some(z=>Math.hypot((z[1]-q[1])*cs,(z[2]-q[2])*cs)<1.2&&Math.abs(z[3]-q[3])*rs<0.5))continue;kept.push(q);if(kept.length>=8)break;}
      for(const q of kept){let cu=(q[1]-1)*cs+u0,cw=(q[2]-1)*cs+w0,r=rMin+q[3]*rs;
        /* the faces that made it: the axis and radius again from them, and how far along the axis they run */
        let ts=[];for(let it=0;it<2;it++){let su=0,sw=0,sr=0,sa=0;ts=[];
          for(let t=0;t<p.nf;t+=step){const nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2];if(Math.abs(nx*ax[0]+ny*ax[1]+nz*ax[2])>0.25)continue;
            const x=p.c[t*3],y=p.c[t*3+1],z=p.c[t*3+2];if(zone&&!zone(x,y,z))continue;const du=x*ux+y*uy+z*uz-cu,dw=x*wx+y*wy+z*wz-cw,d=Math.hypot(du,dw);if(Math.abs(d-r)>(coarse?0.45:0.2))continue;
            let n1=nx*ux+ny*uy+nz*uz,n2=nx*wx+ny*wy+nz*wz;const l=Math.hypot(n1,n2);n1/=l;n2/=l;const sg=k?-1:1;if((n1*du+n2*dw)/d*sg<(coarse?0.8:0.9))continue;
            const a=p.ar[t];su+=a*(du-sg*r*n1);sw+=a*(dw-sg*r*n2);sr+=a*d;sa+=a;ts.push([x*ax[0]+y*ax[1]+z*ax[2],a]);}
          if(!sa)break;cu+=su/sa;cw+=sw/sa;r=sr/sa;}
        if(ts.length<(coarse?6:12))continue;ts.sort((a,b)=>a[0]-b[0]);const tot=ts.reduce((s,x)=>s+x[1],0);let c=0,t0=ts[0][0],t1=ts[ts.length-1][0],g0=false;
        for(const [t,a] of ts){c+=a;if(!g0&&c>=0.03*tot){t0=t;g0=true;}if(c>=0.97*tot){t1=t;break;}}
        if(t1-t0<1.5)continue;
        const cx=cu*ux+cw*wx,cy=cu*uy+cw*wy,cz=cu*uz+cw*wz; /* the axis point with no part along the axis */
        out.push({peg:k===0,ax:ax.slice(),c:[cx,cy,cz],r,t0,t1,area:tot*step,mid:[cx+ax[0]*(t0+t1)/2,cy+ax[1]*(t0+t1)/2,cz+ax[2]*(t0+t1)/2]});}}
    return out;}
  /* how much of the piece lies round the axis beyond one end of a cylinder: a peg's root has the piece behind it, its tip has nothing */
  const beyond=(p,cy,end,sgn)=>{let n=0;const nv=p.v.length/3,a=cy.ax,R2=(cy.r+1.5)**2;for(let k=0;k<nv;k+=3){const x=p.v[k*3]-cy.c[0],y=p.v[k*3+1]-cy.c[1],z=p.v[k*3+2]-cy.c[2],t=x*a[0]+y*a[1]+z*a[2],dt=(t-end)*sgn;if(dt<0.6||dt>6)continue;const d2=x*x+y*y+z*z-t*t;if(d2<R2)n++;}return n;};
  /* a bore's closed end: faces across the axis inside its radius just past the end */
  const capped=(p,cy,end,sgn)=>{let a=0;const ax=cy.ax;for(let t=0;t<p.nf;t++){const da=p.nr[t*3]*ax[0]+p.nr[t*3+1]*ax[1]+p.nr[t*3+2]*ax[2];if(Math.abs(da)<0.8)continue;const x=p.c[t*3]-cy.c[0],y=p.c[t*3+1]-cy.c[1],z=p.c[t*3+2]-cy.c[2],tt=x*ax[0]+y*ax[1]+z*ax[2],dt=(tt-end)*sgn;if(dt<-0.3||dt>1.2)continue;if(x*x+y*y+z*z-tt*tt<(cy.r*0.8)**2)a+=p.ar[t];}return a>0.4*Math.PI*cy.r*cy.r;};
  /* which way a peg points: away from the bulk of its piece (a flat cut face has too few points to count behind the root) */
  const pegDir=(p,cy)=>{if(!p.cen){let x=0,y=0,z=0,w=0;for(let t=0;t<p.nf;t++){const a=p.ar[t];x+=a*p.c[t*3];y+=a*p.c[t*3+1];z+=a*p.c[t*3+2];w+=a;}p.cen=[x/w,y/w,z/w];}
    const a=cy.ax,d=(cy.mid[0]-p.cen[0])*a[0]+(cy.mid[1]-p.cen[1])*a[1]+(cy.mid[2]-p.cen[2])*a[2];return d>=0?1:-1;};

  if(typeof window!=="undefined"&&window._spcAsmAll){for(const p of P){const w=[];
    for(const[nm,a]of[["X",[1,0,0]],["Y",[0,1,0]],["Z",[0,0,1]]])for(const c of cylinders(p,a,0.6,6.0))w.push(`${nm} ${c.peg?"peg":"bore"} r${c.r.toFixed(2)} len${(c.t1-c.t0).toFixed(1)}`);
    notes.push("ALL "+p.name+" ["+p.role+"] "+(w.length?w.join(", "):"nothing"));}}
  /* Which way to look for a connector. The header above assumes every piece sits in the figure's own
     orientation, so one search along x found every hip and shoulder. It does not hold: a part-out exports
     each piece turned for printing, and the proof is in this very file -- the left glove's 4.0 wrist peg
     reads along z, which is exactly how that glove prints ("peg up, fist down"), while both shoulders and
     both hips read as nothing at all. A peg always stands square to the flat face it grows out of, so the
     normals of a piece's big flat faces are where to look, whatever way the piece was turned. */
  /* Which way to look for a connector. The header above assumes every piece sits in the figure's own
     orientation, so one search along x found every hip and shoulder. It does not hold: a part-out exports
     each piece turned for printing, and the proof is in this very file -- the left glove's 4.0 wrist peg
     reads along z, which is exactly how that glove prints ("peg up, fist down"), while both shoulders and
     both hips read as nothing at all. A peg always stands square to the flat face it grows out of, so the
     normals of a piece's big flat faces are where to look, whatever way the piece was turned. */
  function axisCands(p){
    const M=new Map();
    for(let t=0;t<p.nf;t++){let nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2];
      if(nz<-1e-9||(Math.abs(nz)<=1e-9&&(ny<-1e-9||(Math.abs(ny)<=1e-9&&nx<0)))){nx=-nx;ny=-ny;nz=-nz;} /* one hemisphere: an axis has no sign */
      const k=((nx*16|0)*1024)+((ny*16|0)*32)+(nz*16|0),e=M.get(k),a=p.ar[t];
      if(e){e[0]+=a;e[1]+=a*nx;e[2]+=a*ny;e[3]+=a*nz;}else M.set(k,[a,a*nx,a*ny,a*nz]);}
    return [...M.values()].filter(e=>e[0]>=4).sort((a,b)=>b[0]-a[0]).slice(0,5)
      .map(e=>{const l=Math.hypot(e[1],e[2],e[3])||1;return [e[1]/l,e[2]/l,e[3]/l];});}
  const sameAx=(a,b)=>Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])>0.985;
  const torsos=P.filter(p=>p.role==='torso');if(!torsos.length){return {ok:false,notes:["no piece is named as the torso"]};}
  /* the same part of the body twice (a second torso, an arm with another hand): the plainest name is the one the figure is read from */
  const X=[1,0,0];
  /* A peg found by the face it grows from. cylinders() misses some real ones: on Big Bear's arms it returns
     nothing along x at any radius, yet the arm's biggest flat face (203.6 mm2, normal [-1,0,0]) has the
     documented 5.0 x 4.5 shoulder peg standing on it -- measured off the mesh at radius 2.50, height 4.50.
     A mating face is the largest flat thing on a limb and its peg is square to it, so take the face, take
     what stands proud of it, and measure that directly. */
  function faceCyl(p){
    const B=new Map();
    for(let t=0;t<p.nf;t++){const nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2],a=p.ar[t];
      const d=nx*p.c[t*3]+ny*p.c[t*3+1]+nz*p.c[t*3+2];
      const k=((nx*25|0)*250000)+((ny*25|0)*2500)+((nz*25|0)*50)+((d*2)|0),e=B.get(k);
      if(e){e[0]+=a;e[1]+=a*nx;e[2]+=a*ny;e[3]+=a*nz;e[4]+=a*d;}else B.set(k,[a,a*nx,a*ny,a*nz,a*d]);}
    const out=[],nv=p.v.length/3;
    for(const e of [...B.values()].sort((u,v)=>v[0]-u[0]).slice(0,3)){
      if(e[0]<25)continue; /* a mating face, not a facet */
      let ax=e[1]/e[0],ay=e[2]/e[0],az=e[3]/e[0];const L=Math.hypot(ax,ay,az)||1;ax/=L;ay/=L;az/=L;
      const d=e[4]/e[0],pts=[];
      for(let k=0;k<nv;k++){const x=p.v[k*3],y=p.v[k*3+1],z=p.v[k*3+2],tt=x*ax+y*ay+z*az;
        if(tt-d>0.35&&tt-d<9)pts.push([x,y,z,tt]);}
      if(pts.length<24||pts.length>60000)continue;
      let hi=-Infinity;for(const q of pts)if(q[3]>hi)hi=q[3];
      if(hi-d<1.8)continue;
      /* Measure at the tip, not over everything beyond the face. A thigh's hip face carries a broad boss
         as well as its peg, and averaging the lot read 4-8 mm where the peg is 2.27. Only the peg reaches
         the far end, so fix the axis on the tip slab and walk back while the radius holds. */
      const mk=(px,py,pz,r,t0,t1)=>{const cp=px*ax+py*ay+pz*az;
        return {peg:true,ax:[ax,ay,az],c:[px-cp*ax,py-cp*ay,pz-cp*az],r,t0:Math.min(t0,t1),t1:Math.max(t0,t1),
                area:2*Math.PI*r*Math.abs(t1-t0),
                mid:[px-cp*ax+ax*(t0+t1)/2,py-cp*ay+ay*(t0+t1)/2,pz-cp*az+az*(t0+t1)/2]};};
      const radAt=(set,cx,cy,cz)=>{const r=set.map(q=>{const tc=(q[0]-cx)*ax+(q[1]-cy)*ay+(q[2]-cz)*az;
          return Math.hypot(q[0]-cx-tc*ax,q[1]-cy-tc*ay,q[2]-cz-tc*az);}).sort((u,v)=>u-v);
        return [r[r.length>>1],r[Math.min(r.length-1,Math.floor(r.length*0.9))]];};
      /* Offer both readings and let the fit choose. Measured over everything beyond the face, a short
         clean peg (a shoulder) comes out right, but a thigh's hip peg does not, because its face carries
         a broad boss too and the average read 4-8 mm against a true 2.27. Measured at the tip the thigh
         is right and the shoulder drifts. Neither reading is right for both, so emit each as a candidate. */
      {let ax0=0,ay0=0,az0=0;for(const q of pts){ax0+=q[0];ay0+=q[1];az0+=q[2];}
       ax0/=pts.length;ay0/=pts.length;az0/=pts.length;
       const rw=radAt(pts,ax0,ay0,az0);
       if(rw[0]>=1.4&&rw[0]<=3.6&&rw[1]<=rw[0]*1.35+0.25&&hi-d>=1.8)out.push(mk(ax0,ay0,az0,rw[0],d,hi));}
      const tipS=pts.filter(q=>q[3]>hi-0.6);if(tipS.length<12)continue;
      let cx=0,cy=0,cz=0;for(const q of tipS){cx+=q[0];cy+=q[1];cz+=q[2];}
      cx/=tipS.length;cy/=tipS.length;cz/=tipS.length;
      const r0=radAt(tipS,cx,cy,cz),med=r0[0];
      if(!(med>=1.4&&med<=3.6))continue;
      if(r0[1]>med*1.35+0.25)continue;
      let base=hi-0.6;
      for(let bq=hi-0.6;bq>=d+0.35;bq-=0.3){
        const sl=pts.filter(q=>q[3]>=bq-0.3&&q[3]<bq+0.3);if(sl.length<8)break;
        const rs=radAt(sl,cx,cy,cz);if(rs[0]>med*1.25+0.25||rs[1]>med*1.45+0.30)break;base=bq-0.3;}
      const t0=Math.max(d,base),t1=hi;if(t1-t0<1.8)continue;
      out.push(mk(cx,cy,cz,med,t0,t1));}
    return out;}
  /* A socket found by the face it opens in. The mirror of faceCyl, and needed for the same reason:
     cylinders() misses real ones. Robin's thighs and rigid legs each take a hip rod 25.3 mm long off
     its torso, yet the search offered only spurious pegs of r3.0-3.2 and never the hole. A socket's
     mouth is a round hole in the flat mating face, so it is a boundary loop of that face's own
     triangles -- the rim is right there to be measured. */
  function faceBore(p){
    const B=new Map();
    for(let t=0;t<p.nf;t++){const nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2],a=p.ar[t];
      const d=nx*p.c[t*3]+ny*p.c[t*3+1]+nz*p.c[t*3+2];
      const k=((nx*25|0)*250000)+((ny*25|0)*2500)+((nz*25|0)*50)+((d*2)|0),e=B.get(k);
      if(e){e.a+=a;e.x+=a*nx;e.y+=a*ny;e.z+=a*nz;e.d+=a*d;e.t.push(t);}else B.set(k,{a,x:a*nx,y:a*ny,z:a*nz,d:a*d,t:[t]});}
    /* weld by position: an unwelded mesh makes every edge a boundary and the loops meaningless */
    const nv=p.v.length/3,W=new Int32Array(nv),seen=new Map();
    for(let k=0;k<nv;k++){const key=(Math.round(p.v[k*3]*1e4))+","+(Math.round(p.v[k*3+1]*1e4))+","+(Math.round(p.v[k*3+2]*1e4));
      const w=seen.get(key);if(w===undefined){seen.set(key,k);W[k]=k;}else W[k]=w;}
    const out=[];
    for(const e of [...B.values()].sort((u,v)=>v.a-u.a).slice(0,3)){
      if(e.a<20||e.t.length<8)continue;
      let ax=e.x/e.a,ay=e.y/e.a,az=e.z/e.a;const L=Math.hypot(ax,ay,az)||1;ax/=L;ay/=L;az/=L;
      const d=e.d/e.a,E=new Map();
      for(const t of e.t){const a=W[p.f[t*3]],b=W[p.f[t*3+1]],c2=W[p.f[t*3+2]];
        for(const pr of [[a,b],[b,c2],[c2,a]]){const k=pr[0]<pr[1]?pr[0]+"_"+pr[1]:pr[1]+"_"+pr[0];E.set(k,(E.get(k)||0)+1);}}
      const adj=new Map();let nb=0;
      for(const [k,n] of E){if(n!==1)continue;nb++;const i=k.indexOf("_"),u=+k.slice(0,i),w=+k.slice(i+1);
        if(!adj.has(u))adj.set(u,[]);if(!adj.has(w))adj.set(w,[]);adj.get(u).push(w);adj.get(w).push(u);}
      if(!nb||nb>E.size*0.6)continue; /* not welded, or not a surface: the loops would be noise */
      const done=new Set(),loops=[];
      for(const st of adj.keys()){if(done.has(st))continue;
        const loop=[];let cur=st,prev=-1;
        for(let g=0;g<20000;g++){loop.push(cur);done.add(cur);
          const nxt=(adj.get(cur)||[]).find(z=>z!==prev&&!done.has(z));
          if(nxt===undefined)break;prev=cur;cur=nxt;}
        if(loop.length>=8)loops.push(loop);}
      if(loops.length<2)continue; /* no hole in this face, only its outline */
      const ext=lp=>{let lo=Infinity,hi=-Infinity;for(const k of lp){const q=p.v[k*3]*ax+p.v[k*3+1]*ay+p.v[k*3+2]*az;if(q<lo)lo=q;if(q>hi)hi=q;}
        let x=0,y=0,z=0;for(const k of lp){x+=p.v[k*3];y+=p.v[k*3+1];z+=p.v[k*3+2];}
        const m=lp.length;x/=m;y/=m;z/=m;const rs=lp.map(k=>{const dx=p.v[k*3]-x,dy=p.v[k*3+1]-y,dz=p.v[k*3+2]-z,tt=dx*ax+dy*ay+dz*az;
          return Math.hypot(dx-tt*ax,dy-tt*ay,dz-tt*az);});
        const mu=rs.reduce((u,v)=>u+v,0)/rs.length;
        return {c:[x,y,z],r:mu,sd:Math.sqrt(rs.reduce((u,v)=>u+(v-mu)*(v-mu),0)/rs.length)};};
      const info=loops.map(ext),big=info.reduce((u,v)=>v.r>u.r?v:u);
      for(const q of info){
        if(q===big||!(q.r>=1.2&&q.r<=3.6)||q.sd>q.r*0.12)continue; /* round, and a hole rather than the outline */
        let dep=0;for(let k=0;k<nv;k++){const tt=p.v[k*3]*ax+p.v[k*3+1]*ay+p.v[k*3+2]*az,b2=d-tt;
          if(b2<=0.3||b2>14)continue;
          const dx=p.v[k*3]-q.c[0],dy=p.v[k*3+1]-q.c[1],dz=p.v[k*3+2]-q.c[2],tc=dx*ax+dy*ay+dz*az;
          if(Math.hypot(dx-tc*ax,dy-tc*ay,dz-tc*az)<=q.r*1.25&&b2>dep)dep=b2;}
        if(dep<1.5)continue;
        const cp=q.c[0]*ax+q.c[1]*ay+q.c[2]*az,t0=d-dep,t1=d;
        out.push({peg:false,ax:[ax,ay,az],c:[q.c[0]-cp*ax,q.c[1]-cp*ay,q.c[2]-cp*az],r:q.r,t0,t1,
                  area:2*Math.PI*q.r*dep,mid:[q.c[0]-cp*ax+ax*(t0+t1)/2,q.c[1]-cp*ay+ay*(t0+t1)/2,q.c[2]-cp*az+az*(t0+t1)/2]});}}
    return out;}
  const cylX=new Map(),getX=p=>{if(!cylX.has(p)){
    const run=ax=>{let c=cylinders(p,ax,1.0,3.2);if(!c.some(q=>q.peg&&q.r>=1.5)&&p.nf<40000){c=c.concat(cylinders(p,ax,1.0,3.2,null,true));p.coarse=true;}return c;};
    const best=q=>q.filter(z=>z.peg&&z.r>=1.5).reduce((m,z)=>Math.max(m,z.area),0);
    /* keep what every axis found, never the winner alone: the body's sockets read along x while its neck peg
       reads up z, and choosing one axis for the whole piece lost the sockets and with them every limb. */
    let c=run(X);const tried=[X];
    if(!best(c))for(const a of axisCands(p).concat([[0,1,0],[0,0,1]])){
      if(tried.some(t=>sameAx(t,a)))continue;tried.push(a);c=c.concat(run(a));}
    c=c.concat(faceCyl(p),faceBore(p)); /* always, not only when nothing else was found: the left arm DID yield a peg, a spurious r1.60, which hid the real r2.50 standing on its shoulder face */
    cylX.set(p,c);}return cylX.get(p);};
  const root=torsos.slice().sort((a,b)=>a.name.length-b.name.length||a.i-b.i)[0];root.t=[0,0,0];
  const variantOf=new Array(N).fill(-1);
  for(const q of torsos){if(q===root)continue;q.t=[0,0,0];variantOf[q.i]=root.i; /* both are centered on their own middle, and are the same shape but for a detail */
    const d=Math.max(...[0,1,2].map(j=>Math.abs((q.bb[3+j]-q.bb[j])-(root.bb[3+j]-root.bb[j]))));if(d>1.5){q.t=null;variantOf[q.i]=-1;notes.push(q.name+": a second torso of another size, left out");}}
  const rb=getX(root).filter(c=>!c.peg),rp=getX(root).filter(c=>c.peg);
  notes.push(root.name+" (the body): "+(getX(root).length?getX(root).map(c=>`${c.peg?"peg":"bore"} r${c.r.toFixed(2)} len${(c.t1-c.t0).toFixed(1)}`).join(", "):"no cylinder across the body at all"));
  const place=(p,par,cp,ch,along)=>{ /* slide p so its connector cp sits on par's ch; along = where p's connector ends up along the axis */
    const a=cp.ax,d=[ch.c[0]+par.t[0]-cp.c[0],ch.c[1]+par.t[1]-cp.c[1],ch.c[2]+par.t[2]-cp.c[2]],k=d[0]*a[0]+d[1]*a[1]+d[2]*a[2];
    p.t=[d[0]-k*a[0]+along*a[0],d[1]-k*a[1]+along*a[1],d[2]-k*a[2]+along*a[2]];};
  /* a peg into a bore: as deep as the peg is long, or as the bore is deep */
  const seat=(p,par,peg,bore)=>{const dir=pegDir(p,peg),L=peg.t1-peg.t0,off=par.t[0]*bore.ax[0]+par.t[1]*bore.ax[1]+par.t[2]*bore.ax[2];
    /* the bore's mouth for a peg travelling along dir, and whether its far end is closed */
    const mouth=dir>0?bore.t0:bore.t1,far=dir>0?bore.t1:bore.t0,blind=capped(par,bore,far,dir),depth=Math.abs(far-mouth);
    const ins=Math.min(L,blind?depth-0.3:L),tip=mouth+dir*ins+off,tipNow=dir>0?peg.t1:peg.t0;place(p,par,peg,bore,tip-tipNow);return {dir,L,depth,blind};};
  const fit=(peg,bore)=>{const g=bore.r-peg.r;return g>-0.08&&g<0.4;};

  /* One hole, one limb. Nothing stopped a body connector being handed out twice, and on Robin a single
     spurious bore took the right thigh, the left arm AND the right rigid leg, which is what put pieces
     in each other's places. Keyed by direction as well, because a hip rod really does serve both legs,
     one at each end. */
  const useMap=new Map();
  /* A rigid leg and the thigh of its own side are alternates -- you print one or the other -- so they
     share a hip joint legitimately, and locking the second out of it pushed Big Bear's rigid legs onto
     a looser r2.81 into r3.10 while their thighs had the real r2.49 into r2.57. Everything else is one
     piece per hole per direction. */
  const altPair=(x,y)=>(x==='leg'&&(y==='thigh'||y==='calf'))||(y==='leg'&&(x==='thigh'||x==='calf'));
  const taken=(c,d,q)=>{const u=useMap.get(c);if(!u)return false;
    const sq=q?sideOf(q.name):0;
    return u.some(e=>e.dir===d&&!(q&&altPair(e.role,q.role)&&e.side===sq));};
  const take=(c,d,q)=>{let u=useMap.get(c);if(!u)useMap.set(c,u=[]);u.push({dir:d,role:q?q.role:'',side:q?sideOf(q.name):0});};
  /* The join read from the other side: the body carries the peg and the limb the socket. Robin is parted
     out that way -- its torso has a shoulder peg r1.47 x 3.5 on each side and a hip rod r1.48 x 25.3
     through both hips, and not one of its limbs has a peg at all -- and so is any figure cut before pegs
     moved to the limbs. */
  const seatRevAt=(p,par,bore,peg,dpIn)=>{
    const dp=dpIn||pegDir(par,peg),offPar=par.t[0]*peg.ax[0]+par.t[1]*peg.ax[1]+par.t[2]*peg.ax[2];
    const tip=(dp>0?peg.t1:peg.t0)+offPar,L=peg.t1-peg.t0;
    const mouth=dp>0?bore.t0:bore.t1,far=dp>0?bore.t1:bore.t0;
    const blind=capped(p,bore,far,dp),depth=Math.abs(far-mouth);
    const ins=Math.min(L,blind?Math.max(depth-0.3,0.5):depth);
    place(p,par,bore,peg,tip-dp*ins-mouth);return {dir:dp,L,depth,blind};};

  /* The join the other way round: a limb whose own socket goes onto a peg standing on the body. */
  const revPass=(only)=>{
  for(const p of P){if(p.t||!/arm|thigh|leg/.test(p.role))continue;if(only&&!p.prefRev)continue;
    const bores=getX(p).filter(c=>!c.peg&&c.r>=1.2).sort((a,b)=>b.area-a.area);
    if(!bores.length)continue;
    const sp=sideOf(p.name)||1;
    let why2="";
    for(const b of bores){
      /* Two limbs share a body connector only when it really is a rod through the body. A single
         shoulder peg is not, and letting both arms key off it by side put them both on the same peg. */
      const gs=rp.filter(g=>fit(g,b)&&!taken(g,(g.t1-g.t0)>=12?sp:0,p));
      if(!gs.length){why2=why2||p.name+": no peg on the body fits its socket (socket r "+b.r.toFixed(2)+")";continue;}
      gs.sort((u,v)=>v.area-u.area);
      const g=gs[0];
      /* which way the peg goes in: out through the socket's open end. A blind socket says so itself; a
         socket bored straight through does not, so take the seating that leaves the limb outside the
         body rather than buried in it. */
      const cT=capped(p,b,b.t1,1),cB=capped(p,b,b.t0,-1);
      let dp=cT&&!cB?1:cB&&!cT?-1:0;
      if(!dp){pegDir(p,b);pegDir(root,g);let far=-Infinity;for(const d of [1,-1]){ /* pegDir fills in p.cen, which this needs and nothing else had computed */
        const save=p.t;p.t=null;seatRevAt(p,root,b,g,d);
        const q=[p.cen[0]+p.t[0]-root.cen[0]-root.t[0],p.cen[1]+p.t[1]-root.cen[1]-root.t[1],p.cen[2]+p.t[2]-root.cen[2]-root.t[2]];
        const L=Math.hypot(q[0],q[1],q[2]);p.t=save;if(L>far){far=L;dp=d;}}}
      const r=seatRevAt(p,root,b,g,dp);take(g,(g.t1-g.t0)>=12?sp:0,p);p.side=-dp;p.peg=g;
      notes.push(`${p.name}: socket r ${b.r.toFixed(2)} onto the body's peg r ${g.r.toFixed(2)}, ${p.side>0?'+x':'-x'} side`);
      break;}
    if(!p.t&&why2)notes.push(why2);}};
  /* Which way round each joint is built. Not the figure: Robin is mixed -- a shoulder peg on the torso
     into a socket in each arm, but a peg on each leg into a bore through the crotch, the modern way. A
     whole-figure vote got its hips wrong for that reason, and reading the longest connector got the
     right answer for the wrong one (what looked like a hip rod 25.3 mm long is its two shoulder pegs,
     coaxial across the body, read as one). So score both ways per limb and lead with the better fit:
     the gap a real joint leaves is small and deliberate, about 0.15 mm, and noise does not land there. */
  for(const p of P){if(!/arm|thigh|leg/.test(p.role))continue;const cs=getX(p);
    let bf=Infinity,br=Infinity;
    for(const c of cs)if(c.peg&&c.r>=1.5)for(const b of rb)if(fit(c,b))bf=Math.min(bf,Math.abs(b.r-c.r-0.15));
    for(const b2 of cs)if(!b2.peg&&b2.r>=1.2)for(const g of rp)if(fit(g,b2))br=Math.min(br,Math.abs(b2.r-g.r-0.15));
    p.prefRev=br<bf;}
  revPass(true);

  /* arms and legs: the peg on the limb, across the body */
  for(const p of P){if(p.t||!/arm|thigh|leg/.test(p.role))continue;
    const pegs=getX(p).filter(c=>c.peg&&c.r>=1.5).sort((a,b)=>b.area-a.area);if(!pegs.length){const all=getX(p);if(typeof window!=="undefined"&&window._spcAsmWide){const w=[];for(const[nm,a]of[["X",[1,0,0]],["Y",[0,1,0]],["Z",[0,0,1]]])for(const c of cylinders(p,a,0.6,6.0))w.push(`${nm} ${c.peg?"peg":"bore"} r${c.r.toFixed(2)} len${(c.t1-c.t0).toFixed(1)} area${Math.round(c.area)}`);notes.push(p.name+" WIDE: "+(w.length?w.join(", "):"nothing on any axis 0.6-6.0"));}notes.push(p.name+": no peg found ("+(all.length?"found only "+all.map(c=>`${c.peg?"peg":"bore"} r${c.r.toFixed(2)} len${(c.t1-c.t0).toFixed(1)}`).join(", "):"no cylinder along the hip axis at all")+")");continue;}
    /* Try every peg the piece has, not just its biggest: on an arm turned for printing the shoulder peg is not
       always the largest cylinder found, and taking one candidate and giving up left both arms unplaced while
       the legs went on. A peg that matches no bore is simply not the connector. */
    const hi=c=>c.mid[2]>p.bb[2]+0.55*(p.bb[5]-p.bb[2])?1:0;
    /* A rigid leg uses the same hip joint as the thigh of its own side, being that leg uncut, so once
       the thigh has gone on prefer the peg nearest the one it used. Without this Big Bear's rigid legs
       took r2.81 into r3.10 while their thighs took the real r2.49 into r2.57. */
    const ref=p.role==='leg'?(P.find(q=>q.t&&q.role==='thigh'&&q.peg&&sideOf(q.name)&&sideOf(q.name)===sideOf(p.name))||{}).peg:null;
    const ranked=pegs.slice().sort((a,b)=>(ref?Math.abs(a.r-ref.r)-Math.abs(b.r-ref.r):0)||hi(b)-hi(a)||b.area-a.area);
    let peg=null,bore=null,dir=0,why="";
    for(const cand of ranked){const d=pegDir(p,cand);
      let bs=rb.filter(b=>fit(cand,b));
      if(!bs.length){why=why||p.name+": no bore of its peg's size in the torso (peg r "+cand.r.toFixed(2)+")";continue;}
      bs=bs.filter(b=>!taken(b,d,p));
  if(!bs.length){why=why||p.name+": every bore of its peg's size is already taken by another piece";continue;}
  bs=bs.filter(b=>{const near=d>0?b.t0:b.t1;return !capped(root,b,near,-d);});
      if(!bs.length){why=why||p.name+": its peg points the wrong way for every bore";continue;}
      bs.sort((a,b)=>p.role==='arm'?b.mid[2]-a.mid[2]:a.mid[2]-b.mid[2]);
      const top=bs[0].mid[2],lvl=bs.filter(b=>Math.abs(b.mid[2]-top)<4);
      lvl.sort((a,b)=>d>0?a.t0-b.t0:b.t1-a.t1); /* travelling +x the limb is on the -x side: the bore whose mouth is furthest -x */
      peg=cand;bore=lvl[0];dir=d;break;}
    if(!peg){notes.push(why||p.name+": no peg of its size matched any bore in the torso");continue;}
    const r=seat(p,root,peg,bore);take(bore,dir,p);p.side=-dir;p.peg=peg;
    notes.push(`${p.name}: peg r ${peg.r.toFixed(2)} into bore r ${bore.r.toFixed(2)}, ${p.side>0?'+x':'-x'} side`);}
  revPass(false);
  /* a limb read off a coarse mesh sits where its mirror twin on the other side does, when that one was read off a fine mesh */
  for(const p of P){if(!p.t||!p.coarse)continue;const tw=P.find(q=>q!==p&&q.t&&!q.coarse&&q.role===p.role&&q.side===-p.side&&[0,1,2].every(j=>Math.abs((q.bb[3+j]-q.bb[j])-(p.bb[3+j]-p.bb[j]))<0.3));
    if(tw){p.t=[-tw.t[0],tw.t[1],tw.t[2]];notes.push(p.name+": placed as the mirror of "+tw.name);}}
  /* a limb that matched no bore, whose opposite number went on: they are the same piece mirrored, so it sits
     where that one does, mirrored in x. Left and right are separate files and need not be identical, so this
     is a placement good enough to paint from, not a claim that the two meshes match. */
  {
   for(const p of P){if(p.t||!/arm|thigh|leg/.test(p.role))continue;const sp=sideOf(p.name);if(!sp)continue;
     const tw=P.find(q=>q.t&&q!==p&&q.role===p.role&&sideOf(q.name)===-sp&&[0,1,2].every(j=>Math.abs((q.bb[3+j]-q.bb[j])-(p.bb[3+j]-p.bb[j]))<Math.max(2.5,0.2*(p.bb[3+j]-p.bb[j]))));
     if(tw){p.t=[-tw.t[0],tw.t[1],tw.t[2]];p.side=-tw.side;notes.push(p.name+": matched no bore, placed as the mirror of "+tw.name);}}
   /* a calf whose knee-pin hole was not found, where the rigid leg of its own side went on: that leg is this
      same leg uncut, so the two share a boot. Standing the calf on it is a placement good enough to paint
      from. Without it the calf is dropped from coloring and prints unpainted. */
   const botC=q=>{const n=q.v.length/3;let lo=Infinity;for(let k=0;k<n;k++)if(q.v[k*3+2]<lo)lo=q.v[k*3+2];
     let x=0,y=0,z=0,m=0;for(let k=0;k<n;k++){const zz=q.v[k*3+2];if(zz>lo+3)continue;x+=q.v[k*3];y+=q.v[k*3+1];z+=zz;m++;}
     return m?[x/m,y/m,z/m]:null;};
   /* A rigid leg that matched nothing hangs off the thigh of its own side. The two share the hip end --
     a rigid leg is that leg uncut -- and both print with the same face outward, so their largest flat
     faces lie parallel and a slide is all it takes. The calf/boot fallback the other way up. */
  function bigFace(p){
    const B=new Map();
    for(let t=0;t<p.nf;t++){const nx=p.nr[t*3],ny=p.nr[t*3+1],nz=p.nr[t*3+2],a=p.ar[t];
      const d=nx*p.c[t*3]+ny*p.c[t*3+1]+nz*p.c[t*3+2];
      const k=((nx*25|0)*250000)+((ny*25|0)*2500)+((nz*25|0)*50)+((d*2)|0),e=B.get(k);
      if(e){e.a+=a;e.x+=a*nx;e.y+=a*ny;e.z+=a*nz;e.cx+=a*p.c[t*3];e.cy+=a*p.c[t*3+1];e.cz+=a*p.c[t*3+2];}
      else B.set(k,{a,x:a*nx,y:a*ny,z:a*nz,cx:a*p.c[t*3],cy:a*p.c[t*3+1],cz:a*p.c[t*3+2]});}
    let b=null;for(const e of B.values())if(!b||e.a>b.a)b=e;
    if(!b||b.a<20)return null;
    const L=Math.hypot(b.x,b.y,b.z)||1;
    return {n:[b.x/L,b.y/L,b.z/L],a:b.a,c:[b.cx/b.a,b.cy/b.a,b.cz/b.a]};}
  for(const p of P){if(p.t||p.role!=='leg')continue;const sq=sideOf(p.name);if(!sq)continue;
    const th=P.find(q=>q.t&&q.role==='thigh'&&sideOf(q.name)===sq);if(!th)continue;
    const fa=bigFace(p),fb=bigFace(th);if(!fa||!fb)continue;
    if(fa.n[0]*fb.n[0]+fa.n[1]*fb.n[1]+fa.n[2]*fb.n[2]<0.98)continue;
    p.t=[fb.c[0]+th.t[0]-fa.c[0],fb.c[1]+th.t[1]-fa.c[1],fb.c[2]+th.t[2]-fa.c[2]];p.side=th.side;
    notes.push(p.name+": matched no hole, hung on the same hip face as "+th.name);}
  for(const p of P){if(p.t||p.role!=='calf')continue;const sp=sideOf(p.name);if(!sp)continue;
     const rl=P.find(q=>q.t&&q.role==='leg'&&sideOf(q.name)===sp);if(!rl)continue;
     const a=botC(p),b=botC(rl);if(!a||!b)continue;
     /* Check the two really do share a boot before trusting it. On Big Bear they are the same geometry --
        the bottom 2, 5, 10 and 15 mm hold 4080, 6995, 11293 and 13633 vertices on both, to the same extents
        -- which makes this placement exact rather than approximate. Where the boots differ, say so. */
     const box=q=>{const n=q.v.length/3;let lo=Infinity;for(let k=0;k<n;k++)if(q.v[k*3+2]<lo)lo=q.v[k*3+2];
       const e=[Infinity,Infinity,-Infinity,-Infinity];let m=0;
       for(let k=0;k<n;k++){const z=q.v[k*3+2];if(z>lo+5)continue;m++;
         const x=q.v[k*3],y=q.v[k*3+1];if(x<e[0])e[0]=x;if(y<e[1])e[1]=y;if(x>e[2])e[2]=x;if(y>e[3])e[3]=y;}
       return [e[2]-e[0],e[3]-e[1],m];};
     const ba=box(p),bb=box(rl),same=Math.abs(ba[0]-bb[0])<0.05&&Math.abs(ba[1]-bb[1])<0.05&&ba[2]===bb[2];
     p.t=[b[0]+rl.t[0]-a[0],b[1]+rl.t[1]-a[1],b[2]+rl.t[2]-a[2]];p.side=rl.side;
     notes.push(p.name+": no knee hole found, stood on the boot of "+rl.name+
       (same?" (the same boot, so the placement is exact)":" (their boots differ, so this is approximate)"));}}
  /* lower legs: the knee pin's hole in the tongue on the pin's hole in the thigh's fork */
  for(const p of P){if(p.t||p.role!=='calf')continue;
    const hs=getX(p).filter(c=>!c.peg&&c.r<1.9).sort((a,b)=>b.mid[2]-a.mid[2]);if(!hs.length){const all=getX(p);notes.push(p.name+": no knee pin hole found ("+(all.length?"found only "+all.map(c=>`${c.peg?"peg":"bore"} r${c.r.toFixed(2)} len${(c.t1-c.t0).toFixed(1)}`).join(", "):"no cylinder across the knee at all")+")");continue;}
    const h=hs[0];let best=null;
    for(const th of P){if(th.role!=='thigh'||!th.t||variantOf[th.i]>=0)continue;
      const ks=getX(th).filter(c=>!c.peg&&c.r<1.9&&Math.abs(c.r-h.r)<0.45).sort((a,b)=>a.mid[2]-b.mid[2]);if(!ks.length)continue;
      /* a fork's two cheeks may read as two holes on one axis: all of them on the lowest axis */
      const k0=ks[0],same=ks.filter(k=>Math.hypot(k.c[1]-k0.c[1],k.c[2]-k0.c[2])<0.6),a0=Math.min(...same.map(k=>k.t0)),a1=Math.max(...same.map(k=>k.t1));
      /* which thigh: a mirrored lower leg goes with the thigh on its own side. The fork's slot is off-center toward the body's middle or not at all, so side is told by the mirror the plate gave it */
      const sc=(th.mx===p.mx?0:1)+(th.calf?2:0);if(!best||sc<best.sc)best={sc,th,k0,mid:(a0+a1)/2};}
    if(!best){notes.push(p.name+": no thigh with a knee hole of its size");continue;}
    place(p,best.th,h,best.k0,best.mid+best.th.t[0]-(h.t0+h.t1)/2);best.th.calf=true;p.side=best.th.side;
    notes.push(`${p.name}: knee hole r ${h.r.toFixed(2)} on ${best.th.name}`);}
  /* the head: the neck peg leans with the neck, so its direction is found first, on the torso's top */
  {const heads=P.filter(p=>p.role==='head'&&!p.t);if(heads.length){
      const zt=root.bb[5]-0.3*(root.bb[5]-root.bb[2]),zone=(x,y,z)=>z>zt;let best=null;const NK=[];
      for(let th=-40;th<=40;th+=2.5){const a=[0,Math.sin(th*Math.PI/180),Math.cos(th*Math.PI/180)];for(const c of cylinders(root,a,1.2,4.5,zone)){if(!c.peg)continue;NK.push([th,c.r.toFixed(2),(c.t1-c.t0).toFixed(1),c.area.toFixed(0),c.mid[2].toFixed(1)].join('/'));const L=c.t1-c.t0,sc=c.area*Math.min(1,L/3);if(!best||sc>best.sc)best={sc,c,th};}}
      /* finer, round the best */
      if(best){const t0=best.th;for(let th=t0-2;th<=t0+2;th+=0.5){if(th===t0)continue;const a=[0,Math.sin(th*Math.PI/180),Math.cos(th*Math.PI/180)];for(const c of cylinders(root,a,Math.max(1,best.c.r-0.3),best.c.r+0.3,zone)){if(!c.peg)continue;const L=c.t1-c.t0,sc=c.area*Math.min(1,L/3);if(sc>best.sc)best={sc,c,th};}}}
      if(typeof process!=="undefined"&&process.env.ASMDBG)notes.push("neck candidates th/r/L/area/z: "+NK.join(" "));
      if(!best)notes.push("head: no neck peg found on the torso");
      else for(const p of heads){const hs=cylinders(p,best.c.ax,Math.max(1,best.c.r-0.2),best.c.r+0.5).filter(c=>!c.peg&&fit(best.c,c)).sort((a,b)=>b.area-a.area);
        if(!hs.length){notes.push(p.name+": no socket for the neck peg (r "+best.c.r.toFixed(2)+")");continue;}
        /* the head is the piece with the bore here: seat the torso's peg in it, then move the head instead */
        const peg=best.c,bore=hs[0],dir=pegDir(root,peg),L=peg.t1-peg.t0,mouth=dir>0?bore.t0:bore.t1,far=dir>0?bore.t1:bore.t0,blind=capped(p,bore,far,dir),ins=Math.min(L,blind?Math.abs(far-mouth)-0.3:L);
        const tipPeg=dir>0?peg.t1:peg.t0,want=tipPeg-(mouth+dir*ins);p.t=[0,0,0];const a=peg.ax,d=[peg.c[0]-bore.c[0],peg.c[1]-bore.c[1],peg.c[2]-bore.c[2]],k=d[0]*a[0]+d[1]*a[1]+d[2]*a[2];
        p.t=[d[0]-k*a[0]+want*a[0],d[1]-k*a[1]+want*a[1],d[2]-k*a[2]+want*a[2]];
        notes.push(`${p.name}: neck peg r ${peg.r.toFixed(2)} (leaning ${best.th.toFixed(1)}°) into socket r ${bore.r.toFixed(2)}`);}}}
  /* the same limb twice on one side: variants of the plainest-named one */
  {const key=p=>p.role+':'+(p.side||0);const by=new Map();for(const p of P){if(!p.t||p.role==='torso'||p.role==='extra'||p.role==='pin')continue;const k=key(p);if(!by.has(k))by.set(k,[]);by.get(k).push(p);}
    for(const g of by.values()){if(g.length<2)continue;g.sort((a,b)=>a.name.replace(/\s+\d+$/,'').length-b.name.replace(/\s+\d+$/,'').length||a.i-b.i);for(const q of g.slice(1))variantOf[q.i]=g[0].i;}}
  /* everything else that belongs on the body (a skirt back, a cape): slid to where the most of it lies against the body without sinking in */
  const body=P.filter(p=>p.t&&variantOf[p.i]<0);
  for(const p of P){if(p.t||(p.role!=='extra'&&p.role!=='pin'))continue; /* pins too: before separators were read as spaces a kneepin was 'extra' and got seated here, and naming it correctly must not cost it its place */if(/whip|weapon|gun|sword|staff|shield|mace|stand|base|accessor|for arm|for hand/i.test(p.name)){notes.push(p.name+": an accessory, not part of the body");continue;}
    /* on the torso first (a skirt, a cape), then the head (a helmet): one piece at a time, since a limb at rest may lean into a skirt that was fitted to the torso alone */
    let r=contactFit(p,[root]);if(!r){const h=body.find(q=>q.role==='head');if(h)r=contactFit(p,[h]);}if(r){p.t=r.t;notes.push(`${p.name}: seated in a socket (${r.lock} of the body's ${r.n} socket points filled, ${r.sunk} points sunk in)`);}else notes.push(p.name+": no seat found on the body");}
  /* points spread evenly over a piece's surface (a flat wall is two big triangles: their middles alone would miss it) */
  function spread(p,per){const out=[];let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
    for(let t=0;t<p.nf;t++){let n=p.ar[t]/per;n=Math.floor(n)+(rnd()<n-Math.floor(n)?1:0);if(!n)continue;const f=p.f,a=f[t*3]*3,b=f[t*3+1]*3,c=f[t*3+2]*3,v=p.v;
      for(let k=0;k<n;k++){let u=rnd(),w=rnd();if(u+w>1){u=1-u;w=1-w;}const q=1-u-w;out.push(q*v[a]+u*v[b]+w*v[c],q*v[a+1]+u*v[b+1]+w*v[c+1],q*v[a+2]+u*v[b+2]+w*v[c+2],p.nr[t*3],p.nr[t*3+1],p.nr[t*3+2]);}}
    return out;}
  /* a grid of distances to a set of pieces' surfaces, and which cells are outside them (flooded in from the box's corner) */
  function distGrid(qs,cs,pad){let b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(const q of qs)for(let j=0;j<3;j++){b[j]=Math.min(b[j],q.bb[j]+q.t[j]);b[3+j]=Math.max(b[3+j],q.bb[3+j]+q.t[j]);}
    const n=[0,1,2].map(j=>Math.ceil((b[3+j]-b[j]+2*pad)/cs)+1),o=[b[0]-pad,b[1]-pad,b[2]-pad],NN=n[0]*n[1]*n[2];if(NN>6e7)return null;
    const D=new Float32Array(NN).fill(9),idx=(x,y,z)=>(z*n[1]+y)*n[0]+x;
    for(const q of qs){const sp=spread(q,0.025); /* close enough that no gap lets the flood through a wall */for(let k=0;k<sp.length;k+=6){const x=(sp[k]+q.t[0]-o[0])/cs,y=(sp[k+1]+q.t[1]-o[1])/cs,z=(sp[k+2]+q.t[2]-o[2])/cs,ix=Math.round(x),iy=Math.round(y),iz=Math.round(z);
        for(let dz=-3;dz<=3;dz++)for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const X=ix+dx,Y=iy+dy,Z=iz+dz;if(X<0||Y<0||Z<0||X>=n[0]||Y>=n[1]||Z>=n[2])continue;const d=Math.hypot(X-x,Y-y,Z-z)*cs,kk=idx(X,Y,Z);if(d<D[kk])D[kk]=d;}}}
    const out=new Uint8Array(NN),st=[0];out[0]=1;while(st.length){const k=st.pop(),x=k%n[0],y=((k/n[0])|0)%n[1],z=(k/(n[0]*n[1]))|0;
      for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const X=x+dx,Y=y+dy,Z=z+dz;if(X<0||Y<0||Z<0||X>=n[0]||Y>=n[1]||Z>=n[2])continue;const q=idx(X,Y,Z);if(out[q]||D[q]<0.5)continue;out[q]=1;st.push(q);}}
    if(typeof process!=="undefined"&&process.env.ASMDBG){let ins=0;for(let k=0;k<NN;k++)if(!out[k]&&D[k]>=0.5)ins++;console.log('grid',n.join('x'),'inside cells',ins,'vol mm3',(ins*cs*cs*cs).toFixed(0));}
    return {b,n,o,cs,D,out,at:(x,y,z)=>{const X=Math.round((x-o[0])/cs),Y=Math.round((y-o[1])/cs),Z=Math.round((z-o[2])/cs);return X<0||Y<0||Z<0||X>=n[0]||Y>=n[1]||Z>=n[2]?-1:idx(X,Y,Z);}};}
  /* the made faces of a piece: flat, square to the figure's axes, more than a sliver and less than a broad flat (a socket's walls
     and floor). Sculpted surface is almost never any of these. Returned as points with which way each faces */
  function madeFaces(q){const flat=new Uint8Array(q.nf),by=new Map();
    for(let t=0;t<q.nf;t++){for(let j=0;j<3;j++){const nj=q.nr[t*3+j];if(Math.abs(nj)<0.97)continue;const c=j*2+(nj>0?0:1),k=c+':'+Math.round(q.c[t*3+j]*5);by.set(k,(by.get(k)||0)+q.ar[t]);flat[t]=1+c;}}
    let fa=0;for(let t=0;t<q.nf;t++){if(!flat[t])continue;const j=(flat[t]-1)>>1,A=by.get((flat[t]-1)+':'+Math.round(q.c[t*3+j]*5));if(A<0.8||A>40)flat[t]=0;else fa+=q.ar[t];}
    const pts=[],per=Math.max(0.02,fa/5000);let seed=11;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
    for(let t=0;t<q.nf;t++){if(!flat[t])continue;let m=q.ar[t]/per;m=Math.floor(m)+(rnd()<m-Math.floor(m)?1:0);const f=q.f,a=f[t*3]*3,b2=f[t*3+1]*3,c=f[t*3+2]*3,v=q.v;
      for(let k=0;k<m;k++){let u=rnd(),w=rnd();if(u+w>1){u=1-u;w=1-w;}const r=1-u-w;pts.push(r*v[a]+u*v[b2]+w*v[c]+q.t[0],r*v[a+1]+u*v[b2+1]+w*v[c+1]+q.t[1],r*v[a+2]+u*v[b2+2]+w*v[c+2]+q.t[2],flat[t]-1);}}
    /* of those, the walls of a socket: a made face with another facing it a little way off (the two sides of a slot, its floor
       and roof) — and far enough off to take a printable tab: the slit in a split peg is no socket. A rib's two sides face apart */
    const cell=new Map(),key=(j,x,y,z)=>{const u=j===0?y:x,w=j===2?y:z;return j+':'+Math.round(u)+':'+Math.round(w);};
    for(let k=0;k<pts.length;k+=4){const c=pts[k+3],j=c>>1,kk=key(j,pts[k],pts[k+1],pts[k+2]);let a=cell.get(kk);if(!a)cell.set(kk,a=[[],[]]);a[c&1].push(pts[k+j]);}
    /* for each such wall point, the point halfway to the wall facing it: the hollow of the socket, where a seated tab is */
    const keep=[];for(let k=0;k<pts.length;k+=4){const c=pts[k+3],j=c>>1,a=cell.get(key(j,pts[k],pts[k+1],pts[k+2]))[1-(c&1)],x=pts[k+j],sg=c&1?-1:1;let bd=Infinity;for(const y of a){const d=(y-x)*sg;if(d>1.6&&d<12&&d<bd)bd=d;}
      if(bd<Infinity){const m=[pts[k],pts[k+1],pts[k+2]];m[j]+=sg*bd/2;keep.push(m[0],m[1],m[2],c);}}
    return {pts:keep,area:fa*keep.length/Math.max(1,pts.length)};}
  function contactFit(p,body){
    const G=distGrid(body,0.4,4);if(!G)return null;const save=p.t;p.t=[0,0,0];const Gp=distGrid([p],0.4,2);p.t=save;if(!Gp)return null;
    const mf={pts:[],area:0};for(const q of body){const m=madeFaces(q);mf.pts.push(...m.pts);mf.area+=m.area;}if(mf.area<3)return null;
    const pts=mf.pts,np=pts.length/4;if(typeof process!=="undefined"&&process.env.ASMDBG){const h=new Map();for(let k=0;k<np;k++){const key=(pts[k*4+3]>>1)+' x'+Math.round(pts[k*4]/2)*2+' y'+Math.round(pts[k*4+1]/2)*2+' z'+Math.round(pts[k*4+2]/3)*3;h.set(key,(h.get(key)||0)+1);}console.log('hollows',[...h].sort((a,b)=>b[1]-a[1]).slice(0,30).map(x=>x.join(':')).join(' | '));}let area=0;for(let t=0;t<p.nf;t++)area+=p.ar[t];const all=spread(p,area/2500),na=all.length/6;
    /* a seat is a socket filled: the hollow between two facing made walls of the body, with the piece's own material in it. Lying
       against the body fills no hollow, however closely it lies. And a seated piece is not sunk into the body anywhere */
    const score=(tx,ty,tz,tol,stp,ws)=>{stp=stp||1;let fill=0,sunk=0;
      for(let k=0;k<np;k+=stp){const q=Gp.at(pts[k*4]-tx,pts[k*4+1]-ty,pts[k*4+2]-tz);if(q>=0&&!Gp.out[q]&&Gp.D[q]>=0.4)fill++;}
      if(ws<0&&fill<2)return [0,0,0,0]; /* the wide search: nothing filled here, so no need to look for what is sunk in */
      let hug=0;for(let k=0;k<na;k++){const q=G.at(all[k*6]+tx,all[k*6+1]+ty,all[k*6+2]+tz);if(q<0)continue;if(G.D[q]<tol)hug++;else if(!G.out[q])sunk++;}
      return [fill*10*stp+hug*np/na-40*sunk,hug,sunk,fill*stp];};
    /* every place the piece's box overlaps the body's, coarsely; then the best few of those, each followed down to a fine fit */
    const b=G.b,pc=[0,1,2].map(j=>(p.bb[j]+p.bb[3+j])/2),ph=[0,1,2].map(j=>(p.bb[3+j]-p.bb[j])/2),cand=[];
    for(let z=b[2]-ph[2]*0.5;z<=b[5]+ph[2]*0.5;z+=0.45)for(let y=b[1]-ph[1];y<=b[4]+ph[1];y+=0.45)for(let x=b[0]-ph[0]*0.5;x<=b[3]+ph[0]*0.5;x+=0.45){const s=score(x-pc[0],y-pc[1],z-pc[2],0.5,3,-1);if(s[3]>0)cand.push({s,t:[x-pc[0],y-pc[1],z-pc[2]]});} /* a loose fit ranks false seats first, so the search is this fine from the start */
    cand.sort((a,c)=>c.s[0]-a.s[0]);const tops=[];for(const c of cand){if(tops.some(q=>Math.hypot(q.t[0]-c.t[0],q.t[1]-c.t[1],q.t[2]-c.t[2])<3))continue;tops.push(c);if(tops.length>=12)break;}
    if(typeof process!=="undefined"&&process.env.ASMDBG){const e=process.env.ASMDBG.split(',').map(Number);if(e.length===3){const near=cand.map((c,i)=>[Math.hypot(c.t[0]-e[0],c.t[1]-e[1],c.t[2]-e[2]),i,c]).sort((a,b)=>a[0]-b[0]).slice(0,5);console.log('coarse near expected',near.map(q=>q[0].toFixed(2)+' rank '+q[1]+' s '+q[2].s.map(x=>Math.round(x)).join('/')).join(' | '),'top',tops.slice(0,5).map(c=>c.t.map(x=>x.toFixed(1)).join(',')+' s '+c.s.map(x=>Math.round(x)).join('/')).join(' | '),'ncand',cand.length);}}
    let best=null;
    for(const c0 of tops){let cur={t:c0.t.slice(),s:null};
      for(const [h,tol] of [[0.2,0.5],[0.1,0.5],[0.05,0.45]]){const c=cur.t.slice();cur.s=score(c[0],c[1],c[2],tol);for(let dz=-3;dz<=3;dz++)for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){if(!dx&&!dy&&!dz)continue;const t=[c[0]+dx*h,c[1]+dy*h,c[2]+dz*h],s2=score(t[0],t[1],t[2],tol);if(s2[0]>cur.s[0])cur={s:s2,t};}}
      if(!best||cur.s[0]>best.s[0])best=cur;}
    if(!best)return null;
    if(typeof process!=="undefined"&&process.env.ASMDBG){const e=process.env.ASMDBG.split(',').map(Number);if(e.length===3){let bb=null;for(let dy=-3;dy<=3;dy+=0.25)for(let dz=-1.5;dz<=1.5;dz+=0.25)for(let dx=-0.75;dx<=0.75;dx+=0.25){const sc=score(e[0]+dx,e[1]+dy,e[2]+dz,0.45);if(!bb||sc[0]>bb[0][0])bb=[sc,dx,dy,dz];}console.log('near expected best',JSON.stringify(bb));}
      const c=[0,0,0,0,0,0];for(let k=0;k<np;k++){const q=Gp.at(pts[k*4]-best.t[0],pts[k*4+1]-best.t[1],pts[k*4+2]-best.t[2]);if(q>=0&&Gp.D[q]<0.45){c[pts[k*4+3]]++;if(k%7===0)console.log('touch',pts[k*4].toFixed(1),pts[k*4+1].toFixed(1),pts[k*4+2].toFixed(1),pts[k*4+3]);}}console.log('counts',c.join(' '));}
    if(typeof process!=="undefined"&&process.env.ASMDBG)console.log('found',best.t.join(' '),best.s.join(' '),'made area',mf.area.toFixed(1),'np',np);
    if(best.s[3]<8)return null;
    return {t:best.t,touch:best.s[1],sunk:best.s[2],lock:best.s[3],n:np};}

  /* Check the figure that came out, not only that each piece found a joint. Connector matching can
     report a tidy join for every limb and still produce a heap: on Robin it put both arms on the same
     side of the body, the calves inside the thighs, and the rigid legs up in the chest. A body has a
     shape, so test the shape. */
  const wbox=p=>[p.bb[0]+p.t[0],p.bb[1]+p.t[1],p.bb[2]+p.t[2],p.bb[3]+p.t[0],p.bb[4]+p.t[1],p.bb[5]+p.t[2]];
  const faults=()=>{
    if(!root.t)return ["the body was never placed"];
    const f=[],pl=P.filter(q=>q.t&&/arm|thigh|calf|leg|head/.test(q.role));
    const R=wbox(root),cx=(R[0]+R[3])/2,mid=(R[2]+R[5])/2;
    const pick=(role,sd)=>pl.find(q=>q.role===role&&sideOf(q.name)===sd);
    for(const role of ["arm","thigh","calf","leg"]){const L=pick(role,-1),G=pick(role,1);
      if(L&&G){const a=wbox(L),b=wbox(G);
        if(((a[0]+a[3])/2-cx)*((b[0]+b[3])/2-cx)>=0)f.push("both "+role+"s ended up the same side of the body");}}
    for(const q of pl){const w=wbox(q);
      if(q.role==="head"&&w[2]<mid)f.push("the head ended up below the middle of the body");
      if(q.role==="calf"){const th=pl.find(u=>u.role==="thigh"&&sideOf(u.name)===sideOf(q.name));
        if(th&&w[5]>wbox(th)[5]-1)f.push(q.name+" is not below its thigh");}
      /* a rigid leg reaches the hip by design, so measure it against its own thigh -- it is that thigh
         and calf in one piece, so the two should top out together -- and not against the body's middle */
      if(q.role==="leg"){const th=pl.find(u=>u.role==="thigh"&&sideOf(u.name)===sideOf(q.name));
        if(th&&Math.abs(w[5]-wbox(th)[5])>0.25*(w[5]-w[2]))f.push(q.name+" does not top out with its thigh");
        else if(!th&&w[5]>mid)f.push(q.name+" reaches up into the body");}}
    return f;};
  /* Laying a figure out from its own proportions. Less exact than a real joint and quite exact enough
     to paint from: what the photos need is each piece in its own place on the body, not a press fit. */
  const anatomy=()=>{
    const H=q=>q.bb[5]-q.bb[2],Wd=q=>q.bb[3]-q.bb[0];
    const lay=(q,x,y,top)=>{q.t=[x-(q.bb[0]+q.bb[3])/2,y-(q.bb[1]+q.bb[4])/2,top-q.bb[5]];};
    const sgn=q=>sideOf(q.name)===-1?1:sideOf(q.name)===1?-1:0; /* left goes +x, as a good join puts it */
    for(const q of P)if(q!==root&&/arm|thigh|calf|leg|head|pin/.test(q.role))q.t=null;
    root.t=[0,0,0];
    const R=wbox(root),cx=(R[0]+R[3])/2,cy=(R[1]+R[4])/2,W=R[3]-R[0];
    for(const q of P)if(q.role==="head")lay(q,cx,cy,R[5]+0.88*H(q));
    /* Joints overlap by a few millimetres, not by a third of a limb. Overlapping a thigh 10.6 mm up into
       the trunk put the tunic's red over the top third of both of Robin's thighs. The shoulder also sits
       well below the top of a torso, because the neck is part of that piece. */
    const TH=R[5]-R[2];
    for(const q of P)if(q.role==="arm"){const sd=sgn(q)||1;lay(q,cx+sd*(W/2+Wd(q)*0.40),cy,R[5]-0.15*TH);q.side=sd;}
    const tb={},hipTop=q=>R[2]+Math.min(4.0,0.12*H(q));
    for(const q of P)if(q.role==="thigh"){const sd=sgn(q)||1;lay(q,cx+sd*W*0.26,cy,hipTop(q));q.side=sd;tb[sd]=q.bb[2]+q.t[2];}
    for(const q of P)if(q.role==="calf"){const sd=sgn(q)||1;
      lay(q,cx+sd*W*0.26,cy,(tb[sd]!==undefined?tb[sd]:R[2]-0.7*TH)+Math.min(3.5,0.12*H(q)));q.side=sd;}
    for(const q of P)if(q.role==="leg"){const sd=sgn(q)||1;lay(q,cx+sd*W*0.26,cy,hipTop(q));q.side=sd;}
    let alt=1;for(const q of P)if(q.role==="pin"){const sd=alt;alt=-alt;
      lay(q,cx+sd*W*0.26,cy,(tb[sd]!==undefined?tb[sd]:R[2])+H(q)/2);}
  };
  {const f=faults();
   if(f.length){notes.push("the joints did not make a figure ("+f.slice(0,3).join("; ")+"), so the pieces were laid out by the body's own proportions instead");
     anatomy();
     const g=faults();if(g.length)notes.push("even laid out by proportion: "+g.slice(0,3).join("; "));}}
  /* feet on the floor, the body centered */
  const placed=P.map(p=>!!p.t),core=P.filter(p=>p.t&&variantOf[p.i]<0);
  const need=['head','arm'];const have=r=>core.some(p=>p.role===r),legs=core.some(p=>/thigh|leg/.test(p.role));
  if(!need.every(have)||!legs)return {ok:false,notes:notes.concat(["could not put the figure together: "+[!have('head')&&'head',!have('arm')&&'arms',!legs&&'legs'].filter(Boolean).join(', ')+" not placed"])};
  let z0=Infinity,xs=0,ys=0,m=0;for(const p of core){z0=Math.min(z0,p.bb[2]+p.t[2]);}
  {const p=root;xs=(p.bb[0]+p.bb[3])/2;ys=(p.bb[1]+p.bb[4])/2;}
  const T=P.map(p=>p.t?[p.mx*p.s,0,0,0, 0,p.s,0,0, 0,0,p.s,0, p.t[0]-xs,p.t[1]-ys,p.t[2]-z0,1]:null);
  return {ok:true,T,role:P.map(p=>p.role),variantOf,placed,notes};}
if(typeof module!=='undefined')module.exports={spcAssemble};
