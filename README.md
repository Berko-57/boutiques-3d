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
| **Écran d'entrée du site** | `src/accueil.css`, `src/accueil.js`, et le bloc « ÉCRAN D'ENTRÉE » à la fin de `index.html` |
| Barre du haut, fiche produit, panier, vue classique | `index.html`, `src/style.css`, `src/interface.js` |
| Liste des boutiques et des articles | `src/produits.js` |
| Rue, façades, mobilier urbain | `src/monde.js`, `src/rue.js` |
| Intérieur d'une boutique d'exemple (construit en code) | `src/boutique.js` |
| Intérieur d'une boutique modélisée dans Blender (style « Galerie », celle de Sity) | `src/galerie.js`, `public/boutiques/sity/` |
| La scène Blender de la boutique Sity | `blender/boutique_sity.py` |
| Personnage et caméra | `src/personnage.js`, `src/controles.js`, `src/navigation.js` |
| Fichiers de la marque Sity (logo, photos) | `marque/` |

## Refaire l'écran d'entrée

Tout l'écran d'entrée tient dans trois endroits, et rien d'autre n'a besoin d'être touché :

- `src/accueil.css` : son apparence ;
- `src/accueil.js` : son comportement ;
- le bloc entre les commentaires « ÉCRAN D'ENTRÉE : début » et « fin », à la fin de `index.html` : son contenu.

Une seule règle : garder les identifiants `accueil`, `entrer`, `entrer-classique` et `consigne`, et les deux appels `surEntrer` et `surClassique` dans `accueil.js`. C'est ce qui relie l'entrée au reste du site. Les couleurs et polices communes sont en haut de `src/style.css`.

## La boutique Sity et Blender

La boutique Sity n'est pas construite en code comme les autres : elle est modélisée dans Blender par le script `blender/boutique_sity.py`. Le site charge le résultat, rangé dans `public/boutiques/sity/` : le modèle (`boutique.glb`), la lumière déjà calculée (`lumiere-grande.webp`, `lumiere-petite.webp` pour les téléphones) et les photos des articles.

Pas besoin de Blender pour lancer le site : ces fichiers sont dans le dépôt. Blender ne sert que pour modifier la boutique, puis refaire les fichiers :

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/boutique_sity.py -- web
```

Sans le mot `web`, le même script calcule les images de contrôle de `blender/rendus/`. Tout ce qui est propre à la marque (logo, couleur, articles) est dans la fiche en tête du script ; le reste est le style « Galerie », réutilisable pour une autre marque.

## Travailler à plusieurs

- Chacun travaille sur sa branche (`entree` pour l'écran d'accueil, `boutique` pour la 3D), jamais directement sur `main`.
- Quand une partie est prête : pousser la branche et ouvrir une pull request vers `main`.
- La mise en ligne se fait depuis `main`.
