// Les boutiques de la rue et leurs articles.
// Sity est une vraie marque, avec ses vrais articles et ses vrais prix.
// Les trois autres boutiques sont des exemples : noms, textes et prix sont à remplacer.

const TAILLES_HAUT = { tailles: ['XS', 'S', 'M', 'L', 'XL'], tailleParDefaut: 'M' };
const TAILLES_BAS = { tailles: ['36', '38', '40', '42', '44'], tailleParDefaut: '40' };

export const BOUTIQUES = [
  {
    // Vraie marque. Les descriptions décrivent ce que montrent ses photos ; tailles et textes sont à faire valider par la marque.
    id: 'sity',
    nom: 'Sity',
    genre: 'Marque indépendante · Worldwide Sityzen',
    accent: '#161616',
    mur: '#eef1ea',
    // dossier : les fichiers de l'intérieur, fabriqués dans Blender (voir blender/boutique.py et src/galerie.js).
    dossier: 'boutiques/sity/',
    enseigne: { texte: 'SITY', police: 'sans', graisse: 500, espacement: 44, taille: 0.56 },
    logo: 'boutiques/sity/logo-clair.webp',
    produits: [
      {
        id: 'camo-shirt', nom: 'Camo Shirt', prix: 44.95,
        photo: 'boutiques/sity/camo-shirt.webp', nomCouleur: 'Blanc',
        description: 'T-shirt blanc à coupe ample. Neuf logos Sity en camouflage imprimés sur le devant.',
        tailles: ['S', 'M', 'L', 'XL'], tailleParDefaut: 'M',
      },
      {
        id: 'chapka', nom: 'Chapka', prix: 29.95,
        photo: 'boutiques/sity/chapka.webp', nomCouleur: 'Noir',
        description: 'Chapka noire à l’aspect fourrure, avec le logo Sity en métal sur le devant.',
        tailles: ['Taille unique'], tailleParDefaut: 'Taille unique',
      },
      {
        id: 'travel-wallet', nom: 'Travel Wallet', prix: 39.95,
        photo: 'boutiques/sity/travel-wallet.webp', nomCouleur: 'Gris clair',
        description: 'Pochette de voyage gris clair au format passeport, marquée « SITY World Access ».',
        tailles: ['Taille unique'], tailleParDefaut: 'Taille unique',
      },
    ],
  },
  {
    id: 'maison-colette',
    nom: 'Maison Colette',
    genre: 'Prêt-à-porter féminin',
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
  },
  {
    id: 'bleu-minuit',
    nom: 'Bleu Minuit',
    genre: 'Laines et denim',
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
  },
  {
    id: 'grand-air',
    nom: 'Grand Air',
    genre: 'Sport et plein air',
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
  },
];

export const PRODUITS = BOUTIQUES.flatMap((boutique) =>
  boutique.produits.map((produit) => ({ ...produit, boutique: boutique.id, nomBoutique: boutique.nom })));

// 29 -> « 29 € », 44.95 -> « 44,95 € »
export const prixFormate = (prix) => {
  const arrondi = Math.round(prix * 100) / 100;
  return `${Number.isInteger(arrondi) ? arrondi : arrondi.toFixed(2).replace('.', ',')} €`;
};
