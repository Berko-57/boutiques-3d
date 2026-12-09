import { BOUTIQUES } from './produits.js';

// Les notes des marques, en étoiles sur 5.
// Chaque visiteur peut donner sa note à une marque ; elle est gardée sur son appareil (cette démo n'a pas de serveur).
// Les trois boutiques d'exemple partent avec des notes d'exemple (`avis` dans src/produits.js).
// Sity est une vraie marque : on ne lui invente pas de note. Elle n'a que celles que les visiteurs lui donnent.

const CLE = 'boutik-notes';
const ETOILE = '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>';

function lire() {
  try {
    const notes = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    return notes && typeof notes === 'object' ? notes : {};
  } catch {
    return {}; // stockage fermé ou abîmé : on fait comme si personne n'avait noté
  }
}

/** La note d'une marque : `moyenne` (ou null s'il n'y a aucun avis), `nombre` d'avis, `mienne` (la note du visiteur, ou 0). */
export function noteDe(idBoutique) {
  const exemple = BOUTIQUES.find((b) => b.id === idBoutique)?.avis ?? { note: 0, nombre: 0 };
  const mienne = Math.min(5, Math.max(0, Math.round(Number(lire()[idBoutique]) || 0)));
  const nombre = exemple.nombre + (mienne ? 1 : 0);
  return {
    moyenne: nombre ? (exemple.note * exemple.nombre + mienne) / nombre : null,
    nombre,
    mienne,
  };
}

/** Enregistre la note du visiteur pour une marque (de 1 à 5). */
export function noter(idBoutique, valeur) {
  const notes = lire();
  notes[idBoutique] = Math.min(5, Math.max(1, Math.round(valeur)));
  try {
    localStorage.setItem(CLE, JSON.stringify(notes));
  } catch {
    // Sans stockage, la note vaut pour cette visite seulement.
  }
}

// 4.6 -> « 4,6 »
const virgule = (nombre) => nombre.toFixed(1).replace('.', ',');

/** Une étoile seule, pleine ou vide. */
export function etoile({ taille = 20 } = {}) {
  return `<svg class="etoile" width="${taille}" height="${taille}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ETOILE}</svg>`;
}

/** La note d'une marque en clair : cinq étoiles remplies à proportion, la moyenne, le nombre d'avis. */
export function etoiles(idBoutique, { taille = 20 } = {}) {
  const { moyenne, nombre } = noteDe(idBoutique);
  if (moyenne === null) return '<p class="note note-vide">Pas encore d’avis</p>';
  const rang = Array.from({ length: 5 }, () => etoile({ taille })).join('');
  const avis = `${nombre} avis`;
  return `
    <p class="note" role="img" aria-label="Note : ${virgule(moyenne)} sur 5, ${avis}">
      <span class="note-etoiles" aria-hidden="true">
        <span class="note-fond">${rang}</span>
        <span class="note-pleines" style="width: ${(moyenne / 5 * 100).toFixed(1)}%">${rang}</span>
      </span>
      <span class="note-chiffre" aria-hidden="true">${virgule(moyenne)}</span>
      <span class="note-nombre" aria-hidden="true">(${avis})</span>
    </p>`;
}
