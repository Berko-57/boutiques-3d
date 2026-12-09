import { picto } from '../pictos.js';
import PLANS from '../plans.json';
import {
  SALLE, PAS, PASSAGE, MAX_MEUBLES, MEUBLES, AMBIANCES, amenagementDeDepart, articlesExposes, caler, devantDe, emprise,
  lieuEnMots, peutExposer, placeLibre, sensEnMots, vendeurDe, verifier,
} from '../plan-boutique.js';

// L'écran « Aménagement » de l'Espace boutique : le commerçant place ses meubles sur le plan de sa boutique
// et choisit les articles que chacun expose. Les règles (grille, chevauchements, passage) sont dans
// src/plan-boutique.js ; l'aperçu en 3D dans src/espace/apercu-boutique.js, chargé à la demande.
//
// Tout ce qu'on fait en glissant un meuble se fait aussi au clavier et avec des boutons :
// on choisit un meuble (sur le plan ou dans la liste), puis « Vers la gauche », « Tourner »...
// Un déplacement qui n'est pas permis est refusé, et l'écran dit pourquoi.

const CM = 100;                     // le plan est dessiné en centimètres
const BORD = { x: 540, haut: 500, bas: 510 };
const demiL = (SALLE.largeur / 2) * CM, demiP = (SALLE.profondeur / 2) * CM;
const pluriel = (n, mot, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;
const liste = (mots) => new Intl.ListFormat('fr', { type: 'conjunction' }).format(mots);

/**
 * Affiche l'écran dans `zone`. `outils` : ce que l'Espace boutique prête
 * ({ bureau, id, apres(ok), annoncer(message, { erreur }), echapper(texte), visuel(article) }).
 */
export function ecranAmenagement(zone, { bureau, id, apres, annoncer, echapper, visuel }) {
  const base = bureau.base(id);
  const enLigne = () => bureau.brouillon(id).articles.filter((a) => !a.masque);
  // Les articles exposés dans l'agencement d'origine, dans l'ordre mur de gauche, mur du fond, mur de droite
  // (d'après src/plans.json, écrit par Blender avec la boutique).
  const cote = (p) => { const x = PLANS[id]?.articles[p.id]?.cible[3] ?? 0; return x < -4 ? 0 : x > 4 ? 2 : 1; };
  const exposesAuDepart = [...(base?.produits ?? [])].sort((a, b) => cote(a) - cote(b)).map((p) => p.id);
  const depart = (kit) => amenagementDeDepart(id, enLigne(), exposesAuDepart, kit);

  let plan = structuredClone(bureau.brouillon(id).amenagement) ?? depart();
  let cree = Boolean(bureau.brouillon(id).amenagement); // le brouillon a-t-il déjà son aménagement ?
  let controle = verifier(plan);
  let choisi = '';        // l'identifiant du meuble choisi
  let glisse = null;      // le meuble que l'on fait glisser : { meuble, depart, essai, permis }
  let apercu = null;      // l'aperçu 3D, s'il a pu être créé
  let echelle = 2;        // centimètres du plan par pixel d'écran
  const historique = [];  // pour « Annuler le dernier geste »

  const meubleChoisi = () => plan.meubles.find((m) => m.id === choisi);
  const numero = (meuble) => plan.meubles.indexOf(meuble) + 1;
  const nomArticle = (idArticle) => enLigne().find((a) => a.id === idArticle)?.nom ?? '';

  zone.classList.add('pl-large'); // le plan et l'aperçu côte à côte : cet écran prend toute la largeur
  zone.innerHTML = `
    <header class="es-tete">
      <div>
        <h1 tabindex="-1">Aménagement</h1>
        <p class="es-chapeau">Placez vos meubles, choisissez ce que chacun expose. Les visiteurs retrouvent la même boutique en 3D.</p>
      </div>
    </header>
    <p class="pl-info" id="pl-info"></p>
    <div class="pl-grille">
      <section class="es-carte pl-carte-plan" aria-labelledby="pl-t-plan">
        <div class="es-tete">
          <h2 id="pl-t-plan">Le plan</h2>
          <button type="button" class="bk-bouton" id="pl-annuler" data-cle="annuler">${picto('annuler')}Annuler le dernier geste</button>
        </div>
        <p class="pl-aide">Faites glisser un meuble. Ou choisissez-le, puis utilisez les boutons ou les flèches du clavier. Un carreau fait 50 cm.</p>
        <div class="pl-cadre"><svg id="pl-plan" class="pl-plan" viewBox="${-BORD.x} ${-BORD.haut} ${BORD.x * 2} ${BORD.haut + BORD.bas}" role="group" aria-label="Plan de la boutique, vue de dessus. L’entrée est en bas."></svg></div>
        <ul class="pl-legende">
          <li><span class="pl-l-devant"></span>Côté tourné vers les clients</li>
          <li><span class="pl-l-passage"></span>Passage pour un fauteuil</li>
          <li><span class="pl-l-vendeur"></span>Vendeur</li>
        </ul>
        <div class="pl-outils" id="pl-outils"></div>
        <div class="pl-etat" id="pl-etat" role="status"></div>
      </section>
      <div class="pl-cote">
        <section class="es-carte" aria-labelledby="pl-t-vue">
          <h2 id="pl-t-vue">Aperçu en 3D</h2>
          <div class="pl-toile" id="pl-toile"><p class="pl-attente">L’aperçu arrive…</p></div>
          <div class="pl-vues" id="pl-vues" hidden>
            <button type="button" class="bk-bouton" data-vue="haut" aria-pressed="true">Vue d’en haut</button>
            <button type="button" class="bk-bouton" data-vue="entree" aria-pressed="false">Vue de l’entrée</button>
            <button type="button" class="bk-bouton" data-tourner-vue="-1">${picto('tourner')}Tourner la vue</button>
          </div>
        </section>
        <section class="es-carte" aria-labelledby="pl-t-ajout">
          <h2 id="pl-t-ajout">Ajouter un meuble</h2>
          <ul class="pl-catalogue">
            ${Object.entries(MEUBLES).filter(([, m]) => !m.unique).map(([type, m]) => `
              <li><button type="button" class="pl-ajout" data-ajouter="${type}" data-cle="ajout-${type}">
                ${picto('plus')}<span><b>${m.nom}</b><small>${m.role}</small></span>
              </button></li>`).join('')}
          </ul>
        </section>
        <section class="es-carte" aria-labelledby="pl-t-liste">
          <h2 id="pl-t-liste">Vos meubles</h2>
          <ol class="pl-liste" id="pl-liste"></ol>
        </section>
        ${base ? '' : `
        <section class="es-carte" aria-labelledby="pl-t-ambiance">
          <h2 id="pl-t-ambiance">Ambiance</h2>
          <div class="bk-choix" role="radiogroup" aria-labelledby="pl-t-ambiance">
            ${AMBIANCES.map((a) => `<label><input type="radio" name="pl-ambiance" value="${a.kit}" ${a.kit === plan.kit ? 'checked' : ''}><span><b>${a.nom}</b> · ${a.role}</span></label>`).join('')}
          </div>
        </section>`}
        <button type="button" class="bk-lien pl-reprise" id="pl-reprise" data-cle="reprise">${base ? 'Revenir à l’agencement d’origine' : 'Repartir de l’agencement proposé'}</button>
      </div>
    </div>`;

  const svg = zone.querySelector('#pl-plan');
  const $ = (selecteur) => zone.querySelector(selecteur);

  // ---------------------------------------------------------------- Dessin

  // On redessine sans perdre la place du clavier : l'élément qui avait le focus le retrouve.
  function enGardantLeFocus(dessiner) {
    const cle = document.activeElement?.closest?.('[data-cle]')?.dataset.cle;
    dessiner();
    if (cle) zone.querySelector(`[data-cle="${cle}"]`)?.focus({ preventScroll: true });
  }

  function decrire(meuble) {
    const articles = meuble.articles.map(nomArticle).filter(Boolean);
    const expose = MEUBLES[meuble.type].places
      ? (articles.length ? ` Expose ${liste(articles)}.` : ' N’expose rien pour l’instant.')
      : '';
    return `${numero(meuble)}, ${MEUBLES[meuble.type].nom}, ${lieuEnMots(meuble)}, ${sensEnMots(meuble)}.${expose}`;
  }

  function formeMeuble(meuble, { fantome = false } = {}) {
    const [x0, z0, x1, z1] = emprise(meuble).map((n) => n * CM);
    const [dx, dz] = devantDe(meuble);
    const modele = MEUBLES[meuble.type];
    const e = 9; // l'épaisseur du trait qui marque le devant
    const devant = modele.auSol || meuble.type === 'plante' ? ''
      : dz ? `<rect class="pl-devant" x="${x0 + 6}" y="${dz > 0 ? z1 - e - 4 : z0 + 4}" width="${x1 - x0 - 12}" height="${e}" rx="3"/>`
        : `<rect class="pl-devant" x="${dx > 0 ? x1 - e - 4 : x0 + 4}" y="${z0 + 6}" width="${e}" height="${z1 - z0 - 12}" rx="3"/>`;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (fantome) return `<rect class="pl-forme" x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" rx="8"/>${devant}`;
    // Une zone de prise d'au moins 44 px, même pour un petit meuble.
    const prise = Math.max(44 * echelle, x1 - x0), priseH = Math.max(44 * echelle, z1 - z0);
    const r = 13 * echelle;
    return `
      <rect class="pl-prise" x="${cx - prise / 2}" y="${cz - priseH / 2}" width="${prise}" height="${priseH}"/>
      <rect class="pl-forme" x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" rx="8"/>${devant}
      <circle class="pl-pastille" cx="${cx}" cy="${cz}" r="${r}"/>
      <text class="pl-numero" x="${cx}" y="${cz}" font-size="${16 * echelle}" dy="0.36em">${numero(meuble)}</text>`;
  }

  function dessinerPlan() {
    const taille = 16 * echelle;
    const [vx, vz] = vendeurDe(plan).map((n) => n * CM);
    const porte = SALLE.demiPorte * CM;
    // Le tapis d'abord : il passe sous les meubles. Le meuble choisi en dernier : il passe devant.
    const ordre = [...plan.meubles].sort((a, b) => (MEUBLES[b.type].auSol ? 1 : 0) - (MEUBLES[a.type].auSol ? 1 : 0) || (a.id === choisi) - (b.id === choisi));
    svg.innerHTML = `
      <defs><pattern id="pl-points" x="${-demiL}" y="${-demiP}" width="${PAS * CM}" height="${PAS * CM}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="${1.4 * echelle}"/></pattern></defs>
      <rect class="pl-sol" x="${-demiL}" y="${-demiP}" width="${demiL * 2}" height="${demiP * 2}"/>
      <rect class="pl-points" x="${-demiL}" y="${-demiP}" width="${demiL * 2}" height="${demiP * 2}" fill="url(#pl-points)"/>
      <path class="pl-mur" d="M${-porte} ${demiP}H${-demiL}V${-demiP}H${demiL}V${demiP}H${porte}"/>
      <text class="pl-repere" x="0" y="${-demiP - taille * 0.7}" font-size="${taille}">Fond de la boutique</text>
      <text class="pl-repere" x="0" y="${demiP + taille * 1.5}" font-size="${taille}">Entrée, côté rue</text>
      ${controle.chemin.length > 1 ? `<polyline class="pl-passage" points="${controle.chemin.map(([x, z]) => `${x * CM},${z * CM}`).join(' ')}" stroke-width="${2.5 * echelle}" stroke-dasharray="${5 * echelle} ${5 * echelle}"/>` : ''}
      <circle class="pl-vendeur" cx="${vx}" cy="${vz}" r="${Math.max(24, 9 * echelle)}"/>
      ${ordre.map((m) => `
        <g class="pl-meuble ${MEUBLES[m.type].auSol ? 'au-sol' : ''} ${m.articles.length ? 'garni' : ''} ${m.id === choisi ? 'choisi' : ''}"
           data-meuble="${m.id}" data-cle="meuble-${m.id}" tabindex="0" role="button" aria-pressed="${m.id === choisi}" aria-label="${echapper(decrire(m))}">
          ${formeMeuble(m)}
        </g>`).join('')}
      <g class="pl-fantome" id="pl-fantome"></g>`;
  }

  function dessinerEtat() {
    const exposes = articlesExposes(plan).length, total = enLigne().length;
    const lignes = [];
    if (controle.ok) lignes.push(`<li class="ok">${picto('valide', { taille: 20 })}Le passage est libre de l’entrée au comptoir : ${PASSAGE * 100} cm, la place d’un fauteuil roulant.</li>`);
    for (const probleme of controle.problemes) lignes.push(`<li class="non">${picto('alerte', { taille: 20 })}${echapper(probleme)}</li>`);
    for (const conseil of controle.conseils) lignes.push(`<li class="conseil">${picto('info', { taille: 20 })}${echapper(conseil)}</li>`);
    lignes.push(total
      ? `<li class="${exposes ? 'ok' : 'conseil'}">${picto(exposes ? 'valide' : 'info', { taille: 20 })}${exposes
        ? `${pluriel(exposes, 'article exposé', 'articles exposés')} sur ${total} en ligne. Les autres restent dans votre catalogue.`
        : 'Aucun article exposé. Choisissez un meuble, puis ses articles.'}</li>`
      : `<li class="conseil">${picto('info', { taille: 20 })}Vous n’avez pas encore d’article en ligne. <a class="bk-lien" href="#article/nouveau">Ajouter un article</a></li>`);
    $('#pl-etat').innerHTML = `<ul>${lignes.join('')}</ul>`;
    $('#pl-annuler').disabled = historique.length === 0;
    $('#pl-info').innerHTML = !base
      ? 'Votre boutique n’a pas encore de local dans la rue. Votre aménagement est gardé : il sera prêt à son arrivée.'
      : cree ? '' : 'Pour l’instant, les visiteurs voient l’agencement d’origine. Votre premier changement crée votre aménagement : il reste dans votre brouillon jusqu’à « Publier ».';
    $('#pl-info').hidden = !$('#pl-info').textContent;
    $('#pl-reprise').hidden = Boolean(base) && !cree;
  }

  function dessinerOutils() {
    const meuble = meubleChoisi();
    if (!meuble) {
      $('#pl-outils').innerHTML = '<p class="es-vide">Choisissez un meuble sur le plan ou dans la liste : vous pourrez le déplacer, le tourner et choisir ses articles.</p>';
      return;
    }
    const modele = MEUBLES[meuble.type];
    const possibles = enLigne().filter((a) => peutExposer(meuble.type, a, plan.kit));
    const refuses = enLigne().length - possibles.length;
    const plein = meuble.articles.length >= modele.places;
    $('#pl-outils').innerHTML = `
      <h3><span class="pl-num">${numero(meuble)}</span>${modele.nom} <small>${lieuEnMots(meuble)}, ${sensEnMots(meuble)}</small></h3>
      <div class="pl-gestes">
        <button type="button" class="bk-bouton" data-pas="-1,0" data-cle="pas-g">${picto('fleche-gauche')}Vers la gauche</button>
        <button type="button" class="bk-bouton" data-pas="1,0" data-cle="pas-d">${picto('fleche-droite')}Vers la droite</button>
        <button type="button" class="bk-bouton" data-pas="0,-1" data-cle="pas-f">${picto('fleche-haut')}Vers le fond</button>
        <button type="button" class="bk-bouton" data-pas="0,1" data-cle="pas-e">${picto('fleche-bas')}Vers l’entrée</button>
        <button type="button" class="bk-bouton" data-tourner data-cle="tourner">${picto('tourner')}Tourner d’un quart</button>
        <button type="button" class="bk-bouton" data-retirer data-cle="retirer" ${modele.unique ? 'disabled' : ''}>${picto('corbeille')}Retirer</button>
      </div>
      ${modele.unique ? '<p class="pl-aide">Le comptoir reste dans la boutique : c’est là que se tient la personne qui accueille les visiteurs.</p>' : ''}
      ${modele.places ? `
        <fieldset class="pl-articles">
          <legend>Ce meuble expose <small>${modele.places > 1 ? `${modele.places} articles au plus` : 'un seul article'}</small></legend>
          ${possibles.length ? `<div class="pl-choix-articles">
            ${possibles.map((a) => {
              const coche = meuble.articles.includes(a.id);
              return `<label class="${!coche && plein ? 'plein' : ''}">
                <input type="checkbox" data-article="${a.id}" data-cle="article-${a.id}" ${coche ? 'checked' : ''} ${!coche && plein ? 'disabled' : ''}>
                <span class="pl-vignette">${visuel(a)}</span><span>${echapper(a.nom)}</span>
              </label>`;
            }).join('')}
          </div>` : '<p class="es-vide">Aucun de vos articles ne va sur ce meuble.</p>'}
          ${refuses && modele.expose === 'suspendu' ? '<p class="pl-aide">Les accessoires ne vont pas sur un cintre : posez-les sur une table, un socle ou un buffet.</p>' : ''}
        </fieldset>` : ''}`;
  }

  function dessinerListe() {
    $('#pl-liste').innerHTML = plan.meubles.map((m) => {
      const articles = m.articles.map(nomArticle).filter(Boolean);
      return `<li><button type="button" data-choisir="${m.id}" data-cle="liste-${m.id}" aria-pressed="${m.id === choisi}">
        <span class="pl-num">${numero(m)}</span>
        <span><b>${MEUBLES[m.type].nom}</b><small>${lieuEnMots(m)}${articles.length ? ` · ${echapper(liste(articles))}` : MEUBLES[m.type].places ? ' · rien d’exposé' : ''}</small></span>
      </button></li>`;
    }).join('');
    zone.querySelectorAll('[data-ajouter]').forEach((bouton) => { bouton.disabled = plan.meubles.length >= MAX_MEUBLES; });
  }

  const majApercu = () => apercu?.montrer(plan, enLigne(), bureau.brouillon(id).nom).then(() => apercu.choisir(meubleChoisi())).catch(() => {});

  function toutDessiner({ apercu3d = true } = {}) {
    enGardantLeFocus(() => {
      dessinerPlan();
      dessinerEtat();
      dessinerOutils();
      dessinerListe();
    });
    if (apercu3d) majApercu();
    else apercu?.choisir(meubleChoisi());
  }

  // ---------------------------------------------------------------- Gestes

  function enregistrer() {
    controle = verifier(plan);
    const ok = bureau.modifier(id, (fiche) => { fiche.amenagement = structuredClone(plan); });
    cree = true;
    apres(ok);
    toutDessiner();
  }

  /** Essaie un nouveau plan. S'il n'est pas permis, rien ne change et on dit pourquoi. */
  function tenter(nouveau, { refus = '' } = {}) {
    const essai = verifier(nouveau);
    if (!essai.ok) {
      annoncer(`${refus}${essai.problemes[0]}`, { erreur: true });
      return false;
    }
    historique.push(JSON.stringify({ plan, cree }));
    if (historique.length > 40) historique.shift();
    plan = nouveau;
    enregistrer();
    return true;
  }
  const avec = (meuble) => ({ ...plan, meubles: plan.meubles.map((m) => (m.id === meuble.id ? meuble : m)) });

  function choisir(idMeuble, { viser = false } = {}) {
    choisi = idMeuble;
    toutDessiner({ apercu3d: false });
    if (viser) svg.querySelector(`[data-meuble="${idMeuble}"]`)?.focus({ preventScroll: true });
  }

  function deplacer(meuble, dx, dz) {
    const pose = caler({ ...meuble, x: meuble.x + dx * PAS, z: meuble.z + dz * PAS });
    if (pose.x === meuble.x && pose.z === meuble.z) return annoncer(`${MEUBLES[meuble.type].le} est déjà contre le mur.`);
    return tenter(avec(pose));
  }

  function tourner(meuble) {
    tenter(avec(caler({ ...meuble, tour: (meuble.tour + 1) & 3 })), { refus: 'Pas la place de tourner ici. ' });
  }

  function retirer(meuble) {
    if (MEUBLES[meuble.type].unique) return;
    const nom = MEUBLES[meuble.type].le;
    choisi = '';
    if (tenter({ ...plan, meubles: plan.meubles.filter((m) => m.id !== meuble.id) })) {
      annoncer(`${nom} est retiré. « Annuler le dernier geste » le remet.`);
      $('#pl-annuler').focus({ preventScroll: true });
    }
  }

  function ajouter(type) {
    if (plan.meubles.length >= MAX_MEUBLES) return annoncer(`Vous avez déjà ${MAX_MEUBLES} meubles : retirez-en un pour en ajouter un autre.`, { erreur: true });
    const meuble = placeLibre(plan, type);
    if (!meuble) return annoncer(`Il n’y a plus de place pour ${MEUBLES[type].un}. Déplacez ou retirez un meuble.`, { erreur: true });
    choisi = meuble.id;
    tenter({ ...plan, meubles: [...plan.meubles, meuble] });
    annoncer(`${MEUBLES[type].le} est posé ${lieuEnMots(meuble)}. Faites-le glisser où vous voulez.`);
    svg.querySelector(`[data-meuble="${meuble.id}"]`)?.focus({ preventScroll: true });
    svg.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return undefined;
  }

  function annuler() {
    const avant = historique.pop();
    if (!avant) return;
    const etat = JSON.parse(avant);
    plan = etat.plan;
    if (!plan.meubles.some((m) => m.id === choisi)) choisi = '';
    if (etat.cree) enregistrer();
    else {
      // On revient à l'agencement d'origine : le brouillon n'a plus d'aménagement.
      controle = verifier(plan);
      cree = false;
      apres(bureau.modifier(id, (fiche) => { fiche.amenagement = null; }));
      toutDessiner();
    }
    annoncer('Le dernier geste est annulé.');
  }

  function reprendre() {
    historique.push(JSON.stringify({ plan, cree }));
    choisi = '';
    plan = depart(plan.kit);
    if (base) {
      controle = verifier(plan);
      cree = false;
      apres(bureau.modifier(id, (fiche) => { fiche.amenagement = null; }));
      toutDessiner();
      annoncer('Votre boutique retrouve son agencement d’origine.');
    } else {
      enregistrer();
      annoncer('Vous repartez de l’agencement proposé.');
    }
  }

  // ---------------------------------------------------------------- Glisser un meuble sur le plan

  const pointPlan = (event) => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x / CM, p.y / CM];
  };

  svg.addEventListener('pointerdown', (event) => {
    const groupe = event.target.closest('[data-meuble]');
    if (!groupe || event.button > 0) return;
    const meuble = plan.meubles.find((m) => m.id === groupe.dataset.meuble);
    if (choisi !== meuble.id) choisir(meuble.id, { viser: true });
    glisse = { meuble, depart: pointPlan(event), essai: meuble, permis: true, bouge: false };
    svg.setPointerCapture(event.pointerId);
    event.preventDefault(); // pas de sélection de texte ; le focus est déjà donné
  });

  svg.addEventListener('pointermove', (event) => {
    if (!glisse) return;
    const [x, z] = pointPlan(event);
    const essai = caler({ ...glisse.meuble, x: glisse.meuble.x + x - glisse.depart[0], z: glisse.meuble.z + z - glisse.depart[1] });
    if (essai.x === glisse.essai.x && essai.z === glisse.essai.z) return;
    glisse.essai = essai;
    glisse.bouge = true;
    const essaiControle = verifier(avec(essai));
    glisse.permis = essaiControle.ok;
    glisse.raison = essaiControle.problemes[0] ?? '';
    const fantome = $('#pl-fantome');
    fantome.setAttribute('class', `pl-fantome ${glisse.permis ? '' : 'refuse'}`);
    fantome.innerHTML = formeMeuble(essai, { fantome: true });
    svg.classList.add('en-glisse');
    svg.querySelector(`[data-meuble="${glisse.meuble.id}"]`)?.classList.add('souleve');
    apercu?.bouger(essai);
  });

  const lacher = () => {
    if (!glisse) return;
    const { meuble, essai, permis, bouge, raison } = glisse;
    glisse = null;
    svg.classList.remove('en-glisse');
    if (!bouge) return;
    if (permis) tenter(avec(essai));
    else {
      annoncer(raison, { erreur: true });
      apercu?.bouger(meuble);
      toutDessiner({ apercu3d: false });
    }
    svg.querySelector(`[data-meuble="${meuble.id}"]`)?.focus({ preventScroll: true });
  };
  svg.addEventListener('pointerup', lacher);
  svg.addEventListener('pointercancel', lacher);

  // Au clavier, sur un meuble du plan : les flèches le déplacent, R le tourne, Suppr le retire.
  svg.addEventListener('keydown', (event) => {
    const groupe = event.target.closest('[data-meuble]');
    if (!groupe) return;
    const meuble = plan.meubles.find((m) => m.id === groupe.dataset.meuble);
    const pas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const touche = event.key.toLowerCase();
    if (!pas && !['enter', ' ', 'r', 'delete', 'backspace'].includes(touche)) return;
    event.preventDefault();
    if (choisi !== meuble.id) choisir(meuble.id, { viser: true });
    if (pas) deplacer(meuble, ...pas);
    else if (touche === 'r') tourner(meuble);
    else if (touche === 'delete' || touche === 'backspace') retirer(meuble);
  });

  zone.addEventListener('click', (event) => {
    const cible = (selecteur) => event.target.closest(selecteur);
    const meuble = meubleChoisi();
    if (cible('[data-choisir]')) choisir(cible('[data-choisir]').dataset.choisir);
    else if (cible('[data-ajouter]')) ajouter(cible('[data-ajouter]').dataset.ajouter);
    else if (cible('#pl-annuler')) annuler();
    else if (cible('#pl-reprise')) reprendre();
    else if (cible('[data-pas]') && meuble) deplacer(meuble, ...cible('[data-pas]').dataset.pas.split(',').map(Number));
    else if (cible('[data-tourner]') && meuble) tourner(meuble);
    else if (cible('[data-retirer]') && meuble) retirer(meuble);
    else if (cible('[data-vue]') && apercu) {
      apercu.vue(cible('[data-vue]').dataset.vue);
      zone.querySelectorAll('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vue === apercu.vueCourante)));
      $('[data-tourner-vue]').disabled = apercu.vueCourante !== 'haut';
    } else if (cible('[data-tourner-vue]') && apercu) apercu.tourner(Number(cible('[data-tourner-vue]').dataset.tournerVue));
  });

  zone.addEventListener('change', (event) => {
    const meuble = meubleChoisi();
    if (event.target.dataset.article && meuble) {
      const idArticle = event.target.dataset.article;
      const articles = event.target.checked
        ? [...meuble.articles, idArticle].slice(0, MEUBLES[meuble.type].places)
        : meuble.articles.filter((a) => a !== idArticle);
      tenter(avec({ ...meuble, articles }));
    } else if (event.target.name === 'pl-ambiance') {
      historique.push(JSON.stringify({ plan, cree }));
      plan = { ...plan, kit: event.target.value };
      enregistrer();
    }
  });

  // Le plan suit la largeur de l'écran : les textes et les zones de prise gardent leur taille en pixels.
  new ResizeObserver(() => {
    const largeur = svg.clientWidth;
    if (!largeur) return;
    const nouvelle = (BORD.x * 2) / largeur;
    if (Math.abs(nouvelle - echelle) < 0.02) return;
    echelle = nouvelle;
    if (!glisse) enGardantLeFocus(dessinerPlan);
  }).observe(svg);

  toutDessiner({ apercu3d: false });

  // L'aperçu 3D arrive à part : le plan est utilisable tout de suite, et reste utilisable sans lui.
  import('./apercu-boutique.js').then(({ creerApercuBoutique }) => {
    if (!zone.isConnected) return;
    apercu = creerApercuBoutique($('#pl-toile'));
    $('#pl-vues').hidden = false;
    majApercu();
  }).catch((erreur) => {
    console.warn("L'aperçu 3D n'est pas disponible.", erreur);
    if (zone.isConnected) $('#pl-toile').innerHTML = '<p class="pl-attente">L’aperçu en 3D n’est pas disponible sur cet appareil. Le plan suffit pour aménager votre boutique.</p>';
  });
}
