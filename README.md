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
| La rue (immeubles, devantures, sol, mobilier), fabriquée dans Blender | `src/rue.js`, `src/plan-rue.json`, `public/rue/` |
| Assemblage de la rue et des boutiques, zones où l'on marche | `src/monde.js` |
| Intérieur des boutiques, fabriqué dans Blender | `src/galerie.js`, `src/plans.json`, `public/boutiques/<boutique>/` |
| Les scripts Blender : l'intérieur des boutiques, la rue, le personnage, les fiches des marques | `blender/boutique.py`, `blender/rue.py`, `blender/personnage.py`, `blender/fiches.py` |
| Intérieur simple construit en code (pour une boutique sans modèle Blender) | `src/boutique.js` |
| Personnage et caméra | `src/personnage.js`, `src/controles.js`, `src/navigation.js` |
| Le mode réaliste (matières, reflets, vent, halo) et la case « Mode léger » | `src/realisme.js` |
| Fichiers de la marque Sity (logo, photos) | `marque/` |

## Refaire l'écran d'entrée

Tout l'écran d'entrée tient dans trois endroits, et rien d'autre n'a besoin d'être touché :

- `src/accueil.css` : son apparence ;
- `src/accueil.js` : son comportement ;
- le bloc entre les commentaires « ÉCRAN D'ENTRÉE : début » et « fin », à la fin de `index.html` : son contenu.

Une seule règle : garder les identifiants `accueil`, `entrer`, `entrer-classique` et `consigne`, et les deux appels `surEntrer` et `surClassique` dans `accueil.js`. C'est ce qui relie l'entrée au reste du site. Les couleurs et polices communes sont en haut de `src/style.css`.

## Les boutiques et Blender

On ne modélise pas chaque boutique à la main. Un seul script, `blender/boutique.py`, fabrique l'intérieur d'une boutique à partir de deux choses :

- un **style**, parmi trois : `galerie` (clair, béton ciré, mobilier noir), `salon` (chaleureux, parquet, laiton) et `nuit` (sombre, noyer, lumière sur les articles) ;
- une **fiche** par marque : son nom ou son logo, ses couleurs, ses trois articles.

Les styles sont en tête du script (`STYLES`), les fiches dans `blender/fiches.py` (`FICHES`). Le plan de la pièce est toujours le même : un article par mur, une table au centre, une cabine, un comptoir.

| Boutique | Style | Articles |
| --- | --- | --- |
| Sity (vraie marque) | galerie | ses photos, dans `marque/` |
| Maison Colette | salon | vêtements d'exemple |
| Bleu Minuit | nuit | vêtements d'exemple |
| Grand Air | galerie | vêtements d'exemple |

Les vêtements d'exemple reprennent les formes et les couleurs du site (`src/formes.js`, `src/produits.js`).

Pas besoin de Blender pour lancer le site : le résultat est dans le dépôt. Pour chaque boutique, `public/boutiques/<boutique>/` contient le modèle (`boutique.glb`) et la lumière déjà calculée (`lumiere-grande.webp`, et `lumiere-petite.webp` pour les téléphones et pour les boutiques où l'on n'est pas). `src/plans.json` dit au site où sont les articles et les meubles.

Blender ne sert que pour modifier une boutique ou en ajouter une, puis refaire ses fichiers (8 minutes environ par boutique) :

```bash
node blender/donnees.mjs   # seulement si src/produits.js ou src/formes.js a changé
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/boutique.py -- maison-colette web
```

Sans le mot `web`, le même script calcule les images de contrôle de `blender/rendus/<boutique>/`. Avec `apercu` en plus, le calcul est rapide et moins fin, pour régler.

Pour ajouter une marque : l'ajouter dans `src/produits.js` (avec son `dossier`), lui écrire une fiche dans `blender/fiches.py`, puis lancer les deux commandes ci-dessus, et refaire la rue pour sa devanture (voir plus bas).

## La rue et Blender

La rue entière vient aussi de Blender, d'un seul script : `blender/rue.py`. Il construit les immeubles (six styles de façade : pierre de taille, crépi, volets, balcons, toits en ardoise ou en tuiles), les devantures aux couleurs de chaque marque, le sol pavé, les arbres, les lampadaires, les bancs et les guirlandes. Il calcule ensuite la lumière du soleil une fois pour toutes.

Le site charge le résultat, dans `public/rue/` : le modèle (`rue.glb`, compressé) et deux images de lumière, une pour le bas de la rue (sol, devantures, mobilier) et une pour le haut (étages, toits, feuillages). Chacune existe en deux tailles : `grande` pour les ordinateurs, `petite` pour les téléphones. `src/plan-rue.json` dit au site ce qui gêne la marche (arbres, bancs, lampadaires, pots).

Le nom écrit sur une devanture, sa police et sa couleur viennent de la fiche de la marque (`blender/fiches.py`) ; la couleur de la devanture est celle de la marque dans `src/produits.js`.

Pour refaire la rue après une modification (un quart d'heure environ) :

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/rue.py -- web
```

Sans le mot `web`, le script calcule les images de contrôle de `blender/rendus/rue/`. Avec `apercu` en plus, tout est plus rapide et moins fin, pour régler.

Le modèle étant compressé, le site a besoin d'un décodeur : c'est le dossier `public/draco/`, copié tel quel depuis la bibliothèque three.js.

## Le personnage

Le personnage vient de `blender/personnage.py` : un corps aux proportions humaines (1,75 m), sans visage comme les avatars de la charte, et des vêtements à part (tee-shirt, pantalon, baskets) posés sur un squelette. Le script écrit `public/personnage/personnage.glb` (moins de 100 Ko), en quelques secondes :

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/personnage.py -- web
```

Sans le mot `web`, il calcule les images de contrôle de `blender/rendus/personnage/`.

Chaque pièce porte une matière à son nom (`peau`, `cheveux`, `haut`, `bas`, `chaussures`, `semelle`). Sur le site, `src/personnage.js` leur donne leur couleur (c'est `tenue`, qui servira à l'essayage) et fait marcher le personnage en tournant ses os : la marche est écrite dans le code, pas dans le modèle.

## Le mode réaliste et le mode léger

Par-dessus le décor fabriqué dans Blender, `src/realisme.js` ajoute, quand la machine suit :

- un grain de matière sur tous les murs et les meubles, un moucheté de feuilles sur les arbres ;
- de vrais pavés photographiés au sol, avec leur relief et un reflet du ciel ;
- un vrai ciel, et le reflet de la rue dans les vitrines ;
- le vent dans les arbres et les guirlandes, quelques feuilles qui tombent ;
- un halo autour des ampoules et des lanternes ;
- un personnage qui s'assombrit à l'ombre et dans les boutiques sombres.

La case « Mode léger », en haut à droite, coupe tout cela : le site s'affiche alors comme avant, et ne calcule une image que quand quelque chose change. Elle est cochée d'avance sur téléphone, et le choix est gardé d'une visite à l'autre.

Les images du mode réaliste sont dans `public/realisme/`. Elles viennent de [Poly Haven](https://polyhaven.com), libres de droits (CC0) : `pavement_05`, `concrete_pavement_02`, `white_stucco`, `autumn_field_puresky`. Elles ne sont chargées que si le mode réaliste est actif.

## Travailler à plusieurs

- Chacun travaille sur sa branche (`entree` pour l'écran d'accueil, `boutique` pour la 3D), jamais directement sur `main`.
- Quand une partie est prête : pousser la branche et ouvrir une pull request vers `main`.
- La mise en ligne se fait depuis `main`.
