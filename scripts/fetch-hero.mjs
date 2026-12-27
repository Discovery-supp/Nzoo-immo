// Télécharge la photo du bandeau d'accueil au moment du build, pour qu'elle soit servie
// par le site lui-même (même adresse que le site) et non par images.pexels.com.
// Si le téléchargement échoue, le site retombe sur l'adresse Pexels (voir HomePage).
import { writeFile, mkdir } from 'node:fs/promises';

const ID = '9494898'; // demo/00-1-salon.jpg, licence Pexels (docs/photos-demo.md)
const URL = `https://images.pexels.com/photos/${ID}/pexels-photo-${ID}.jpeg?auto=compress&cs=tinysrgb&w=1600`;

try {
  const res = await fetch(URL, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10000) throw new Error('fichier trop petit');
  await mkdir('public/img', { recursive: true });
  await writeFile('public/img/accueil-salon.jpg', buf);
  console.log(`Photo du bandeau téléchargée (${Math.round(buf.length / 1024)} Ko)`);
} catch (e) {
  console.warn(`Photo du bandeau non téléchargée (${e.message}) : le site utilisera l'adresse Pexels.`);
}
