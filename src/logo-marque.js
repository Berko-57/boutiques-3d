// Le logo d'une marque, sur une plaque à sa couleur. Décoratif : le nom de la marque est toujours écrit à côté.
// Trois cas : une image du site (chemin dans public/), une image choisie par le commerçant (gardée dans le navigateur),
// ou ses initiales quand elle n'a pas de logo. Sert à la vue simple (catalogue.js) et à l'Espace boutique.

const source = (logo) => (logo.startsWith('data:') ? logo : `${import.meta.env.BASE_URL}${logo}`);

export function logoMarque(b) {
  const fond = `background:${b.plaque ?? 'var(--bk-bleu-nuit)'}`;
  if (b.logo) return `<span class="marque-logo" style="${fond}"><img src="${source(b.logo)}" alt="" width="64" height="64" loading="lazy"></span>`;
  if (b.initiales) return `<span class="marque-logo marque-initiales" style="${fond}" aria-hidden="true">${b.initiales}</span>`;
  return '';
}
