/* PDF-Rechnungen auf dem Gerät lesen: Text aus der PDF holen (pdf.js), Positionen erkennen, mit dem Weinverzeichnis abgleichen.
   Nichts verlässt das Gerät. pdf.js (lib/pdf*.min.js, Mozilla, Apache-2.0) lädt erst beim ersten Einlesen.
   Rechnung.read(file)          → Zeilen [{page,y,words:[{s,x,x2}]}]
   Rechnung.parse(lines,katalog) → {dealer,date,currency,items,discount,shipping,sumOk,total} */
(function(root){
'use strict';
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const r2=n=>Math.round(n*100)/100;

/* ---------- PDF → Zeilen ---------- */
let loading=null;
function load(){ return loading||(loading=new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='lib/pdf.min.js'; s.onload=()=>{ root.pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js'; res(); }; s.onerror=()=>{ s.remove(); loading=null; rej(Object.assign(new Error('pdf.js'),{code:'offline'})); }; document.head.appendChild(s); })); }
let fotoLoad=null;
function foto(){ if(root.RechnungsFoto) return Promise.resolve(); return fotoLoad||(fotoLoad=new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='lib/rechnungsfoto.js'; s.onload=res; s.onerror=()=>{ s.remove(); fotoLoad=null; rej(Object.assign(new Error('foto'),{code:'offline'})); }; document.head.appendChild(s); })); }
/* Mehrere Dateien (Seiten) nacheinander; PDF-Seiten ohne Text gehen wie Fotos durch die Texterkennung. tick(seite,seiten,anteil) */
async function read(files,tick){
  const list=files instanceof Blob?[files]:[...files], out=[]; let page=0; out.ocr=false; out.conf=100;
  const see=async(src,n,of)=>{ await foto(); if(tick) tick(n,of,0); const it=await root.RechnungsFoto.items(src,p=>tick&&tick(n,of,p)); out.ocr=true; out.conf=Math.min(out.conf,it.conf); return it; };
  try{ for(let i=0;i<list.length;i++){ const f=list[i];
      if(/pdf/i.test(f.type)||/\.pdf$/i.test(f.name||'')){ for(const it of await pdf(f,see)) out.push(...toLines(it,++page)); }
      else out.push(...toLines(await see(f,i+1,list.length),++page)); } }
  finally{ if(root.RechnungsFoto) root.RechnungsFoto.close(); }
  return out;
}
async function pdf(file,see){
  await load();
  // isEvalSupported:false ist Pflicht: schützt vor Schadcode in präparierten PDFs (CVE-2024-4367)
  const task=root.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,verbosity:0});
  try{ const pdf=await task.promise, out=[], N=Math.min(pdf.numPages,20);
    for(let p=1;p<=N;p++){ const page=await pdf.getPage(p), vp=page.getViewport({scale:1}), tc=await page.getTextContent();
      const it=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>{ const [x,y]=vp.convertToViewportPoint(i.transform[4],i.transform[5]); return {s:i.str,x,y,w:i.width,h:i.height||Math.hypot(i.transform[2],i.transform[3])||9}; });
      if(it.reduce((a,i)=>a+i.s.length,0)<30){ const big=page.getViewport({scale:Math.min(2200/vp.width,3600/vp.height)}), c=document.createElement('canvas'); c.width=big.width; c.height=big.height; const x=c.getContext('2d',{willReadFrequently:true}); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); await page.render({canvasContext:x,viewport:big}).promise; out.push(await see(c,p,N)); c.width=0; }
      else out.push(it); page.cleanup(); }
    return out;
  } finally { task.destroy(); }
}
function toLines(items,page){
  const ls=[]; items.sort((a,b)=>a.y-b.y||a.x-b.x);
  for(const i of items){ const l=ls.length&&ls[ls.length-1]; if(l&&Math.abs(l.y-i.y)<=Math.max(2,i.h*.35)) l.it.push(i); else ls.push({y:i.y,it:[i]}); }
  return ls.map(l=>{ const words=[]; let last=null;
    for(const i of l.it.sort((a,b)=>a.x-b.x)){ const cw=i.w/Math.max(1,i.str?i.str.length:i.s.length); let pos=0;
      for(const part of i.s.split(/(\s+)/)){ if(part.trim()){ const x=i.x+pos*cw, x2=x+part.length*cw;
          if(last&&pos===0&&x-last.x2<i.h*.12&&x-last.x2>-i.h*.5) { last.s+=part; last.x2=x2; } else { last={s:part,x,x2}; words.push(last); } }
        pos+=part.length; } }
    return {page,y:l.y,words}; });
}

/* ---------- Zahlen, Jahrgang, Grösse ---------- */
const CUR=/^(chf|sfr\.?|fr\.?|eur|€|usd|\$)$/i;
function money(s){ s=s.replace(/^(chf|sfr\.?|fr\.?|eur|€)/i,'').replace(/(chf|eur|€)$/i,'').replace(/[*]$/,'');
  const m=/^(-?)(\d{1,3}(?:['’`´.,]\d{3})*|\d+)[.,](\d{2}|[–—-]{1,2})(-?)$/.exec(s); if(!m) return null;
  const v=+m[2].replace(/\D/g,'')+(/\d/.test(m[3])?+m[3]/100:0); return m[1]||m[4]==='-'&&/\d/.test(m[3])?-v:v; }
function vintageOf(t){ const Y=new Date().getFullYear(); const s=t.replace(/\b\d{1,2}\.\s?\d{1,2}\.\s?\d{4}\b/g,' ');
  for(const m of s.matchAll(/(^|[^\d.\-\/])((?:19[5-9]|20[0-4])\d)(?![\d\-\/]|[.,]\d)/g)) if(+m[2]<=Y) return +m[2]; return ''; }
const VOL=/(?:(\d{1,2})\s*(?:er\s*(?:karton|kiste|pack)?|[x×à]|fl\.?\s*(?:[x×à])?)\s*)?(?<![\d.,])(\d{1,3}(?:[.,]\d{1,3})?)\s*(cl|ml|dl|liter|litre|lt\.?|l)(?![a-zà-ÿ])/i;
function volumeOf(t){ const m=VOL.exec(t); if(m){ const v=+m[2].replace(',','.'), u=m[3].toLowerCase(); const l=u==='cl'?v/100:u==='ml'?v/1000:u==='dl'?v/10:v; if(l>=.1&&l<=18) return {v:r2(l*10)/10===r2(l)?r2(l):Math.round(l*1000)/1000,pack:+m[1]||0}; }
  if(/\bjeroboam\b/i.test(t)) return {v:3,pack:0}; if(/\bmagnum\b/i.test(t)) return {v:1.5,pack:0};
  const k=/(\d{1,2})\s*er[\s-]*(?:karton|kiste|pack|holzkiste)|(?:karton|kiste)\s*(?:à|zu|mit)?\s*(\d{1,2})\s*(?:fl|flaschen|stk)/i.exec(t); return {v:0,pack:k?+(k[1]||k[2]):0}; }

/* ---------- Zeilenarten ---------- */
const TOTAL=/^(?:(?:rechnungs|gesamt|end|waren|zwischen|netto|brutto|sub|zahl)[\s-]?(?:total|betrag|summe|wert)|total|summe|betrag|gesamt|subtotal|montant|sous-total|totale|zu bezahlen|zu zahlen|amount due|grand total|net a payer)/;
const TAX=/^(?:inkl\.?|exkl\.?|zzgl\.?|davon|enthaltene)?\s*(?:\d+[.,]\d+\s*%\s*)?(?:mwst|mehrwertsteuer|mwst\.|ust|tva|iva|vat|steuer)/;
const SHIP=/^(?:versand|porto|liefer|transport|verpackung|fracht|frais|livraison|shipping|mindermenge|expedition|zustellung|post(?:pac|versand)|kleinmengen)/;
const DISC=/^(?:-?\d+[.,]?\d*\s*%\s*)?(?:[a-z]*rabatt|gutschein|aktionsrabatt|skonto|nachlass|remise|rabais|discount|bon\b|voucher|ermassigung|vergunstigung|treue)/;
const OTHER=/^(?:ubertrag|saldo|rundung|zahlbar|zahlung|wahrung|iban|konto|vorauszahlung|anzahlung|bezahlt|twint|kreditkarte|visa|mastercard|seite|page|kunden|rechnung|auftrag|bestell|datum|gebuhr|referenz|esr|bank|telefon|tel\b|report|punkte)/;
const NOTWINE=/(oliven|essig|aceto|\bbier\b|\bbeer\b|glaser|\bglas\b|korkenzieher|tragtasche|geschenk(?:karte|papier|verpackung|box)|karaffe|dekanter|decanter|mineralwasser|holzkiste leer|chips|degustation|eintritt|\bbuch\b|abo\b|kapselheber|kuhler)/;
const WINE=/\b(aoc|aop|ac|doc|docg|doca|do|igt|igp|vdp|vino|vin|wein|rotwein|weisswein|schaumwein|champagne|prosecco|cava|cremant|grappa|barolo|barbaresco|brunello|amarone|rioja|ribera|primitivo|chianti|merlot|syrah|shiraz|malbec|pinot|cabernet|tempranillo|nebbiolo|barbera|sangiovese|zinfandel|gamay|dole|fendant|chardonnay|riesling|sauvignon|chateau|domaine|bodegas?|tenuta|cantina|weingut|riserva|reserva|crianza|cuvee|magnum|brut)\b/;
const HEAD={qty:/^(menge|anzahl|anz\.?|qty|quantity|quantite|qte|stk\.?|stuck|flaschen|fl\.?)$/,unit:/^(preis|einzelpreis|e-?preis|stuckpreis|preis\/.*|prix|price|ep|stk\.?-?preis|a)$/,sum:/^(total|betrag|gesamt|gesamtpreis|summe|gesamtbetrag|montant|amount|g-?preis|positionstotal)$/,desc:/^(bezeichnung|artikel|beschreibung|artikelbezeichnung|produkt|wein|text|designation|description|article|item|artikelbeschreibung)$/,art:/^(art\.?-?(nr|no)\.?|artikel-?(nr|nummer)\.?|art\.?|nr\.?|pos\.?|position|artikelnummer|ref\.?)$/,other:/^(jahrgang|jg\.?|inhalt|grosse|volumen|rabatt|mwst\.?|einheit|me|%|format|millesime)$/};
function header(l){ const h={}; let n=0; for(const w of l.words){ const t=norm(w.s).replace(/[:()]/g,''); for(const k in HEAD) if(HEAD[k].test(t)&&!(k in h)){ h[k]=w; n++; break; } }
  return n>=2&&(h.desc||h.qty)&&!l.words.some(w=>money(w.s)!=null)?h:null; }
const txt=l=>l.words.map(w=>w.s).join(' ');
function kind(l){ const t=norm(txt(l)).replace(/^[\s*+\-–:]+/,'').replace(/^(chf|eur)\s+/,''); return TOTAL.test(t)?'total':TAX.test(t)?'tax':SHIP.test(t)?'ship':DISC.test(t)?'disc':OTHER.test(t)?'other':''; }

/* Menge, Einzelpreis und Betrag einer Zeile über die Rechnung Menge × Preis = Betrag bestimmen */
function solve(l,head,ocr){
  const W=l.words, am=[], qs=[], pct=[];
  W.forEach((w,i)=>{ const nx=W[i+1]?W[i+1].s:'', pc=/^-?(\d{1,2}(?:[.,]\d{1,2})?)\s*%$/.exec(w.s)||(nx==='%'&&/^-?(\d{1,2}(?:[.,]\d{1,2})?)$/.exec(w.s));
    if(pc){ pct.push({v:+pc[1].replace(',','.'),i}); if(nx==='%') pct[pct.length-1].j=i+1; return; }
    const liq=/^(l|lt\.?|liter|litre|cl|dl|ml)$/i.test(nx);
    const q=/^(\d{1,3})(?:[.,]0{1,3})?(x|×|fl\.?|stk\.?|st\.?|btl\.?|flaschen)?$/i.exec(w.s); if(q&&+q[1]>0&&!liq) qs.push({v:+q[1],i,u:!!q[2]||/^(x|×|fl\.?|flaschen?|stk\.?|stück|st\.?|btl\.?|bt\.?|pce\.?|ktn\.?|karton)$/i.test(nx)});
    const m=money(w.s); if(m!=null&&!liq&&!/^(0[.,]75|0[.,]70)$/.test(w.s)) am.push({v:m,i,x:(w.x+w.x2)/2}); });
  if(!am.length) return null;
  // Foto: übersehener Dezimalpunkt (1990 statt 19.90), zählt nur, wenn die Rechnung damit aufgeht
  const loose=ocr?W.map((w,i)=>/^\d{3,6}$/.test(w.s)&&!(vintageOf(w.s)&&!(head&&(near({i},'unit')||near({i},'sum'))))&&i>W.length/3?{v:+w.s/100,i,loose:1}:null).filter(Boolean):[];
  const all=[...am,...loose];
  function near(a,k){ return head&&head[k]&&Math.abs(((W[a.i].x+W[a.i].x2)/2)-((head[k].x+head[k].x2)/2))<28; }
  let best=null; const put=(s,o)=>{ if(!best||s>best.s) best={s,...o}; };
  const ok=(a,b)=>Math.abs(a-b)<=Math.max(.021,.0006*b);
  for(const q of qs) for(const u of all) for(const t of all){ if(u.loose&&t.loose) continue; if(u===t||q.i===u.i||q.i===t.i||t.v<=0||u.v<=0||u.i>t.i) continue; const g=q.v*u.v; let s=0, extra=[];
      if(ok(g,t.v)) s=u.loose||t.loose?6.5:10; else if(!u.loose&&!t.loose) { const p=pct.find(p=>p.v>0&&p.v<90&&Math.abs(g*(1-p.v/100)-t.v)<=.06); if(p) s=8; else { const r=am.find(r=>r!==u&&r!==t&&r.v&&ok(g-Math.abs(r.v),t.v)); if(r){ s=6; extra=[r.i]; }
          else { const n=am.find(n=>n!==u&&n!==t&&n.v>0&&n.v<u.v&&ok(q.v*n.v,t.v)); if(n){ s=7; extra=[n.i]; } } } }
      if(!s) continue; if(near(q,'qty')) s+=1; if(q.u) s+=.6; if(near(u,'unit')) s+=.5; if(near(t,'sum')) s+=.5; s+=q.i>0?.1:0; put(s,{q:q.v,total:t.v,used:[q.i,u.i,t.i,...extra],sure:true}); }
  if(!best&&am.length>1){ const [u,t]=am.slice(-2), n=t.v/u.v; if(u.v>0&&n>1&&n<=120&&Math.abs(n-Math.round(n))<.0005*n+.0001&&(ocr||!qs.some(q=>near(q,'qty')||q.u))) put(4,{q:Math.round(n),total:t.v,used:[u.i,t.i],sure:!ocr}); }
  if(!best){ const pos=am.filter(a=>a.v>0); if(!pos.length) return null; const t=pos[pos.length-1];
    const q=qs.find(q=>near(q,'qty'))||qs.find(q=>q.u)||(head&&head.qty?null:qs.filter(q=>q.i!==t.i&&W[q.i].s.length<3).sort((a,b)=>a.i-b.i)[0]);
    const n=q&&q.i!==t.i?q.v:1, two=pos.length>1&&pos[pos.length-2].v===t.v;
    const unit=near(t,'unit')&&!near(t,'sum'); put(1,{q:n,total:unit?n*t.v:t.v,used:[t.i,...(q&&q.i!==t.i?[q.i]:[]),...(two?[pos[pos.length-2].i]:[])],sure:n===1||unit||near(t,'sum'),lone:pos.length===1&&n>1&&!unit&&!near(t,'sum')?t.v:0}); }
  best.used=new Set([...best.used,...am.map(a=>a.i),...pct.flatMap(p=>p.j?[p.i,p.j]:[p.i])]); return best;
}
/* Weinname aus den übrigen Wörtern einer Zeile */
function clean(words,used,head){
  let ws=words.map((w,i)=>({...w,i})).filter(w=>!(used&&used.has(w.i))&&!CUR.test(w.s));
  const code=w=>/^#?\d{4,}([-./]\w+)*$/.test(w.s)&&!vintageOf(w.s)||/^(?=.*\d)[A-Z]{1,5}[-.]?\d{3,}[A-Z\d.-]*$/i.test(w.s)||/^\d{1,3}[.)]?$/.test(w.s)||/^\d{2,}[-.]\d[\d.-]+$/.test(w.s);
  const cut=head&&head.desc&&(!head.art||head.art.x<head.desc.x)?head.desc.x-4:null;
  if(cut!=null&&ws.some(w=>w.x>=cut)) ws=ws.filter(w=>w.x>=cut||!code(w));
  while(ws.length&&code(ws[0])) ws.shift(); 
  let t=ws.map(w=>w.s).join(' ');
  t=t.replace(new RegExp(VOL.source,'ig'),' ').replace(/\b\d{1,2}([.,]\d)?\s*%\s*(vol\.?)?/ig,' ').replace(/(^|\s)(?:jg\.?|jahrgang:?|millésime)?\s*(?:19[5-9]|20[0-4])\d(?=\s|,|$)/ig,' ')
    .replace(/(^|\s)(?:fl\.?|flaschen?|stk\.?|stück|btl\.?|karton|ktn\.?|kiste|(?:3|6|12|24)er)(?=[\s,]|$)/ig,' ').replace(/(^|\s)(?:art\.?-?(?:nr|no)\.?|artikel-?(?:nr|nummer))[.:]?\s*\S+/ig,' ').replace(/(^|\s)(?:rotwein|weisswein|inhalt:?|x|×|à|jahrgang:?|jg\.)(?=[\s,]|$)/ig,' ')
    .replace(/\(\s*\)/g,' ').replace(/\s+/g,' ').replace(/\s+,/g,',').replace(/(,\s*)+/g,', ').replace(/[\s,]+(?:à|zu|@)$/i,'').replace(/^[\s,;:|·\/–-]+|[\s,;:|·\/–-]+$/g,'');
  return t;
}
const letters=t=>(t.match(/[a-zà-ÿ]/ig)||[]).length;

/* ---------- Kopfangaben ---------- */
const MON={jan:1,feb:2,mar:3,apr:4,mai:5,may:5,jun:6,jui:6,jul:7,aug:8,aou:8,sep:9,okt:10,oct:10,nov:11,dez:12,dec:12};
function dateIn(t){ let m=/\b(\d{1,2})[.\/]\s?(\d{1,2})[.\/]\s?(20\d{2}|\d{2})\b/.exec(t), y,mo,d; if(m){ d=+m[1]; mo=+m[2]; y=+m[3]; if(y<100) y+=2000; }
  else if((m=/\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(t))){ y=+m[1]; mo=+m[2]; d=+m[3]; }
  else if((m=/\b(\d{1,2})\.?\s+([a-zà-ÿ]{3,9})\.?\s+(20\d{2})\b/i.exec(t))){ d=+m[1]; y=+m[3]; const k=norm(m[2]); mo=k.startsWith('juil')?7:MON[k.slice(0,3)]; }
  if(!m||!mo||mo>12||!d||d>31||y<2000||y>new Date().getFullYear()+1) return ''; return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
function dateOf(T){ for(const re of [/rechnungsdatum|date de (la )?facture|invoice date/,/bestelldatum|kaufdatum|auftragsdatum|order date/,/\bdatum\b|\bdate\b/]) for(let i=0;i<T.length;i++){ const n=norm(T[i]), k=n.search(re); if(k<0) continue; const d=dateIn(T[i].slice(k))||dateIn(T[i+1]||'')||dateIn(T[i]); if(d) return d; }
  for(const t of T) if(!/f[äa]llig|zahlbar|liefer|échéance|due/i.test(t)){ const d=dateIn(t); if(d) return d; } return ''; }
const SITE={'Mövenpick Wein':['moevenpick-wein','movenpick wein','movenpick'],'Riem & Daepp':['riemdaepp','riem, daepp','riem & daepp'],'Martel':['martel.ch','martel ag'],'Schuler':['schuler.ch','schuler st. jakob','st. jakobskellerei'],'Flaschenpost':['flaschenpost'],'Denner':['denner.ch','denner'],'Galaxus':['galaxus','digitec'],'Aldi':['aldi suisse','aldi-suisse'],'Lidl':['lidl'],'Coop':['coop.ch','mondovino','coop genossenschaft'],'Cascina Cerutti':['cascina cerutti'],'Cascina Principe':['cascina principe'],'Valduero':['valduero']};
function dealerOf(T,katalog){ const all=norm(T.join('\n')); let best=null;
  for(const k in SITE) for(const s of SITE[k]){ const i=all.search(new RegExp('(^|[^a-z])'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![a-z])')); if(i>=0&&(!best||i<best.i)) best={i,k}; }
  if(best) return best.k;
  const D=new Set((katalog||[]).map(x=>x.dealer).filter(d=>d&&norm(d).length>6)); let hit='', at=1e9; for(const d of D){ const i=all.indexOf(norm(d)); if(i>=0&&i<at){ at=i; hit=d; } } if(hit) return hit;
  const f=T.slice(0,25).find(t=>/\b(AG|GmbH|SA|Sàrl|S\.A\.|KLG)\b|weinhandlung|weingut|vinothek|kellerei|weinbau|\bcave\b|\bdomaine\b/i.test(t)&&t.length<70); return f?f.split(/\s+[|·•]\s+|,\s|\s{2,}/)[0].trim():''; }

/* ---------- Art und Land schätzen ---------- */
const T_SP=/\b(champagne|champagner|prosecco|spumante|cava|cremant|sekt|franciacorta|brut|schaumwein|frizzante|metodo classico|moscato d'asti|trentodoc)\b/, T_GR=/\b(grappa|marc|cognac|armagnac|whisky|whiskey|gin|rum|kirsch|obstbrand|acquavite|brandy)\b/, T_DO=/\b(sauternes|passito|vin santo|recioto|porto|port|tokaji|eiswein|beerenauslese|trockenbeerenauslese|susswein|dessertwein|moscatel|banyuls|ausbruch)\b/, T_RO=/\b(rose|rosato|rosado|oeil de perdrix|cerasuolo d'abruzzo)\b/,
  T_WE=/\b(weisswein|weiss|blanc|bianco|blanco|white|chardonnay|riesling|sauvignon blanc|heida|paien|arvine|fendant|chasselas|gutedel|johannisberg|silvaner|sylvaner|muller-thurgau|pinot gri[sg]i?o?|pinot bianco|weissburgunder|grauburgunder|viognier|gewurztraminer|veltliner|arneis|gavi|lugana|soave|verdejo|albarino|chablis|sancerre|pouilly|vermentino|rauschling|epesses|dezaley|saint-saphorin|st-saphorin|fechy|rueda|falanghina|greco|fiano|pecorino|roussanne|marsanne|humagne blanche|amigne|completer|chenin|verdicchio|vernaccia|timorasso)\b/, T_RT=/\b(rotwein|rosso|rouge|tinto|red|rot|noir|nero)\b/;
function typeOf(t){ t=norm(t).replace(/blanc de (noirs?|blancs?)/g,'brut'); return T_GR.test(t)?'grappa':T_SP.test(t)?'spumante':T_DO.test(t)?'dolce':T_RO.test(t)?'rosato':T_RT.test(t)&&!/weisswein/.test(t)?'rosso':T_WE.test(t)?'bianco':''; }
const LAND=[['CH',/\b(schweiz|suisse|svizzera|wallis|valais|waadt|vaud|tessin|ticino|graubunden|lavaux|neuchatel|geneve)\b/],['ITA',/\b(italien|italia|italie|italy|piemont|piemonte|toskana|toscana|veneto|puglia|apulien|sizilien|sicilia|sardinien|sardegna|abruzzo|docg|igt|friuli|umbria|barolo|chianti|valpolicella)\b/],['ESP',/\b(spanien|espagne|espana|spain|rioja|ribera del duero|priorat|doca|rueda|toro|jumilla|penedes|mallorca)\b/],['FRA',/\b(frankreich|france|bordeaux|burgund|bourgogne|rhone|champagne|languedoc|loire|alsace|elsass|provence|medoc|pauillac|saint-emilion|st-emilion|beaujolais)\b/],['PRT',/\b(portugal|douro|alentejo|dao)\b/],['DEU',/\b(deutschland|allemagne|germany|pfalz|mosel|rheingau|rheinhessen|baden)\b/],['AUT',/\b(osterreich|autriche|austria|wachau|burgenland|kamptal)\b/],['USA',/\b(usa|kalifornien|california|napa|sonoma)\b/],['ARG',/\b(argentinien|argentina|mendoza)\b/],['CHL',/\b(chile|maipo|colchagua)\b/],['ZAF',/\b(sudafrika|south africa|stellenbosch)\b/],['AUS',/\b(australien|australia|barossa)\b/],['NZL',/\b(neuseeland|new zealand|marlborough)\b/]];
const landOf=t=>{ t=norm(t); const h=LAND.find(([,re])=>re.test(t)); return h?h[0]:''; };

/* ---------- Abgleich mit dem Verzeichnis: seltene Wörter zählen mehr ---------- */
const STOP=new Set('de di la le les el the et and und du des del della dello da do a e y i d l of vom von der die das mit rotwein weisswein wein cl bio vin vino fl karton kiste flasche flaschen inhalt jahrgang'.split(' '));
const ALIAS={st:'saint',ste:'saint',cht:'chateau',ch:'chateau',dom:'domaine',graubunden:'graubunden'};
const toks=s=>[...new Set(norm(s).replace(/['’`´]/g,' ').replace(/[^a-z0-9]+/g,' ').split(' ').map(t=>ALIAS[t]||t).filter(t=>t.length>1&&!STOP.has(t)&&!/^\d+$/.test(t)))];
function index(katalog){ if(katalog._ri) return katalog._ri; const df=new Map(), post=new Map(), rows=katalog.map((x,i)=>{ const n=toks(x.name), p=toks(x.producer), a=toks(x.appellation), all=new Set([...n,...p]); for(const t of all){ df.set(t,(df.get(t)||0)+1); (post.get(t)||post.set(t,[]).get(t)).push(i); } return {x,all,app:new Set(a)}; });
  const N=rows.length||1, idf=t=>Math.log(1+N/((df.get(t)||0)+1)); rows.forEach(r=>{ const n=new Set(toks(r.x.name)); r.w=0; r.prod=[]; r.all.forEach(t=>{ r.w+=idf(t); if(!n.has(t)) r.prod.push(t); }); r.pw=r.prod.reduce((a,t)=>a+idf(t),0); });
  const ix={rows,post,idf,df}; Object.defineProperty(katalog,'_ri',{value:ix,configurable:true}); return ix; }
/* Widerspruch: Riserva gegen Crianza, andere Lage, andere Traube … Solche Treffer schlägt die App vor, übernimmt sie aber nicht von selbst. */
const QUAL=new Set('riserva reserva crianza superiore gran grand selezione blanc blanco bianco blanche rouge rosso tinto rose rosato rosado noir brut extra dry sec demi magnum passito ripasso'.split(' '));
const SOFT=new Set('aoc aop ac doc docg doca do dop igt igp vdp cru classe 1er 2eme 3eme 4eme 5eme 1ere 2e premier chateau domaine bodega bodegas tenuta cantina azienda agricola weingut vineyard vineyards winery estate family champagne'.split(' '));
function clash(it,main,more,r){ const R=[...main,...more], has=(t,l)=>l.some(u=>u===t||u.length>2&&t.startsWith(u)||t.length>2&&u.startsWith(t)), C=[...r.all,...r.app];
  const a=[...main].filter(t=>!has(t,C)), b=toks(r.x.name).filter(t=>!has(t,R)&&!r.prod.includes(t)); if([...a,...b].some(t=>QUAL.has(t))) return true;
  const nr=t=>(norm(t).match(/\b\d{1,3}\b/g)||[]).join(), na=nr(it.name), nb=nr(r.x.name.replace(new RegExp(VOL.source,'ig'),' ')); if(na&&nb&&na!==nb) return true;
  const D=toks([r.x.description,r.x.region,r.x.producer].join(' ')); return b.some(t=>!SOFT.has(t))||a.some(t=>!SOFT.has(t)&&!has(t,D)); }
function match(it,katalog,dealer){ if(!katalog||!katalog.length) return null; const ix=index(katalog);
  const main=new Set(toks(it.name)), more=new Set(toks(it.more).filter(t=>!main.has(t))), sc=new Map();
  for(const set of [main,more]) for(const t of set){ const p=ix.post.get(t); if(!p) continue; const w=ix.idf(t); for(const i of p) sc.set(i,(sc.get(i)||0)+w); }
  const c=[]; const codes=(it.raw.match(/\d[\d-]{4,}\d/g)||[]).map(s=>s.replace(/\D/g,''));
  for(const [i,s] of sc){ const r=ix.rows[i], x=r.x, noProd=r.prod.length>0&&!r.prod.some(t=>main.has(t)||more.has(t)), rw=noProd?r.w-r.pw*.7:r.w; if(s/rw<.45) continue; if(x.type&&it.type&&x.type!==it.type&&!(['spumante','bianco','dolce'].includes(x.type)&&['spumante','bianco','dolce'].includes(it.type))) continue;
    let wr=0; main.forEach(t=>{ wr+=r.all.has(t)||!r.app.has(t)?Math.min(ix.idf(t),7):0; }); more.forEach(t=>{ if(r.all.has(t)) wr+=ix.idf(t); else if(!r.app.has(t)&&ix.df.has(t)) wr+=ix.idf(t)*.12; });
    let v=2*s/(rw+Math.max(wr,.01)); if(v>1) v=1;
    const same=dealer&&(x.source===dealer||x.dealer===dealer), id=String(x.id).replace(/^\w+-/,'').replace(/-ch-.*$/,'').replace(/\D/g,'');
    if(same) v+=.06; if(it.vintage&&x.vintage) v+=+x.vintage===it.vintage?.04:-.01; if(it.volume&&x.volume) v+=Math.abs(x.volume-it.volume)<.06?.01:-.03;
    if(+x.price>0&&it.unit>0){ const q=it.unit/x.price; v+=q>.8&&q<1.25?.04:q<.35||q>3?-.05:0; }
    const code=!!(same&&id.length>4&&codes.includes(id)); if(code) v+=.6;
    c.push([v,x,r,code,!noProd||same]); }
  c.sort((a,b)=>b[0]-a[0]); if(!c.length||c[0][0]<.62) return null;
  const key=r=>[...r.all].sort().join(' '), k0=key(c[0][2]), o=c.find(z=>key(z[2])!==k0);
  return {x:c[0][1],score:c[0][0],code:c[0][3],sure:c[0][3]||c[0][0]>=.84&&!!c[0][4]&&(!o||c[0][0]-o[0]>=.035)&&!clash(it,main,more,c[0][2])}; }

/* ---------- Hauptfunktion ---------- */
function parse(lines,katalog){
  const T=lines.map(txt), rows=[], sp=[]; let head=null; const heads=new Map();
  lines.forEach((l,i)=>{ const h=header(l); if(h){ head=h; heads.set(i,h); return; } l.head=head;
    const k=kind(l); if(k){ const a=l.words.map(w=>money(w.s)).filter(v=>v!=null); sp.push({i,k,a}); return; }
    const s=solve(l,head,lines.ocr); if(s) rows.push({i,l,s}); });
  const special=new Set([...sp.map(s=>s.i),...heads.keys()]);
  // Zeilen ohne Betrag gehören zur Position darüber oder darunter: am grösseren Abstand trennen
  rows.forEach(r=>{ r.pre=[]; r.post=[]; });
  rows.forEach((r,n)=>{ const nx=rows[n+1], end=nx&&nx.l.page===r.l.page?nx.i:lines.length, mid=[]; for(let j=r.i+1;j<end&&!special.has(j)&&lines[j].page===r.l.page;j++) mid.push(j);
    const toNext=nx&&end===nx.i&&r.i+mid.length+1===nx.i, seq=[r.i,...mid,...(toNext?[nx.i]:[])], g=seq.slice(1).map((j,k)=>lines[j].y-lines[seq[k]].y);
    if(!mid.length) return; const mn=Math.min(...g), mx=Math.max(...g); let cut=mid.length;
    if(toNext){ if(mx>mn*1.25) cut=g.lastIndexOf(mx); else if(letters(clean(r.l.words,r.s.used,r.l.head))>=3&&letters(clean(nx.l.words,nx.s.used,nx.l.head))<3) cut=mid.length-1; }
    else { cut=0; while(cut<mid.length&&cut<4&&g[cut]<=Math.max(mn*1.3,1)&&g[cut]<24) cut++; }
    r.post=mid.slice(0,Math.min(cut,5)); if(toNext) nx.pre=mid.slice(cut).slice(-3); });
  rows.forEach((r,n)=>{ const prev=rows[n-1]; if(prev&&prev.l.page===r.l.page||r.pre.length) return; const empty=letters(clean(r.l.words,r.s.used,r.l.head))<3; let y=r.l.y;
    for(let j=r.i-1;j>=0&&r.pre.length<3&&lines[j].page===r.l.page&&!special.has(j);j--){ const d=y-lines[j].y; if(d>(empty?26:16)) break; let hd=false; for(let k=j-1;k>=0&&lines[k].page===r.l.page;k--) if(heads.has(k)){ hd=true; break; } if(!hd&&!(empty&&!r.pre.length)) break; r.pre.unshift(j); y=lines[j].y; } });
  const dealer=dealerOf(T.filter((t,i)=>!rows.some(r=>r.i===i||r.pre.includes(i)||r.post.includes(i))),katalog), date=dateOf(T);
  const cur=/€|\bEUR\b/.test(T.join(' '))&&!/\bCHF\b|\bSFr\b|\bFr\./.test(T.join(' '))?'EUR':'CHF';
  const items=rows.map(r=>{ const parts=[...r.pre.map(j=>[lines[j].words,null]),[r.l.words,r.s.used],...r.post.map(j=>[lines[j].words,null])];
    const raw=parts.map(([w])=>w.map(z=>z.s).join(' ')).join(' \n '), named=parts.map(([w,u])=>clean(w,u,r.l.head)).filter(t=>letters(t)>=3);
    const vText=parts.map(([w,u])=>w.filter((z,i)=>!(u&&u.has(i))).map(z=>z.s).join(' ')).join(' \n ');
    const vol=volumeOf(parts.map(([w])=>w.map(z=>z.s).join(' ')).join(' \n ')); const it={i:r.i,raw,name:named[0]||'',more:named.slice(1).join(' '),vintage:vintageOf(vText),volume:vol.v,q:r.s.q,total:r.s.total,sure:r.s.sure,type:typeOf(named.join(' ')+' '+(/rotwein/i.test(raw)?'rotwein':/weisswein/i.test(raw)?'weisswein':'')),country:landOf(named.join(' '))};
    it.unit=it.total/it.q; const pr=named.slice(1).find(t=>/^(weingut|domaine|château|chateau|cantina|bodegas?|tenuta|azienda|cave|kellerei|podere|fattoria|castello)\b/i.test(t)); it.producer=pr&&pr.length<50?pr:'';
    let m=match(it,katalog,dealer);
    const fits=u=>m&&+m.x.price>0&&u/m.x.price>.55&&u/m.x.price<1.6;
    if(r.s.lone&&fits(r.s.lone)&&!fits(it.unit)){ it.total=r.s.lone*it.q; it.unit=r.s.lone; }
    if(vol.pack>1&&(fits(it.unit/vol.pack)&&!fits(it.unit)||(!fits(it.unit)&&it.q%vol.pack))){ it.q*=vol.pack; it.unit=it.total/it.q; m=match(it,katalog,dealer)||m; }
    if(m&&m.code&&!it.vintage&&m.x.vintage) it.vintage=+m.x.vintage; // gleiche Artikelnummer: Jahrgang steht im Verzeichnis
    const n=norm(raw); it.match=m; it.wine=letters(it.name)>=3&&!NOTWINE.test(n)&&!!(it.vintage||it.volume||(m&&m.sure)||WINE.test(n)); return it; }).filter(it=>letters(it.name)>=3);
  // Rabatte: zwischen den Positionen gilt er für den Wein darüber, danach für alle Weine
  let global=0; const lastI=items.length?items[items.length-1].i:0; let shipping=0; const seen=new Set();
  for(const s of sp){ if(!s.a.length) continue; const v=Math.abs(s.a[s.a.length-1]);
    if(s.k==='ship'&&s.i>(items[0]?items[0].i:0)) shipping+=v;
    if(s.k==='disc'){ const prev=items.filter(t=>t.i<s.i).pop(); if(!prev) continue; if(s.i<lastI&&v<prev.total){ prev.total=r2(prev.total-v); prev.disc=true; } else if(!seen.has(v)){ seen.add(v); global+=v; } } }
  const sum=r2(items.reduce((a,t)=>a+t.total,0)), totals=sp.filter(s=>s.k==='total').flatMap(s=>s.a).filter(v=>v>0), eq=v=>totals.some(t=>Math.abs(t-v)<=.06);
  // Rabatt nur einrechnen, wenn die Rechnung damit aufgeht oder keine Kontrolle möglich ist
  let discount=0; if(global&&global<sum*.7&&(eq(sum-global)||eq(sum-global+shipping)||!totals.length)) discount=r2(global);
  const f=discount?1-discount/sum:1; items.forEach(t=>{ t.price=r2(t.total*f/t.q); });
  const sumOk=!totals.length?null:eq(sum)||eq(sum-global)||eq(sum+shipping)||eq(sum-global+shipping);
  return {dealer,date,currency:cur,items,discount,shipping:r2(shipping),sum,sumOk,total:totals.length?Math.max(...totals):0,empty:T.join('').replace(/\s/g,'').length<40};
}
root.Rechnung={read,parse,toLines,_:{money,vintageOf,volumeOf,match,toks}};
})(typeof window!=='undefined'?window:globalThis);
