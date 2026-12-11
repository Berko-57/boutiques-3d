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
| Barre du haut (logo ; outils en colonne à droite dans le monde 3D, chacun avec son icône et son nom : Marques, Avatar, Panier, Son, Menu ; sur téléphone, les mêmes outils sur une ligne en haut à côté du logo, et sous 380 px de large les icônes seules), repères, fiche produit, panier (retrait en boutique ou livraison, puis confirmation) | `index.html`, `src/style.css`, `src/interface.js` |
| **Premiers pas dans la rue** : trois consignes dans la bulle du bas, une à la fois (avancer, entrer dans une boutique, regarder un article). Une consigne dont le geste est déjà fait ne s'affiche pas, et aucune ne reste collée à l'écran. Ce qui est appris est retenu sur l'appareil (`boutik.guide`) ; « Revoir les consignes dans la rue », dans le menu, repart du début | `src/guide.js`, branché dans `src/interface.js` et `src/main.js` |
| Joystick des écrans tactiles | `src/manette.js`, et la partie « Joystick » de `src/style.css` |
| Vue simple, en trois écrans : les marques (trois articles chacune, leur note, « Tout voir »), le catalogue d'une marque, « Découvrir » (toutes les marques mélangées, et la recherche) ; « Filtrer et trier » pour les rayons et le tri | `src/catalogue.js`, et le bloc « VUE SIMPLE » de `index.html` |
| Logos des marques dans la vue simple : `logo` et `plaque` dans `src/produits.js` ; ceux des trois boutiques d'exemple sont leurs initiales, fabriquées par `blender/logos-exemples.mjs` | `public/boutiques/<marque>/logo.svg` |
| Avatar en 3D : `reglagesPersonnage(avatar)` traduit l'avatar du compte (morphologie, taille, poids, posture, teinte de peau, tenue, âge) pour le personnage de la rue ; la fenêtre « Votre avatar » montre ce même personnage, qu'on fait tourner (sans 3D : le dessin schématique reste) | `src/avatar-3d.js`, `src/personnage-dessin.js`, `src/boutik/compte.js` |
| Notes des marques en étoiles : la note d'un visiteur est gardée sur son appareil ; les boutiques d'exemple ont des notes d'exemple (`avis` dans `src/produits.js`), Sity n'a pas de note inventée | `src/notes.js` |
| **Page d'arrivée** : elle dit tout de suite les deux promesses de Boutik, à égalité. Au-dessus du titre, « Les marques indépendantes françaises » ; le titre, « Essayez avant d'acheter, sur un personnage à votre morphologie ». La page des commerçants reprend les mêmes mots. À côté du titre, un personnage 3D essaie trois vêtements du catalogue (`A_ESSAYER` dans `src/accueil.js`) et la fiche donne la taille conseillée ; on peut le passer debout ou en fauteuil. Un seul bouton vert : « Créer mon personnage » (il ouvre le réglage du personnage, puis fait entrer dans la rue) ; une fois le personnage réglé, il devient « Découvrir les boutiques ». Dessous : « Découvrir les boutiques sans personnage » et « Version simple, sans 3D ». En haut : « Je suis commerçant » (vers la page des commerçants) et « Mon compte ». Plus bas : le problème (la taille choisie au hasard), les trois étapes, les boutiques (chacune fait entrer directement chez elle), les questions fréquentes. La planète ne sert plus que d'écran de chargement, à la toute première visite (clé `boutik.vu` du navigateur ; jamais en mouvement réduit). L'essayage du vêtement sur le personnage est annoncé par la page : dans la rue, pour l'instant, seule la taille conseillée existe. **Mon compte** s'ouvre sur un choix, Particulier ou Professionnel (page d'arrivée seulement). Professionnel : le commerçant donne l'adresse et le mot de passe de sa boutique et arrive dans son Espace boutique, ou part ouvrir sa boutique. Particulier : le compte visiteur, une seule porte. On donne son adresse e-mail ; si elle a un compte, le site demande le mot de passe (ou en laisse choisir un nouveau), sinon il demande un prénom et un mot de passe et crée le compte. Chaque mot de passe a son bouton « Afficher ». Se connecter ou créer un compte ne déplace personne : la fenêtre se ferme et une phrase dit ce qui s'est passé. Plusieurs comptes par appareil, mot de passe vérifié (seule son empreinte est gardée, sans serveur ce n'est pas une protection), chaque compte retrouve son avatar. Se déconnecter vide le panier, remet l'avatar à zéro et ramène tout en haut de la page d'arrivée avec un message (évènement `boutik:deconnexion`) ; si le panier n'est pas vide, on demande d'abord confirmation. Le compte est aussi proposé après une commande, sur l'écran « C'est noté », jamais avant. La page d'arrivée s'ouvre toujours en haut, sans ancre dans l'adresse. L'avatar se règle sans compte, et le conseil de taille n'apparaît qu'une fois les mesures données | `index.html` (bloc « ÉCRAN D'ENTRÉE »), `src/accueil.js`, `src/accueil.css`, `src/boutik/compte.js` |
| **Espace boutique** (la page des commerçants, à l'adresse `espace-boutique/`) : connexion ou entrée en démo, « Ouvrir ma boutique » en trois étapes, puis six écrans (accueil avec chiffres, articles, ma boutique, aménagement, mon vendeur, commandes et avis). Le commerçant modifie un brouillon ; « Aperçu » ouvre le site avec ce brouillon (`?apercu=`), « Publier » le montre aux visiteurs. Démo sans serveur : tout est gardé dans le navigateur, donc visible seulement sur le même appareil | `espace-boutique/index.html`, `src/espace/espace.js`, `src/espace/espace.css` ; données, garde-fous et publication dans `src/commerce.js` ; `src/produits.js` applique les fiches publiées (`BOUTIQUES` = la rue, `MARQUES` = la rue + les boutiques ouvertes sans local) ; `src/logo-marque.js` ; `vite.config.js` (deux pages) |
| **SIRET du commerçant** : « Ouvrir ma boutique » commence par l'étape « Votre entreprise ». Le SIRET est contrôlé sur place (14 chiffres, clé de Luhn), puis dans l'annuaire officiel des entreprises (`recherche-entreprises.api.gouv.fr`, service public, sans clé) : l'établissement doit exister et être ouvert. Son nom et sa ville s'affichent, le commerçant confirme, et le nom sert de premier nom de boutique. Un SIRET n'ouvre qu'une boutique. Si l'annuaire ne répond pas, un numéro bien formé est accepté et marqué « à vérifier ». Seul le SIRET part vers l'annuaire. Pour la démo, le lien « Essayer avec une entreprise fictive » ouvre une boutique sans SIRET : le numéro est inventé (il commence par 0000), rien n'est envoyé, et la boutique est marquée « Entreprise fictive » ; à retirer sur le vrai site (`entrepriseFictive`). Ce contrôle ne prouve pas l'identité : la validation de chaque boutique par l'équipe (et son écran d'administration) reste à faire, l'écran le dit dans une note de démo | `src/entreprise.js`, `src/espace/espace.js` (`verifierSiret`), `src/commerce.js` (`ouvrir`, `siretPris`, `entreprise`) |
| **Supprimer sa boutique** : en bas de « Ma boutique », pour une boutique ouverte depuis l'Espace boutique (pas pour les boutiques d'origine de la rue). Une confirmation redit ce qui part ; ensuite la fiche, le compte, les demandes reçues et les compteurs sont effacés, le local redevient « à louer » et le SIRET peut resservir | `src/commerce.js` (`supprimer`, `creee`), `src/espace/espace.js` (`demanderSuppression`) |
| **Affiches de la devanture** : carte « Affiches de la devanture » de « Ma boutique ». Une affiche par vitre, au format choisi : A3 portrait, A3 paysage, un carreau, ou toute la vitre (le cadre et le montant passent devant). Une affiche A4 sur le présentoir devant la porte. Une case « Remplir » : l'image couvre toute la surface (rognée sur les bords) ou y tient entière sur fond blanc. Chaque vitre est dessinée à l'échelle dans la carte, avec son affiche là où elle sera dans la rue. À l'arrivée d'une image, le format suit son sens. Brouillon puis « Publier », comme le reste. Les boutiques d'origine gardent leur chevalet ; une boutique installée dans un local à louer reçoit le sien quand elle y met une affiche, du côté où rien ne gêne. | `src/affiches-formats.js` (formats et mesures), `src/affiches.js` (rue), `src/commerce.js` (`PLACES_AFFICHES`), `src/espace/espace.js` |
| **Retour à la page d'arrivée** (logo du monde, « Quitter le monde », déconnexion dans la rue) : le site n'est pas rechargé, la page d'arrivée est restée sous la rue et revient tout de suite (`rouvrir` dans `src/accueil.js`), le monde 3D attend derrière, à l'arrêt. Le rideau de carrés ne sert qu'à deux moments : entrer dans la rue en 3D et la quitter. Depuis la liste des marques, le retour est immédiat. Sur la page d'arrivée, le logo ramène en haut sans rien recharger. Les deux fenêtres de compte (page et rue) relisent ce que l'autre a enregistré (`relire` dans `src/boutik/compte.js`) | `src/menu.js` (`quitter`), `src/interface.js` (`surQuitter`), `src/accueil.js`, `src/main.js` (boucle de dessin) |
| **Le mouvement des pages** (page d'arrivée et page des commerçants) : le titre arrive mot par mot et son aplat violet se déroule ; plus bas, chaque titre, carte et étape entre en scène quand on y arrive (ceux d'une même rangée se suivent) ; sur la page d'arrivée, un bandeau fait défiler les trois étapes sous le premier écran, le personnage fait un tour sur lui-même à chaque vêtement choisi, la fiche glisse et la taille conseillée s'allume ; sur la page des commerçants, les taux de commission se comptent. Boutons et cartes répondent au survol. Tout est joué une fois, sur la position et le découpage seulement. Avec « réduire les animations », rien ne bouge | `src/boutik/mouvement.js`, `src/boutik/mouvement.css`, la partie « Entrée en scène » de `src/accueil.css`, `src/avatar-3d.js` (le tour), `src/commercants/page.css` |
| **Page des commerçants** (à l'adresse `commercants/`) : tout ce qu'un commerçant doit savoir avant d'ouvrir. Ce que ça apporte, les cinq étapes, trois vraies captures de l'Espace boutique, le prix (100 € HT par mois, plus une commission de 10 % à 5 % selon l'emplacement, avec la raison de ces chiffres et un exemple de calcul), les questions fréquentes. Un seul geste : « Ouvrir ma boutique » (vers `espace-boutique/#ouvrir`). Le texte est dans le HTML. Les images se refont avec `captures-commercants.mjs` du dossier d'essais. Pas encore d'adresse de contact | `commercants/index.html`, `src/commercants/page.js`, `src/commercants/page.css`, `public/commercants/` |
| **La porte des commerçants** : « Je suis commerçant » n'existe que sur la page d'arrivée. Elle mène à la page des commerçants. Dans le monde on est visiteur : le menu propose « Mon compte », pas l'Espace boutique. Un commerçant déjà connecté lit « Mon Espace boutique » à la place (page d'arrivée et menu du monde) | `src/accueil.js`, `src/menu.js`, `src/boutik/compte.js` (`porteCommercant`) |
| **Le son du monde** : une musique lofi de fond (intro jouée une fois, puis boucle), l'ambiance de la rue (assourdie quand on entre dans une boutique), les pas du personnage (pavés dehors, parquet dedans, plus serrés en courant), le carillon en passant une porte, la voix des vendeurs « en yaourt », lettre par lettre (chaque lettre du texte déclenche une courte syllabe aiguë, et la réponse s'écrit au même rythme ; toucher la bulle l'affiche d'un coup ; un bonjour de loin en entrant), un « pop » à l'ajout au panier et un carillon quand le choix du panier est validé. La page d'arrivée n'a que deux sons, fabriqués sur place : un « tic » sur ses boutons et l'envol quand la planète grossit. Le reste ne joue que dans le monde 3D, après le premier clic ; le bouton « Son » de la barre coupe tout, et le choix est gardé (`boutik.son`). Les fichiers (`public/sons/`, 1,3 Mo) sont fabriqués avec ElevenLabs par `python3 outils/sons.py generer` puis `monter` (clé hors dépôt, dans `~/.config/elevenlabs/cle.env` ; `monter` demande ffmpeg et numpy) ; leur liste et les repères de boucle sont dans `src/sons.json` | `src/sons.js`, `src/sons.json`, `outils/sons.py`, `outils/sons_montage.py`, `src/controles.js` (`surPas`), `src/main.js`, `src/discussion.js` (`surParole`) |
| **Aménagement** (écran de l'Espace boutique) : le commerçant place ses meubles sur le plan de sa boutique (grille de 50 cm, quarts de tour, en glissant ou avec les boutons et le clavier) et choisit les articles que chacun expose. Un geste est refusé s'il fait se chevaucher deux meubles, bouche l'entrée ou ne laisse plus 90 cm de passage entre l'entrée et le comptoir (la place d'un fauteuil roulant). Aperçu en 3D à côté du plan. Une fois publié, la boutique de la rue est reconstruite avec les mêmes pièces Blender, en aplats ; une boutique sans aménagement garde son intérieur d'origine | `src/plan-boutique.js` (les règles), `src/amenagement.js` (la boutique en 3D), `src/espace/plan.js` et `src/espace/apercu-boutique.js` (l'écran), `src/kit-boutique.json`, `public/boutiques/<boutique>/kit.glb` |
| **Une boutique neuve dans la rue** : une boutique ouverte depuis l'Espace boutique s'installe, une fois publiée, dans un local « à louer » de la rue. La première prend le premier local libre, et ainsi de suite (huit locaux ; au-delà, la boutique reste dans la vue par marques). Le local reçoit son nom sur le bandeau, une enseigne ronde à sa couleur, le portique blanc et la porte ouverte ; l'intérieur est son aménagement, ou l'agencement de départ si elle n'en a pas fait. Style dessin seulement : la rue réaliste n'a pas les pièces détachables | `src/locaux.js` (quels locaux, dans quel ordre), `src/local.js` (l'habillage du local), `src/commerce.js`, `src/produits.js`, `src/monde.js`, `src/rue.js` |
| Menu du monde (liste courte : compte, mode léger, commandes, quitter), touche Échap | `src/menu.js`, et le bloc « MENU DU MONDE » de `index.html` |
| Taille conseillée d'après l'avatar | `src/tailles.js` |
| Les personnes qui tiennent les boutiques, et la discussion avec elles (réponses écrites d'avance) | `src/vendeurs.js`, `src/discussion.js`, le bloc « DISCUSSION » de `index.html`, et `vendeur` dans `src/produits.js` |
| Icônes ajoutées à celles de la page d'arrivée | `src/pictos.js` |
| Liste des boutiques et des articles | `src/produits.js` |
| La rue (immeubles, devantures, sol, mobilier), fabriquée dans Blender | `src/rue.js`, `src/plan-rue.json`, `public/rue/` |
| Assemblage de la rue et des boutiques, zones où l'on marche | `src/monde.js` |
| Intérieur des boutiques, fabriqué dans Blender | `src/galerie.js`, `src/plans.json`, `public/boutiques/<boutique>/` |
| Les scripts Blender : l'intérieur des boutiques, la rue, le personnage, les fiches des marques | `blender/boutique.py`, `blender/rue.py`, `blender/humains.py`, `blender/fauteuil.py`, `blender/fiches.py` |
| Intérieur simple construit en code (pour une boutique sans modèle Blender) | `src/boutique.js` |
| Personnage et caméra | `src/personnage.js`, `src/personnage-dessin.js` (les personnages du style dessin), `src/controles.js`, `src/navigation.js` |
| Le style dessin (aplats, tons nets, ombres violettes, trait bleu nuit) : le rendu par défaut | `src/dessin.js`, `public/rue-dessin/`, `src/plan-rue-dessin.json` |
| L'ancien rendu réaliste (matières, reflets, vent, halo), visible avec `?style=realiste` dans l'adresse | `src/realisme.js` |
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

Le même script sort aussi le **mobilier en pièces détachées**, pour l'écran « Aménagement » de l'Espace boutique : chaque meuble et chaque type de vêtement à part, en aplats, sans lumière calculée (`public/boutiques/<boutique>/kit.glb`), et ce que le site doit en savoir, tailles et points d'accroche (`src/kit-boutique.json`). À refaire pour les quatre boutiques si un meuble change ; `node blender/donnees.mjs` d'abord si une forme de vêtement change.

```
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/boutique.py -- maison-colette kit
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

## Le style dessin

C'est le rendu par défaut. La rue est fabriquée par le même script que la rue réaliste, avec un mot de plus :

```
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/rue.py -- web dessin
```

Le calcul prend moins d'une minute (le soleil seul, sans rebond). Il écrit dans `public/rue-dessin/` le modèle (`rue.glb`) et, pour chaque moitié de la rue (`bas`, `haut`), deux images : la couleur franche de chaque face (`couleur-*.png`) et la part de soleil qu'elle reçoit (`soleil-*.png`). Elles sont séparées exprès : rangée dans la transparence d'une seule image, la part de soleil noircissait toute l'ombre sur iPhone (Safari multiplie la couleur par la transparence). Il écrit aussi `src/plan-rue-dessin.json` (ce qui gêne la marche). Cette version de la rue ajoute les stores violets des boutiques Boutik, les fanions, les chevalets et les jardinières ; les fichiers de la rue réaliste ne sont pas touchés.

**Les locaux à louer.** En style dessin, chaque local à louer de pleine largeur livre à part sa porte fermée, la vitre de cette porte, sa pièce vide et ses textes (« Votre boutique ici », « Local disponible ») : des objets nommés `louer-<numéro>-porte`, `-vitre`, `-piece` et `-texte` (`detacher_locaux` dans `blender/rue.py`). Ils gardent leur place dans les images de lumière : tant qu'on ne les retire pas, la rue est la même. Quand une boutique s'installe dans un local, `src/rue.js` les cache et `src/local.js` pose son habillage. Les jardinières des locaux à louer sont sous une vitrine, pas devant la porte.

**L'architecture.** En style dessin, la rue n'imite plus une rue ancienne. Les devantures sont de grands aplats (`construire_devanture_dessin`) : vitrines au cadre bleu nuit, nom en grand, et pour les boutiques ouvertes un portique blanc en arche, deux stores violets, une enseigne ronde et un chevalet vert. Au-dessus, six immeubles simples (`STYLES_DESSIN`, `construire_etages_dessin`) : un mur d'une seule teinte de la charte, des fenêtres franches (grand rectangle, arche ou hublot), un toit plat ou en marches, un seul accent de couleur par immeuble. Le mobilier suit : lampadaire à globe, banc en dalle, pied d'arbre rond. Les portes et les vitrines restent aux mêmes endroits que dans la rue réaliste : l'intérieur des boutiques et les passages ne changent pas. Les boutiques à louer sont écrites en Lexend (`blender/polices/Lexend-Bold.ttf`, licence OFL).

**Les personnages.** En style dessin, l'avatar et les personnes des boutiques sont des silhouettes en aplats : six modèles de **Quaternius** (domaine public, CC0), téléchargés sans compte sur poly.pizza. Les fichiers d'origine et leurs adresses sont dans `blender/sources/personnages-dessin/` (`SOURCES.txt`). `blender/alleger-personnages-dessin.mjs` n'en garde que quatre animations (repos, marche, course, salut) et écrit `public/personnage/dessin/`. Sur le site, `src/personnage-dessin.js` répond aux mêmes ordres que `src/personnage.js` : il choisit le modèle et reteint ses vêtements (`TENUES` : le visiteur en violet, chaque vendeur aux couleurs de sa boutique), pose la personne dans le fauteuil roulant (jambes et bras placés par le code), et fait saluer le vendeur au début d'une discussion. Les personnes réalistes ne servent plus qu'à `?style=realiste`.

Sur le site, `src/dessin.js` fait le reste :

- **les tons** : trois tons nets au soleil selon l'angle, un ton à l'ombre tiré vers le violet ;
- **le trait** bleu nuit, tiré de la profondeur de l'image (une seule passe, coupée par la case « Mode léger ») ;
- **le ciel** en aplat avec ses nuages, **les pastilles vertes** devant les portes des boutiques ;
- **les personnages** en deux tons, et l'ombre du personnage au sol (sa silhouette vue du soleil).

L'intérieur des boutiques garde pour l'instant sa lumière douce calculée dans Blender ; seul le trait s'y ajoute.

Pour comparer avec l'ancien rendu : ajouter `?style=realiste` à l'adresse.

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
