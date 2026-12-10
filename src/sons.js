// Les sons du monde : une musique de fond, l'ambiance de la rue, les pas, le carillon des boutiques,
// la voix des vendeurs (ils parlent « en yaourt » : des syllabes qui ne veulent rien dire) et deux petits sons d'interface.
//
// - Les fichiers sont dans public/sons/, fabriqués par outils/sons.py (ElevenLabs) ; leur liste est src/sons.json.
// - Rien ne joue sur la page d'arrivée ni dans la vue en liste : le son appartient au monde 3D.
// - Le bouton « Son » de la barre du monde coupe tout d'un geste ; le choix est gardé sur l'appareil (boutik.son).
// - Un navigateur ne laisse jouer du son qu'après un geste de la personne : on attend donc son premier clic.
// - Tout reste discret : la musique et l'ambiance passent derrière, les bruitages ne couvrent rien.
//
// creerSons() rend : ouvrir(actif), couper(oui), coupe, pas({ course }), lieu(dedans), carillon(),
// voix({ id, personne, longueur, doux }), taire(), effet(nom), pop().

import LISTE from './sons.json';

const DOSSIER = `${import.meta.env.BASE_URL}sons/`;
const CLE = 'boutik.son'; // « non » : la personne a coupé le son

// Les niveaux, de 0 à 1. La musique et l'ambiance restent basses : on doit pouvoir les oublier.
const NIVEAU = { musique: 0.15, ambiance: 0.45, ambianceDedans: 0.16, pas: 0.2, pasCourse: 0.3, voix: 0.42, carillon: 0.2, commande: 0.32, pop: 0.16 };

const auHasard = (liste, sauf) => {
  const choix = liste.length > 1 ? liste.filter((element) => element !== sauf) : liste;
  return choix[Math.floor(Math.random() * choix.length)];
};

export function creerSons() {
  const Contexte = window.AudioContext ?? window.webkitAudioContext;
  let coupe = false;
  try { coupe = localStorage.getItem(CLE) === 'non'; } catch { /* navigation privée : le son reste actif */ }

  let ctx = null;
  let general = null, busMusique = null, busAmbiance = null, filtreAmbiance = null, busEffets = null;
  let voulu = false;   // le monde 3D est à l'écran : la musique et l'ambiance doivent tourner
  let dedans = false;  // le personnage est dans une boutique : la rue s'entend de loin
  let boucles = false; // la musique et l'ambiance sont lancées
  let voixEnCours = null;
  const dernier = { pas: null, voix: null };
  const tampons = new Map(); // fichier -> promesse de son décodé (ou rien s'il n'a pas pu être chargé)

  const audible = () => Boolean(ctx) && voulu && !coupe;

  function preparer() {
    if (ctx || !Contexte) return;
    ctx = new Contexte();
    general = ctx.createGain();
    general.gain.value = 0;
    general.connect(ctx.destination);
    busMusique = ctx.createGain();
    busMusique.gain.value = NIVEAU.musique;
    busMusique.connect(general);
    // L'ambiance passe par un filtre : dans une boutique, la rue devient un bruit sourd derrière la porte.
    filtreAmbiance = ctx.createBiquadFilter();
    filtreAmbiance.type = 'lowpass';
    filtreAmbiance.frequency.value = 18000;
    filtreAmbiance.connect(general);
    busAmbiance = ctx.createGain();
    busAmbiance.gain.value = NIVEAU.ambiance;
    busAmbiance.connect(filtreAmbiance);
    busEffets = ctx.createGain();
    busEffets.connect(general);
  }

  function charger(fichier) {
    if (!tampons.has(fichier)) {
      tampons.set(fichier, fetch(DOSSIER + fichier)
        .then((reponse) => (reponse.ok ? reponse.arrayBuffer() : Promise.reject(new Error(fichier))))
        .then((donnees) => ctx.decodeAudioData(donnees))
        .catch(() => null)); // un son qui manque ne casse rien : il ne joue pas, c'est tout
    }
    return tampons.get(fichier);
  }

  async function lancerBoucle({ fichier, debut, fin }, bus, depuisLeDebut) {
    const tampon = await charger(fichier);
    if (!tampon) return;
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    source.loop = true;
    source.loopStart = debut;
    source.loopEnd = Math.min(fin, tampon.duration);
    source.connect(bus);
    source.start(0, depuisLeDebut ? 0 : debut); // la musique joue son intro une fois, puis tourne sur sa boucle
  }

  // Met le son en accord avec la situation : monde à l'écran ou non, son coupé ou non.
  function regler() {
    if (!ctx) return;
    const maintenant = ctx.currentTime;
    general.gain.cancelScheduledValues(maintenant);
    general.gain.setTargetAtTime(audible() ? 1 : 0, maintenant, audible() ? 0.6 : 0.12);
    if (!audible()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (boucles) return;
    boucles = true;
    lancerBoucle(LISTE.musique, busMusique, true);
    lancerBoucle(LISTE.ambiance, busAmbiance, false);
    // Les petits sons sont chargés d'avance, pour partir sans retard au premier pas.
    [...LISTE.pas.rue, ...LISTE.pas.boutique, LISTE.carillon, LISTE.commande].forEach(charger);
    Object.values(LISTE.voix).forEach((longueurs) => Object.values(longueurs).flat().forEach((voix) => charger(voix.fichier)));
  }

  // Le premier geste de la personne donne au navigateur le droit de jouer du son.
  const surGeste = () => {
    if (coupe) return;
    preparer();
    if (ctx?.state === 'suspended' && voulu) ctx.resume().catch(() => {});
    regler();
  };
  for (const geste of ['click', 'touchend', 'keydown']) window.addEventListener(geste, surGeste, { capture: true, passive: true });

  // Onglet en arrière-plan : tout se tait, et reprend au retour.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (audible()) ctx.resume().catch(() => {});
  });

  /** Joue un son court. Renvoie ce qu'il faut pour l'arrêter, ou rien s'il ne joue pas. */
  async function jouer(fichier, { niveau = 1, vitesse = 1 } = {}) {
    if (!audible() || ctx.state !== 'running') return null;
    const tampon = await charger(fichier);
    if (!tampon || !audible()) return null;
    const source = ctx.createBufferSource();
    source.buffer = tampon;
    source.playbackRate.value = vitesse;
    const gain = ctx.createGain();
    gain.gain.value = niveau;
    source.connect(gain).connect(busEffets);
    source.start();
    return { source, gain };
  }

  function taire() {
    if (!voixEnCours || !ctx) return;
    const { source, gain } = voixEnCours;
    voixEnCours = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    try { source.stop(ctx.currentTime + 0.2); } catch { /* déjà finie */ }
  }

  return {
    /** Le monde 3D est à l'écran (vrai) ou non (faux : page d'arrivée, vue en liste). */
    ouvrir(actif) {
      voulu = Boolean(actif);
      if (!voulu) taire();
      if (voulu && !coupe) preparer();
      regler();
    },
    get coupe() { return coupe; },
    /** Coupe ou remet tous les sons. Le choix est gardé pour les prochaines visites. */
    couper(oui) {
      coupe = Boolean(oui);
      try { localStorage.setItem(CLE, coupe ? 'non' : 'oui'); } catch { /* le choix vaut pour cette visite */ }
      if (coupe) taire();
      else preparer();
      regler();
    },
    /** Un pas du personnage : sur les pavés de la rue, ou sur le parquet d'une boutique. */
    pas({ course = false } = {}) {
      if (!audible()) return;
      dernier.pas = auHasard(LISTE.pas[dedans ? 'boutique' : 'rue'], dernier.pas);
      jouer(dernier.pas, { niveau: (course ? NIVEAU.pasCourse : NIVEAU.pas) * (0.85 + Math.random() * 0.3), vitesse: (course ? 1.08 : 0.97) + Math.random() * 0.1 });
    },
    /** Le personnage entre dans une boutique (vrai) ou revient dans la rue (faux). */
    lieu(estDedans) {
      dedans = Boolean(estDedans);
      if (!ctx) return;
      busAmbiance.gain.setTargetAtTime(dedans ? NIVEAU.ambianceDedans : NIVEAU.ambiance, ctx.currentTime, 0.35);
      filtreAmbiance.frequency.setTargetAtTime(dedans ? 900 : 18000, ctx.currentTime, 0.35);
    },
    carillon: () => { jouer(LISTE.carillon, { niveau: NIVEAU.carillon }); },
    /**
     * Une personne de boutique parle. `personne` : son modèle (« femme-14 », « homme-02 »…), qui choisit la voix ;
     * `id` : sa boutique, qui lui donne une hauteur de voix à elle ; `longueur` : 'court', 'moyen' ou 'long' ;
     * `doux` : de loin, à mi-voix (le bonjour quand on passe la porte).
     */
    async voix({ id = '', personne = '', longueur = 'moyen', doux = false } = {}) {
      if (!audible()) return;
      taire();
      const choix = LISTE.voix[personne.startsWith('femme') ? 'femme' : 'homme'][longueur];
      dernier.voix = auHasard(choix, dernier.voix);
      const empreinte = [...id].reduce((somme, lettre) => somme + lettre.charCodeAt(0), 0);
      const lancee = await jouer(dernier.voix.fichier, { niveau: NIVEAU.voix * (doux ? 0.55 : 1), vitesse: 0.96 + (empreinte % 7) * 0.025 });
      if (lancee) voixEnCours = lancee;
    },
    taire,
    /** Un son d'interface enregistré : 'commande' (le choix du panier est validé). */
    effet: (nom) => { if (LISTE[nom]) jouer(LISTE[nom], { niveau: NIVEAU[nom] ?? 0.3 }); },
    /** Un petit « pop » fabriqué sur place : un article vient d'entrer dans le panier. */
    pop() {
      if (!audible() || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const note = ctx.createOscillator();
      note.type = 'sine';
      note.frequency.setValueAtTime(520, t);
      note.frequency.exponentialRampToValueAtTime(880, t + 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(NIVEAU.pop, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      note.connect(gain).connect(busEffets);
      note.start(t);
      note.stop(t + 0.18);
    },
  };
}
