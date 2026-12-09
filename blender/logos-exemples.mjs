// Fabrique les logos des trois boutiques d'exemple : leurs initiales, dans la police de leur enseigne,
// dessinées en tracés (aucune police n'est publiée). Sity, vraie marque, garde son vrai logo.
// La couleur de la plaque derrière le logo est dans src/produits.js (`plaque`).
//
//   node blender/logos-exemples.mjs <dossier du projet>   (avec opentype.js installé à côté du script)
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const projet = path.resolve(process.argv[2] ?? '.');
const LOGOS = [
  { id: 'maison-colette', lettres: 'MC', police: 'DMSerifDisplay-Italic.ttf', encre: '#f7efe6', hauteur: 44, espace: 0 },
  { id: 'bleu-minuit', lettres: 'BM', police: 'BodoniModa.ttf', encre: '#d9bd86', hauteur: 42, espace: 2 },
  { id: 'grand-air', lettres: 'GA', police: 'BarlowCondensed-SemiBold.ttf', encre: '#f7f3ec', hauteur: 46, espace: 3 },
];
// Le tracé en texte, deux décimales (celui d'opentype.js écrit « NaN » pour certaines valeurs proches de zéro).
const n = (valeur) => String(Math.round(valeur * 100) / 100);
const ecrire = (trace) => trace.commands.map((c) => {
  if (c.type === 'Z') return 'Z';
  const points = c.type === 'C' ? [c.x1, c.y1, c.x2, c.y2, c.x, c.y] : c.type === 'Q' ? [c.x1, c.y1, c.x, c.y] : [c.x, c.y];
  return c.type + points.map(n).join(' ');
}).join('');
const COTE = 96;    // le logo tient dans un carré de 96 unités
const LARGEUR = 66; // largeur maximale des initiales

for (const { id, lettres, police, encre, hauteur, espace } of LOGOS) {
  const options = (corps) => (espace ? { letterSpacing: espace / corps } : {});
  const octets = readFileSync(path.join(projet, 'blender/polices', police));
  const fonte = opentype.parse(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength));
  // Taille de police telle que les capitales fassent `hauteur` unités de haut.
  const capitale = fonte.charToGlyph('H').getBoundingBox();
  let corps = hauteur / ((capitale.y2 - capitale.y1) / fonte.unitsPerEm);
  let boite = fonte.getPath(lettres, 0, 0, corps, options(corps)).getBoundingBox();
  // Les initiales larges sont réduites pour garder une marge dans le carré.
  if (boite.x2 - boite.x1 > LARGEUR) {
    corps *= LARGEUR / (boite.x2 - boite.x1);
    boite = fonte.getPath(lettres, 0, 0, corps, options(corps)).getBoundingBox();
  }
  const dx = (COTE - (boite.x2 - boite.x1)) / 2 - boite.x1;
  const dy = (COTE - (boite.y2 - boite.y1)) / 2 - boite.y1;
  const centre = fonte.getPath(lettres, dx, dy, corps, options(corps));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COTE} ${COTE}"><path fill="${encre}" d="${ecrire(centre)}"/></svg>\n`;
  writeFileSync(path.join(projet, 'public/boutiques', id, 'logo.svg'), svg);
  console.log(id, `${svg.length} octets`, `largeur ${(boite.x2 - boite.x1).toFixed(1)}`);
}
