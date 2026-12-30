// Etiketterkennung im Hintergrund, damit die Seite beim Scrollen flüssig bleibt. Die Bilder bleiben auf dem Gerät.
import { contour, detect, scan, seek } from './etikett.js';
const jobs = { contour, detect, scan, seek };
onmessage = async e => {
  const { n, job, img, args } = e.data;
  try { postMessage({ n, r: await jobs[job](img, ...args) }); } catch (x) { postMessage({ n, x: String(x && x.message || x) }); } finally { img.close(); }
};
