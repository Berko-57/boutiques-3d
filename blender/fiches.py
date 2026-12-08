# Les fiches des marques : tout ce qui est propre à une marque est ici.
# Ce fichier sert à la fois à blender/boutique.py (l'intérieur) et à blender/rue.py (la devanture).
#
# Sity est une vraie marque : son logo et ses photos sont dans le dossier marque/.
# Les trois autres sont des exemples : leurs articles viennent de src/produits.js (voir donnees.mjs),
# et leurs vêtements sont dessinés à partir des formes du site.
#
# enseigne : ce qui est écrit sur la devanture (par défaut, le nom). encre_enseigne : sa couleur.
# devanture : la couleur de la devanture dans la rue (par défaut, la couleur de la marque dans src/produits.js).

FICHES = {
    'sity': {
        'nom': 'Sity', 'style': 'galerie', 'police': 'FunnelSans.ttf',
        'enseigne': 'SITY', 'devanture': '#2f3035', 'taille_devanture': 0.46, 'espacement_devanture': 1.9, 'encre_enseigne': '#f4f1ea',
        'logo': 'logo black.png', 'logo_clair': 'sity-logo-blanc.png', 'signature': 'WORLDWIDE SITYZEN',
        'mur': '#eef1ea',                               # le fond du site de la marque
        'accent': '#141414',
        'photo_ambiance': 'site/apercu-video.jpg',      # grand tirage au mur
        'rideau': 'camouflage', 'tapis': 'camouflage', 'valise': True,
        'piles': ['#f1efea', '#1b1b1c', '#b9c2ad'],
        'articles': {
            'gauche': {'id': 'camo-shirt', 'nom': 'Camo Shirt', 'prix': '44,95 €', 'photo': 'camo_shirt.png', 'hauteur': 0.76, 'nombre': 9, 'pas': 0.115},
            'droite': {'id': 'chapka', 'nom': 'Chapka', 'prix': '29,95 €', 'photo': 'site/chapka-face.png', 'a_detourer': True, 'presentation': 'buffet'},
            'fond': {'id': 'travel-wallet', 'nom': 'Travel Wallet', 'prix': '39,95 €', 'photo': 'travel_wallet_gpt.png', 'presentation': 'socle'},
        },
    },
    'maison-colette': {
        'style': 'salon', 'police': 'DMSerifDisplay-Italic.ttf', 'signature': 'PRÊT-À-PORTER FÉMININ',
        'taille_devanture': 0.56, 'encre_enseigne': '#f7efe6',
        'mur': '#f5ece6', 'mur_fond': '#9a5f4f', 'encre_fond': '#f7efe6', 'accent': '#a34d3f',
        'rideau': '#a34d3f', 'tapis': '#e6d3c4',
    },
    'bleu-minuit': {
        'style': 'nuit', 'police': 'BodoniModa.ttf', 'signature': 'LAINES ET DENIM',
        'taille_devanture': 0.5, 'encre_enseigne': '#d9bd86',
        'mur': '#232f4b', 'encre_fond': '#d9bd86', 'accent': '#1f2a44',
        'rideau': '#b38a5a', 'tapis': '#2b3852',
    },
    'grand-air': {
        'style': 'galerie', 'police': 'BarlowCondensed-SemiBold.ttf', 'enseigne': 'GRAND AIR', 'taille_enseigne': 0.66,
        'taille_devanture': 0.62, 'espacement_devanture': 1.15, 'encre_enseigne': '#f7f3ec', 'signature': 'SPORT ET PLEIN AIR',
        'mur': '#f4efe2', 'accent': '#b07a1f', 'mobilier': '#36443a',
        'rideau': '#b07a1f', 'tapis': '#cfd3bd',
    },
}
