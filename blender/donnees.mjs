// Copie pour Blender les boutiques et les formes de vêtements du site, pour ne pas les écrire deux fois.
//   node blender/donnees.mjs
import { writeFileSync } from 'node:fs';
import { BOUTIQUES } from '../src/produits.js';
import { contour, details, estBas, longueur } from '../src/formes.js';

const formes = {};
for (const produit of BOUTIQUES.flatMap((b) => b.produits)) {
  if (!produit.forme || formes[produit.forme]) continue;
  formes[produit.forme] = { contour: contour(produit.forme), details: details(produit.forme), longueur: longueur(produit.forme), bas: estBas(produit.forme) };
}
writeFileSync(new URL('./donnees.json', import.meta.url), JSON.stringify({ boutiques: BOUTIQUES, formes }, null, 1));
console.log(Object.keys(formes).join(', '));
