import './accueil.css';

// Écran d'entrée du site : ce qu'on voit avant d'entrer dans la rue.
// Son HTML est le bloc « accueil » à la fin de index.html, ses styles sont dans accueil.css.
//
// Le reste du site ne lui demande que deux choses :
// - appeler `surEntrer` quand le visiteur choisit la rue en 3D,
// - appeler `surClassique` quand il préfère la vue classique.
// Tant que ces deux appels existent, tout le reste peut être refait librement.
export function creerAccueil({ surEntrer, surClassique }) {
  const accueil = document.querySelector('#accueil');
  const tactile = window.matchMedia('(pointer: coarse)').matches;

  document.querySelector('#consigne').textContent = tactile
    ? 'Touchez le sol pour avancer, glissez le doigt pour tourner la vue.'
    : 'Cliquez sur le sol pour avancer, glissez la souris pour tourner la vue. Les touches ZQSD et les flèches marchent aussi.';

  function fermer() {
    accueil.dataset.ferme = '';
    accueil.inert = true;
  }

  document.querySelector('#entrer').addEventListener('click', () => {
    fermer();
    surEntrer();
  });
  document.querySelector('#entrer-classique').addEventListener('click', () => {
    fermer();
    surClassique();
  });

  return {
    fermer,
    get ferme() { return accueil.dataset.ferme !== undefined; },
  };
}
