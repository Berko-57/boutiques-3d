import * as THREE from 'three';

// Vitesses et foulées réglées sur les animations des personnages (voir src/personnage.js et les mesures de
// public/personnage/animations/reglages.json) : plus vite, les pieds glisseraient.
const VITESSE = 1.5;            // mètres par seconde
const VITESSE_COURSE = 3.6;     // en courant : touche Maj enfoncée, ou long trajet demandé d'un clic
const FOULEE = 0.66;            // mètres par pas
const FOULEE_COURSE = 1.06;     // en courant, on allonge le pas
const TRAJET_LONG = 6;          // mètres : au-delà, un trajet demandé d'un clic se fait en courant...
const TRAJET_COURT = 2.5;       // ...jusqu'à cette distance de l'arrivée
const HAUTEUR_REGARD = 1.5;     // point que la caméra vise sur le personnage
const VITESSE_ROTATION = 1.9;   // radians par seconde, aux flèches
const PLEINE_MARCHE_MANETTE = 0.55; // joystick poussé à plus de la moitié : on marche à pleine vitesse
const COURSE_MANETTE = 0.92;    // poussé à fond : on court
const ELEVATION = { min: 0.04, max: 1.0, depart: 0.22 };

const ecartAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Le personnage et la caméra qui le suit.
// Un clic ou un toucher sur le sol pour y aller, un glissement pour tourner autour du personnage,
// les touches ZQSD ou les flèches en complément sur ordinateur, Maj enfoncée pour courir.
// Sur écran tactile, le joystick (src/manette.js) fait le travail des touches : il passe par `diriger`.
export function creerControles({ camera, canvas, scene, perso, nav, monde, surProduit, surVendeur, surChangement, surPremierPas, surActivation, surPas }) {
  const depart = monde.depart;
  const etat = {
    actif: false,
    x: depart.x, z: depart.z,
    cap: depart.cap, capCible: depart.cap,
    // Orbite de la caméra autour du personnage : lacet (autour de la verticale) et élévation.
    lacet: depart.cap + Math.PI, lacetCible: depart.cap + Math.PI,
    elevation: ELEVATION.depart, elevationCible: ELEVATION.depart,
    perche: 3.6,
    chemin: [],
    auArrivee: null,
    phase: 0, allure: 0, foulee: 0,
    course: 0, // 0 : marche ; 1 : course
    presse: false, // un long trajet est en cours : on court
    focus: null, poidsFocus: 0,
    temps: 0, dernierGlisser: -10,
    aBouge: false,
  };
  const touches = new Set();
  const manette = { x: 0, y: 0 }; // ce que demande le joystick : x vers la droite, y vers l'avant, de -1 à 1
  const raycaster = new THREE.Raycaster();
  const pointeur = new THREE.Vector2();
  const planSol = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const tmp = new THREE.Vector3();
  let glisser = null;

  // Repères au sol : là où l'on va, et là où pointe la souris.
  const anneau = (opacite) => {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.17, 0.23, 40),
      new THREE.MeshBasicMaterial({ color: '#2f4a3c', transparent: true, opacity: opacite, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return mesh;
  };
  const marqueDestination = anneau(0.9);
  const marqueSurvol = anneau(0.3);
  const poserMarque = (marque, x, z) => {
    marque.position.set(x, 0.03, z);
    marque.visible = true;
  };

  // --- Actions ---
  function suivre(chemin, auArrivee = null) {
    etat.chemin = chemin;
    etat.auArrivee = auArrivee;
    if (chemin.length > 0) {
      const [x, z] = chemin[chemin.length - 1];
      poserMarque(marqueDestination, x, z);
    }
    surChangement();
  }

  function allerVers(x, z) {
    quitterFocus();
    suivre(nav.chemin(etat.x, etat.z, x, z));
  }

  // Marche jusque devant un article, puis cadre l'article de près.
  function allerVoir(ancre, auArrivee, decalage) {
    quitterFocus();
    const cadrer = () => {
      etat.capCible = Math.atan2(ancre.regard.x - etat.x, ancre.regard.z - etat.z);
      etat.lacetCible += ecartAngle(etat.capCible + Math.PI, etat.lacetCible);
      etat.focus = { regard: ancre.regard, decalage };
      auArrivee?.();
      surChangement();
    };
    const chemin = nav.chemin(etat.x, etat.z, ancre.poste.x, ancre.poste.z);
    if (chemin.length === 0 || Math.hypot(ancre.poste.x - etat.x, ancre.poste.z - etat.z) < 0.25) cadrer();
    else suivre(chemin, cadrer);
  }

  function quitterFocus() {
    if (!etat.focus) return;
    etat.focus = null;
    surChangement();
  }

  function arreter() {
    etat.chemin = [];
    etat.auArrivee = null;
    marqueDestination.visible = false;
  }

  function premierPas() {
    if (etat.aBouge) return;
    etat.aBouge = true;
    surPremierPas?.();
  }

  // --- Ce que désigne un clic : un article, ou un point du sol ---
  function viser(event) {
    const cadre = canvas.getBoundingClientRect();
    pointeur.set(
      ((event.clientX - cadre.left) / cadre.width) * 2 - 1,
      -((event.clientY - cadre.top) / cadre.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointeur, camera);
    const rayon = raycaster.ray;

    // Le premier mur ou la première devanture sur le trajet du regard.
    let distanceMur = Infinity;
    const pointMur = new THREE.Vector3();
    for (const masque of monde.masques) {
      if (!rayon.intersectBox(masque, tmp)) continue;
      const d = tmp.distanceTo(rayon.origin);
      if (d < distanceMur) {
        distanceMur = d;
        pointMur.copy(tmp);
      }
    }

    const article = raycaster.intersectObjects(monde.cibles, false)[0];
    if (article && article.distance < distanceMur) return { produit: article.object.userData.produitId };
    const quelquun = raycaster.intersectObjects(monde.interlocuteurs, false)[0];
    if (quelquun && quelquun.distance < distanceMur) return { vendeur: quelquun.object.userData.vendeur };

    const auSol = rayon.intersectPlane(planSol, tmp);
    const distanceSol = auSol ? tmp.distanceTo(rayon.origin) : Infinity;
    // Un clic sur un mur mène au pied de ce mur, pas de l'autre côté.
    const point = distanceMur < distanceSol ? pointMur : auSol ? tmp : null;
    if (!point || Math.min(distanceMur, distanceSol) > 60) return {};
    const libre = nav.plusProche(point.x, point.z, 5);
    return libre ? { sol: libre } : {};
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!etat.actif || glisser) return;
    canvas.setPointerCapture(event.pointerId);
    glisser = { id: event.pointerId, x: event.clientX, y: event.clientY, parcouru: 0, tactile: event.pointerType !== 'mouse' };
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!etat.actif) return;
    if (glisser && event.pointerId === glisser.id) {
      const dx = event.clientX - glisser.x, dy = event.clientY - glisser.y;
      glisser.x = event.clientX;
      glisser.y = event.clientY;
      glisser.parcouru += Math.hypot(dx, dy);
      if (glisser.parcouru > 8) {
        const sensibilite = glisser.tactile ? 0.0065 : 0.005;
        quitterFocus();
        etat.lacetCible -= dx * sensibilite;
        etat.elevationCible = THREE.MathUtils.clamp(etat.elevationCible + dy * sensibilite, ELEVATION.min, ELEVATION.max);
        etat.dernierGlisser = etat.temps;
        marqueSurvol.visible = false;
        canvas.style.cursor = 'grabbing';
        surChangement();
      }
      return;
    }
    if (event.pointerType !== 'mouse') return;
    const vise = viser(event);
    canvas.style.cursor = vise.produit || vise.vendeur ? 'pointer' : 'default';
    marqueSurvol.visible = Boolean(vise.sol);
    if (vise.sol) poserMarque(marqueSurvol, vise.sol[0], vise.sol[1]);
    surChangement();
  });

  const relacher = (event) => {
    if (!glisser || event.pointerId !== glisser.id) return;
    const clic = glisser.parcouru <= 8;
    glisser = null;
    canvas.style.cursor = 'default';
    if (!clic || event.type === 'pointercancel' || !etat.actif) return;
    const vise = viser(event);
    if (vise.produit) {
      premierPas();
      surProduit(vise.produit);
    } else if (vise.vendeur) {
      premierPas();
      surVendeur?.(vise.vendeur);
    } else if (vise.sol) {
      premierPas();
      allerVers(vise.sol[0], vise.sol[1]);
    }
  };
  canvas.addEventListener('pointerup', relacher);
  canvas.addEventListener('pointercancel', relacher);
  canvas.addEventListener('pointerleave', () => {
    marqueSurvol.visible = false;
    surChangement();
  });

  // --- Clavier ---
  // event.code désigne la position physique : KeyW est la touche Z d'un clavier français.
  const TOUCHES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', (event) => {
    if (!etat.actif || !TOUCHES.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
    touches.add(event.code);
    event.preventDefault();
    premierPas();
    surChangement();
  });
  window.addEventListener('keyup', (event) => touches.delete(event.code));
  window.addEventListener('blur', () => touches.clear());
  // Maj enfoncée : on court, au clavier comme vers un point cliqué.
  let majuscule = false;
  for (const moment of ['keydown', 'keyup']) {
    window.addEventListener(moment, (event) => {
      if (event.key === 'Shift') majuscule = moment === 'keydown';
    });
  }
  window.addEventListener('blur', () => { majuscule = false; });

  // --- Caméra ---
  const cible = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const positionSuivi = new THREE.Vector3();
  const positionFocus = new THREE.Vector3();
  const regard = new THREE.Vector3();
  const rayonCamera = new THREE.Ray();
  const dernierePosition = new THREE.Vector3(Infinity, 0, 0);
  const dernierRegard = new THREE.Vector3();

  // Jusqu'où la caméra peut reculer sans traverser un mur.
  function reculLibre(origine, sens, maximum) {
    rayonCamera.set(origine, sens);
    let libre = maximum;
    for (const ecran of monde.ecrans) {
      if (ecran.containsPoint(origine)) continue;
      if (rayonCamera.intersectBox(ecran, tmp)) libre = Math.min(libre, tmp.distanceTo(origine));
    }
    return Math.max(0.45, libre);
  }

  function cadrer(dt) {
    const portrait = camera.aspect < 1;
    cible.set(etat.x, HAUTEUR_REGARD, etat.z);
    const cosinus = Math.cos(etat.elevation);
    direction.set(Math.sin(etat.lacet) * cosinus, Math.sin(etat.elevation), Math.cos(etat.lacet) * cosinus);
    const libre = reculLibre(cible, direction, portrait ? 3.4 : 3.9);
    // On se rapproche tout de suite devant un mur, on reprend du champ en douceur ensuite.
    etat.perche = libre < etat.perche ? libre : THREE.MathUtils.damp(etat.perche, libre, 4, dt);
    positionSuivi.copy(cible).addScaledVector(direction, etat.perche);

    etat.poidsFocus = THREE.MathUtils.damp(etat.poidsFocus, etat.focus ? 1 : 0, 6, dt);
    const poids = THREE.MathUtils.smoothstep(etat.poidsFocus, 0, 1);
    regard.copy(cible);
    camera.position.copy(positionSuivi);
    if (etat.focus && poids > 0) {
      // Plan rapproché : la caméra passe par-dessus l'épaule gauche, le personnage sort du cadre à droite.
      const but = etat.focus.regard;
      let ax = etat.x - but.x, az = etat.z - but.z;
      const norme = Math.hypot(ax, az) || 1;
      ax /= norme; az /= norme;
      const recul = portrait ? 0.5 : 1.1;
      positionFocus.set(etat.x + ax * recul - az * 0.75, 1.66, etat.z + az * recul + ax * 0.75);
      camera.position.lerp(positionFocus, poids);
      regard.lerp(but, poids);
    }
    camera.lookAt(regard);
    if (etat.focus && poids > 0) {
      camera.rotateY(etat.focus.decalage.lacet * poids);
      camera.rotateX(etat.focus.decalage.elevation * poids);
    }
    // De très près, le personnage boucherait la vue.
    perso.groupe.visible = etat.perche > 0.9 || poids > 0.5;

    const change = camera.position.distanceToSquared(dernierePosition) > 1e-7 || regard.distanceToSquared(dernierRegard) > 1e-7;
    dernierePosition.copy(camera.position);
    dernierRegard.copy(regard);
    return change || Math.abs(etat.poidsFocus - (etat.focus ? 1 : 0)) > 0.002;
  }

  // --- À chaque image ---
  function actualiser(dt) {
    etat.temps += dt;
    let parcouru = 0;
    // Ce qu'il reste du trajet demandé d'un clic : s'il est long, le personnage court.
    let aFaire = 0;
    let [px, pz] = [etat.x, etat.z];
    for (const [cx, cz] of etat.chemin) {
      aFaire += Math.hypot(cx - px, cz - pz);
      [px, pz] = [cx, cz];
    }
    etat.presse = aFaire > (etat.presse ? TRAJET_COURT : TRAJET_LONG);
    const pousse = Math.hypot(manette.x, manette.y); // 0 : joystick lâché ; 1 : poussé à fond
    etat.course = THREE.MathUtils.damp(etat.course, (majuscule && etat.actif) || etat.presse || pousse > COURSE_MANETTE ? 1 : 0, 7, dt);
    const allant = THREE.MathUtils.lerp(VITESSE, VITESSE_COURSE, etat.course); // la vitesse du moment

    const tourner = Number(touches.has('ArrowLeft')) - Number(touches.has('ArrowRight'));
    if (tourner) {
      quitterFocus();
      etat.lacetCible += tourner * VITESSE_ROTATION * dt;
      etat.dernierGlisser = etat.temps;
    }

    const avancer = Number(touches.has('KeyW') || touches.has('ArrowUp')) - Number(touches.has('KeyS') || touches.has('ArrowDown')) + manette.y;
    const cote = Number(touches.has('KeyD')) - Number(touches.has('KeyA')) + manette.x;

    if (avancer || cote) {
      arreter();
      quitterFocus();
      // Les touches se lisent par rapport à la caméra : Z s'éloigne d'elle.
      let vx = -Math.sin(etat.lacet) * avancer + Math.cos(etat.lacet) * cote;
      let vz = -Math.cos(etat.lacet) * avancer - Math.sin(etat.lacet) * cote;
      const norme = Math.hypot(vx, vz) || 1;
      // Au clavier, on va toujours à la vitesse du moment ; au joystick, peu poussé, on va moins vite.
      const elan = touches.size > 0 ? 1 : Math.min(1, pousse / PLEINE_MARCHE_MANETTE);
      vx = (vx / norme) * allant * elan * dt;
      vz = (vz / norme) * allant * elan * dt;
      const avant = [etat.x, etat.z];
      if (nav.estLibre(etat.x + vx, etat.z + vz)) {
        etat.x += vx; etat.z += vz;
      } else if (nav.estLibre(etat.x + vx, etat.z)) {
        etat.x += vx;
      } else if (nav.estLibre(etat.x, etat.z + vz)) {
        etat.z += vz;
      }
      parcouru = Math.hypot(etat.x - avant[0], etat.z - avant[1]);
      etat.capCible = Math.atan2(vx, vz);
    } else if (etat.chemin.length > 0) {
      const [cx, cz] = etat.chemin[0];
      const dx = cx - etat.x, dz = cz - etat.z;
      const reste = Math.hypot(dx, dz);
      const dernier = etat.chemin.length === 1;
      if (reste < 0.04) {
        etat.chemin.shift();
        if (etat.chemin.length === 0) {
          const suite = etat.auArrivee;
          arreter();
          suite?.();
        }
      } else {
        // Ralentit à l'approche de l'arrivée, pas aux points de passage.
        const vitesse = dernier ? Math.min(allant, 0.6 + reste * 3.2) : allant;
        parcouru = Math.min(reste, vitesse * dt);
        etat.x += (dx / reste) * parcouru;
        etat.z += (dz / reste) * parcouru;
        if (reste > 0.15) etat.capCible = Math.atan2(dx, dz);
      }
    }

    const marche = parcouru > 1e-5;
    etat.phase += (parcouru / THREE.MathUtils.lerp(FOULEE, FOULEE_COURSE, etat.course)) * Math.PI;
    // Un pied se pose à chaque demi-tour de la phase : c'est le moment du bruit de pas (voir src/sons.js).
    const foulee = Math.floor(etat.phase / Math.PI + 0.5);
    if (foulee !== etat.foulee) {
      etat.foulee = foulee;
      if (marche) surPas?.({ course: etat.course > 0.5 });
    }
    etat.allure = THREE.MathUtils.damp(etat.allure, marche ? 1 : 0, 9, dt);
    etat.cap += ecartAngle(etat.capCible, etat.cap) * Math.min(1, 11 * dt);

    // En marche, la caméra revient doucement derrière le personnage, sauf s'il vient vers elle
    // ou si l'on vient de la tourner à la main.
    if (marche && !etat.focus && !glisser && etat.temps - etat.dernierGlisser > 1.5) {
      const ecart = ecartAngle(etat.cap + Math.PI, etat.lacetCible);
      if (Math.abs(ecart) < 1.9) etat.lacetCible += ecart * Math.min(1, 1.5 * dt);
    }
    etat.lacet = THREE.MathUtils.damp(etat.lacet, etat.lacetCible, 12, dt);
    etat.elevation = THREE.MathUtils.damp(etat.elevation, etat.elevationCible, 12, dt);

    perso.groupe.position.set(etat.x, 0, etat.z);
    perso.groupe.rotation.y = etat.cap;
    perso.animer(etat.phase, etat.allure, etat.course);

    const cameraBouge = cadrer(dt);
    return marche || etat.allure > 0.005 || cameraBouge || Math.abs(ecartAngle(etat.capCible, etat.cap)) > 0.003;
  }

  return {
    actualiser,
    allerVers,
    allerVoir,
    quitterFocus,
    get position() { return { x: etat.x, z: etat.z }; },
    get focus() { return Boolean(etat.focus); },
    // Le joystick : la direction demandée, par rapport à la caméra.
    diriger(x, y) {
      if (!etat.actif) x = y = 0;
      manette.x = x;
      manette.y = y;
      if (x || y) premierPas();
      surChangement();
    },
    activer(actif) {
      etat.actif = actif;
      surActivation?.(actif);
      if (!actif) {
        touches.clear();
        manette.x = manette.y = 0;
        glisser = null;
        marqueSurvol.visible = false;
      }
    },
  };
}
