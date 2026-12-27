// Télécharge les photos des bandeaux (accueil, logements) au moment du build, pour qu'elles
// soient servies par le site lui-même et non par images.pexels.com.
// Si un téléchargement échoue, la page retombe sur l'adresse Pexels.
import { writeFile, mkdir } from 'node:fs/promises';

// Photos sous licence Pexels (docs/photos-demo.md)
const PHOTOS = [
  { id: '9494898', file: 'accueil-salon.jpg' }, // demo/00-1-salon.jpg
  { id: '34134320', file: 'logements-villa.jpg' }, // demo/13-0-facade.jpg
];

await mkdir('public/img', { recursive: true });
for (const { id, file } of PHOTOS) {
  const url = `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 10000) throw new Error('fichier trop petit');
    await writeFile(`public/img/${file}`, buf);
    console.log(`Photo de bandeau ${file} téléchargée (${Math.round(buf.length / 1024)} Ko)`);
  } catch (e) {
    console.warn(`Photo de bandeau ${file} non téléchargée (${e.message}) : le site utilisera l'adresse Pexels.`);
  }
}
