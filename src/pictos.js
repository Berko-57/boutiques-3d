import { icone } from './boutik/icones.js';

// Les icônes de l'interface du monde et du catalogue : celles de la page d'arrivée (boutik/icones.js),
// plus celles qui lui manquent, au même style Lucide (trait de 2,25 px, voir .bk-icone dans boutik/charte.css).

const TRACES = {
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  panier: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  recherche: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  porte: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
  regle: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  cube: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
};

export function picto(nom, { taille = 24 } = {}) {
  if (!TRACES[nom]) return icone(nom, { taille });
  return `<svg class="bk-icone" width="${taille}" height="${taille}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${TRACES[nom]}</svg>`;
}

/** Remplace chaque élément `<span data-picto="nom">` par son icône. */
export function poserPictos(racine = document) {
  racine.querySelectorAll('[data-picto]').forEach((el) => { el.outerHTML = picto(el.dataset.picto, { taille: Number(el.dataset.taille) || 24 }); });
}
