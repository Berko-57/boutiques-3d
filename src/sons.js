// Les sons du monde : une musique de fond, l'ambiance de la rue, les pas, le carillon des boutiques,
// la voix des vendeurs (ils parlent « en yaourt », lettre par lettre : une petite syllabe aiguë par lettre du texte)
// et deux petits sons d'interface.
//
// - Les fichiers sont dans public/sons/, fabriqués par outils/sons.py (ElevenLabs) ; leur liste est src/sons.json.
// - La musique, l'ambiance et les bruitages n'appartiennent qu'au monde 3D : rien de tout cela dans la vue en liste.
// - La page d'arrivée n'a que deux sons, fabriqués sur place : un « tic » sur ses boutons et l'envol vers la rue.
// - Le bouton « Son » de la barre du monde coupe tout d'un geste ; le choix est gardé sur l'appareil (boutik.son).
// - Un navigateur ne laisse jouer du son qu'après un geste de la personne : on attend donc son premier clic.
// - Tout reste discret : la musique et l'ambiance passent derrière, les bruitages ne couvrent rien.
//
// creerSons() rend : ouvrir(actif), couper(oui), coupe, pas({ course }), lieu(dedans), carillon(),
// parler({ id, personne, texte, doux }), taire(), effet(nom), pop(), et pour la page d'arrivée tic() et envol().

import LISTE from './sons.json';

const DOSSIER = `${import.meta.env.BASE_URL}sons/`;
const CLE = 'boutik.son'; // « non » : la personne a coupé le son

// Les niveaux, de 0 à 1. La musique et l'ambiance restent basses : on doit pouvoir les oublier.
const NIVEAU = { tic: 0.07, envol: 0.16, musique: 0.15, ambiance: 0.45, ambianceDedans: 0.16, pas: 0.2, pasCourse: 0.3, voix: 0.34, carillon: 0.2, commande: 0.32, pop: 0.16 };

// La parole des vendeurs. Le rythme : tant de millièmes de seconde par caractère ; une longue réponse va plus vite,
// pour tenir en six secondes environ. Le texte de la bulle s'écrit au même rythme (src/discussion.js).
export const rythmeParole = (texte) => Math.max(14, Math.min(34, 6000 / Math.max(1, String(texte).length)));
// Les syllabes se chevauchent : chacune dure environ deux fois l'écart qui la sépare de la suivante, monte en douceur
// et s'éteint lentement sous la suivante. Sans ce fondu, la voix est hachée (chaque syllabe coupée net).
const ECART_SYLLABES = 0.08;  // deux syllabes ne se suivent pas de plus près
const DUREE_SYLLABE = 0.17;   // ce qu'on entend de chacune, fondu compris
const MONTEE_SYLLABE = 0.016; // son attaque
const TENUE_SYLLABE = 0.05;   // puis elle reste pleine jusque-là, avant de s'éteindre
const SANS_ACCENT = { à: 'a', â: 'a', ä: 'a', è: 'é', ê: 'é', ë: 'é', î: 'i', ï: 'i', y: 'i', ô: 'o', ö: 'o', ù: 'u', û: 'u', ü: 'u', ç: 's', œ: 'e' };

const auHasard = (liste, sauf) => {
  const choix = liste.length > 1 ? liste.filter((element) => element !== sauf) : liste;
  return choix[Math.floor(Math.random() * choix.length)];
};

export function creerSons() {
  const Contexte = window.AudioContext ?? window.webkitAudioContext;
  let coupe = false;
  try { coupe = localStorage.getItem(CLE) === 'non'; } catch { /* navigation privée : le son reste actif */ }

  let ctx = null;
  let busPage = null; // les sons de la page d'arrivée : ils ne passent pas par le volume du monde
  let general = null, busMusique = null, busAmbiance = null, filtreAmbiance = null, busEffets = null;
  let voulu = false;   // le monde 3D est à l'écran : la musique et l'ambiance doivent tourner
  let dedans = false;  // le personnage est dans une boutique : la rue s'entend de loin
  let boucles = false; // la musique et l'ambiance sont lancées
  let voixEnCours = null;
  const dernier = { pas: null };
  const planches = new Map(); // 'femme' ou 'homme' -> { tampon, attaques } : la voix prête à parler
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
    busPage = ctx.createGain();
    busPage.connect(ctx.destination);
  }

  // Les sons de la page d'arrivée partent dès le premier clic : on prépare le contexte s'il n'existe pas encore.
  function pourLaPage() {
    if (coupe || !Contexte) return false;
    preparer();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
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
    Object.keys(LISTE.voix).forEach(chargerPlanche);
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

  // La planche d'une voix : un seul son, une case par lettre. On y cherche l'attaque de chaque syllabe en lisant le son
  // lui-même, car le décodage d'un mp3 décale tout de quelques millièmes de seconde, selon le navigateur.
  async function chargerPlanche(genre) {
    const { fichier, case: largeur, lettres } = LISTE.voix[genre];
    const tampon = await charger(fichier);
    if (!tampon || planches.has(genre)) return;
    const onde = tampon.getChannelData(0);
    const attaques = new Map();
    lettres.forEach((lettre, rang) => {
      const fin = Math.min(onde.length, Math.floor((rang + 1) * largeur * tampon.sampleRate));
      for (let i = Math.floor(rang * largeur * tampon.sampleRate); i < fin; i += 1) {
        if (Math.abs(onde[i]) > 0.03) {
          attaques.set(lettre, Math.max(0, i / tampon.sampleRate - 0.003));
          break;
        }
      }
    });
    planches.set(genre, { tampon, attaques });
  }

  function taire() {
    if (!voixEnCours || !ctx) return;
    const { sources, gain } = voixEnCours;
    voixEnCours = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    for (const source of sources) {
      try { source.stop(ctx.currentTime + 0.15); } catch { /* déjà finie */ }
    }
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
     * Une personne de boutique parle, lettre par lettre : chaque lettre du texte déclenche une courte syllabe,
     * jouée vite et plus aiguë que la voix d'origine. Le texte s'écrit au même rythme (voir src/discussion.js).
     * `personne` : son modèle (« femme-14 », « homme-02 »…), qui choisit la voix ; `id` : sa boutique, qui lui donne
     * une hauteur de voix à elle ; `doux` : de loin, à mi-voix (le bonjour quand on passe la porte).
     */
    parler({ id = '', personne = '', texte = '', doux = false } = {}) {
      if (!audible() || ctx.state !== 'running') return;
      taire();
      const genre = personne.startsWith('femme') ? 'femme' : 'homme';
      const planche = planches.get(genre);
      if (!planche) return void chargerPlanche(genre); // pas encore chargée : elle le sera pour la phrase suivante
      const parCaractere = rythmeParole(texte) / 1000;
      const empreinte = [...id].reduce((somme, lettre) => somme + lettre.charCodeAt(0), 0);
      const hauteur = (genre === 'femme' ? 1.55 : 1.3) + (empreinte % 5) * 0.035;
      const caracteres = [...texte.toLowerCase()];
      const question = texte.trimEnd().endsWith('?');
      const sortie = ctx.createGain();
      sortie.gain.value = NIVEAU.voix * (doux ? 0.55 : 1);
      // Un filtre adoucit les consonnes, que la hauteur de la voix rend sèches.
      const douceur = ctx.createBiquadFilter();
      douceur.type = 'lowpass';
      douceur.frequency.value = 5200;
      douceur.Q.value = 0.5;
      sortie.connect(douceur).connect(busEffets);
      const depart = ctx.currentTime + 0.03;
      const sources = [];
      let derniere = -1;
      caracteres.forEach((caractere, rang) => {
        const attaque = planche.attaques.get(SANS_ACCENT[caractere] ?? caractere);
        const quand = rang * parCaractere;
        if (attaque === undefined || quand - derniere < ECART_SYLLABES) return; // espace, ponctuation, ou trop près de la précédente
        derniere = quand;
        // La hauteur ondule lentement d'une syllabe à l'autre, comme une phrase chantonnée, au lieu de sauter au hasard ;
        // une question monte sur la fin.
        const montee = question ? Math.max(0, rang - (caracteres.length - 10)) * 0.02 : 0;
        const ondulation = Math.sin(rang * 0.42 + empreinte) * 0.035 + (Math.random() - 0.5) * 0.016;
        const vitesse = hauteur * (1 + ondulation + montee);
        const source = ctx.createBufferSource();
        source.buffer = planche.tampon;
        source.playbackRate.value = vitesse;
        const forme = ctx.createGain();
        forme.gain.setValueAtTime(0, depart + quand);
        forme.gain.linearRampToValueAtTime(1, depart + quand + MONTEE_SYLLABE);
        forme.gain.setValueAtTime(1, depart + quand + TENUE_SYLLABE);
        forme.gain.linearRampToValueAtTime(0, depart + quand + DUREE_SYLLABE);
        source.connect(forme).connect(sortie);
        source.start(depart + quand, attaque, DUREE_SYLLABE * vitesse + 0.02);
        sources.push(source);
      });
      voixEnCours = { sources, gain: sortie };
    },
    taire,
    /** Un son d'interface enregistré : 'commande' (le choix du panier est validé). */
    effet: (nom) => { if (LISTE[nom]) jouer(LISTE[nom], { niveau: NIVEAU[nom] ?? 0.3 }); },
    /** Page d'arrivée : un « tic » très court, sur un bouton. */
    tic() {
      if (!pourLaPage()) return;
      const t = ctx.currentTime + 0.005;
      const note = ctx.createOscillator();
      note.type = 'sine';
      note.frequency.setValueAtTime(740, t);
      note.frequency.exponentialRampToValueAtTime(520, t + 0.05);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(NIVEAU.tic, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      note.connect(gain).connect(busPage);
      note.start(t);
      note.stop(t + 0.09);
    },
    /** Page d'arrivée : l'envol vers la rue, pendant que la planète grossit. Un souffle qui monte, et une note avec lui. */
    envol(duree = 1.5) {
      if (!pourLaPage()) return;
      const t = ctx.currentTime + 0.01;
      const souffle = ctx.createBufferSource();
      const bruit = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duree), ctx.sampleRate);
      const onde = bruit.getChannelData(0);
      for (let i = 0; i < onde.length; i += 1) onde[i] = Math.random() * 2 - 1;
      souffle.buffer = bruit;
      const filtre = ctx.createBiquadFilter();
      filtre.type = 'bandpass';
      filtre.Q.value = 1.1;
      filtre.frequency.setValueAtTime(220, t);
      filtre.frequency.exponentialRampToValueAtTime(3200, t + duree * 0.85);
      const note = ctx.createOscillator();
      note.type = 'sine';
      note.frequency.setValueAtTime(196, t);
      note.frequency.exponentialRampToValueAtTime(784, t + duree * 0.85);
      const douceur = ctx.createGain();
      douceur.gain.value = 0.25; // la note reste derrière le souffle
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(NIVEAU.envol, t + duree * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      souffle.connect(filtre).connect(gain);
      note.connect(douceur).connect(gain);
      gain.connect(busPage);
      souffle.start(t);
      note.start(t);
      note.stop(t + duree);
    },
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
