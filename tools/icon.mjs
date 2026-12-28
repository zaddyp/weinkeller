// Schreibt icons/ aus dem Standardsymbol der App (appSvg in index.html).
// Aufruf: NODE_PATH_PLAYWRIGHT=<Ordner mit playwright>/ node tools/icon.mjs
// Die Schrift Inter muss installiert sein (nächste Verwandte der iPhone-Schrift).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(process.env.NODE_PATH_PLAYWRIGHT || import.meta.url)('playwright');
const root = new URL('../', import.meta.url), b = await chromium.launch(), p = await b.newPage();
await p.goto(new URL('index.html', root).href, { waitUntil: 'domcontentloaded' });
const [std, mask] = await p.evaluate(() => [appSvg(STD_ICON), appSvg({ ...STD_ICON, mask: true })]);
for (const [s, n, svg] of [[180, 'icon-180', std], [192, 'icon-192', std], [512, 'icon-512', std], [512, 'icon-maskable-512', mask]]) {
  await p.goto('about:blank'); await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<style>body{margin:0}svg{width:${s}px;height:${s}px;display:block}</style>${svg.replace(/font-family="[^"]*"/g, 'font-family="Inter"')}`);
  await p.screenshot({ path: fileURLToPath(new URL(`icons/${n}.png`, root)) });
}
await b.close();
