// Le joystick des écrans tactiles : un disque en bas à gauche, sous le pouce.
// On pousse le rond dans une direction : le personnage y va, par rapport à ce que montre la caméra.
// Poussé à fond, il court. Le reste de l'écran continue de tourner la vue (voir controles.js).
// Sur ordinateur, il n'apparaît pas : le clavier et la souris font le même travail.
//
// Ses styles sont dans style.css (partie « Joystick »).

const ZONE_MORTE = 0.14; // en dessous, le pouce est posé mais ne demande rien

// `surDirection(x, y)` reçoit la direction demandée : x vers la droite, y vers l'avant, de -1 à 1.
export function creerManette({ surDirection }) {
  const base = document.createElement('div');
  base.className = 'manette';
  base.hidden = true;
  base.setAttribute('aria-hidden', 'true'); // au clavier et au lecteur d'écran : les touches, ou le catalogue
  const rond = document.createElement('span');
  rond.className = 'manette-rond';
  base.append(rond);
  document.body.append(base);

  let tactile = window.matchMedia('(pointer: coarse)').matches;
  let voulue = false; // le personnage répond aux commandes
  let doigt = null;

  function montrer() {
    const visible = tactile && voulue;
    base.hidden = !visible;
    document.body.toggleAttribute('data-manette', visible);
    if (!visible) lacher();
  }
  // Un écran tactile que le navigateur n'a pas annoncé : le premier toucher le révèle.
  window.addEventListener('pointerdown', (event) => {
    if (tactile || event.pointerType !== 'touch') return;
    tactile = true;
    montrer();
  });

  function pousser(event) {
    const cadre = base.getBoundingClientRect();
    const course = (cadre.width - rond.offsetWidth) / 2; // jusqu'où le rond peut aller
    let x = (event.clientX - (cadre.left + cadre.width / 2)) / course;
    let y = (event.clientY - (cadre.top + cadre.height / 2)) / course;
    const force = Math.hypot(x, y);
    if (force > 1) { x /= force; y /= force; }
    rond.style.transform = `translate(${(x * course).toFixed(1)}px, ${(y * course).toFixed(1)}px)`;
    if (force < ZONE_MORTE) surDirection(0, 0);
    else surDirection(x, -y);
  }

  function lacher() {
    doigt = null;
    rond.style.transform = '';
    delete base.dataset.tenu;
    surDirection(0, 0);
  }

  base.addEventListener('pointerdown', (event) => {
    if (doigt !== null) return;
    doigt = event.pointerId;
    base.setPointerCapture?.(event.pointerId);
    base.dataset.tenu = '';
    event.preventDefault();
    pousser(event);
  });
  base.addEventListener('pointermove', (event) => {
    if (event.pointerId === doigt) pousser(event);
  });
  for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    base.addEventListener(fin, (event) => {
      if (event.pointerId === doigt) lacher();
    });
  }
  window.addEventListener('blur', lacher);

  return {
    // À appeler quand le personnage prend ou rend la main (menu ouvert, catalogue, page d'arrivée).
    afficher(oui) {
      voulue = oui;
      montrer();
    },
    get visible() { return !base.hidden; },
  };
}
