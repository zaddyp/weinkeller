/* Fotos und eingescannte Rechnungen auf dem Gerät lesen: Blatt suchen und gerade ziehen, Schatten ausgleichen, Text erkennen (tesseract.js, Apache-2.0).
   Die Texterkennung (lib/ocr, rund 6 MB) lädt erst beim ersten Foto. Nichts verlässt das Gerät, das Foto wird nicht gespeichert.
   RechnungsFoto.items(quelle,fortschritt) → [{s,x,y,w,h}] in Punkten eines A4-Blatts, passend zu Rechnung.toLines */
(function(root){
'use strict';
const BASE='lib/ocr/';
let worker=null, ticker=null;
const SIMD=()=>{ try{ return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])); }catch(e){ return false; } };
function script(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>{ s.remove(); rej(Object.assign(new Error(src),{code:'offline'})); }; document.head.appendChild(s); }); }
function getWorker(){ return worker||(worker=(async()=>{ if(!root.Tesseract) await script(BASE+'tesseract.min.js');
  const u=f=>new URL(BASE+f,location.href).href;
  // Eigene Dateien statt CDN; cacheMethod none: der Service Worker hält sie bereits vor
  try{ const w=await root.Tesseract.createWorker(['deu','fra'],1,{workerPath:u('worker.min.js'),corePath:u(`tesseract-core${SIMD()?'-simd':''}-lstm.wasm.js`),langPath:u('').replace(/\/$/,''),gzip:true,cacheMethod:'none',workerBlobURL:false,logger:m=>{ if(m.status==='recognizing text'&&ticker) ticker(m.progress); },errorHandler:e=>console.warn(e)});
    await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',user_defined_dpi:'260'}); return w; }
  catch(e){ throw navigator.onLine===false||/fetch|network|load/i.test(String(e))?Object.assign(new Error(String(e)),{code:'offline'}):e; } })().catch(e=>{ worker=null; throw e; })); }
async function close(){ const w=worker; worker=null; if(w) try{ (await w).terminate(); }catch(e){} }

const canvas=(w,h)=>{ const c=document.createElement('canvas'); c.width=Math.round(w); c.height=Math.round(h); return c; };
async function toCanvas(src,max){ let im=src, url=''; if(src instanceof Blob){ url=URL.createObjectURL(src); im=new Image(); im.src=url; try{ await im.decode(); }catch(e){ URL.revokeObjectURL(url); throw Object.assign(new Error('bild'),{code:'image'}); } }
  const W=im.naturalWidth||im.width, H=im.naturalHeight||im.height, k=Math.min(1,max/Math.max(W,H)), c=canvas(W*k,H*k); c.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0,c.width,c.height); if(url) URL.revokeObjectURL(url); return c; }

/* Ecken des Blatts: grösste helle, zusammenhängende Fläche. null, wenn das Blatt das Bild füllt oder nicht klar zu erkennen ist */
function corners(c){ const k=360/Math.max(c.width,c.height), s=canvas(c.width*k,c.height*k), W=s.width,H=s.height, x=s.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(c,0,0,W,H);
  const d=x.getImageData(0,0,W,H).data, g=new Float32Array(W*H), hist=new Uint32Array(256); for(let i=0;i<g.length;i++){ const r=d[i*4],a=d[i*4+1],b=d[i*4+2]; g[i]=Math.max(0,.3*r+.59*a+.11*b-(Math.max(r,a,b)-Math.min(r,a,b))*.6); hist[g[i]|0]++; }
  let sum=0; for(let i=0;i<256;i++) sum+=i*hist[i]; let wB=0,sB=0,best=0,th=128; for(let i=0;i<256;i++){ wB+=hist[i]; if(!wB) continue; const wF=g.length-wB; if(!wF) break; sB+=i*hist[i]; const m=sB/wB-(sum-sB)/wF, v=wB*wF*m*m; if(v>best){ best=v; th=i; } }
  // Schrift schliessen: ein Punkt zählt als Blatt, wenn in der Nähe etwas Helles liegt; danach wieder um gleich viel schrumpfen
  const morph=(src,r,max)=>{ const o=new Uint8Array(W*H), t=new Uint8Array(W*H); for(let y=0;y<H;y++) for(let i=0;i<W;i++){ let v=max?0:1; for(let q=-r;q<=r;q++){ const j=i+q; const z=j<0||j>=W?0:src[y*W+j]; if(max?z:!z){ v=max?1:0; break; } } t[y*W+i]=v; } for(let i=0;i<W;i++) for(let y=0;y<H;y++){ let v=max?0:1; for(let q=-r;q<=r;q++){ const j=y+q; const z=j<0||j>=H?0:t[j*W+i]; if(max?z:!z){ v=max?1:0; break; } } o[y*W+i]=v; } return o; };
  // Mehrere Helligkeitsgrenzen: Ein Schatten quer übers Blatt teilt es sonst in zwei Flächen
  let pick=null; for(const f of [1.1,1,.88,.77,.67,.58,.5,.42]){ const q=quad(th*f); if(q&&(!pick||q.score>pick.score*1.03)) pick=q; } return pick&&pick.P;
  function quad(th){
    let m=new Uint8Array(W*H); for(let i=0;i<m.length;i++) m[i]=g[i]>th?1:0; m=morph(morph(m,4,true),6,false);
    const lab=new Int32Array(W*H), st=[]; let top=0, id=0, bid=0; for(let i=0;i<m.length;i++){ if(!m[i]||lab[i]) continue; id++; let n=0; st.push(i); lab[i]=id; while(st.length){ const p=st.pop(); n++; const px=p%W; for(const q of [px?p-1:-1,px<W-1?p+1:-1,p-W,p+W]) if(q>=0&&q<m.length&&m[q]&&!lab[q]){ lab[q]=id; st.push(q); } } if(n>top){ top=n; bid=id; } }
    if(top<W*H*.2) return null; const e=[[1e9],[-1e9],[-1e9],[1e9]]; // oben links, oben rechts, unten rechts, unten links
    for(let y=0;y<H;y++) for(let i=0;i<W;i++) if(lab[y*W+i]===bid){ const a=i+y,b=i-y; if(a<e[0][0]) e[0]=[a,i,y]; if(b>e[1][0]) e[1]=[b,i,y]; if(a>e[2][0]) e[2]=[a,i,y]; if(b<e[3][0]) e[3]=[b,i,y]; }
    const P=e.map(q=>[q[1],q[2]]), mx=P.reduce((a,p)=>a+p[0],0)/4,my=P.reduce((a,p)=>a+p[1],0)/4; let area=0; P.forEach((p,i)=>{ const q=P[(i+1)%4]; area+=p[0]*q[1]-q[0]*p[1]; }); area=Math.abs(area)/2;
    const L=P.map((p,i)=>Math.hypot(p[0]-P[(i+1)%4][0],p[1]-P[(i+1)%4][1])), even=(a,b)=>Math.min(a,b)/Math.max(a,b), fill=Math.min(top,area)/Math.max(top,area);
    if(fill<.9||area>W*H*.96||even(L[0],L[2])<.6||even(L[1],L[3])<.6) return null; // kein sauberes Viereck, oder das Blatt füllt das Bild
    const edge=P.filter(([a,b])=>a<8||b<8||a>W-9||b>H-9).length; return {score:area*fill**5*(edge>1?.7:1),P:P.map(([a,b])=>[(a+(a<mx?-2:3))/k,(b+(b<my?-2:3))/k])}; }
}
function homography(P,w,h){ // Zielrechteck → Quelle
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=P, dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1; const g=(sx*dy2-dx2*sy)/D,q=(dx1*sy-sx*dy1)/D;
  return [(x1-x0+g*x1)/w,(x3-x0+q*x3)/h,x0,(y1-y0+g*y1)/w,(y3-y0+q*y3)/h,y0,g/w,q/h]; }

/* Graubild in Lesegrösse: entzerrt, Papier überall gleich weiss */
function prepare(c,rot,skew,flat){ const P=flat?null:corners(c), len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]); let w=c.width,h=c.height, Q=P||[[0,0],[w,0],[w,h],[0,h]]; if(P){ w=Math.max(len(P[0],P[1]),len(P[3],P[2])); h=Math.max(len(P[0],P[3]),len(P[1],P[2])); }
  if(rot===90) Q=[Q[3],Q[0],Q[1],Q[2]]; if(rot===180) Q=[Q[2],Q[3],Q[0],Q[1]]; if(rot===270) Q=[Q[1],Q[2],Q[3],Q[0]]; if(rot===90||rot===270) [w,h]=[h,w];
  if(skew){ const cx=w/2,cy=h/2,q=Math.atan(skew),C=Math.cos(q),S=Math.sin(q); if(!P&&!rot) Q=Q.map(([a,b])=>[cx+(a-cx)*C-(b-cy)*S,cy+(a-cx)*S+(b-cy)*C]); }
  const k=Math.min(2150/w,3400/h), W=Math.round(w*k), H=Math.round(h*k), M=homography(Q,W,H), sw=c.width, sh=c.height, s=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,sw,sh).data, G=new Uint8Array(sw*sh); for(let i=0,j=0;i<G.length;i++,j+=4) G[i]=(s[j]*77+s[j+1]*150+s[j+2]*29)>>8;
  const o=new Uint8Array(W*H); for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const z=M[6]*x+M[7]*y+1, a=(M[0]*x+M[1]*y+M[2])/z, b=(M[3]*x+M[4]*y+M[5])/z; const ix=a<0?0:a>=sw-1?sw-2:a|0, iy=b<0?0:b>=sh-1?sh-2:b|0, fx=Math.min(1,Math.max(0,a-ix)), fy=Math.min(1,Math.max(0,b-iy)), p=iy*sw+ix; o[y*W+x]=(G[p]*(1-fx)+G[p+1]*fx)*(1-fy)+(G[p+sw]*(1-fx)+G[p+sw+1]*fx)*fy; }
  const B=48, bw=Math.ceil(W/B), bh=Math.ceil(H/B), bg=new Float32Array(bw*bh), hs=new Uint16Array(256); for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){ hs.fill(0); let n=0; for(let y=by*B;y<Math.min(H,(by+1)*B);y+=2) for(let x=bx*B;x<Math.min(W,(bx+1)*B);x+=2){ hs[o[y*W+x]]++; n++; } let t=n*.15,v=255; while(v>0&&(t-=hs[v])>0) v--; bg[by*bw+bx]=v; }
  const sm=new Float32Array(bw*bh); for(let y=0;y<bh;y++) for(let x=0;x<bw;x++){ let a=0,n=0; for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){ const X=x+i,Y=y+j; if(X>=0&&Y>=0&&X<bw&&Y<bh){ a+=bg[Y*bw+X]; n++; } } sm[y*bw+x]=Math.max(a/n,40); }
  const out=canvas(W,H), X=out.getContext('2d'), I=X.createImageData(W,H), d=I.data; for(let y=0;y<H;y++){ const v=Math.min(bh-1.001,Math.max(0,y/B-.5)), j=v|0, fy=v-j, j2=Math.min(bh-1,j+1); for(let x=0;x<W;x++){ const u=Math.min(bw-1.001,Math.max(0,x/B-.5)), i=u|0, fx=u-i, i2=Math.min(bw-1,i+1); const b=(sm[j*bw+i]*(1-fx)+sm[j*bw+i2]*fx)*(1-fy)+(sm[j2*bw+i]*(1-fx)+sm[j2*bw+i2]*fx)*fy; let g=o[y*W+x]/b; g=(g-.25)/.65; const p=(y*W+x)*4, q=g<=0?0:g>=1?255:g*255; d[p]=d[p+1]=d[p+2]=q; d[p+3]=255; } } X.putImageData(I,0,0); out.quad=!!P; return out; }

/* Häufige Lesefehler in Zahlen: O statt 0, l statt 1 */
function fix(s){ s=s.replace(/^[|\[\]{}_~—=]+|[|\[\]{}_~=]+$/g,''); if(/\d/.test(s)&&/^[\dOoQlI|SB.,'’`´:-]+$/.test(s)&&(s.match(/\d/g).length*2>=s.replace(/[.,'’]/g,'').length)) s=s.replace(/[OoQ]/g,'0').replace(/[lI|]/g,'1').replace(/S/g,'5').replace(/B/g,'8').replace(/:(?=\d\d$)/,'.'); return s.replace(/^(\d{2,3})c[lI1|]$/i,'$1cl'); }
async function run(c,rot,skew,flat){ const pg=prepare(c,rot,skew,flat), w=await getWorker(), {data}=await w.recognize(pg,{},{blocks:true,text:false}), L=(data.blocks||[]).flatMap(b=>b.paragraphs).flatMap(p=>p.lines).filter(l=>l.words.length);
  const W=L.flatMap(l=>l.words), n=W.reduce((a,t)=>a+t.text.length,0), conf=n?W.reduce((a,t)=>a+t.confidence*t.text.length,0)/n:0; const sl=L.map(l=>l.baseline).filter(b=>b&&b.x1-b.x0>pg.width*.25).map(b=>(b.y1-b.y0)/(b.x1-b.x0)).sort((a,b)=>a-b); return {pg,L,conf,n,m:sl.length?sl[sl.length>>1]:0,good:conf*n}; }
async function items(src,tick){ ticker=tick||null; const c=src instanceof Blob?await toCanvas(src,3600):src; let r=await run(c,0);
  if(r.pg.quad&&r.conf<82){ const t=await run(c,0,0,true); if(t.good>r.good*1.05) r=t; } // Blatt falsch erkannt?
  if(!r.pg.quad&&Math.abs(r.m)>.008){ const t=await run(c,0,r.m,true); if(t.good>r.good) r=t; } // schief fotografiert
  if(r.conf<55) for(const a of [90,270,180]){ const t=await run(c,a); if(t.conf>r.conf+8&&t.n>40) r=t; if(r.conf>=65) break; }
  const k=595/r.pg.width, m=r.m, out=[];
  // Verbleibende Neigung, die sich über das Blatt ändert (Foto schräg von der Seite)
  const F=r.L.map(l=>l.baseline).filter(b=>b&&b.x1-b.x0>r.pg.width*.12).map(b=>[(b.y0+b.y1)/2,(b.y1-b.y0)/(b.x1-b.x0)]).filter(f=>Math.abs(f[1]-m)<.06); let fa=m, fb=0; if(F.length>5){ const my=F.reduce((a,f)=>a+f[0],0)/F.length, ms=F.reduce((a,f)=>a+f[1],0)/F.length, vv=F.reduce((a,f)=>a+(f[0]-my)**2,0); fb=vv?F.reduce((a,f)=>a+(f[0]-my)*(f[1]-ms),0)/vv:0; fa=ms-fb*my; }
  for(const l of r.L){ const hs=l.words.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b), h=hs[hs.length>>1], b=l.baseline, s=b&&b.x1>b.x0?(b.y1-b.y0)/(b.x1-b.x0):0; for(const w of l.words){ const t=fix(w.text.trim()); if(!t||(w.confidence<25&&!/\d/.test(t))||/^[^\wÀ-ÿ€$%×&]+$/.test(t)&&t.length<3&&!/^[-–]$/.test(t)) continue; const x=w.bbox.x0, mx=(x+w.bbox.x1)/2, yb=b?b.y0+s*(mx-b.x0):w.bbox.y1, y=yb-(fa+fb*yb)*mx; out.push({s:t,x:x*k,y:y*k,w:(w.bbox.x1-x)*k,h:Math.max(5,h*k)}); } }
  ticker=null; return Object.assign(out,{conf:r.conf}); }
root.RechnungsFoto={items,close,prepare,toCanvas,corners};
})(window);
