// Le SIRET d'un commerçant : on ne crée pas une boutique au hasard, il faut une vraie entreprise, en activité.
// Deux contrôles, dans l'ordre :
// 1. sur place : 14 chiffres, et la clé de contrôle (formule de Luhn) est bonne ;
// 2. dans l'annuaire officiel des entreprises (recherche-entreprises.api.gouv.fr, service public, sans clé) :
//    l'établissement existe et il est ouvert. On en tire son nom et sa ville, que le commerçant confirme.
// Seul le SIRET part vers l'annuaire : c'est une donnée publique.
//
// Ce que ce contrôle ne fait pas : un SIRET se trouve en ligne, il ne prouve pas que la personne est bien
// le commerçant. Sur le vrai site, l'équipe Boutik validera chaque boutique à la main avant de l'ouvrir.

const ANNUAIRE = 'https://recherche-entreprises.api.gouv.fr/search';

/** Ne garde que les chiffres de ce qui a été tapé (les espaces sont permis à la saisie). */
export const chiffresSiret = (texte) => String(texte ?? '').replace(/\D/g, '');

/** « 356 000 000 00048 » : le SIREN par groupes de trois, puis le numéro de l'établissement. */
export const siretLisible = (siret) => `${siret.slice(0, 3)} ${siret.slice(3, 6)} ${siret.slice(6, 9)} ${siret.slice(9)}`;

/** Vrai si le numéro a 14 chiffres et une clé de contrôle juste. */
export function siretBienForme(siret) {
  if (!/^\d{14}$/.test(siret)) return false;
  const somme = [...siret].reverse().reduce((total, chiffre, rang) => {
    const n = Number(chiffre) * (rang % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  if (somme % 10 === 0) return true;
  // La Poste fait exception : ses établissements suivent une autre règle (la somme des chiffres est un multiple de 5).
  return siret.startsWith('356000000') && [...siret].reduce((total, chiffre) => total + Number(chiffre), 0) % 5 === 0;
}

/**
 * DÉMO : une entreprise fictive, pour essayer l'ouverture d'une boutique sans SIRET sous la main.
 * Son numéro est inventé (il commence par 0000, ce qu'aucune vraie entreprise n'a), bien formé, et différent à chaque
 * fois : on peut ouvrir plusieurs boutiques d'essai. Rien n'est envoyé à l'annuaire. À retirer sur le vrai site.
 */
export function entrepriseFictive() {
  const debut = `0000${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
  const siret = [...'0123456789'].map((cle) => debut + cle).find(siretBienForme);
  return { siret, nom: 'Entreprise fictive', ville: '', verifie: false, fictive: true };
}

// « ATELIER D'ESSAI » devient « Atelier d'Essai » : l'annuaire écrit tout en capitales.
const PETITS_MOTS = new Set(['de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'et', 'à', 'au', 'aux', 'en', 'sur']);
const enMinuscules = (nom) => String(nom ?? '').toLowerCase()
  .replace(/\p{L}+/gu, (mot, place) => (place > 0 && PETITS_MOTS.has(mot) ? mot : mot[0].toUpperCase() + mot.slice(1)));

/**
 * Cherche l'établissement dans l'annuaire. Renvoie :
 *   { etat: 'trouve', nom, ville, active }   il existe (active : faux s'il est fermé) ;
 *   { etat: 'inconnu' }                       l'annuaire ne le connaît pas ;
 *   { etat: 'injoignable' }                   l'annuaire ne répond pas (pas de réseau, panne, trop lent).
 */
export async function chercherEntreprise(siret) {
  const limite = new AbortController();
  const minuterie = setTimeout(() => limite.abort(), 8000);
  try {
    const reponse = await fetch(`${ANNUAIRE}?q=${siret}&per_page=1`, { signal: limite.signal, headers: { Accept: 'application/json' } });
    if (!reponse.ok) return { etat: 'injoignable' };
    const entreprise = (await reponse.json()).results?.[0];
    const etablissement = [...(entreprise?.matching_etablissements ?? []), entreprise?.siege].find((e) => e?.siret === siret);
    if (!etablissement) return { etat: 'inconnu' };
    return {
      etat: 'trouve',
      nom: enMinuscules(entreprise.nom_complet || entreprise.nom_raison_sociale || ''),
      ville: [etablissement.code_postal, enMinuscules(etablissement.libelle_commune)].filter(Boolean).join(' '),
      active: etablissement.etat_administratif === 'A',
    };
  } catch {
    return { etat: 'injoignable' };
  } finally {
    clearTimeout(minuterie);
  }
}
