import { creerPersonnage } from './personnage.js';

// Les personnes qui tiennent les boutiques : une par boutique, debout derrière le comptoir.
// Leur place vient de monde.js (`lieu.vendeur`), leur nom et leurs couleurs de produits.js.
// On leur parle en cliquant sur elles ou sur leur repère : la discussion est dans discussion.js.
//
// Chacune est une personne différente (`vendeur.personne`). `perso.parler(true)` la fait passer du repos à la parole.
export function creerVendeurs({ kit, scene, lieux, surPret }) {
  const vendeurs = [];
  for (const lieu of lieux) {
    if (!lieu.vendeur) continue;
    const perso = creerPersonnage(kit, { personne: lieu.vendeur.personne, prevoir: ['repos'], surPret, ombrePortee: false });
    perso.groupe.position.copy(lieu.vendeur.position);
    perso.groupe.rotation.y = lieu.vendeur.cap;
    scene.add(perso.groupe);
    vendeurs.push({ id: lieu.id, boutique: lieu.nom, ...lieu.vendeur, perso });
  }
  return vendeurs;
}
