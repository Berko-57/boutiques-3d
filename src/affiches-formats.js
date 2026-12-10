// Les formats des affiches de la devanture, et où chacune se pose sur sa vitre. Sans dépendance : ce fichier sert à la
// fois à la rue 3D (src/affiches.js), à la fiche de la boutique (src/commerce.js) et à l'aperçu de l'Espace boutique.
//
// Mesures en mètres, dans le repère d'une vitrine vue de la rue, du côté droit de la porte (x > 0 ; la vitrine de
// gauche est son miroir). Elles viennent du modèle de la rue (blender/rue.py, « Les vitrines ») : le verre va de
// x = 1,51 à 4,29 et de y = 0,62 à 2,63, avec un montant au milieu (x = 2,9).
// Les deux A3 sont montrées environ deux fois plus grandes que le papier (42 × 29,7 cm) : dans la rue, on doit
// pouvoir les lire sans coller le nez à la vitre.

export const VERRE = { x1: 1.51, x2: 4.29, y1: 0.62, y2: 2.63, montant: 2.9 };
const GROSSI = 2.3;
const CARREAU = { x: (VERRE.x1 + VERRE.montant - 0.025) / 2, largeur: VERRE.montant - 0.025 - VERRE.x1 }; // le carreau côté porte
const MILIEU_Y = (VERRE.y1 + VERRE.y2) / 2;
const HAUTEUR = VERRE.y2 - VERRE.y1;

/** Les formats d'une affiche de vitre. `plein` : elle couvre le verre jusqu'au cadre (pas de marge de papier). */
export const FORMATS_VITRE = [
  { id: 'portrait', nom: 'A3 portrait', largeur: 0.297 * GROSSI, hauteur: 0.42 * GROSSI, x: CARREAU.x, y: 1.72 },
  { id: 'paysage', nom: 'A3 paysage', largeur: 0.42 * GROSSI, hauteur: 0.297 * GROSSI, x: CARREAU.x, y: 1.72 },
  { id: 'carreau', nom: 'Un carreau', largeur: CARREAU.largeur, hauteur: HAUTEUR, x: CARREAU.x, y: MILIEU_Y, plein: true },
  { id: 'vitre', nom: 'Toute la vitre', largeur: VERRE.x2 - VERRE.x1, hauteur: HAUTEUR, x: (VERRE.x1 + VERRE.x2) / 2, y: MILIEU_Y, plein: true },
];
export const formatVitre = (id) => FORMATS_VITRE.find((f) => f.id === id) ?? FORMATS_VITRE[0];

/** L'affiche du présentoir : une A4 en portrait, deux fois le papier (ce que le panneau du chevalet peut porter). */
export const FORMAT_PRESENTOIR = { id: 'portrait', nom: 'A4 portrait', largeur: 0.42, hauteur: 0.594 };

/**
 * Comment une image de `largeurImage` × `hauteurImage` se pose sur une feuille de `largeur` × `hauteur` :
 * entière (des marges blanches comblent) ou, avec `remplir`, sur toute la feuille (ce qui dépasse est rogné).
 * Renvoie la part de la feuille que l'image occupe, et la part de l'image que l'on voit (de 0 à 1).
 */
export function cadrage(largeurImage, hauteurImage, largeur, hauteur, remplir) {
  const image = largeurImage / hauteurImage, feuille = largeur / hauteur;
  if (remplir) return image > feuille ? { occupe: [1, 1], vu: [feuille / image, 1] } : { occupe: [1, 1], vu: [1, image / feuille] };
  return image > feuille ? { occupe: [1, feuille / image], vu: [1, 1] } : { occupe: [image / feuille, 1], vu: [1, 1] };
}
