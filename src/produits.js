// Les boutiques de la rue et leurs articles.
// Noms, textes et prix sont des exemples : à remplacer par ceux des vraies boutiques.

const TAILLES_HAUT = { tailles: ['XS', 'S', 'M', 'L', 'XL'], tailleParDefaut: 'M' };
const TAILLES_BAS = { tailles: ['36', '38', '40', '42', '44'], tailleParDefaut: '40' };

export const BOUTIQUES = [
  {
    id: 'atelier-nord',
    nom: 'Atelier Nord',
    genre: 'Vêtements de travail et basiques',
    accent: '#2f4a3c',
    mur: '#f2ede4',
    produits: [
      {
        id: 'tshirt', forme: 'tshirt', nom: 'T-shirt en coton bio', prix: 29,
        couleur: '#c8553d', nomCouleur: 'Terracotta',
        coloris: ['#f1ece2', '#2f4a3c', '#c8553d', '#1f2a44', '#d2a941'],
        description: 'Coupe droite, col rond, poche poitrine. Un coton épais qui tient au lavage.',
        matiere: '100 % coton biologique, 180 g/m²', ...TAILLES_HAUT,
      },
      {
        id: 'veste', forme: 'veste', nom: 'Veste de travail en toile', prix: 89,
        couleur: '#1f2a44', nomCouleur: 'Bleu marine',
        coloris: ['#1f2a44', '#6b4f3a', '#2f4a3c', '#8a8f98', '#cdb892'],
        description: 'Veste droite à trois boutons, deux poches à rabat. Se porte ouverte ou fermée.',
        matiere: 'Toile de coton, 320 g/m²', ...TAILLES_HAUT,
      },
      {
        id: 'pantalon', forme: 'pantalon', nom: 'Pantalon droit', prix: 59,
        couleur: '#cdb892', nomCouleur: 'Beige',
        coloris: ['#cdb892', '#2b2b2b', '#1f2a44', '#6b7355', '#8a5a44'],
        description: 'Taille mi-haute, jambe droite. Tombe juste sur la chaussure.',
        matiere: 'Sergé de coton', ...TAILLES_BAS,
      },
    ],
  },
  {
    id: 'maison-colette',
    nom: 'Maison Colette',
    genre: 'Prêt-à-porter féminin',
    accent: '#a34d3f',
    mur: '#f5ece6',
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
    mur: '#eef0f1',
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

export const prixFormate = (prix) => `${prix} €`;
