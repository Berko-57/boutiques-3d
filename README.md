# Boutiques 3D — démo

Démo du projet Lean Startup : une rue piétonne en 3D où l'on se promène et où l'on entre dans des boutiques de vêtements.

En ligne : https://mali-eight-theta.vercel.app

## Lancer le site sur son ordinateur

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Le terminal affiche une adresse (`http://localhost:5173`) à ouvrir dans le navigateur. La page se recharge toute seule à chaque fichier enregistré.

## Où se trouve quoi

| Partie | Fichiers |
| --- | --- |
| Entrée du site (écran d'accueil), barre du haut, fiche produit, panier, vue classique | `index.html`, `src/style.css`, `src/interface.js` |
| Liste des boutiques et des articles | `src/produits.js` |
| Rue, façades, mobilier urbain | `src/monde.js`, `src/rue.js` |
| Intérieur d'une boutique | `src/boutique.js` |
| Personnage et caméra | `src/personnage.js`, `src/controles.js`, `src/navigation.js` |
| Fichiers de la marque Sity (logo, photos) | `marque/` |

L'écran d'accueil est le bloc `<div id="accueil">` à la fin de `index.html`. Ses styles sont dans la partie « Accueil » de `src/style.css`. Le bouton « Entrer » est branché dans `src/interface.js`.

## Travailler à plusieurs

- Chacun travaille sur sa branche (`entree` pour l'écran d'accueil, `boutique` pour la 3D), jamais directement sur `main`.
- Quand une partie est prête : pousser la branche et ouvrir une pull request vers `main`.
- La mise en ligne se fait depuis `main`.
