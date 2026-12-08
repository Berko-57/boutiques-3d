// Déplacements au sol. Le monde est découpé en petites cases : une case est libre si le personnage
// peut s'y tenir. Un chemin est cherché de case en case (A*), puis redressé en lignes droites.

const CASE = 0.2; // mètres

export function creerNavigation({ zones, obstacles, rayon }) {
  const minX = Math.min(...zones.map((z) => z.minX)) - CASE;
  const minZ = Math.min(...zones.map((z) => z.minZ)) - CASE;
  const maxX = Math.max(...zones.map((z) => z.maxX)) + CASE;
  const maxZ = Math.max(...zones.map((z) => z.maxZ)) + CASE;
  const nx = Math.ceil((maxX - minX) / CASE);
  const nz = Math.ceil((maxZ - minZ) / CASE);
  const libre = new Uint8Array(nx * nz);

  const dans = (x, z, r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
  const interdits = obstacles.map((o) => ({ minX: o.minX - rayon, maxX: o.maxX + rayon, minZ: o.minZ - rayon, maxZ: o.maxZ + rayon }));
  const pointLibre = (x, z) => zones.some((zone) => dans(x, z, zone)) && !interdits.some((o) => dans(x, z, o));

  const centreX = (i) => minX + (i + 0.5) * CASE;
  const centreZ = (j) => minZ + (j + 0.5) * CASE;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) libre[j * nx + i] = pointLibre(centreX(i), centreZ(j)) ? 1 : 0;
  }

  const colonne = (x) => Math.floor((x - minX) / CASE);
  const rangee = (z) => Math.floor((z - minZ) / CASE);
  const caseLibre = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && libre[j * nx + i] === 1;

  // Le personnage peut-il se tenir exactement ici ?
  const estLibre = (x, z) => pointLibre(x, z);

  // La case libre la plus proche d'un point, cherchée en anneaux de plus en plus larges.
  function plusProche(x, z, porteeMax = 8) {
    if (pointLibre(x, z)) return [x, z];
    const i0 = colonne(x), j0 = rangee(z);
    const anneaux = Math.ceil(porteeMax / CASE);
    for (let r = 1; r <= anneaux; r++) {
      let meilleur = null, meilleureDistance = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !caseLibre(i0 + di, j0 + dj)) continue;
          const d = Math.hypot(centreX(i0 + di) - x, centreZ(j0 + dj) - z);
          if (d < meilleureDistance) {
            meilleureDistance = d;
            meilleur = [centreX(i0 + di), centreZ(j0 + dj)];
          }
        }
      }
      if (meilleur) return meilleur;
    }
    return null;
  }

  // Peut-on aller de a à b en ligne droite ?
  function ligneLibre(ax, az, bx, bz) {
    const distance = Math.hypot(bx - ax, bz - az);
    const pas = Math.max(1, Math.ceil(distance / 0.07));
    for (let k = 1; k < pas; k++) {
      const t = k / pas;
      if (!pointLibre(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  // --- A* ---
  const cout = new Float32Array(nx * nz);
  const parent = new Int32Array(nx * nz);
  const etat = new Uint8Array(nx * nz); // 0 : jamais vue, 1 : en attente, 2 : traitée
  const VOISINS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

  function chercher(depart, arrivee) {
    etat.fill(0);
    const ai = arrivee % nx, aj = Math.floor(arrivee / nx);
    const estime = (indice) => {
      const dx = Math.abs((indice % nx) - ai), dz = Math.abs(Math.floor(indice / nx) - aj);
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
    };
    // Tas binaire, trié par coût estimé total.
    const tas = [], priorite = [];
    const pousser = (indice, p) => {
      let k = tas.length;
      tas.push(indice); priorite.push(p);
      while (k > 0) {
        const haut = (k - 1) >> 1;
        if (priorite[haut] <= priorite[k]) break;
        [tas[haut], tas[k]] = [tas[k], tas[haut]];
        [priorite[haut], priorite[k]] = [priorite[k], priorite[haut]];
        k = haut;
      }
    };
    const retirer = () => {
      const tete = tas[0];
      const dernier = tas.pop(), p = priorite.pop();
      if (tas.length > 0) {
        tas[0] = dernier; priorite[0] = p;
        let k = 0;
        while (true) {
          const g = 2 * k + 1, d = g + 1;
          let min = k;
          if (g < tas.length && priorite[g] < priorite[min]) min = g;
          if (d < tas.length && priorite[d] < priorite[min]) min = d;
          if (min === k) break;
          [tas[min], tas[k]] = [tas[k], tas[min]];
          [priorite[min], priorite[k]] = [priorite[k], priorite[min]];
          k = min;
        }
      }
      return tete;
    };

    cout[depart] = 0;
    parent[depart] = -1;
    etat[depart] = 1;
    pousser(depart, estime(depart));
    while (tas.length > 0) {
      const courant = retirer();
      if (etat[courant] === 2) continue;
      if (courant === arrivee) return true;
      etat[courant] = 2;
      const ci = courant % nx, cj = Math.floor(courant / nx);
      for (const [di, dj, pasCout] of VOISINS) {
        const i = ci + di, j = cj + dj;
        if (!caseLibre(i, j)) continue;
        // Pas de diagonale qui rase un coin.
        if (di !== 0 && dj !== 0 && (!caseLibre(ci + di, cj) || !caseLibre(ci, cj + dj))) continue;
        const voisin = j * nx + i;
        if (etat[voisin] === 2) continue;
        const nouveau = cout[courant] + pasCout;
        if (etat[voisin] === 0 || nouveau < cout[voisin]) {
          cout[voisin] = nouveau;
          parent[voisin] = courant;
          etat[voisin] = 1;
          pousser(voisin, nouveau + estime(voisin));
        }
      }
    }
    return false;
  }

  // Chemin entre deux points, sous forme de points de passage [x, z]. Tableau vide si aucun chemin.
  function chemin(ax, az, bx, bz) {
    const depart = plusProche(ax, az, 2);
    const arrivee = plusProche(bx, bz);
    if (!depart || !arrivee) return [];
    if (ligneLibre(depart[0], depart[1], arrivee[0], arrivee[1])) return [arrivee];
    const d = rangee(depart[1]) * nx + colonne(depart[0]);
    const a = rangee(arrivee[1]) * nx + colonne(arrivee[0]);
    if (!libre[d] || !libre[a] || !chercher(d, a)) return [];

    const points = [];
    for (let k = a; k !== -1; k = parent[k]) points.unshift([centreX(k % nx), centreZ(Math.floor(k / nx))]);
    points[0] = depart;
    points[points.length - 1] = arrivee;

    // Redressement : on saute tous les points de passage qu'une ligne droite permet d'éviter.
    const droit = [];
    let ancre = 0;
    while (ancre < points.length - 1) {
      let suivant = ancre + 1;
      while (suivant + 1 < points.length && ligneLibre(points[ancre][0], points[ancre][1], points[suivant + 1][0], points[suivant + 1][1])) suivant++;
      droit.push(points[suivant]);
      ancre = suivant;
    }
    return droit;
  }

  return { estLibre, plusProche, ligneLibre, chemin };
}
