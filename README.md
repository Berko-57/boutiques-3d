# Boutiques 3D — démo

Démo du projet Lean Startup : une rue piétonne en 3D où l'on se promène et où l'on entre dans des boutiques de vêtements.

En ligne : https://boutik-nancy.vercel.app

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
| Barre du haut, repères, fiche produit, panier | `index.html`, `src/style.css`, `src/interface.js` |
| Catalogue (recherche, boutiques, rayons, tri) | `src/catalogue.js`, et le bloc « CATALOGUE » de `index.html` |
| Menu du monde (compte, mode léger, quitter), touche Échap | `src/menu.js`, et le bloc « MENU DU MONDE » de `index.html` |
| Taille conseillée d'après l'avatar | `src/tailles.js` |
| Les personnes qui tiennent les boutiques, et la discussion avec elles (réponses écrites d'avance) | `src/vendeurs.js`, `src/discussion.js`, le bloc « DISCUSSION » de `index.html`, et `vendeur` dans `src/produits.js` |
| Icônes ajoutées à celles de la page d'arrivée | `src/pictos.js` |
| Liste des boutiques et des articles | `src/produits.js` |
| La rue (immeubles, devantures, sol, mobilier), fabriquée dans Blender | `src/rue.js`, `src/plan-rue.json`, `public/rue/` |
| Assemblage de la rue et des boutiques, zones où l'on marche | `src/monde.js` |
| Intérieur des boutiques, fabriqué dans Blender | `src/galerie.js`, `src/plans.json`, `public/boutiques/<boutique>/` |
| Les scripts Blender : l'intérieur des boutiques, la rue, le personnage, les fiches des marques | `blender/boutique.py`, `blender/rue.py`, `blender/humains.py`, `blender/fauteuil.py`, `blender/fiches.py` |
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

## Les personnages

L'avatar et les personnes qui tiennent les boutiques sont de vrais humains habillés, avec des animations toutes faites : repos, marche, course, parole, assis. Ils viennent de la bibliothèque **Microsoft Rocketbox** (licence MIT, 115 personnes disponibles). La posture « en fauteuil » assoit l'avatar dans un fauteuil roulant (« Wheelchair 01 » de Garreth Dean, Poly Haven, licence CC0), dont les grandes roues tournent avec la distance parcourue. Les licences sont dans `blender/sources/` (voir `SOURCES.txt`) et dans `public/personnage/`.

Les fichiers d'origine des personnes sont lourds (280 Mo) : ils ne sont pas dans le dépôt. Pour refaire ou ajouter une personne :

```bash
sh blender/telecharger-rocketbox.sh    # remet les fichiers d'origine dans blender/sources/rocketbox
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/humains.py
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/fauteuil.py
```

`blender/humains.py` écrit, dans `public/personnage/` : une personne par fichier (`personnes/femme-08.glb`, images allégées), une animation par fichier en version féminine et masculine (`animations/m-marche.glb`), et `animations/reglages.json` (taille de chaque personne, durée et cadence de chaque animation). Toutes les personnes ont le même squelette : une animation va à n'importe laquelle. Pour ajouter une personne, la choisir sur https://github.com/microsoft/Microsoft-Rocketbox, puis compléter la liste de `blender/telecharger-rocketbox.sh` et `PERSONNES` dans `blender/humains.py`.

Sur le site, `src/personnage.js` charge une personne et mélange ses animations : les pas suivent la distance parcourue, pour que les pieds ne glissent pas. Qui est qui :

- l'avatar du visiteur dépend de la morphologie choisie sur la page d'arrivée (`PERSONNES` dans `src/main.js`), et il est mis à sa taille ;
- chaque boutique a sa personne (`vendeur.personne` dans `src/produits.js`).

Les vitesses de marche et de course de `src/controles.js` sont réglées sur ces animations. Un long trajet demandé d'un clic se fait en courant.

## Le mode réaliste et le mode léger

Par-dessus le décor fabriqué dans Blender, `src/realisme.js` ajoute, quand la machine suit :

- une vraie matière sur chaque surface de la rue, avec son relief : pierre de taille, crépi, bois, boiserie peinte, ardoise, tuile, fonte, zinc, brique, écorce ;
- de vraies feuilles sur les arbres et les buis (environ 25 000 touffes), agitées par le vent, et quelques feuilles qui tombent ;
- de vrais pavés photographiés au sol, avec leur épaisseur (les joints sont en creux), quelques flaques qui reflètent la rue, un reflet du ciel ;
- un vrai ciel, et le reflet de la rue dans les vitrines et sur ce qui brille (laque, fonte, zinc, ardoise) ;
- l'ombre portée du personnage, au soleil seulement ;
- un halo autour des ampoules et des lanternes ;
- un personnage qui s'assombrit à l'ombre et dans les boutiques sombres.

La case « Mode léger », en haut à droite, coupe tout cela : le site s'affiche alors comme avant, et ne calcule une image que quand quelque chose change. Elle est cochée d'avance sur téléphone, et le choix est gardé d'une visite à l'autre. Si l'affichage saccade plusieurs secondes de suite, le site la coche de lui-même et le dit.

**Comment le site sait quelle matière poser.** `blender/rue.py` donne un genre à chaque matière (`uni(..., genre='pierre')`) et écrit, à côté des images de lumière, `public/rue/genres-bas.png` et `genres-haut.png` : même découpage, mais chaque point y porte le numéro de son genre. Pour ne refaire que ces deux images (quelques secondes, sans toucher à la lumière) :

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/rue.py -- web genres
```

La liste `GENRES` de `src/realisme.js` suit le même ordre que celle de `blender/rue.py` : pour chaque genre, la photo utilisée, la taille du motif, la force des nuances, du relief et de la brillance. Les intérieurs des boutiques n'ont pas encore de genres : ils gardent l'enduit fin.

Les images du mode réaliste sont dans `public/realisme/` (5,5 Mo). Elles viennent de [Poly Haven](https://polyhaven.com), libres de droits (CC0) : `pavement_05`, `concrete_pavement_02`, `white_stucco`, `medieval_blocks_03`, `plastered_wall_05`, `wood_planks`, `grey_roof_tiles_02`, `clay_roof_tiles_02`, `red_brick_03`, `bark_brown_02`, `autumn_field_puresky`. Elles ne sont chargées que si le mode réaliste est actif.

## Travailler à plusieurs

- Chacun travaille sur sa branche (`entree` pour l'écran d'accueil, `boutique` pour la 3D), jamais directement sur `main`.
- Quand une partie est prête : pousser la branche et ouvrir une pull request vers `main`.
- La mise en ligne se fait depuis `main`.
