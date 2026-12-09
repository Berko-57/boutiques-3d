// Aperçu schématique de l'avatar (charte, page 23) : des formes simples, sans visage, posées sur un aplat.
// Il suit les réglages : taille, corpulence (taille et poids), morphologie, âge, teinte, tenue,
// et la posture, debout ou en fauteuil. La personne en fauteuil porte la mode comme les autres :
// même tenue, mêmes couleurs.

export const TEINTES = [
  { nom: 'Très claire', couleur: '#f6d7c3' },
  { nom: 'Claire', couleur: '#ebbf9e' },
  { nom: 'Mate', couleur: '#d09a72' },
  { nom: 'Brune', couleur: '#a56d4a' },
  { nom: 'Foncée', couleur: '#77472d' },
  { nom: 'Très foncée', couleur: '#4b2c1c' },
];

// Les vêtements ne comptent pas dans la limite des couleurs vives de l'écran.
export const TENUES = {
  orange: { nom: 'Pull orange, pantalon bleu nuit', haut: '#ff5a40', bas: '#181d30', chaussures: '#f3f3f1' },
  blanc: { nom: 'Chemise blanche, jean', haut: '#f3f3f1', bas: '#3c4a7a', chaussures: '#181d30' },
  lin: { nom: 'Veste en lin, pantalon gris', haut: '#e6d6b8', bas: '#5a6072', chaussures: '#181d30' },
};

export const MORPHOLOGIES = {
  feminine: { nom: 'Féminine', epaules: 0.95, hanches: 1.12 },
  masculine: { nom: 'Masculine', epaules: 1.12, hanches: 0.96 },
  neutre: { nom: 'Neutre', epaules: 1.03, hanches: 1.03 },
};

export const AVATAR_PAR_DEFAUT = {
  morphologie: 'neutre',
  age: 35,
  taille: 170,
  poids: 68,
  posture: 'debout',
  teinte: 2,
  tenue: 'orange',
};

const borne = (x, min, max) => Math.min(max, Math.max(min, x));
const nombre = (x, parDefaut) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : parDefaut);

function mesures(config) {
  const taille = borne(nombre(config.taille, 170), 100, 230);
  const poids = borne(nombre(config.poids, 68), 25, 250);
  const imc = poids / (taille / 100) ** 2;
  const morpho = MORPHOLOGIES[config.morphologie] ?? MORPHOLOGIES.neutre;
  return {
    F: taille * 1.04, // hauteur du dessin en pixels
    k: borne(1 + (imc - 22) * 0.045, 0.82, 1.6), // corpulence
    morpho,
    age: nombre(config.age, 35),
  };
}

function cheveux({ age }) {
  if (age >= 68) return '#e4e5e9';
  if (age >= 52) return '#a3a7b3';
  return '#2a211c';
}

// Tête sans visage, avec une coiffure qui change selon la morphologie choisie.
function tete(cx, cy, r, config, m, peau) {
  const couleur = cheveux(m);
  const morpho = config.morphologie;
  const arriere = morpho === 'feminine'
    ? `<rect x="${cx - r * 1.12}" y="${cy - r * 0.2}" width="${r * 2.24}" height="${r * 2.1}" rx="${r * 0.5}" fill="${couleur}"/>`
    : morpho === 'neutre'
      ? `<rect x="${cx - r * 1.1}" y="${cy - r * 0.2}" width="${r * 2.2}" height="${r * 1.25}" rx="${r * 0.4}" fill="${couleur}"/>`
      : '';
  return `${arriere}
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${peau}"/>
    <path d="M${cx - r * 1.08} ${cy + r * 0.05}A${r * 1.08} ${r * 1.08} 0 0 1 ${cx + r * 1.08} ${cy + r * 0.05}V${cy - r * 0.15}H${cx - r * 1.08}Z" fill="${couleur}"/>`;
}

function debout(config, m, couleurs) {
  const { F, k, morpho } = m;
  const sol = 246;
  const cx = 100;
  const r = 0.072 * F;
  const haut = sol - F;
  const yTete = haut + r;
  const yEpaules = haut + 2 * r + 0.035 * F;
  const yTaille = sol - 0.47 * F;
  const lEpaules = 0.25 * F * k * morpho.epaules;
  const lBassin = 0.22 * F * k * morpho.hanches;
  const lBras = 0.052 * F * Math.sqrt(k);
  const lJambe = 0.088 * F * Math.sqrt(k) * morpho.hanches;
  const ecart = 0.012 * F;
  const yMain = sol - 0.43 * F;
  const yManche = yEpaules + (yMain - yEpaules) * 0.42;
  const xBras = lEpaules / 2 + lBras / 2 - 1;
  const hChaussure = 0.04 * F;

  const bras = (cote) => {
    const x = cx + cote * xBras - lBras / 2;
    return `
      <rect x="${x}" y="${yEpaules}" width="${lBras}" height="${yMain - yEpaules}" rx="${lBras / 2}" fill="${couleurs.peau}"/>
      <rect x="${x}" y="${yEpaules}" width="${lBras}" height="${yManche - yEpaules}" rx="${lBras / 2}" fill="${couleurs.haut}"/>`;
  };
  const jambe = (cote) => {
    const x = cote < 0 ? cx - ecart / 2 - lJambe : cx + ecart / 2;
    return `
      <rect x="${x}" y="${yTaille - 4}" width="${lJambe}" height="${sol - hChaussure - yTaille + 6}" fill="${couleurs.bas}"/>
      <rect x="${x - 2}" y="${sol - hChaussure}" width="${lJambe + (cote > 0 ? 8 : 2)}" height="${hChaussure}" rx="${hChaussure / 2}" fill="${couleurs.chaussures}"/>`;
  };

  return `
    ${jambe(-1)}${jambe(1)}
    ${bras(-1)}${bras(1)}
    <rect x="${cx - r * 0.38}" y="${yTete + r * 0.6}" width="${r * 0.76}" height="${yEpaules - yTete}" fill="${couleurs.peau}"/>
    <path d="M${cx - lEpaules / 2} ${yEpaules + 8}
      Q${cx - lEpaules / 2} ${yEpaules} ${cx - lEpaules / 2 + 8} ${yEpaules}
      H${cx + lEpaules / 2 - 8} Q${cx + lEpaules / 2} ${yEpaules} ${cx + lEpaules / 2} ${yEpaules + 8}
      L${cx + lBassin / 2} ${yTaille + 2} H${cx - lBassin / 2} Z" fill="${couleurs.haut}"/>
    ${tete(cx, yTete, r, config, m, couleurs.peau)}`;
}

function enFauteuil(config, m, couleurs) {
  const { F, k, morpho } = m;
  const sol = 246;
  const R = 0.205 * F; // grande roue
  const xRoue = 92;
  const yRoue = sol - R;
  const ySiege = yRoue - R * 0.12;
  const xDos = xRoue - R * 0.55;
  const r = 0.072 * F;
  const buste = 0.3 * F;
  const lBuste = 0.2 * F * k * morpho.epaules;
  const yEpaules = ySiege - buste;
  const xBuste = xDos + lBuste / 2 + 3;
  const yTete = yEpaules - 0.035 * F - r;
  const lJambe = 0.09 * F * Math.sqrt(k) * morpho.hanches;
  const xGenou = xBuste + 0.24 * F;
  const yPied = sol - 0.05 * F;
  const lBras = 0.05 * F * Math.sqrt(k);
  const nuit = '#181d30';

  const rayons = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return `<line x1="${xRoue}" y1="${yRoue}" x2="${xRoue + Math.cos(a) * R * 0.92}" y2="${yRoue + Math.sin(a) * R * 0.92}"/>`;
  }).join('');

  return `
    <g stroke="${nuit}" stroke-linecap="round" fill="none">
      <path d="M${xDos - 10} ${yEpaules - 4}H${xDos}V${ySiege}H${xGenou - lJambe * 0.2}" stroke-width="6"/>
    </g>
    <rect x="${xBuste - lBuste / 2}" y="${ySiege - lJambe}" width="${xGenou - xBuste + lBuste / 2 + lJambe / 2}" height="${lJambe}" rx="${lJambe / 3}" fill="${couleurs.bas}"/>
    <rect x="${xGenou - lJambe / 2}" y="${ySiege - lJambe}" width="${lJambe}" height="${yPied - ySiege + lJambe}" rx="${lJambe / 3}" fill="${couleurs.bas}"/>
    <rect x="${xGenou - lJambe / 2 - 1}" y="${yPied - 0.01 * F}" width="${lJambe + 0.07 * F}" height="${0.045 * F}" rx="${0.02 * F}" fill="${couleurs.chaussures}"/>
    <path d="M${xBuste - lBuste / 2} ${ySiege - lJambe + 2}V${yEpaules + 8}Q${xBuste - lBuste / 2} ${yEpaules} ${xBuste - lBuste / 2 + 8} ${yEpaules}H${xBuste + lBuste / 2 - 8}Q${xBuste + lBuste / 2} ${yEpaules} ${xBuste + lBuste / 2} ${yEpaules + 8}V${ySiege - lJambe + 2}Z" fill="${couleurs.haut}"/>
    <rect x="${xBuste - r * 0.38}" y="${yTete + r * 0.6}" width="${r * 0.76}" height="${yEpaules - yTete}" fill="${couleurs.peau}"/>
    ${tete(xBuste, yTete, r, config, m, couleurs.peau)}
    <g transform="rotate(-24 ${xBuste} ${yEpaules + lBras / 2})">
      <rect x="${xBuste - lBras / 2}" y="${yEpaules}" width="${lBras}" height="${buste * 0.92}" rx="${lBras / 2}" fill="${couleurs.peau}"/>
      <rect x="${xBuste - lBras / 2}" y="${yEpaules}" width="${lBras}" height="${buste * 0.4}" rx="${lBras / 2}" fill="${couleurs.haut}"/>
    </g>
    <g stroke="${nuit}" stroke-linecap="round" fill="none">
      <circle cx="${xRoue}" cy="${yRoue}" r="${R - 3}" stroke-width="6"/>
      <g stroke-width="2.4">${rayons}</g>
      <path d="M${xGenou + lJambe * 0.2} ${yPied + 0.035 * F}H${xGenou + 0.09 * F}" stroke-width="5"/>
      <circle cx="${xGenou + 0.06 * F}" cy="${sol - 7}" r="7" stroke-width="5"/>
    </g>
    <circle cx="${xRoue}" cy="${yRoue}" r="6" fill="${nuit}"/>`;
}

/** Renvoie le dessin SVG de l'avatar. `fond` est l'aplat derrière lui. */
export function apercuAvatar(config = AVATAR_PAR_DEFAUT, { fond = 'var(--bk-violet)', titre = decrireAvatar(config), serre = false } = {}) {
  const c = { ...AVATAR_PAR_DEFAUT, ...config };
  const m = mesures(c);
  const tenue = TENUES[c.tenue] ?? TENUES.orange;
  const couleurs = { ...tenue, peau: (TEINTES[c.teinte] ?? TEINTES[2]).couleur };
  const corps = c.posture === 'fauteuil' ? enFauteuil(c, m, couleurs) : debout(c, m, couleurs);
  // `serre` recadre sur la silhouette, pour les petites vignettes.
  return `<svg class="bk-avatar" viewBox="${serre ? '28 30 144 186' : '0 0 200 260'}" role="img" aria-label="${titre}">
    <rect width="200" height="260" fill="${fond}"/>
    ${corps}
  </svg>`;
}

/** Description en mots de l'avatar, pour les lecteurs d'écran et le récapitulatif. */
export function decrireAvatar(config) {
  const c = { ...AVATAR_PAR_DEFAUT, ...config };
  const taille = `${(nombre(c.taille, 170) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
  const posture = c.posture === 'fauteuil' ? 'en fauteuil' : 'debout';
  const tenue = (TENUES[c.tenue] ?? TENUES.orange).nom.toLowerCase();
  return `Avatar ${posture}, ${taille}, ${tenue}`;
}
