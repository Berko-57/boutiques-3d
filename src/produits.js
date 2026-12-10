// Les boutiques de la rue et leurs articles.
// Sity est une vraie marque, avec ses vrais articles et ses vrais prix.
// Les trois autres boutiques sont des exemples : noms, textes et prix sont à remplacer.
//
// `produits` : les articles exposés dans la boutique en 3D (leur place vient de Blender, voir src/plans.json).
// `reserve`  : les articles qu'on ne trouve que dans le catalogue. Ce sont tous des exemples.
// `histoire` : la marque en une ou deux phrases, pour sa page du catalogue et pour la personne qui tient la boutique.
// `logo`     : le logo de la marque, en clair, et `plaque` la couleur sur laquelle il se pose (celle de sa devanture).
// `avis`     : la note de départ de la marque (sur 5) et le nombre d'avis, pour les boutiques d'exemple seulement.
//              Sity est une vraie marque : pas de note inventée, elle n'a que celles des visiteurs (voir src/notes.js).
// `vendeur`  : la personne derrière le comptoir, à qui l'on peut parler (voir src/vendeurs.js et src/discussion.js).
//              `nom` s'affiche en titre, `appel` complète « Parler … », `personne` est son modèle 3D
//              (un fichier de public/personnage/personnes).

import { boutiquesDuSite } from './commerce.js';
import { LOCAUX } from './locaux.js';

const TAILLES_HAUT = { tailles: ['XS', 'S', 'M', 'L', 'XL'], tailleParDefaut: 'M' };
const TAILLES_BAS = { tailles: ['36', '38', '40', '42', '44'], tailleParDefaut: '40' };

// Les boutiques telles qu'elles sont écrites ici, avant ce que leurs commerçants ont publié.
export const BOUTIQUES_DE_BASE = [
  {
    // Vraie marque. Les descriptions décrivent ce que montrent ses photos ; tailles et textes sont à faire valider par la marque.
    id: 'sity',
    nom: 'Sity',
    genre: 'Marque indépendante · Worldwide Sityzen',
    // D'après ce que la marque nous a raconté ; à faire valider par elle.
    histoire: 'Sity est née d’un grand voyage en Asie. Au retour, l’envie était là : créer des vêtements pour celles et ceux qui se sentent chez eux partout dans le monde, les Worldwide Sityzens.',
    // Vraie marque : pas de prénom inventé.
    vendeur: { nom: 'L’équipe Sity', appel: 'à l’équipe Sity', personne: 'homme-12' },
    accent: '#161616',
    mur: '#eef1ea',
    // dossier : les fichiers de l'intérieur, fabriqués dans Blender (voir blender/boutique.py et src/galerie.js).
    dossier: 'boutiques/sity/',
    enseigne: { texte: 'SITY', police: 'sans', graisse: 500, espacement: 44, taille: 0.56 },
    logo: 'boutiques/sity/logo-clair.webp',
    plaque: '#2f3035',
    produits: [
      {
        id: 'camo-shirt', nom: 'Camo Shirt', prix: 44.95, categorie: 'Hauts',
        photo: 'boutiques/sity/camo-shirt.webp', nomCouleur: 'Blanc',
        description: 'T-shirt blanc à coupe ample. Neuf logos Sity en camouflage imprimés sur le devant.',
        tailles: ['S', 'M', 'L', 'XL'], tailleParDefaut: 'M',
      },
      {
        id: 'chapka', nom: 'Chapka', prix: 29.95, categorie: 'Accessoires',
        photo: 'boutiques/sity/chapka.webp', nomCouleur: 'Noir',
        description: 'Chapka noire à l’aspect fourrure, avec le logo Sity en métal sur le devant.',
        tailles: ['Taille unique'], tailleParDefaut: 'Taille unique',
      },
      {
        id: 'travel-wallet', nom: 'Travel Wallet', prix: 39.95, categorie: 'Accessoires',
        photo: 'boutiques/sity/travel-wallet.webp', nomCouleur: 'Gris clair',
        description: 'Pochette de voyage gris clair au format passeport, marquée « SITY World Access ».',
        tailles: ['Taille unique'], tailleParDefaut: 'Taille unique',
      },
    ],
  },
  {
    id: 'maison-colette',
    logo: 'boutiques/maison-colette/logo.svg', plaque: '#a34d3f', // logo d'exemple : ses initiales (voir blender/logos-exemples.mjs)
    avis: { note: 4.7, nombre: 41 }, // note d'exemple, comme le reste de cette boutique
    nom: 'Maison Colette',
    genre: 'Prêt-à-porter féminin',
    histoire: 'Maison Colette habille le quotidien avec des matières naturelles et des coupes simples, pensées pour durer plus d’une saison.',
    vendeur: { nom: 'Jeanne', appel: 'à Jeanne', personne: 'femme-14' },
    accent: '#a34d3f',
    mur: '#f5ece6',
    dossier: 'boutiques/maison-colette/',
    produits: [
      {
        id: 'robe', forme: 'robe', nom: 'Robe évasée en lin', prix: 79,
        couleur: '#b5533c', nomCouleur: 'Brique',
        coloris: ['#b5533c', '#f1ece2', '#2f4a3c', '#d9b7a0', '#1f2a44'],
        description: 'Manches courtes, taille marquée, jupe évasée. Légère et facile à vivre.',
        matiere: '100 % lin lavé', ...TAILLES_HAUT,
      },
      {
        id: 'chemise', forme: 'chemise', nom: 'Chemise en popeline', prix: 55,
        couleur: '#f1ece2', nomCouleur: 'Écru',
        coloris: ['#f1ece2', '#b9cbd9', '#d9b7a0', '#2f4a3c', '#a34d3f'],
        description: 'Coupe ample, col classique, poche poitrine. Se porte rentrée ou ouverte.',
        matiere: 'Popeline de coton', ...TAILLES_HAUT,
      },
      {
        id: 'jupe', forme: 'jupe', nom: 'Jupe plissée', prix: 49,
        couleur: '#2f4a3c', nomCouleur: 'Vert sapin',
        coloris: ['#2f4a3c', '#b5533c', '#1f2a44', '#cdb892', '#2b2b2b'],
        description: 'Taille haute, longueur genou, plis creux sur le devant.',
        matiere: 'Sergé de viscose', ...TAILLES_BAS,
      },
    ],
    reserve: [
      {
        id: 'colette-veste', forme: 'veste', nom: 'Veste courte en lin', prix: 95,
        couleur: '#d9b7a0', nomCouleur: 'Sable',
        description: 'Veste droite non doublée, deux poches plaquées. Se porte ouverte sur une robe.',
        matiere: 'Lin et coton', ...TAILLES_HAUT,
      },
      {
        id: 'colette-tshirt', forme: 'tshirt', nom: 'T-shirt en coton épais', prix: 29,
        couleur: '#f1ece2', nomCouleur: 'Écru',
        description: 'Col rond, manches courtes, tombé droit. Un coton lourd qui garde sa forme.',
        matiere: 'Coton biologique', ...TAILLES_HAUT,
      },
      {
        id: 'colette-pantalon', forme: 'pantalon', nom: 'Pantalon large à pinces', prix: 69,
        couleur: '#1f2a44', nomCouleur: 'Marine',
        description: 'Taille haute, jambe large, deux pinces sur le devant.',
        matiere: 'Laine froide et polyester', ...TAILLES_BAS,
      },
      {
        id: 'colette-robe-chemise', forme: 'robe', nom: 'Robe chemise en coton', prix: 89,
        couleur: '#2f4a3c', nomCouleur: 'Vert sapin',
        description: 'Boutonnée sur le devant, ceinture à nouer, longueur sous le genou.',
        matiere: 'Popeline de coton', ...TAILLES_HAUT,
      },
      {
        id: 'colette-pull', forme: 'pull', nom: 'Pull fin col rond', prix: 59,
        couleur: '#b5533c', nomCouleur: 'Brique',
        description: 'Maille fine et douce, à porter seul ou sous une veste.',
        matiere: 'Coton et cachemire', ...TAILLES_HAUT,
      },
    ],
  },
  {
    id: 'bleu-minuit',
    logo: 'boutiques/bleu-minuit/logo.svg', plaque: '#1f2a44',
    avis: { note: 4.5, nombre: 28 }, // note d'exemple, comme le reste de cette boutique
    nom: 'Bleu Minuit',
    genre: 'Laines et denim',
    histoire: 'Bleu Minuit travaille la laine et le denim brut : des pièces sobres et solides, qui se patinent avec le temps.',
    vendeur: { nom: 'Malo', appel: 'à Malo', personne: 'homme-02' },
    accent: '#1f2a44',
    mur: '#232f4b',
    dossier: 'boutiques/bleu-minuit/',
    produits: [
      {
        id: 'manteau', forme: 'manteau', nom: 'Manteau long en laine', prix: 169,
        couleur: '#b38a5a', nomCouleur: 'Camel',
        coloris: ['#b38a5a', '#2b2b2b', '#1f2a44', '#8a8f98', '#6b4f3a'],
        description: 'Coupe droite, col tailleur, deux boutons. Arrive sous le genou.',
        matiere: 'Laine recyclée et polyamide', ...TAILLES_HAUT,
      },
      {
        id: 'pull', forme: 'pull', nom: 'Pull en laine mérinos', prix: 75,
        couleur: '#e8dfcf', nomCouleur: 'Crème',
        coloris: ['#e8dfcf', '#1f2a44', '#6b7355', '#a34d3f', '#8a8f98'],
        description: 'Col rond, bords côtelés. Une maille fine qui ne gratte pas.',
        matiere: '100 % laine mérinos', ...TAILLES_HAUT,
      },
      {
        id: 'jean', forme: 'pantalon', nom: 'Jean brut coupe droite', prix: 69,
        couleur: '#27324f', nomCouleur: 'Indigo',
        coloris: ['#27324f', '#2b2b2b', '#5d7696', '#8a8f98', '#e8dfcf'],
        description: 'Denim brut, taille mi-haute, jambe droite. Se patine avec le temps.',
        matiere: 'Denim de coton, 13 oz', ...TAILLES_BAS,
      },
    ],
    reserve: [
      {
        id: 'minuit-veste', forme: 'veste', nom: 'Veste de travail en denim', prix: 99,
        couleur: '#27324f', nomCouleur: 'Indigo',
        description: 'Trois poches plaquées, boutons en métal. Elle se fait à vous au fil des mois.',
        matiere: 'Denim de coton, 12 oz', ...TAILLES_HAUT,
      },
      {
        id: 'minuit-chemise', forme: 'chemise', nom: 'Chemise en flanelle', prix: 65,
        couleur: '#8a8f98', nomCouleur: 'Gris chiné',
        description: 'Flanelle grattée sur les deux faces, col boutonné, coupe droite.',
        matiere: 'Flanelle de coton', ...TAILLES_HAUT,
      },
      {
        id: 'minuit-pantalon', forme: 'pantalon', nom: 'Pantalon en laine froide', prix: 89,
        couleur: '#2b2b2b', nomCouleur: 'Noir',
        description: 'Jambe droite, pli marqué, taille ajustable sur les côtés.',
        matiere: 'Laine froide', ...TAILLES_BAS,
      },
      {
        id: 'minuit-tshirt', forme: 'tshirt', nom: 'T-shirt manches courtes', prix: 32,
        couleur: '#e8dfcf', nomCouleur: 'Crème',
        description: 'Jersey épais, col côtelé, coupe droite.',
        matiere: 'Coton peigné', ...TAILLES_HAUT,
      },
      {
        id: 'minuit-sweat', forme: 'sweat', nom: 'Sweat col rond en molleton', prix: 69,
        couleur: '#1f2a44', nomCouleur: 'Marine',
        description: 'Molleton bouclette, bords côtelés, épaules tombantes.',
        matiere: 'Molleton de coton', ...TAILLES_HAUT,
      },
    ],
  },
  {
    id: 'grand-air',
    logo: 'boutiques/grand-air/logo.svg', plaque: '#b07a1f',
    avis: { note: 4.3, nombre: 36 }, // note d'exemple, comme le reste de cette boutique
    nom: 'Grand Air',
    genre: 'Sport et plein air',
    histoire: 'Grand Air équipe les sorties en plein air avec des matières recyclées, légères et faciles à vivre.',
    vendeur: { nom: 'Noé', appel: 'à Noé', personne: 'homme-05' },
    accent: '#b07a1f',
    mur: '#f4efe2',
    dossier: 'boutiques/grand-air/',
    produits: [
      {
        id: 'sweat', forme: 'sweat', nom: 'Sweat à capuche', prix: 65,
        couleur: '#d2a941', nomCouleur: 'Ocre',
        coloris: ['#d2a941', '#2b2b2b', '#3f7f8c', '#e8dfcf', '#6b7355'],
        description: 'Capuche doublée, poche kangourou, intérieur gratté.',
        matiere: 'Molleton de coton biologique', ...TAILLES_HAUT,
      },
      {
        id: 'short', forme: 'short', nom: 'Short de randonnée', prix: 39,
        couleur: '#6b7355', nomCouleur: 'Kaki',
        coloris: ['#6b7355', '#2b2b2b', '#cdb892', '#3f7f8c', '#1f2a44'],
        description: 'Taille élastiquée, séchage rapide, deux poches.',
        matiere: 'Polyamide recyclé', ...TAILLES_BAS,
      },
      {
        id: 'debardeur', forme: 'debardeur', nom: 'Débardeur respirant', prix: 25,
        couleur: '#3f7f8c', nomCouleur: 'Bleu canard',
        coloris: ['#3f7f8c', '#f1ece2', '#2b2b2b', '#d2a941', '#c8553d'],
        description: 'Maille aérée, coutures plates. Pour courir ou marcher.',
        matiere: 'Polyester recyclé', ...TAILLES_HAUT,
      },
    ],
    reserve: [
      {
        id: 'air-coupe-vent', forme: 'veste', nom: 'Veste coupe-vent', prix: 89,
        couleur: '#3f7f8c', nomCouleur: 'Bleu canard',
        description: 'Légère, déperlante, elle se range dans sa poche.',
        matiere: 'Polyamide recyclé', ...TAILLES_HAUT,
      },
      {
        id: 'air-tshirt', forme: 'tshirt', nom: 'T-shirt technique', prix: 29,
        couleur: '#f1ece2', nomCouleur: 'Blanc cassé',
        description: 'Sèche vite, ne colle pas à la peau. Pour marcher comme pour courir.',
        matiere: 'Polyester recyclé', ...TAILLES_HAUT,
      },
      {
        id: 'air-pantalon', forme: 'pantalon', nom: 'Pantalon de marche', prix: 59,
        couleur: '#2b2b2b', nomCouleur: 'Noir',
        description: 'Genoux préformés, taille élastiquée, bas de jambe resserrable.',
        matiere: 'Polyamide et élasthanne', ...TAILLES_BAS,
      },
      {
        id: 'air-polaire', forme: 'pull', nom: 'Polaire légère', prix: 55,
        couleur: '#6b7355', nomCouleur: 'Kaki',
        description: 'Une couche chaude et fine, à glisser sous une veste.',
        matiere: 'Polaire recyclée', ...TAILLES_HAUT,
      },
      {
        id: 'air-short-course', forme: 'short', nom: 'Short de course', prix: 35,
        couleur: '#c8553d', nomCouleur: 'Terracotta',
        description: 'Très léger, fendu sur les côtés, poche zippée au dos.',
        matiere: 'Polyester recyclé', ...TAILLES_BAS,
      },
    ],
  },
];

// Ce que les commerçants ont publié depuis leur Espace boutique s'applique ici (voir src/commerce.js).
// BOUTIQUES : les boutiques de la rue, où l'on entre en 3D : les quatre d'origine, puis celles qui ont ouvert depuis
// l'Espace boutique et se sont installées dans un local à louer (`local`, voir src/locaux.js).
// MARQUES : les mêmes, plus celles qui n'ont pas trouvé de local libre (`sansLocal`) : on les trouve dans la vue simple.
const site = boutiquesDuSite(BOUTIQUES_DE_BASE, LOCAUX);
export const BOUTIQUES = [...site.rue, ...site.nouvelles.filter((b) => !b.sansLocal)];
export const MARQUES = [...site.rue, ...site.nouvelles];

// Rayon d'un article : écrit sur l'article, ou déduit de sa forme.
const RAYON_PAR_FORME = {
  tshirt: 'Hauts', debardeur: 'Hauts', chemise: 'Hauts', pull: 'Hauts', sweat: 'Hauts',
  veste: 'Vestes et manteaux', manteau: 'Vestes et manteaux',
  robe: 'Robes et jupes', jupe: 'Robes et jupes',
  pantalon: 'Pantalons et shorts', short: 'Pantalons et shorts',
};
export const RAYONS = ['Hauts', 'Vestes et manteaux', 'Robes et jupes', 'Pantalons et shorts', 'Accessoires'];

const completer = (boutique, expose) => (produit) => ({
  ...produit,
  categorie: produit.categorie ?? RAYON_PAR_FORME[produit.forme],
  boutique: boutique.id,
  nomBoutique: boutique.nom,
  expose, // vrai : on le trouve aussi dans la boutique en 3D
});

// Les articles exposés dans les boutiques en 3D.
export const PRODUITS = BOUTIQUES.flatMap((boutique) => boutique.produits.map(completer(boutique, true)));

// Tout ce qui se vend : les articles exposés, puis ceux de la réserve.
export const CATALOGUE = MARQUES.flatMap((boutique) => [
  ...boutique.produits.map(completer(boutique, true)),
  ...(boutique.reserve ?? []).map(completer(boutique, false)),
]);

// 29 -> « 29 € », 44.95 -> « 44,95 € »
export const prixFormate = (prix) => {
  const arrondi = Math.round(prix * 100) / 100;
  return `${Number.isInteger(arrondi) ? arrondi : arrondi.toFixed(2).replace('.', ',')} €`;
};
