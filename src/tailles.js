// Taille conseillée pour un article, d'après l'avatar.
//
// DÉMO : c'est une estimation. L'avatar ne donne que la taille, le poids et la morphologie ; on en déduit
// un tour de poitrine et un tour de hanches approximatifs, puis on lit un tableau de tailles générique.
// Si l'avatar porte un jour de vraies mensurations (`poitrine`, `hanches`, en centimètres), elles passent devant.
// Les tableaux sont les mêmes pour toutes les boutiques : à remplacer par le guide de chaque marque.

const BASES = {
  feminine: { poitrine: 90, hanches: 97 },
  masculine: { poitrine: 98, hanches: 95 },
  neutre: { poitrine: 94, hanches: 96 },
};

// [taille, mesure maximale en cm]. La dernière taille n'a pas de maximum.
const GUIDES = {
  haut: { mesure: 'poitrine', tailles: [['XS', 86], ['S', 94], ['M', 102], ['L', 110], ['XL', Infinity]] },
  bas: { mesure: 'hanches', tailles: [['36', 92], ['38', 96], ['40', 100], ['42', 104], ['44', Infinity]] },
};

const nombre = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : null);

export function mensurations(avatar = {}) {
  const taille = nombre(avatar.taille) ?? 170;
  const poids = nombre(avatar.poids) ?? 68;
  const imc = poids / (taille / 100) ** 2;
  const base = BASES[avatar.morphologie] ?? BASES.neutre;
  return {
    poitrine: nombre(avatar.poitrine) ?? Math.round(base.poitrine + (imc - 22) * 2.2 + (taille - 170) * 0.25),
    hanches: nombre(avatar.hanches) ?? Math.round(base.hanches + (imc - 22) * 2 + (taille - 170) * 0.2),
    estime: !(nombre(avatar.poitrine) && nombre(avatar.hanches)),
  };
}

const guideDe = (produit) => {
  if (produit.tailles.includes('M')) return GUIDES.haut;
  if (produit.tailles.includes('40')) return GUIDES.bas;
  return null; // taille unique : rien à conseiller
};

/**
 * Renvoie `null` si l'article n'a qu'une taille, sinon
 * `{ taille, ideale, exacte }` : la taille à choisir parmi celles de l'article, la taille du tableau,
 * et si les deux sont les mêmes (un article peut ne pas exister dans la taille idéale).
 */
export function conseillerTaille(produit, avatar) {
  const guide = guideDe(produit);
  if (!guide) return null;
  const mesure = mensurations(avatar)[guide.mesure];
  const ordre = guide.tailles.map(([nom]) => nom);
  const ideale = guide.tailles.find(([, maximum]) => mesure < maximum)[0];
  // La plus proche parmi les tailles de l'article.
  const rang = ordre.indexOf(ideale);
  const taille = [...produit.tailles].sort((a, b) => Math.abs(ordre.indexOf(a) - rang) - Math.abs(ordre.indexOf(b) - rang))[0];
  return { taille, ideale, exacte: taille === ideale };
}
