// Copie pour Blender les boutiques et les formes de vêtements du site, pour ne pas les écrire deux fois.
//   node blender/donnees.mjs
import { writeFileSync } from 'node:fs';
import { BOUTIQUES_DE_BASE as BOUTIQUES } from '../src/produits.js';
import { FORMES } from '../src/commerce.js';
import { contour, details, estBas, longueur } from '../src/formes.js';

const formes = {};
// Toutes les formes que le site sait dessiner : le kit d'aménagement en a besoin, même de celles qu'aucune boutique n'expose.
for (const forme of Object.keys(FORMES)) {
  formes[forme] = { contour: contour(forme), details: details(forme), longueur: longueur(forme), bas: estBas(forme) };
}
writeFileSync(new URL('./donnees.json', import.meta.url), JSON.stringify({ boutiques: BOUTIQUES, formes }, null, 1));
console.log(Object.keys(formes).join(', '));
