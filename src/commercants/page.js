import '../boutik/charte.css';
import '../boutik/sections.css';
import './page.css';
import { BOUTIQUES_DE_BASE } from '../produits.js';
import { creerBureau } from '../commerce.js';
import { logoBoutik } from '../boutik/logo.js';
import { icone } from '../boutik/icones.js';
import { poserPictos } from '../pictos.js';
import { titreMotParMot, entrerEnScene, compter } from '../boutik/mouvement.js';
import { adoucirDefilement } from '../boutik/defilement.js';

// La page des commerçants (commercants/index.html) : tout son texte est dans le HTML.
// Ici : le logo, les icônes, un commerçant déjà connecté sur cet appareil, à qui la page parle de sa boutique,
// et le mouvement de la page (src/boutik/mouvement.js).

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

// --- Le mouvement ---
// Le titre arrive mot par mot dès l'ouverture ; plus bas, chaque titre, ligne, étape et capture entre en scène
// quand on y arrive, et les chiffres du prix se comptent quand leur carte apparaît.
const jouerTitre = titreMotParMot(document.querySelector('#pro-titre'));
document.body.dataset.montre = '';
adoucirDefilement(); // la molette fait glisser la page (Lenis)
requestAnimationFrame(jouerTitre);
entrerEnScene(
  document.querySelectorAll('.bk-h2:not(.bk-reste), .bk-lignes:not(.bk-fiches) > li, .pro-prix-part, .pro-pourquoi, .bk-questions > details, .bk-fin-carton'),
  { surVu: (element) => element.querySelectorAll('[data-compte]').forEach((nombre) => compter(nombre)) },
);
