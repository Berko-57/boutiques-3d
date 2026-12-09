import * as THREE from 'three';

// La caméra de l'écran titre.
//
// Tant que l'accueil est ouvert, la caméra flotte lentement au-dessus de l'entrée de la rue :
// on voit la rue en vrai, en direct, et votre avatar qui attend au départ.
// Quand on entre, elle descend en douceur jusqu'à sa place habituelle, derrière l'avatar,
// puis les contrôles prennent le relais. Aucun raccord : la dernière image de la descente
// est exactement la première image du jeu.

const lisse = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export function creerVitrine({ camera, controles }) {
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const position = new THREE.Vector3();
  const regard = new THREE.Vector3();
  const suiviPosition = new THREE.Vector3();
  const suiviRegard = new THREE.Vector3();
  const departRegard = new THREE.Vector3();
  const courbe = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  let temps = 0;
  let actif = true;
  let descente = null;

  // Une boucle lente, au-dessus du départ, qui regarde vers le fond de la rue.
  function survol(t, p, r) {
    const { x, z } = controles.position;
    const s = reduit ? 0 : t;
    const avance = 0.5 - 0.5 * Math.cos(s * 0.05);
    const zc = z + 6.5 - avance * 4; // toujours derrière l'avatar, sans toucher l'immeuble du bout de la rue
    p.set(x + Math.sin(s * 0.07) * 1.8, 5.4 + Math.sin(s * 0.11) * 0.45, zc);
    r.set(x + Math.sin(s * 0.05 + 1) * 0.9, 1.9, zc - 17);
  }

  function actualiser(dt) {
    if (!actif) return false;
    temps += dt;
    if (!descente) {
      survol(temps, position, regard);
    } else {
      descente.t = Math.min(1, descente.t + dt / descente.duree);
      // La position de suivi, calculée par les contrôles eux-mêmes.
      controles.actualiser(dt);
      suiviPosition.copy(camera.position);
      const { x, z } = controles.position;
      suiviRegard.set(x, 1.5, z);
      if (descente.ciel) courbe.v2.set(x + 3.1, 2.6, z - 3.4); // passe à côté de l'avatar, au milieu de la rue
      else courbe.v2.copy(suiviPosition).add({ x: 0.8, y: 1.6, z: 2.2 });
      courbe.v3.copy(suiviPosition);
      const k = lisse(descente.t);
      courbe.getPoint(k, position);
      // Le regard reste accroché à l'avatar pendant toute la descente : la caméra tourne autour de lui.
      regard.copy(departRegard).lerp(suiviRegard, lisse(Math.min(1, descente.t * 1.15)));
      if (descente.t >= 1) {
        actif = false;
        descente.fin();
      }
    }
    camera.position.copy(position);
    camera.lookAt(regard);
    return true;
  }

  return {
    get actif() { return actif; },
    actualiser,
    /**
     * Descend jusqu'à l'avatar. Résolue quand la caméra de jeu a pris le relais.
     * `depuisLeCiel` : on arrive de la planète de l'écran titre, donc de très haut.
     * La caméra part presque à la verticale de l'avatar, très au-dessus des toits (l'écran est encore couvert,
     * rien ne saute), plonge dans la rue devant lui, le frôle de côté, puis vient se poser derrière lui.
     * Tous les points de contrôle de la courbe sont dans le couloir de la rue (|x| < 2,5, entre les deux
     * immeubles des bouts) : la courbe reste entre eux, elle ne peut donc traverser aucun bâtiment.
     */
    descendre({ duree = 2.2, depuisLeCiel = false } = {}) {
      if (!actif || descente) return Promise.resolve();
      return new Promise((fin) => {
        const { x, z } = controles.position;
        if (depuisLeCiel) {
          position.set(x, 27, z - 4.5);
          regard.set(x, 1, z);
          courbe.v0.copy(position);
          courbe.v1.set(x, 11, z - 13);
        } else {
          courbe.v0.copy(position);
          courbe.v1.copy(position).add({ x: -0.6, y: -0.4, z: -2.5 });
        }
        departRegard.copy(regard);
        camera.position.copy(position);
        camera.lookAt(regard);
        descente = { t: 0, duree: reduit ? 0.001 : duree, fin, ciel: depuisLeCiel };
      });
    },
    /** Sans animation : utile quand on passe directement par la vue classique. */
    arreter() { actif = false; },
  };
}
