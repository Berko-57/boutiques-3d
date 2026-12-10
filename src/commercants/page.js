import '../boutik/charte.css';
import './page.css';
import { BOUTIQUES_DE_BASE } from '../produits.js';
import { creerBureau } from '../commerce.js';
import { logoBoutik } from '../boutik/logo.js';
import { icone } from '../boutik/icones.js';
import { poserPictos } from '../pictos.js';

// La page des commerçants (commercants/index.html) : tout son texte est dans le HTML.
// Ici : le logo, les icônes, et un commerçant déjà connecté sur cet appareil, à qui la page parle de sa boutique.

document.querySelector('#pro-logo').innerHTML = logoBoutik({ hauteur: 36 });
document.querySelectorAll('[data-icone]').forEach((el) => { el.outerHTML = icone(el.dataset.icone); });
poserPictos(document);

// Déjà connecté : « Ouvrir ma boutique » devient « Ouvrir mon Espace boutique », et le lien de connexion s'en va.
const bureau = creerBureau(BOUTIQUES_DE_BASE);
if (bureau.session) {
  for (const lien of document.querySelectorAll('[data-ouvrir]')) {
    lien.href = '../espace-boutique/';
    lien.lastElementChild.textContent = 'Ouvrir mon Espace boutique';
  }
  for (const lien of document.querySelectorAll('[data-deja]')) lien.remove();
  document.querySelector('#pro-connexion').lastElementChild.textContent = 'Mon Espace boutique';
}
