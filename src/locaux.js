// Les locaux « à louer » de la rue où s'installent les boutiques ouvertes depuis l'Espace boutique.
//
// Un local est un lot de la rue, désigné par son numéro : le même que dans blender/rue.py (côté gauche : 2 × rang,
// côté droit : 2 × rang + 1, le rang 0 étant le plus proche du point d'arrivée). Les rangs 1 et 2 sont pris par les
// quatre boutiques d'origine. La première boutique publiée prend le premier local de la liste, et ainsi de suite.
// Quand ils sont tous pris, les suivantes restent dans la vue par marques.
//
// La rue réaliste (?style=realiste) n'a pas ces pièces détachables : là, aucune boutique ne s'installe.

const DESSIN = new URLSearchParams(window.location.search).get('style') !== 'realiste'; // comme dans src/dessin.js

// D'abord la suite des boutiques d'origine, puis le début de la rue, puis le fond.
export const LOCAUX = DESSIN ? [6, 7, 0, 1, 8, 9, 10, 11] : [];
