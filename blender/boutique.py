# Boutiques en 3D : construit l'intérieur d'une boutique dans Blender, puis calcule des images
# ou fabrique les fichiers que le site charge.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/boutique.py -- sity apercu
#
# Premier mot : la boutique (sity, maison-colette, bleu-minuit, grand-air ; voir FICHES plus bas).
# « apercu » : images rapides, pour régler. Sans ce mot : images soignées, dans blender/rendus.
# « web » : au lieu des images, fabrique ce que le site charge, dans public/boutiques/<boutique> :
#   le modèle allégé (boutique.glb), la lumière calculée une fois pour toutes (lumiere-*.webp)
#   et les photos des articles pour les fiches. Avec « apercu » en plus : calcul rapide, moins fin.
# « kit » : fabrique le mobilier en pièces détachées (public/boutiques/<boutique>/kit.glb et src/kit-boutique.json),
#   pour les boutiques que leur commerçant aménage lui-même depuis l'Espace boutique (voir src/amenagement.js).
# Un fichier .blend est enregistré à côté, pour ouvrir la scène dans Blender.
#
# On ne modélise pas chaque boutique : une boutique = un STYLE (matières, mobilier, lumière)
# + une FICHE (ce qui est propre à la marque : nom ou logo, couleurs, articles).
#
# Repère : X = largeur de la boutique (de -5 à 5), Y = profondeur (la rue est du côté -4,
# le mur du fond à +4), Z = hauteur (plafond à 3,2). Une unité = un mètre.

import bpy
import json
import math
import os
import sys
import numpy as np
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
MARQUE = os.path.join(ICI, '..', 'marque')
TEXTURES = os.path.join(ICI, 'textures')
RENDUS = os.path.join(ICI, 'rendus')
MOTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
APERCU = 'apercu' in MOTS
KIT = 'kit' in MOTS   # le mobilier en pièces détachées, pour l'aménagement libre (voir tout en bas)
WEB = 'web' in MOTS or KIT

# ---------------------------------------------------------------- les styles
# sol : genre (beton ou parquet) et ses trois tons. bois : les trois tons des plateaux.
# metal : couleur et rugosité. plafonnier et spots : force de la lumière. exposition : réglage de l'image.
STYLES = {
    # Clair et net : béton ciré, mobilier noir, chêne clair.
    'galerie': dict(plafond='#f7f7f4', sol=('beton', '#a3a29d', '#8f8e89', '#b3b2ad'), bois=('#d6bf9b', '#c8ae87', '#e0cba8'),
                    mobilier='#141414', metal=('#141414', 0.42), encre='#101010', pot='#8f8d88',
                    plafonnier=230, lumiere='#fffaf3', spots=1.0, exposition=-0.2),
    # Chaleureux : parquet de chêne, mobilier crème, laiton.
    'salon': dict(plafond='#fbf7f1', sol=('parquet', '#c4a984', '#b99d77', '#cdb48f'), bois=('#b08a62', '#a27c55', '#be9870'),
                  mobilier='#efe6da', metal=('#b08d57', 0.3), encre='#2a211c', pot='#c9a58c',
                  plafonnier=200, lumiere='#fff1dc', spots=1.0, exposition=-0.2),
    # Sombre : murs foncés, noyer, laiton, lumière concentrée sur les articles.
    'nuit': dict(plafond='#1d2537', sol=('parquet', '#5a4636', '#52402f', '#634e3c'), bois=('#74523a', '#63442f', '#845f44'),
                 mobilier='#121826', metal=('#b99a62', 0.3), encre='#efe6d4', pot='#2a3247',
                 plafonnier=150, lumiere='#ffe9c8', spots=1.7, couleur_spots='#ffe2b8', exposition=0.35),
}

# ---------------------------------------------------------------- les fiches des marques
# Elles sont dans fiches.py, à côté de ce script.
sys.path.insert(0, ICI)
from fiches import FICHES  # noqa: E402

BOUTIQUE = next((mot for mot in MOTS if mot in FICHES), 'sity')
F = FICHES[BOUTIQUE]
S = STYLES[F['style']]
SORTIE_WEB = os.path.join(ICI, '..', 'public', 'boutiques', BOUTIQUE)

if 'articles' not in F:
    # Boutique d'exemple : son nom et ses trois articles sont ceux du site.
    with open(os.path.join(ICI, 'donnees.json'), encoding='utf-8') as fichier:
        DONNEES = json.load(fichier)
    du_site = next(b for b in DONNEES['boutiques'] if b['id'] == BOUTIQUE)
    F['nom'] = du_site['nom']
    F['articles'] = {
        cote: {'id': p['id'], 'nom': p['nom'], 'prix': f"{p['prix']} €".replace('.', ','), 'forme': p['forme'], 'couleur': p['couleur'], 'coloris': p['coloris']}
        for cote, p in zip(('gauche', 'fond', 'droite'), du_site['produits'])
    }
    F['piles'] = [a['couleur'] for a in F['articles'].values()]


def fichier_marque(nom):
    return os.path.join(MARQUE, *nom.split('/'))


L, P, H = 10.0, 8.0, 3.2          # largeur, profondeur, hauteur de la pièce
NOIR = '#141414'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
police = bpy.data.fonts.load(os.path.join(ICI, 'polices', 'FunnelSans.ttf'))       # étiquettes
police_marque = bpy.data.fonts.load(os.path.join(ICI, 'polices', F['police']))     # nom de la marque

# Ce que le site doit savoir de la boutique, noté au fil de la construction.
REPERES = {}     # pour chaque article : où il est, d'où le regarder
OBSTACLES = []   # ce qui gêne la marche : x1, y1, x2, y2, hauteur, arrête la caméra
PHOTOS_FICHE = []  # photos d'articles à livrer au site : (identifiant, fichier)


def obstacle(x1, y1, x2, y2, hauteur, camera=False):
    OBSTACLES.append((min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2), hauteur, camera))


# ---------------------------------------------------------------- outils

def lin(hexa, alpha=1.0):
    """Couleur écrite comme sur le web -> valeurs attendues par Blender."""
    h = hexa.lstrip('#')
    def canal(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (canal(h[0:2]), canal(h[2:4]), canal(h[4:6]), alpha)


def noeud_principal(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def matiere(nom, couleur, rugosite=0.6, metal=0.0, transmission=0.0):
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    bsdf = noeud_principal(mat)
    bsdf.inputs['Base Color'].default_value = lin(couleur)
    bsdf.inputs['Roughness'].default_value = rugosite
    bsdf.inputs['Metallic'].default_value = metal
    if transmission:
        bsdf.inputs['Transmission Weight'].default_value = transmission
        bsdf.inputs['IOR'].default_value = 1.46
    return mat


def matiere_image(nom, image, rugosite=0.85, avec_alpha=True, couleur_unie=None):
    """Matière dont la couleur (et la découpe) vient d'une image."""
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    tex = arbre.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.extension = 'CLIP'
    if couleur_unie:
        bsdf.inputs['Base Color'].default_value = lin(couleur_unie)
    else:
        arbre.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if avec_alpha:
        arbre.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = rugosite
    return mat


def matiere_beton(base, sombre, clair):
    mat = matiere('Béton ciré', base, 0.34)
    mat['aplat'] = base  # sa couleur en aplat, pour le kit
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    nuages = arbre.nodes.new('ShaderNodeTexNoise')
    nuages.inputs['Scale'].default_value = 0.55
    nuages.inputs['Detail'].default_value = 7
    nuages.inputs['Roughness'].default_value = 0.62
    rampe = arbre.nodes.new('ShaderNodeValToRGB')
    rampe.color_ramp.elements[0].position = 0.3
    rampe.color_ramp.elements[0].color = lin(sombre)
    rampe.color_ramp.elements[1].position = 0.75
    rampe.color_ramp.elements[1].color = lin(clair)
    grain = arbre.nodes.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 3.5
    grain.inputs['Detail'].default_value = 5
    plage = arbre.nodes.new('ShaderNodeMapRange')
    plage.inputs['To Min'].default_value = 0.24
    plage.inputs['To Max'].default_value = 0.5
    arbre.links.new(coord.outputs['Object'], nuages.inputs['Vector'])
    arbre.links.new(coord.outputs['Object'], grain.inputs['Vector'])
    arbre.links.new(nuages.outputs['Fac'], rampe.inputs['Fac'])
    arbre.links.new(rampe.outputs['Color'], bsdf.inputs['Base Color'])
    arbre.links.new(grain.outputs['Fac'], plage.inputs['Value'])
    arbre.links.new(plage.outputs['Result'], bsdf.inputs['Roughness'])
    return mat


def matiere_bois(base, sombre, clair):
    mat = matiere('Bois', base, 0.5)
    mat['aplat'] = base
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    etire = arbre.nodes.new('ShaderNodeMapping')
    etire.inputs['Scale'].default_value = (1.2, 14.0, 14.0)
    veines = arbre.nodes.new('ShaderNodeTexNoise')
    veines.inputs['Scale'].default_value = 2.2
    veines.inputs['Detail'].default_value = 6
    veines.inputs['Distortion'].default_value = 0.6
    rampe = arbre.nodes.new('ShaderNodeValToRGB')
    rampe.color_ramp.elements[0].position = 0.32
    rampe.color_ramp.elements[0].color = lin(sombre)
    rampe.color_ramp.elements[1].position = 0.72
    rampe.color_ramp.elements[1].color = lin(clair)
    arbre.links.new(coord.outputs['Object'], etire.inputs['Vector'])
    arbre.links.new(etire.outputs['Vector'], veines.inputs['Vector'])
    arbre.links.new(veines.outputs['Fac'], rampe.inputs['Fac'])
    arbre.links.new(rampe.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def matiere_parquet(base, sombre, clair):
    """Lames de parquet, dans le sens de la profondeur de la boutique."""
    mat = matiere('Parquet', base, 0.42)
    mat['aplat'] = base
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    sens = arbre.nodes.new('ShaderNodeMapping')
    sens.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    lames = arbre.nodes.new('ShaderNodeTexBrick')
    lames.offset = 0.37
    lames.inputs['Scale'].default_value = 1.0
    lames.inputs['Brick Width'].default_value = 1.8
    lames.inputs['Row Height'].default_value = 0.11
    lames.inputs['Mortar Size'].default_value = 0.0025
    lames.inputs['Color1'].default_value = lin(sombre)
    lames.inputs['Color2'].default_value = lin(clair)
    lames.inputs['Mortar'].default_value = lin(ombre_de(sombre))
    etire = arbre.nodes.new('ShaderNodeMapping')
    etire.inputs['Scale'].default_value = (22.0, 1.4, 1.0)
    veines = arbre.nodes.new('ShaderNodeTexNoise')
    veines.inputs['Scale'].default_value = 2.0
    veines.inputs['Detail'].default_value = 6
    veines.inputs['Distortion'].default_value = 0.5
    plage = arbre.nodes.new('ShaderNodeMapRange')
    plage.inputs['To Min'].default_value = 0.86
    plage.inputs['To Max'].default_value = 1.08
    melange = arbre.nodes.new('ShaderNodeMix')
    melange.data_type = 'RGBA'
    melange.blend_type = 'MULTIPLY'
    prise = lambda nom: next(p for p in list(melange.inputs) + list(melange.outputs) if p.identifier == nom)
    prise('Factor_Float').default_value = 1.0
    arbre.links.new(coord.outputs['Object'], sens.inputs['Vector'])
    arbre.links.new(sens.outputs['Vector'], lames.inputs['Vector'])
    arbre.links.new(coord.outputs['Object'], etire.inputs['Vector'])
    arbre.links.new(etire.outputs['Vector'], veines.inputs['Vector'])
    arbre.links.new(veines.outputs['Fac'], plage.inputs['Value'])
    arbre.links.new(lames.outputs['Color'], prise('A_Color'))
    arbre.links.new(plage.outputs['Result'], prise('B_Color'))
    arbre.links.new(prise('Result_Color'), bsdf.inputs['Base Color'])
    return mat


def ombre_de(hexa, facteur=0.55):
    """La même couleur, plus sombre."""
    h = hexa.lstrip('#')
    return '#' + ''.join(f'{int(int(h[i:i + 2], 16) * facteur):02x}' for i in (0, 2, 4))


def matiere_camouflage(nom, tons, echelle=1.5):
    """Taches de camouflage, dans l'esprit du logo camouflage de la marque."""
    mat = matiere(nom, tons[0], 0.95)
    mat['aplat'] = tons[1]
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    taches = arbre.nodes.new('ShaderNodeTexNoise')
    taches.inputs['Scale'].default_value = echelle
    taches.inputs['Detail'].default_value = 0.6
    taches.inputs['Distortion'].default_value = 1.1
    rampe = arbre.nodes.new('ShaderNodeValToRGB')
    rampe.color_ramp.interpolation = 'CONSTANT'
    seuils = [0.0, 0.44, 0.54, 0.63]
    while len(rampe.color_ramp.elements) < len(tons):
        rampe.color_ramp.elements.new(0.5)
    for element, seuil, ton in zip(rampe.color_ramp.elements, seuils, tons):
        element.position = seuil
        element.color = lin(ton)
    arbre.links.new(coord.outputs['Object'], taches.inputs['Vector'])
    arbre.links.new(taches.outputs['Fac'], rampe.inputs['Fac'])
    arbre.links.new(rampe.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def poser(objet):
    scene.collection.objects.link(objet)
    return objet


def role(objet, nom):
    """Ce que devient l'objet à la sortie pour le web (voir tout en bas)."""
    objet['role'] = nom
    return objet


def boite(nom, taille, centre, mat, biseau=0.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    objet = bpy.context.object
    objet.name = nom
    objet.scale = taille
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if biseau:
        arrondi = objet.modifiers.new('Arêtes adoucies', 'BEVEL')
        arrondi.width = biseau
        arrondi.segments = 1 if WEB else 3
    objet.data.materials.append(mat)
    return objet


def cylindre(nom, rayon, longueur, centre, mat, axe='Z', sommets=28):
    bpy.ops.mesh.primitive_cylinder_add(radius=rayon, depth=longueur, location=centre, vertices=sommets)
    objet = bpy.context.object
    objet.name = nom
    if axe == 'X':
        objet.rotation_euler = (0, math.pi / 2, 0)
    elif axe == 'Y':
        objet.rotation_euler = (math.pi / 2, 0, 0)
    for face in objet.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    objet.data.materials.append(mat)
    return objet


def plan_debout(nom, largeur, hauteur, centre, mat, tourne=0.0):
    """Rectangle vertical, tourné vers la rue par défaut. `tourne` le fait pivoter autour de la verticale."""
    w, h = largeur / 2, hauteur / 2
    mesh = bpy.data.meshes.new(nom)
    mesh.from_pydata([(-w, 0, -h), (w, 0, -h), (w, 0, h), (-w, 0, h)], [], [(0, 1, 2, 3)])
    calque = mesh.uv_layers.new()
    for boucle, uv in zip(calque.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        boucle.uv = uv
    mesh.materials.append(mat)
    objet = poser(bpy.data.objects.new(nom, mesh))
    objet.location = centre
    objet.rotation_euler = (0, 0, tourne)
    return objet


def texte(nom, contenu, taille, position, mat, tourne=0.0, alignement='CENTER', espacement=1.0, fonte=None):
    """Texte posé à plat sur un mur. Même sens que plan_debout."""
    courbe = bpy.data.curves.new(nom, 'FONT')
    courbe.body = contenu
    courbe.font = fonte or police
    courbe.size = taille
    courbe.align_x = alignement
    courbe.space_character = espacement
    if WEB:
        courbe.resolution_u = 3
    courbe.materials.append(mat)
    objet = poser(bpy.data.objects.new(nom, courbe))
    objet.location = position
    objet.rotation_euler = (math.pi / 2, 0, tourne)
    return objet


def viser(objet, cible):
    direction = Vector(cible) - objet.location
    objet.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def projecteur(nom, position, cible, puissance, angle=38, rayon=0.05, couleur='#fff3e2'):
    lampe = bpy.data.lights.new(nom, 'SPOT')
    lampe.energy = puissance
    lampe.spot_size = math.radians(angle)
    lampe.spot_blend = 0.45
    lampe.shadow_soft_size = rayon
    lampe.color = lin(couleur)[:3]
    objet = poser(bpy.data.objects.new(nom, lampe))
    objet.location = position
    viser(objet, cible)
    return objet


# ---------------------------------------------------------------- un volume à partir d'une photo

images_lues = {}


def lire_image(chemin):
    chemin = os.path.abspath(chemin)
    if chemin not in images_lues:
        image = bpy.data.images.load(chemin)
        if WEB and max(image.size) > 1024:
            # Pour le site, les photos sont réduites : une copie est rangée dans textures/web.
            echelle = 1024 / max(image.size)
            image.scale(round(image.size[0] * echelle), round(image.size[1] * echelle))
            os.makedirs(os.path.join(TEXTURES, 'web'), exist_ok=True)
            image.filepath_raw = os.path.join(TEXTURES, 'web', os.path.splitext(os.path.basename(chemin))[0] + '.png')
            image.file_format = 'PNG'
            image.save()
        images_lues[chemin] = image
    image = images_lues[chemin]
    largeur, hauteur = image.size
    pixels = np.empty(largeur * hauteur * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    return image, pixels.reshape(hauteur, largeur, 4)


def enregistrer_image(nom, pixels, chemin):
    """Tableau de pixels (hauteur, largeur, 4) -> fichier PNG, et l'image Blender qui va avec."""
    hauteur, largeur = pixels.shape[:2]
    image = bpy.data.images.new(nom, largeur, hauteur, alpha=True)
    image.pixels.foreach_set(np.ascontiguousarray(pixels, dtype=np.float32).ravel())
    image.filepath_raw = chemin
    image.file_format = 'PNG'
    image.save()
    return image


def detourer(chemin, sortie, seuil=0.8):
    """Photo sur fond clair uni -> image détourée (fond transparent), enregistrée dans textures/."""
    _, px = lire_image(chemin)
    fond = px[2, 2, :3].copy()
    clarte = px[..., :3].mean(-1)
    alpha = np.clip((seuil + 0.06 - clarte) / 0.12, 0, 1)
    # Les petits reflets clairs à l'intérieur de l'objet ne doivent pas faire de trous.
    def glisser(a, rayon, operation):
        resultat = a.copy()
        for axe in (0, 1):
            source = resultat.copy()
            for d in range(1, rayon + 1):
                resultat = operation(resultat, np.roll(source, d, axis=axe))
                resultat = operation(resultat, np.roll(source, -d, axis=axe))
        return resultat
    alpha = glisser(glisser(alpha, 7, np.maximum), 7, np.minimum)
    # On retire le fond clair mélangé aux pixels du bord.
    a = np.maximum(alpha, 0.05)[..., None]
    rvb = np.clip((px[..., :3] - (1 - alpha[..., None]) * fond) / a, 0, 1)
    resultat = np.concatenate([rvb, alpha[..., None]], axis=-1).astype(np.float32)
    enregistrer_image(os.path.basename(sortie), resultat, sortie)
    return sortie


def distance_au_bord(masque):
    """Pour chaque case pleine, sa distance (en cases) à la case vide la plus proche."""
    d = np.where(masque, 1e6, 0.0)
    haut, large = d.shape
    for y in range(haut):
        for x in range(large):
            v = d[y, x]
            if v > 0:
                if x > 0: v = min(v, d[y, x - 1] + 1)
                if y > 0:
                    v = min(v, d[y - 1, x] + 1)
                    if x > 0: v = min(v, d[y - 1, x - 1] + 1.414)
                    if x < large - 1: v = min(v, d[y - 1, x + 1] + 1.414)
                d[y, x] = v
    for y in range(haut - 1, -1, -1):
        for x in range(large - 1, -1, -1):
            v = d[y, x]
            if v > 0:
                if x < large - 1: v = min(v, d[y, x + 1] + 1)
                if y < haut - 1:
                    v = min(v, d[y + 1, x] + 1)
                    if x < large - 1: v = min(v, d[y + 1, x + 1] + 1.414)
                    if x > 0: v = min(v, d[y + 1, x - 1] + 1.414)
                d[y, x] = v
    return d


def volume_photo(nom, chemin, hauteur, epaisseur, bord=7, plis=0.0, cases=120, origine='bas', rugosite=0.9, finesse=None, matieres=None):
    """Transforme la photo détourée d'un article en objet en volume.

    La silhouette de la photo est gonflée comme un coussin : épaisse au milieu, fine au bord.
    La photo est plaquée sur le devant ; le dos reprend la couleur moyenne de l'article.
    Devant tourné vers la rue (-Y)."""
    image, px = lire_image(chemin)
    h_img, w_img = px.shape[:2]
    alpha = px[..., 3]
    # Pour le site, la maille est plus grossière : même forme, beaucoup moins de triangles.
    finesse = finesse or (0.45 if WEB else 1.0)
    bord = max(bord * finesse, 1.2)
    cases = max(int(round(cases * finesse)), 12)
    ys, xs = np.where(alpha > 0.5)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    pas = (y1 - y0) / cases                       # pixels par case
    colonnes = int(math.ceil((x1 - x0) / pas))
    marge = 2
    gx = x0 + np.arange(-marge, colonnes + marge + 1) * pas
    gy = y0 + np.arange(-marge, cases + marge + 1) * pas
    ix = np.clip(np.round(gx).astype(int), 0, w_img - 1)
    iy = np.clip(np.round(gy).astype(int), 0, h_img - 1)
    plein = alpha[np.ix_(iy, ix)] > 0.5
    plein &= ((gx >= 0) & (gx <= w_img - 1))[None, :] & ((gy >= 0) & (gy <= h_img - 1))[:, None]

    distance = distance_au_bord(plein)
    # L'épaisseur part de zéro à la dernière case pleine : la découpe de la photo tombe ainsi là où
    # le devant et le dos se touchent, et on ne voit pas l'intérieur par le bord.
    profil = np.clip((distance - 1) / bord, 0, 1)
    gonfle = np.maximum(epaisseur * np.sqrt(1 - (1 - profil) ** 2), 0.0008)
    # La maille déborde d'une case : la découpe nette vient de la transparence de la photo.
    maille = plein.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            maille |= np.roll(np.roll(plein, dy, axis=0), dx, axis=1)

    metre = hauteur / (y1 - y0)
    X = (gx - (x0 + x1) / 2) * metre
    Z = (gy - y0) * metre
    if origine == 'haut':
        Z -= hauteur
    elif origine == 'centre':
        Z -= hauteur / 2
    XX, ZZ = np.meshgrid(X, Z)
    ondule = plis * profil * (np.sin(XX * 15 + np.sin(ZZ * 6) * 1.4) * 0.6 + np.sin(XX * 31 + ZZ * 4) * 0.4)

    sommets, uvs, faces, cotes = [], [], [], []
    devant = -np.ones(maille.shape, dtype=int)
    dos = -np.ones(maille.shape, dtype=int)
    for j, i in zip(*np.where(maille)):
        uv = (gx[i] / w_img, gy[j] / h_img)
        devant[j, i] = len(sommets)
        sommets.append((XX[j, i], -gonfle[j, i] + ondule[j, i], ZZ[j, i]))
        uvs.append(uv)
        dos[j, i] = len(sommets)
        sommets.append((XX[j, i], gonfle[j, i] * 0.75 + ondule[j, i], ZZ[j, i]))
        uvs.append(uv)
    lignes, cols = maille.shape
    for j in range(lignes - 1):
        for i in range(cols - 1):
            if maille[j, i] and maille[j, i + 1] and maille[j + 1, i + 1] and maille[j + 1, i]:
                faces.append((devant[j, i], devant[j, i + 1], devant[j + 1, i + 1], devant[j + 1, i]))
                cotes.append(0)
                faces.append((dos[j, i], dos[j + 1, i], dos[j + 1, i + 1], dos[j, i + 1]))
                cotes.append(1)

    mesh = bpy.data.meshes.new(nom)
    mesh.from_pydata(sommets, [], faces)
    calque = mesh.uv_layers.new()
    for face in mesh.polygons:
        face.use_smooth = True
        face.material_index = cotes[face.index]
        for boucle in face.loop_indices:
            calque.data[boucle].uv = uvs[mesh.loops[boucle].vertex_index]

    if matieres is None:
        # Le dos : la couleur moyenne de l'article, découpée selon la même silhouette.
        saut = max(1, int(math.ceil(w_img / 256)))
        silhouette = np.empty((len(range(0, h_img, saut)), len(range(0, w_img, saut)), 4), dtype=np.float32)
        silhouette[..., :3] = px[..., :3][alpha > 0.9].mean(0)
        silhouette[..., 3] = alpha[::saut, ::saut]
        cle = os.path.splitext(os.path.basename(chemin))[0]
        image_dos = enregistrer_image(cle + '-dos', silhouette, os.path.join(TEXTURES, cle + '-dos.png'))
        matieres = [matiere_image('photo ' + nom + ' devant', image, rugosite), matiere_image('photo ' + nom + ' dos', image_dos, rugosite)]
    for mat in matieres:
        mesh.materials.append(mat)
    return poser(bpy.data.objects.new(nom, mesh))


def copie(objet, nom, position, tourne=0.0):
    double = poser(bpy.data.objects.new(nom, objet.data))
    double.location = position
    double.rotation_euler = (0, 0, tourne)
    return double



# ---------------------------------------------------------------- vêtements d'exemple

def image_vetement(forme):
    """Dessine un vêtement d'exemple à partir de sa forme : blanc, détails gris. Il est teint ensuite.
    Renvoie le fichier de l'image et la hauteur du vêtement en mètres."""
    donnees = DONNEES['formes'][forme]
    points = np.array(donnees['contour'], dtype=np.float32)
    echelle = 520 / (points[:, 1].max() - points[:, 1].min())  # pixels par mètre
    marge = 10
    x0, y0 = points[:, 0].min(), points[:, 1].min()
    largeur = int((points[:, 0].max() - x0) * echelle) + 2 * marge
    hauteur = int((points[:, 1].max() - y0) * echelle) + 2 * marge
    X, Y = np.meshgrid(x0 + (np.arange(largeur) - marge + 0.5) / echelle, y0 + (np.arange(hauteur) - marge + 0.5) / echelle)

    def dans(polygone):
        polygone = np.array(polygone, dtype=np.float32)
        dedans = np.zeros(X.shape, dtype=bool)
        for (xa, ya), (xb, yb) in zip(polygone, np.roll(polygone, -1, axis=0)):
            if ya == yb:
                continue
            croise = ((ya > Y) != (yb > Y)) & (X < (xb - xa) * (Y - ya) / (yb - ya) + xa)
            dedans ^= croise
        return dedans

    corps = dans(points)
    pixels = np.zeros((hauteur, largeur, 4), dtype=np.float32)
    pixels[corps] = (1, 1, 1, 1)
    for detail in donnees['details']:
        if 'poly' in detail:
            zone = dans(detail['poly'])
        else:
            cx, cy, rayon = detail['point']
            zone = (X - cx) ** 2 + (Y - cy) ** 2 < rayon ** 2
        pixels[zone & corps, :3] = 0.8
    dossier = os.path.join(TEXTURES, 'formes')
    os.makedirs(dossier, exist_ok=True)
    chemin = os.path.join(dossier, forme + '.png')
    enregistrer_image('forme ' + forme, pixels, chemin)
    return chemin, float(points[:, 1].max() - y0)


teintes_faites = {}


def teinter(objet, couleur):
    """Donne sa couleur à un vêtement d'exemple (le dessin de base est blanc).
    La couleur est aussi écrite dans le nom de la matière : le site la relit là."""
    mesh = objet.data.copy()
    objet.data = mesh
    for i, base in enumerate(mesh.materials):
        cle = (base.name, couleur)
        if cle not in teintes_faites:
            mat = base.copy()
            mat.name = f'{base.name} {couleur}'
            arbre = mat.node_tree
            bsdf = noeud_principal(mat)
            lien = next(l for l in arbre.links if l.to_socket == bsdf.inputs['Base Color'])
            source = lien.from_socket
            melange = arbre.nodes.new('ShaderNodeMix')
            melange.data_type = 'RGBA'
            melange.blend_type = 'MULTIPLY'
            prise = lambda nom: next(p for p in list(melange.inputs) + list(melange.outputs) if p.identifier == nom)
            prise('Factor_Float').default_value = 1.0
            prise('B_Color').default_value = lin(couleur)
            arbre.links.remove(lien)
            arbre.links.new(source, prise('A_Color'))
            arbre.links.new(prise('Result_Color'), bsdf.inputs['Base Color'])
            teintes_faites[cle] = mat
        mesh.materials[i] = teintes_faites[cle]


# ---------------------------------------------------------------- matières communes

mur = matiere('Mur', F['mur'], 0.92)
mur_fond = matiere('Mur du fond', F['mur_fond'], 0.92) if F.get('mur_fond') else mur
plafond = matiere('Plafond', S['plafond'], 0.95)
genre_sol, *tons_sol = S['sol']
sol = matiere_beton(*tons_sol) if genre_sol == 'beton' else matiere_parquet(*tons_sol)
bois = matiere_bois(*S['bois'])
acier = matiere('Métal', S['metal'][0], S['metal'][1], metal=1.0)
meuble = matiere('Mobilier', F.get('mobilier', S['mobilier']), 0.7)
devanture = matiere('Devanture', F['accent'], 0.7)
verre = matiere('verre', '#ffffff', 0.0, transmission=1.0)
miroir = matiere('miroir', '#e9ecec', 0.02, metal=1.0)
pot = matiere('Pot', S['pot'], 0.8)
feuille = matiere('Feuillage', '#3d5a41', 0.55)
alu = matiere('Aluminium', '#c9cbcc', 0.32, metal=1.0)

matieres_faites = {}


def unie(genre, couleur, rugosite=0.95):
    """Matière d'une seule couleur, créée une fois par couleur."""
    cle = (genre, couleur)
    if cle not in matieres_faites:
        matieres_faites[cle] = matiere(f'{genre} {couleur}', couleur, rugosite)
    return matieres_faites[cle]


encre = unie('texte', S['encre'], 0.6)
encre_fond = unie('texte', F.get('encre_fond', S['encre']), 0.6)
if F['rideau'] == 'camouflage':
    tissu_rideau = matiere_camouflage('Camouflage gris', ['#f2f2ef', '#d3d4d0', '#a8a9a6', '#6c6d6b'], 1.7)
else:
    tissu_rideau = unie('Rideau', F['rideau'])
if F['tapis'] == 'camouflage':
    tissu_tapis = matiere_camouflage('Camouflage tapis', ['#e6e4dc', '#d6d4ca', '#c6c4b9', '#b4b2a7'], 0.9)
else:
    tissu_tapis = unie('Tapis', F['tapis'], 1.0)
T = [unie('Tissu', couleur) for couleur in F['piles']]  # les piles de vêtements pliés

# ---------------------------------------------------------------- la pièce

def paroi(nom, coins, vers, mat):
    """Une face seule, tournée vers l'intérieur de la pièce (`vers` : un point du côté visible)."""
    a, b, c = (Vector(p) for p in coins[:3])
    if (b - a).cross(c - a).dot(Vector(vers) - a) < 0:
        coins = coins[::-1]
    mesh = bpy.data.meshes.new(nom)
    mesh.from_pydata(coins, [], [(0, 1, 2, 3)])
    mesh.materials.append(mat)
    return poser(bpy.data.objects.new(nom, mesh))


if WEB:
    # Le site n'a besoin que des faces que l'on voit de l'intérieur.
    l, p_ = L / 2, P / 2
    centre = (0, 0, H / 2)
    paroi('Sol', [(-l, -p_, 0), (l, -p_, 0), (l, p_, 0), (-l, p_, 0)], centre, sol)
    paroi('Plafond', [(-l, -p_, H), (l, -p_, H), (l, p_, H), (-l, p_, H)], centre, plafond)
    paroi('Mur du fond', [(-l, p_, 0), (l, p_, 0), (l, p_, H), (-l, p_, H)], centre, mur_fond)
    paroi('Mur gauche', [(-l, -p_, 0), (-l, p_, 0), (-l, p_, H), (-l, -p_, H)], centre, mur)
    paroi('Mur droit', [(l, -p_, 0), (l, p_, 0), (l, p_, H), (l, -p_, H)], centre, mur)
else:
    boite('Sol', (L + 0.6, P + 0.6, 0.2), (0, 0, -0.1), sol, biseau=0)
    boite('Plafond', (L + 0.6, P + 0.6, 0.2), (0, 0, H + 0.1), plafond, biseau=0)
    boite('Mur du fond', (L + 0.6, 0.2, H), (0, P / 2 + 0.1, H / 2), mur_fond, biseau=0)
    boite('Mur gauche', (0.2, P, H), (-L / 2 - 0.1, 0, H / 2), mur, biseau=0)
    boite('Mur droit', (0.2, P, H), (L / 2 + 0.1, 0, H / 2), mur, biseau=0)
for nom, taille, centre, mat in [
    ('Plinthe fond', (L, 0.012, 0.08), (0, P / 2 - 0.006, 0.04), mur_fond),
    ('Plinthe gauche', (0.012, P, 0.08), (-L / 2 + 0.006, 0, 0.04), mur),
    ('Plinthe droite', (0.012, P, 0.08), (L / 2 - 0.006, 0, 0.04), mur),
]:
    boite(nom, taille, centre, mat, biseau=0)

# Devanture, vue de l'intérieur : une porte au milieu, une vitrine de chaque côté.
yf = -P / 2 - 0.125
for nom, x1, x2, z1, z2 in [
    ('Pilier gauche', -5.3, -4.35, 0, H), ('Pilier droit', 4.35, 5.3, 0, H),
    ('Trumeau gauche', -1.45, -0.75, 0, H), ('Trumeau droit', 0.75, 1.45, 0, H),
    ('Allège gauche', -4.35, -1.45, 0, 0.55), ('Allège droite', 1.45, 4.35, 0, 0.55),
    ('Linteau gauche', -4.35, -1.45, 2.7, H), ('Linteau droit', 1.45, 4.35, 2.7, H),
    ('Linteau porte', -0.75, 0.75, 2.5, H),
]:
    role(boite(nom, (x2 - x1, 0.25, z2 - z1), ((x1 + x2) / 2, yf, (z1 + z2) / 2), devanture, biseau=0), 'exterieur')
for x in (-2.9, 2.9):
    role(boite('Montant de vitrine', (0.04, 0.05, 2.15), (x, yf, 1.625), devanture, biseau=0), 'exterieur')
bord_rue = -P / 2 if WEB else -P / 2 - 0.25
role(boite('Rue', (40, 14, 0.2), (0, bord_rue - 7, -0.1), matiere('Pavés', '#e4dccb', 0.9), biseau=0), 'exterieur')
role(boite('Façade d\'en face', (40, 0.3, 11), (0, -11.4, 5.5), matiere('Façade d\'en face', '#dcd4c4', 0.9), biseau=0), 'exterieur')

# ---------------------------------------------------------------- plafond : rails et projecteurs

for x in (-2.3, 2.3):
    boite('Rail', (0.04, 6.6, 0.03), (x, 0.2, H - 0.015), unie('Rail', NOIR, 0.7), biseau=0)


def spot(position_rail, cible, puissance, angle=40):
    x, y = position_rail
    tete = cylindre('Projecteur', 0.045, 0.15, (x, y, H - 0.14), unie('Rail', NOIR, 0.7))
    viser(tete, cible)
    cylindre('Tige de projecteur', 0.008, 0.07, (x, y, H - 0.055), unie('Rail', NOIR, 0.7))
    direction = (Vector(cible) - tete.location).normalized()
    projecteur('Lumière', tete.location + direction * 0.09, cible, puissance * S['spots'], angle, couleur=S.get('couleur_spots', '#fff3e2'))


# La pièce nue (sol, murs, plafond, devanture vue de l'intérieur) : le kit la livre telle quelle.
OBJETS_PIECE = [o for o in scene.objects if o.type == 'MESH' and o.get('role') != 'exterieur']

# ---------------------------------------------------------------- présentoir à vêtements, sur un mur

class Mur:
    """Un mur vu de face. u : position le long du mur, vers la droite ; d : distance au mur ; z : hauteur."""

    def __init__(self, nom):
        self.nom = nom
        self.tourne = {'gauche': math.pi / 2, 'fond': 0.0, 'droite': -math.pi / 2}[nom]  # pour faire face à la boutique
        self.profil = -math.pi / 2 if nom == 'fond' else 0.0                              # de profil, sur le portant
        self.encre = encre_fond if nom == 'fond' else encre
        self.axe_long = 'X' if nom == 'fond' else 'Y'
        self.axe_prof = 'Y' if nom == 'fond' else 'X'

    def point(self, u, d, z):
        if self.nom == 'gauche':
            return Vector((-L / 2 + d, u, z))
        if self.nom == 'droite':
            return Vector((L / 2 - d, -u, z))
        return Vector((u, P / 2 - d, z))

    def taille(self, long, prof, haut):
        return (long, prof, haut) if self.nom == 'fond' else (prof, long, haut)

    def rail(self, u, rang=0):
        """Endroit du rail de plafond d'où éclairer ce point du mur."""
        if self.nom == 'gauche':
            return (-2.3, u)
        if self.nom == 'droite':
            return (2.3, -u)
        return (2.3 if u > 0 else -2.3, 1.7 + 0.6 * rang)


GAUCHE, FOND, DROITE = Mur('gauche'), Mur('fond'), Mur('droite')


def cintre(position, tourne):
    """Un crochet et sa tige, au-dessus du vêtement."""
    x, y, z = position
    bpy.ops.mesh.primitive_torus_add(major_radius=0.02, minor_radius=0.0028, location=(x, y, z + 0.02), major_segments=12 if WEB else 24, minor_segments=5 if WEB else 8)
    crochet = bpy.context.object
    crochet.name = 'Crochet de cintre'
    crochet.rotation_euler = (math.pi / 2, 0, tourne)
    crochet.data.materials.append(acier)
    for face in crochet.data.polygons:
        face.use_smooth = True
    cylindre('Tige de cintre', 0.0028, 0.05, (x, y, z - 0.025), acier, sommets=10)


def pile(x, y, z, matieres, tourne=0.0, taille=(0.3, 0.25, 0.036)):
    for etage, mat in enumerate(matieres):
        plie = boite('Vêtement plié', taille, (x, y, z + taille[2] / 2 + etage * (taille[2] + 0.002)), mat, biseau=0.012)
        plie.rotation_euler = (0, 0, tourne + 0.03 * math.sin(etage * 3.7 + x * 5 + y * 3))


def presentoir_vetement(M, article, u_vedette, u1, u2, banc=3.0):
    """Un article sur un mur : la pièce vedette à plat, la même sur un portant (de u1 à u2), des piles sur un banc.
    L'article vient d'une photo (vraie marque) ou d'une forme du site, déclinée en plusieurs couleurs."""
    if 'photo' in article:
        chemin, hauteur = fichier_marque(article['photo']), article['hauteur']
        PHOTOS_FICHE.append((article['id'], chemin))
        finesses = (None, 0.16)
    else:
        chemin, hauteur = image_vetement(article['forme'])
        finesses = (0.3 if WEB else 0.6, 0.1)
    coloris = article.get('coloris')
    pas = article.get('pas', 0.2)
    nombre = article.get('nombre', int((u2 - u1 - 0.5) / pas) + 1)
    grand = hauteur > 0.9
    z_barre = 2.08 if grand else 1.82
    z_haut = z_barre + 0.04

    matieres = None
    if coloris:
        # Vêtement d'exemple : le dos reprend le dessin du devant.
        dessin = matiere_image('photo ' + article['nom'] + ' devant', lire_image(chemin)[0], 0.9)
        matieres = [dessin, dessin]
    vedette = volume_photo(article['nom'], chemin, hauteur=hauteur, epaisseur=0.024, bord=8, plis=0.006, origine='haut', finesse=finesses[0], matieres=matieres)
    sur_portant = vedette
    if WEB:
        # Sur le portant, les pièces sont vues de profil : une version très simplifiée suffit au site.
        sur_portant = volume_photo(article['nom'] + ' (portant)', chemin, hauteur=hauteur, epaisseur=0.024, bord=8, plis=0.006,
                                   origine='haut', finesse=finesses[1], matieres=list(vedette.data.materials))
        sur_portant.hide_render = True
        sur_portant['role'] = 'modele'

    # Le portant
    cylindre('Portant', 0.014, u2 - u1, M.point((u1 + u2) / 2, 0.36, z_barre), acier, axe=M.axe_long)
    for u in (u1 + 0.03, u2 - 0.03):
        cylindre('Bras de portant', 0.011, 0.36, M.point(u, 0.18, z_barre), acier, axe=M.axe_prof)
        cylindre('Platine', 0.035, 0.008, M.point(u, 0.004, z_barre), acier, axe=M.axe_prof)
    for n in range(nombre):
        u = u1 + 0.32 + n * pas
        piece = copie(sur_portant, article['nom'] + ' sur portant', M.point(u, 0.36, z_barre - 0.075), tourne=M.profil + 0.07 * math.sin(n * 2.1))
        if coloris:
            teinter(piece, coloris[n % len(coloris)])
        cintre(M.point(u, 0.36, z_barre), M.profil)

    # La pièce vedette, à plat sur le mur, face à la boutique
    largeur = vedette.dimensions.x
    vedette.location = M.point(u_vedette, 0.07, z_haut)
    vedette.rotation_euler = (0, 0, M.tourne)
    if coloris:
        teinter(vedette, article['couleur'])
    cylindre('Patère', 0.007, 0.09, M.point(u_vedette, 0.045, z_haut + 0.04), acier, axe=M.axe_prof)
    z_etiquette = z_haut - hauteur - 0.15
    texte('Nom', article['nom'], 0.09, M.point(u_vedette - 0.5, 0.004, z_etiquette), M.encre, tourne=M.tourne, alignement='LEFT')
    texte('Prix', article['prix'], 0.06, M.point(u_vedette - 0.5, 0.004, z_etiquette - 0.11), M.encre, tourne=M.tourne, alignement='LEFT')
    REPERES[article['id']] = {
        'cible': (M.point(u_vedette, 0.1, z_haut - hauteur / 2), M.taille(largeur + 0.1, 0.2, hauteur + 0.1)),
        'ancre': M.point(u_vedette + largeur / 2 - 0.03, 0.12, z_haut - 0.08),
        'regard': M.point(u_vedette, 0.07, z_haut - hauteur * 0.45),
        'poste': M.point(u_vedette, 2.1, 0),
    }

    # Sous le portant : un banc bas et des piles pliées
    if banc:
        milieu = u1 + 1.2 if banc == 3.0 else (u1 + u2) / 2
        boite('Banc bas', M.taille(banc, 0.5, 0.06), M.point(milieu, 0.27, 0.39), bois, biseau=0.008)
        for u in (milieu - banc / 2 + 0.25, milieu + banc / 2 - 0.25):
            boite('Pied de banc', M.taille(0.04, 0.44, 0.36), M.point(u, 0.27, 0.18), meuble)
        t = [unie('Tissu', c) for c in coloris] if coloris else T
        for du, matieres in ((0.45, [t[0]] * 4), (0.9, [t[0], t[2], t[0]]), (2.0, [t[1], t[1], t[0], t[0], t[1]])):
            if du + 0.3 < banc:
                x, y, _ = M.point(milieu - banc / 2 + 0.3 + du, 0.27, 0)
                pile(x, y, 0.42, matieres, M.tourne)
        a, b = M.point(milieu - banc / 2 - 0.05, 0, 0), M.point(milieu + banc / 2 + 0.05, 0.9, 0)
    else:
        a, b = M.point(u1 - 0.05, 0, 0), M.point(u2 + 0.05, 0.9, 0)
    obstacle(a.x, a.y, b.x, b.y, 1.9)

    # Les projecteurs : un sur la pièce vedette, les autres sur le portant
    spot(M.rail(u_vedette - 0.05, 0), M.point(u_vedette, 0.07, z_haut - 0.4), 260)
    spot(M.rail(u1 + 0.5, 1), M.point(u1 + 0.8, 0.36, z_barre - 0.42), 260)
    if u2 - u1 > 2:
        spot(M.rail(u1 + 1.9, 2), M.point(u1 + 1.8, 0.36, z_barre - 0.52), 220)


# ---------------------------------------------------------------- mur gauche : toujours un présentoir à vêtements

Y_FOND = P / 2
X_MUR_D = L / 2
presentoir_vetement(GAUCHE, F['articles']['gauche'], u_vedette=-1.15, u1=0.1, u2=2.5)

# ---------------------------------------------------------------- mur du fond : le nom de la marque, un banc, un article

X_LOGO = -1.1
if F.get('logo'):
    image_logo, _ = lire_image(fichier_marque(F['logo']))
    role(plan_debout('Logo', 2.5, 2.5, (X_LOGO, Y_FOND - 0.004, 1.95), matiere_image('logo noir', image_logo, 0.55)), 'logo')
    texte('Signature', F['signature'], 0.12, (X_LOGO, Y_FOND - 0.004, 0.8), encre_fond, espacement=1.5)
else:
    texte('Enseigne', F.get('enseigne', F['nom']), F.get('taille_enseigne', 0.52), (X_LOGO - 0.2, Y_FOND - 0.004, 1.86), encre_fond, fonte=police_marque)
    texte('Signature', F['signature'], 0.08, (X_LOGO - 0.2, Y_FOND - 0.004, 1.5), encre_fond, espacement=1.6)

boite('Banc', (2.4, 0.46, 0.06), (X_LOGO, Y_FOND - 0.4, 0.42), bois, biseau=0.008)
for x in (X_LOGO - 1.1, X_LOGO + 1.1):
    boite('Pied de banc', (0.04, 0.4, 0.39), (x, Y_FOND - 0.4, 0.195), meuble)
obstacle(X_LOGO - 1.25, Y_FOND - 0.65, X_LOGO + 1.25, Y_FOND, 0.5)

X_SOCLE, Y_SOCLE = 2.05, Y_FOND - 0.75
petit_article = None
article = F['articles']['fond']
if article.get('presentation') == 'socle':
    # Un petit article, sous une cloche de verre.
    boite('Socle', (0.46, 0.46, 1.02), (X_SOCLE, Y_SOCLE, 0.51), meuble, biseau=0.004)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(X_SOCLE, Y_SOCLE, 1.02 + 0.19))
    cloche = bpy.context.object
    cloche.name = 'Cloche en verre'
    cloche.scale = (0.42, 0.42, 0.38)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cloche.modifiers.new('Paroi', 'SOLIDIFY').thickness = 0.004
    cloche.data.materials.append(verre)
    role(cloche, 'verre')
    PHOTOS_FICHE.append((article['id'], fichier_marque(article['photo'])))
    petit_article = volume_photo(article['nom'], fichier_marque(article['photo']), hauteur=0.19, epaisseur=0.011, bord=3, cases=70, origine='bas', rugosite=0.75, finesse=0.25 if WEB else None)
    petit_article.location = (X_SOCLE, Y_SOCLE, 1.02 + 0.03)
    petit_article.rotation_euler = (math.radians(-8), 0, math.radians(-14))
    boite('Présentoir du petit article', (0.16, 0.1, 0.03), (X_SOCLE, Y_SOCLE + 0.01, 1.02 + 0.015), bois, biseau=0.004)
    texte('Nom', article['nom'], 0.09, (X_SOCLE - 0.3, Y_FOND - 0.004, 1.86), encre_fond, alignement='LEFT')
    texte('Prix', article['prix'], 0.06, (X_SOCLE - 0.3, Y_FOND - 0.004, 1.74), encre_fond, alignement='LEFT')
    spot((2.3, 2.2), (X_SOCLE, Y_SOCLE, 1.15), 160, angle=26)
    REPERES[article['id']] = {
        'cible': (Vector((X_SOCLE, Y_SOCLE, 1.23)), (0.46, 0.46, 0.45)),
        'ancre': Vector((X_SOCLE, Y_SOCLE, 1.46)),
        'regard': Vector((X_SOCLE, Y_SOCLE, 1.14)),
        'poste': Vector((X_SOCLE, Y_SOCLE - 1.05, 0)),
    }
    obstacle(X_SOCLE - 0.25, Y_SOCLE - 0.25, 3.15, Y_FOND, 1.4)
else:
    presentoir_vetement(FOND, article, u_vedette=1.0, u1=1.55, u2=2.95, banc=0)

if F.get('valise'):
    # Une valise à côté du socle : la marque parle de voyage.
    XV, YV = 2.85, Y_FOND - 0.42
    boite('Valise', (0.46, 0.25, 0.66), (XV, YV, 0.08 + 0.33), alu, biseau=0.035)
    for k in range(7):
        boite('Nervure de valise', (0.022, 0.262, 0.6), (XV - 0.165 + k * 0.055, YV, 0.08 + 0.33), alu, biseau=0.008)
    boite('Poignée de valise', (0.14, 0.02, 0.018), (XV, YV, 0.08 + 0.66 + 0.03), unie('Rail', NOIR, 0.7), biseau=0.006)
    for x in (XV - 0.05, XV + 0.05):
        boite('Montant de poignée', (0.012, 0.014, 0.04), (x, YV, 0.08 + 0.66 + 0.012), unie('Rail', NOIR, 0.7), biseau=0)
    for x in (XV - 0.17, XV + 0.17):
        for y in (YV - 0.08, YV + 0.08):
            cylindre('Roulette', 0.03, 0.022, (x, y, 0.035), unie('Rail', NOIR, 0.7), axe='X', sommets=16)

# ---------------------------------------------------------------- mur droit : un article

article = F['articles']['droite']
if article.get('presentation') == 'buffet':
    # Des accessoires sur présentoir, posés sur un buffet, sous une grande photo d'ambiance.
    image_ambiance, _ = lire_image(fichier_marque(F['photo_ambiance']))
    YM, ZM, LM = 0.3, 2.02, 2.8
    HM = LM * image_ambiance.size[1] / image_ambiance.size[0]
    plan_debout('Photo d\'ambiance', LM, HM, (X_MUR_D - 0.03, YM, ZM), matiere_image('tirage ambiance', image_ambiance, 0.6, avec_alpha=False), tourne=-math.pi / 2)
    for nom, taille, centre in [
        ('Cadre haut', (0.035, LM + 0.05, 0.025), (X_MUR_D - 0.02, YM, ZM + HM / 2 + 0.0125)),
        ('Cadre bas', (0.035, LM + 0.05, 0.025), (X_MUR_D - 0.02, YM, ZM - HM / 2 - 0.0125)),
        ('Cadre gauche', (0.035, 0.025, HM), (X_MUR_D - 0.02, YM - LM / 2 - 0.0125, ZM)),
        ('Cadre droit', (0.035, 0.025, HM), (X_MUR_D - 0.02, YM + LM / 2 + 0.0125, ZM)),
    ]:
        boite(nom, taille, centre, meuble, biseau=0)

    boite('Buffet', (0.46, 2.7, 0.06), (X_MUR_D - 0.25, YM, 0.82), bois, biseau=0.008)
    boite('Corps de buffet', (0.42, 2.6, 0.62), (X_MUR_D - 0.23, YM, 0.48), meuble, biseau=0.004)
    for y in (YM - 1.2, YM + 1.2):
        boite('Pied de buffet', (0.36, 0.03, 0.17), (X_MUR_D - 0.23, y, 0.085), acier, biseau=0)

    chemin = fichier_marque(article['photo'])
    if article.get('a_detourer'):
        chemin = detourer(chemin, os.path.join(TEXTURES, 'buffet-detoure.png'))
    PHOTOS_FICHE.append((article['id'], chemin))
    accessoire = volume_photo(article['nom'], chemin, hauteur=0.36, epaisseur=0.085, bord=13, cases=90, origine='bas', rugosite=1.0, finesse=0.3 if WEB else None)
    accessoire.location = (X_MUR_D - 0.27, YM, 0.855 + 0.2)
    accessoire.rotation_euler = (0, 0, -math.pi / 2)
    for y in (YM - 0.8, YM + 0.8):
        copie(accessoire, article['nom'], (X_MUR_D - 0.27, y, 0.855 + 0.2), tourne=-math.pi / 2 + (0.25 if y < YM else -0.25))
    for y in (YM - 0.8, YM, YM + 0.8):
        cylindre('Pied de présentoir', 0.006, 0.27, (X_MUR_D - 0.27, y, 0.855 + 0.135), acier, sommets=12)
        cylindre('Base de présentoir', 0.07, 0.008, (X_MUR_D - 0.27, y, 0.854), acier)
    texte('Nom', article['nom'], 0.09, (X_MUR_D - 0.004, YM - LM / 2, 1.1), encre, tourne=-math.pi / 2, alignement='RIGHT')
    texte('Prix', article['prix'], 0.06, (X_MUR_D - 0.004, YM - LM / 2, 0.99), encre, tourne=-math.pi / 2, alignement='RIGHT')
    spot((2.3, -0.6), (X_MUR_D, YM - 0.7, 1.5), 300, angle=50)
    spot((2.3, 1.0), (X_MUR_D, YM + 0.7, 1.5), 300, angle=50)
    REPERES[article['id']] = {
        'cible': (Vector((X_MUR_D - 0.27, YM, 1.22)), (0.36, 2.1, 0.6)),
        'ancre': Vector((X_MUR_D - 0.3, YM, 1.5)),
        'regard': Vector((X_MUR_D - 0.27, YM, 1.2)),
        'poste': Vector((X_MUR_D - 2.1, YM, 0)),
    }
    obstacle(X_MUR_D - 0.5, YM - 1.35, X_MUR_D, YM + 1.35, 0.9)
else:
    presentoir_vetement(DROITE, article, u_vedette=-1.4, u1=-0.15, u2=2.25, banc=2.7)

# ---------------------------------------------------------------- cabine d'essayage, au fond à droite

X_CAB, Y_CAB = 3.15, 2.25
boite('Cloison de cabine', (0.06, Y_FOND - Y_CAB, 2.4), (X_CAB, (Y_FOND + Y_CAB) / 2, 1.2), meuble, biseau=0.003)
cylindre('Tringle', 0.012, X_MUR_D - X_CAB, ((X_CAB + X_MUR_D) / 2, Y_CAB, 2.32), acier, axe='X')
# Le rideau : une nappe à plis réguliers.
plis_x = 120
larg_rideau = X_MUR_D - X_CAB - 0.1
sommets, faces = [], []
for i in range(plis_x + 1):
    u = i / plis_x
    x = X_CAB + 0.05 + u * larg_rideau
    y = Y_CAB + 0.04 * math.sin(u * math.pi * 2 * 11)
    sommets += [(x, y, 0.05), (x, y, 2.3)]
for i in range(plis_x):
    faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
mesh = bpy.data.meshes.new('Rideau')
mesh.from_pydata(sommets, [], faces)
for face in mesh.polygons:
    face.use_smooth = True
mesh.materials.append(tissu_rideau)
rideau = poser(bpy.data.objects.new('Rideau', mesh))
rideau.modifiers.new('Épaisseur', 'SOLIDIFY').thickness = 0.006
role(plan_debout('Miroir', 0.62, 1.85, (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2), miroir, tourne=-math.pi / 2), 'miroir')
for nom, taille, centre in [
    ('Cadre miroir haut', (0.02, 0.66, 0.02), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2 + 0.935)),
    ('Cadre miroir bas', (0.02, 0.66, 0.02), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2 - 0.935)),
    ('Cadre miroir a', (0.02, 0.02, 1.85), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2 - 0.32, 1.2)),
    ('Cadre miroir b', (0.02, 0.02, 1.85), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2 + 0.32, 1.2)),
]:
    boite(nom, taille, centre, bois, biseau=0)
obstacle(X_CAB - 0.03, Y_CAB - 0.05, X_MUR_D, Y_FOND, 2.4, camera=True)

# ---------------------------------------------------------------- centre : table et tapis

boite('Tapis', (3.0, 2.0, 0.012), (-0.4, 0.5, 0.006), tissu_tapis, biseau=0.004)
XT, YT = -0.4, 0.5
boite('Plateau de table', (1.8, 0.85, 0.05), (XT, YT, 0.745), bois, biseau=0.008)
for x in (XT - 0.84, XT + 0.84):
    boite('Piètement', (0.03, 0.75, 0.72), (x, YT, 0.36), acier, biseau=0)
boite('Traverse', (1.68, 0.03, 0.03), (XT, YT, 0.2), acier, biseau=0)
pile(XT - 0.55, YT - 0.05, 0.77, [T[0]] * 5, 0.05)
pile(XT - 0.15, YT + 0.1, 0.77, [T[1], T[0], T[1]], -0.08)
if petit_article:
    copie(petit_article, petit_article.name + ' sur table', (XT + 0.5, YT - 0.05, 0.775), tourne=0.5).rotation_euler = (math.radians(-90), 0, 0.5)
    boite('Plateau de présentation', (0.36, 0.26, 0.012), (XT + 0.5, YT - 0.05, 0.776), meuble, biseau=0.004)
else:
    pile(XT + 0.5, YT - 0.02, 0.77, [T[2], T[2], T[0], T[2]], 0.12)
obstacle(XT - 0.9, YT - 0.43, XT + 0.9, YT + 0.43, 0.8)

# ---------------------------------------------------------------- comptoir, à droite de l'entrée

XC, YC = 3.6, -2.85
boite('Comptoir', (1.9, 0.62, 0.98), (XC, YC, 0.49), meuble, biseau=0.005)
boite('Plateau de comptoir', (2.0, 0.7, 0.045), (XC, YC, 1.0025), bois, biseau=0.008)
if F.get('logo_clair'):
    image_logo_clair, _ = lire_image(fichier_marque(F['logo_clair']))
    role(plan_debout('Logo du comptoir', 0.5, 0.5, (XC, YC + 0.313, 0.52), matiere_image('logo blanc', image_logo_clair, 0.5), tourne=math.pi), 'logo')
else:
    clair = lin(F.get('mobilier', S['mobilier']))[1] > 0.2  # mobilier clair : on écrit en foncé
    texte('Nom sur le comptoir', F.get('enseigne', F['nom']), 0.15, (XC, YC + 0.313, 0.47), unie('texte', '#2a211c' if clair else '#f3ede2', 0.6), tourne=math.pi, fonte=police_marque)
boite('Terminal', (0.09, 0.16, 0.05), (XC + 0.55, YC + 0.12, 1.05), unie('Rail', NOIR, 0.7), biseau=0.008)
obstacle(XC - 1.1, YC - 0.35, X_MUR_D, YC + 0.35, 1.0)

# ---------------------------------------------------------------- plante, à gauche de l'entrée

XP, YP = -4.3, -3.2
cylindre('Pot', 0.2, 0.46, (XP, YP, 0.23), pot, sommets=40)
cylindre('Terre', 0.185, 0.01, (XP, YP, 0.455), matiere('Terre', '#3a3029', 1.0), sommets=40)
for n in range(13):
    angle = n * 2.4
    rayon = 0.03 + 0.09 * ((n * 37) % 10) / 10
    longueur = 0.55 + 0.5 * ((n * 53) % 10) / 10
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.045, radius2=0.004, depth=longueur,
                                    location=(XP + rayon * math.cos(angle), YP + rayon * math.sin(angle), 0.45 + longueur / 2))
    lame = bpy.context.object
    lame.name = 'Feuille'
    lame.scale = (1.0, 0.16, 1.0)
    lame.rotation_euler = (0.16 * math.sin(n * 1.7), 0.16 * math.cos(n * 2.3), angle)
    for face in lame.data.polygons:
        face.use_smooth = True
    lame.data.materials.append(feuille)
obstacle(XP - 0.25, YP - 0.25, XP + 0.25, YP + 0.25, 1.5)

# ---------------------------------------------------------------- lumière

monde = bpy.data.worlds.new('Ciel')
scene.world = monde
monde.use_nodes = True
fond = next(n for n in monde.node_tree.nodes if n.type == 'BACKGROUND')
fond.inputs['Color'].default_value = lin('#dbe9f4')
fond.inputs['Strength'].default_value = 1.0

soleil_data = bpy.data.lights.new('Soleil', 'SUN')
soleil_data.energy = 4.0
soleil_data.angle = math.radians(2.5)
soleil_data.color = lin('#fff0dc')[:3]
soleil = poser(bpy.data.objects.new('Soleil', soleil_data))
soleil.location = (-6, -14, 12)
viser(soleil, (1.2, -2.2, 0))

# Lumière d'ambiance douce, au plafond.
for nom, x in (('Plafonnier gauche', -2.3), ('Plafonnier droit', 2.3)):
    lampe = bpy.data.lights.new(nom, 'AREA')
    lampe.shape = 'RECTANGLE'
    lampe.size, lampe.size_y = 1.2, 5.5
    lampe.energy = S['plafonnier']
    lampe.color = lin(S['lumiere'])[:3]
    objet = poser(bpy.data.objects.new(nom, lampe))
    objet.location = (x, 0.3, H - 0.02)

# Le nom de la marque au fond, et la table.
spot((-2.3, 3.0), (X_LOGO - 0.5, Y_FOND, 1.9), 420, angle=52)
spot((2.3, 3.0), (X_LOGO + 0.6, Y_FOND, 1.9), 420, angle=52)
spot((-2.3, -2.2), (XT, YT, 0.75), 200, angle=44)

# ---------------------------------------------------------------- caméras et rendu

def camera(nom, position, cible, focale):
    donnees = bpy.data.cameras.new(nom)
    donnees.lens = focale
    donnees.clip_start = 0.05
    objet = poser(bpy.data.objects.new(nom, donnees))
    objet.location = position
    viser(objet, cible)
    return objet


vues = [
    ('1-entree', camera('Vue depuis l\'entrée', (0.9, -3.6, 1.6), (-0.7, 3.0, 1.32), 17), (1920, 1200)),
    ('2-gauche', camera('Vue du mur gauche', (-2.2, -2.4, 1.5), (-4.9, 0.5, 1.3), 24), (1600, 1000)),
    ('3-droite', camera('Vue du mur droit', (1.6, -1.6, 1.5), (4.9, 0.9, 1.25), 24), (1600, 1000)),
]

scene.render.engine = 'CYCLES'
cycles = bpy.context.preferences.addons['cycles'].preferences
try:
    cycles.compute_device_type = 'METAL'
    cycles.get_devices()
    for appareil in cycles.devices:
        appareil.use = True
    scene.cycles.device = 'GPU'
except Exception as erreur:
    print('Rendu sur le processeur :', erreur)
scene.cycles.samples = 40 if APERCU else 256
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6 if APERCU else 10
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except TypeError:
    pass
scene.view_settings.exposure = S['exposition']
scene.render.image_settings.file_format = 'PNG'


def rendre_les_images():
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, f'boutique_{BOUTIQUE}.blend'))
    demandees = [mot for mot in MOTS if mot.isdigit()]
    for nom, cam, (largeur, hauteur) in vues:
        if demandees and nom[0] not in demandees:
            continue
        scene.camera = cam
        echelle = 0.5 if APERCU else 1.0
        scene.render.resolution_x = int(largeur * echelle)
        scene.render.resolution_y = int(hauteur * echelle)
        scene.render.filepath = os.path.join(RENDUS, BOUTIQUE, ('apercu-' if APERCU else '') + nom + '.png')
        bpy.ops.render.render(write_still=True)
        print('IMAGE', scene.render.filepath)


# ---------------------------------------------------------------- sortie pour le web
#
# Le site ne peut pas calculer cette lumière en direct. On la calcule donc ici une fois, et on
# l'enregistre dans une grande image (« lumiere ») que le site plaque sur le décor :
# - le décor (murs, sol, meubles) y est enregistré avec sa couleur et sa lumière ;
# - les articles gardent leur photo ; l'image ne leur apporte que les ombres et les éclairages.
# Le logo, les textes, le verre et le miroir sont livrés à part, sans lumière calculée.

def selectionner(objets):
    bpy.ops.object.select_all(action='DESELECT')
    for objet in objets:
        objet.select_set(True)
    bpy.context.view_layer.objects.active = objets[0]


def souder(objets, nom):
    """Fige les formes (arêtes adoucies, épaisseurs, textes) et réunit les objets en un seul."""
    selectionner(objets)
    bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)
    bpy.ops.object.convert(target='MESH')
    if len(objets) > 1:
        bpy.ops.object.join()
    objet = bpy.context.view_layer.objects.active
    objet.name = nom
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return objet


def triangles(objet):
    return sum(len(face.vertices) - 2 for face in objet.data.polygons)


def photo_pour_fiche(chemin, nom):
    """Photo d'un article recadrée au plus près, pour les fiches et le panier du site."""
    _, px = lire_image(chemin)
    ys, xs = np.where(px[..., 3] > 0.05)
    marge = int(0.03 * max(px.shape[:2]))
    y0, y1 = max(ys.min() - marge, 0), min(ys.max() + marge + 1, px.shape[0])
    x0, x1 = max(xs.min() - marge, 0), min(xs.max() + marge + 1, px.shape[1])
    cadre = px[y0:y1, x0:x1]
    image = bpy.data.images.new(nom, cadre.shape[1], cadre.shape[0], alpha=True)
    image.pixels.foreach_set(np.ascontiguousarray(cadre).ravel())
    image.filepath_raw = os.path.join(SORTIE_WEB, nom + '.webp')
    image.file_format = 'WEBP'
    image.save()


def sortir_pour_le_web():
    os.makedirs(SORTIE_WEB, exist_ok=True)
    visibles = [o for o in scene.objects if o.type in {'MESH', 'FONT'} and o.get('role') not in ('exterieur', 'modele')]
    avec_role = lambda nom: [o for o in visibles if o.type == 'MESH' and o.get('role') == nom]
    groupes = {
        'textes': [o for o in visibles if o.type == 'FONT'],
        'logos': avec_role('logo'), 'verre': avec_role('verre'), 'miroir': avec_role('miroir'), 'decor': avec_role(None),
    }
    # Selon la boutique, il n'y a pas toujours de logo en image ni de cloche de verre.
    textes, logos, vitrine, glace, cuit = (souder(objets, nom) if objets else None for nom, objets in groupes.items())

    # --- Dépliage : chaque face reçoit sa place dans l'image de lumière ---
    mesh = cuit.data
    mesh.uv_layers.new(name='lumiere')
    mesh.uv_layers.active = mesh.uv_layers['lumiere']
    mesh.uv_layers['UVMap'].active_render = True
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    selectionner([cuit])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')

    # --- Les articles sont séparés du décor : ils gardent leur photo ---
    photos = {i for i, mat in enumerate(mesh.materials) if mat.name.startswith(('photo ', 'tirage'))}
    for face in mesh.polygons:
        face.select = face.material_index in photos
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    articles = next(o for o in bpy.context.selected_objects if o is not cuit)
    articles.name = 'articles'
    for objet in (cuit, articles):
        selectionner([objet])
        bpy.ops.object.material_slot_remove_unused()

    # --- Calcul de la lumière ---
    # Trois calculs : la couleur du décor (nette), puis la lumière du décor et celle des articles.
    # La lumière sort avec du grain : elle est lissée avant d'être multipliée par la couleur.
    taille = 2048 if APERCU else 4096
    couleur = bpy.data.images.new('couleur', taille, taille, alpha=True, float_buffer=True)
    lumiere = bpy.data.images.new('lumiere', taille, taille, alpha=True, float_buffer=True)

    def viser_image(objets, image):
        for objet in objets:
            for mat in objet.data.materials:
                noeuds = mat.node_tree.nodes
                cible = noeuds.get('cuisson') or noeuds.new('ShaderNodeTexImage')
                cible.name = 'cuisson'
                cible.image = image
                for noeud in noeuds:
                    noeud.select = False
                cible.select = True
                noeuds.active = cible
                # Le métal n'a pas de couleur propre : pour l'enregistrer, on le traite comme une peinture.
                noeud_principal(mat).inputs['Metallic'].default_value = 0.0

    for objet in filter(None, (textes, logos)):
        objet.hide_render = True

    selectionner([cuit])
    viser_image([cuit], couleur)
    scene.cycles.samples = 4
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=6, use_clear=True, target='IMAGE_TEXTURES')
    print('LUMIERE couleur du décor calculée')

    viser_image([cuit, articles], lumiere)
    scene.cycles.samples = 48 if APERCU else 160
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True, target='IMAGE_TEXTURES')
    print('LUMIERE lumière du décor calculée')

    # Les articles : sans tenir compte de leur découpe, pour ne pas avoir de liseré sombre au bord.
    decoupes = []
    for mat in articles.data.materials:
        arbre = mat.node_tree
        for lien in list(arbre.links):
            if lien.to_socket == noeud_principal(mat).inputs['Alpha']:
                decoupes.append((arbre, lien.from_socket, lien.to_socket))
                arbre.links.remove(lien)
    selectionner([articles])
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=False, target='IMAGE_TEXTURES')
    print('LUMIERE lumière des articles calculée')
    for arbre, source, destination in decoupes:
        arbre.links.new(source, destination)

    def pixels_de(image):
        px = np.empty(taille * taille * 4, dtype=np.float32)
        image.pixels.foreach_get(px)
        return px.reshape(taille, taille, 4)

    def flou(a, sigma):
        rayon = int(math.ceil(sigma * 2.5))
        noyau = np.exp(-0.5 * (np.arange(-rayon, rayon + 1) / sigma) ** 2).astype(np.float32)
        noyau /= noyau.sum()
        for axe in (0, 1):
            marge = [(0, 0)] * a.ndim
            marge[axe] = (rayon, rayon)
            large = np.pad(a, marge, mode='edge')
            a = np.zeros_like(a)
            for i, poids in enumerate(noyau):
                a += poids * (large[i:i + taille] if axe == 0 else large[:, i:i + taille])
        return a

    teintes = pixels_de(couleur)
    eclairage = pixels_de(lumiere)
    couvert = (eclairage[..., 3] > 0.5).astype(np.float32)
    clair = eclairage[..., :3].copy()
    del eclairage
    for canal in range(3):
        # Les points aberrants (très clairs, isolés) sont ramenés au niveau de leurs voisins.
        bordee = np.pad(clair[..., canal], 1, mode='edge')
        voisins = np.stack([bordee[j:j + taille, i:i + taille] for j in range(3) for i in range(3)])
        mediane = np.partition(voisins, 4, axis=0)[4]
        clair[..., canal] = np.minimum(clair[..., canal], mediane * 1.2 + 0.01)
        del voisins, bordee
    # Lissage : chaque point prend la moyenne de ses voisins, sans déborder sur les zones vides de l'image.
    sigma = 2.4 * taille / 4096
    poids = flou(couvert, sigma)
    clair = flou(clair * couvert[..., None], sigma) / np.maximum(poids, 1e-4)[..., None]
    clair[poids < 0.02] = 0
    resultat = np.ones((taille, taille, 4), dtype=np.float32)
    resultat[..., :3] = np.where(teintes[..., 3:4] > 0.5, teintes[..., :3] * clair, clair)
    del teintes, clair
    lumiere.pixels.foreach_set(resultat.ravel())
    del resultat
    bpy.data.images.remove(couleur)

    # L'image est enregistrée avec le même rendu des couleurs que les images de contrôle.
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = 84
    lumiere.save_render(os.path.join(SORTIE_WEB, 'lumiere-grande.webp'), scene=scene)
    lumiere.scale(taille // 2, taille // 2)
    lumiere.save_render(os.path.join(SORTIE_WEB, 'lumiere-petite.webp'), scene=scene)
    scene.render.image_settings.file_format = 'PNG'
    lumiere.scale(1024, 1024)
    lumiere.save_render(os.path.join(TEXTURES, 'web', 'lumiere-controle.png'), scene=scene)

    # --- Préparation du modèle ---
    for objet in (cuit, articles):
        for mat in objet.data.materials:
            mat.node_tree.nodes.remove(mat.node_tree.nodes['cuisson'])
    cuit.data.materials.clear()
    cuit.data.materials.append(matiere('decor', '#ffffff', 1.0))
    cuit.data.polygons.foreach_set('material_index', [0] * len(cuit.data.polygons))
    cuit.data.uv_layers.remove(cuit.data.uv_layers['UVMap'])
    # Vêtements teints : le site relit la couleur dans le nom de la matière, le modèle ne porte que le dessin.
    for mat in articles.data.materials:
        arbre = mat.node_tree
        for melange in [n for n in arbre.nodes if n.type == 'MIX']:
            dessin = next(l.from_socket for l in arbre.links if l.to_node == melange and l.to_socket.identifier == 'A_Color')
            arbre.nodes.remove(melange)
            arbre.links.new(dessin, noeud_principal(mat).inputs['Base Color'])
    for objet in filter(None, (textes, logos)):
        objet.hide_render = False

    livres = [o for o in (cuit, articles, textes, logos, vitrine, glace) if o]
    for objet in livres:
        print('TRIANGLES', objet.name, triangles(objet))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, f'boutique_{BOUTIQUE}_web.blend'))
    selectionner(livres)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(SORTIE_WEB, 'boutique.glb'), export_format='GLB', use_selection=True,
        export_apply=True, export_yup=True, export_normals=False, export_cameras=False, export_lights=False,
        export_image_format='WEBP', export_image_quality=86,
    )

    # --- Photos pour les fiches du site, logo pour l'enseigne ---
    for identifiant, chemin in PHOTOS_FICHE:
        photo_pour_fiche(chemin, identifiant)
    for cle, nom in (('logo_clair', 'logo-clair'), ('logo', 'logo')):
        if F.get(cle):
            photo_pour_fiche(fichier_marque(F[cle]), nom)

    # --- Le plan de la boutique pour le site : où sont les articles, ce qui gêne la marche ---
    # Le site compte autrement : sa hauteur est notre Z, et sa profondeur est notre Y à l'envers.
    arrondi = lambda valeurs: [round(float(v), 3) for v in valeurs]
    vers_site = lambda p: arrondi((p[0], p[2], -p[1]))
    plan = {'articles': {}, 'meubles': []}
    for identifiant, r in REPERES.items():
        centre, (tx, ty, tz) = r['cible']
        plan['articles'][identifiant] = {
            'cible': arrondi((tx, tz, ty)) + vers_site(centre),   # largeur, hauteur, profondeur, puis le centre
            'ancre': vers_site(r['ancre']), 'regard': vers_site(r['regard']), 'poste': vers_site(r['poste']),
        }
    for x1, y1, x2, y2, haut, arrete_camera in OBSTACLES:
        plan['meubles'].append(arrondi((x2 - x1, haut, y2 - y1)) + vers_site(((x1 + x2) / 2, (y1 + y2) / 2, haut / 2)) + [arrete_camera])
    chemin_plans = os.path.join(ICI, '..', 'src', 'plans.json')
    plans = {}
    if os.path.exists(chemin_plans):
        with open(chemin_plans, encoding='utf-8') as fichier:
            plans = json.load(fichier)
    plans[BOUTIQUE] = plan
    with open(chemin_plans, 'w', encoding='utf-8') as fichier:
        json.dump(plans, fichier, ensure_ascii=False, indent=1)
    for nom in sorted(os.listdir(SORTIE_WEB)):
        print('FICHIER', nom, os.path.getsize(os.path.join(SORTIE_WEB, nom)) // 1024, 'Ko')


# ---------------------------------------------------------------- le kit : le mobilier en pièces détachées
#
# Pour les boutiques que leur commerçant aménage lui-même (Espace boutique, écran « Aménagement »).
# Chaque meuble est fabriqué seul, autour de l'origine : posé au sol, son devant tourné vers la rue (-Y).
# Les matières sont celles de la boutique, en aplats : pas de lumière calculée, le site les éclaire lui-même.
# Les vêtements sont blancs : le site leur donne la couleur de l'article.
# À côté du modèle, src/kit-boutique.json dit au site la taille de chaque meuble et où y accrocher les articles.

ACCROCHES = {}   # pour chaque meuble : les points où le site pose les articles


def vers_site(point):
    """Un point de Blender (X largeur, Y profondeur, Z hauteur) dans le repère du site (y vers le haut, z vers la rue)."""
    x, y, z = point
    return [round(x, 3), round(z, 3), round(-y, 3)]


def k_portant():
    """Portant sur pied : six pièces de profil sur la barre, la pièce vedette de face sur un bras, côté rue."""
    z = 1.78
    cylindre('Barre', 0.014, 1.6, (0, 0.1, z), acier, axe='X')
    for x in (-0.78, 0.78):
        cylindre('Montant', 0.014, z, (x, 0.1, z / 2), acier)
        boite('Pied', (0.05, 0.6, 0.03), (x, 0.1, 0.015), acier, biseau=0.004)
    boite('Traverse basse', (1.56, 0.03, 0.03), (0, 0.1, 0.12), acier, biseau=0)
    cylindre('Bras de face', 0.011, 0.36, (0, -0.08, z), acier, axe='Y')
    rail = [(-0.6 + n * 0.24, 0.1, z) for n in range(6)]
    for point in rail:
        cintre(point, -math.pi / 2)
    cintre((0, -0.24, z), 0.0)
    ACCROCHES['portant'] = {'vedette': [(0, -0.24, z - 0.075)], 'rail': [(x, y, z - 0.075) for x, y, _ in rail]}


def k_mural():
    """Panneau à adosser à un mur : la pièce vedette à plat, la même sur un portant, des piles sur un banc bas."""
    y_mur, z = 0.31, 2.0
    boite('Panneau', (2.4, 0.04, 2.3), (0, y_mur + 0.02, 1.15), meuble, biseau=0.004)
    u1, u2 = -0.1, 1.1
    cylindre('Portant', 0.014, u2 - u1, ((u1 + u2) / 2, y_mur - 0.36, z), acier, axe='X')
    for x in (u1 + 0.03, u2 - 0.03):
        cylindre('Bras de portant', 0.011, 0.36, (x, y_mur - 0.18, z), acier, axe='Y')
        cylindre('Platine', 0.035, 0.008, (x, y_mur - 0.004, z), acier, axe='Y')
    rail = [(u1 + 0.16 + n * 0.2, y_mur - 0.36, z) for n in range(5)]
    for point in rail:
        cintre(point, -math.pi / 2)
    cylindre('Patère', 0.007, 0.09, (-0.7, y_mur - 0.045, z + 0.08), acier, axe='Y')
    boite('Banc bas', (1.3, 0.5, 0.06), (0.5, y_mur - 0.29, 0.39), bois, biseau=0.008)
    for x in (-0.1, 1.1):
        boite('Pied de banc', (0.04, 0.44, 0.36), (x, y_mur - 0.29, 0.18), meuble)
    ACCROCHES['mural'] = {
        'vedette': [(-0.7, y_mur - 0.07, z + 0.04)],
        'rail': [(x, y, z - 0.075) for x, y, _ in rail],
        'piles': [(0.2, y_mur - 0.29, 0.42), (0.75, y_mur - 0.29, 0.42)],
    }


def k_valet():
    """Présentoir sur pied : une seule pièce, de face. Pour mettre un article en avant."""
    cylindre('Base', 0.24, 0.02, (0, 0.05, 0.01), acier, sommets=32)
    cylindre('Mât', 0.014, 1.8, (0, 0.05, 0.9), acier)
    cylindre('Bras', 0.011, 0.24, (0, -0.07, 1.78), acier, axe='Y')
    cintre((0, -0.17, 1.78), 0.0)
    ACCROCHES['valet'] = {'vedette': [(0, -0.17, 1.78 - 0.075)]}


def k_table():
    """Table de présentation : des piles de vêtements pliés."""
    boite('Plateau de table', (1.8, 0.85, 0.05), (0, 0, 0.745), bois, biseau=0.008)
    for x in (-0.84, 0.84):
        boite('Piètement', (0.03, 0.75, 0.72), (x, 0, 0.36), acier, biseau=0)
    boite('Traverse', (1.68, 0.03, 0.03), (0, 0, 0.2), acier, biseau=0)
    ACCROCHES['table'] = {'pose': [(-0.55, -0.05, 0.77), (-0.1, 0.08, 0.77), (0.5, -0.02, 0.77)]}


def k_socle():
    """Socle sous cloche de verre : un petit article, un accessoire."""
    boite('Socle', (0.46, 0.46, 1.02), (0, 0, 0.51), meuble, biseau=0.004)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.02 + 0.19))
    cloche = bpy.context.object
    cloche.name = 'Cloche en verre'
    cloche.scale = (0.42, 0.42, 0.38)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cloche.modifiers.new('Paroi', 'SOLIDIFY').thickness = 0.004
    cloche.data.materials.append(verre)
    boite('Présentoir du petit article', (0.16, 0.1, 0.03), (0, 0.01, 1.02 + 0.015), bois, biseau=0.004)
    ACCROCHES['socle'] = {'pose': [(0, 0, 1.05)]}


def k_buffet():
    """Buffet bas : trois accessoires sur leur présentoir."""
    boite('Buffet', (2.7, 0.46, 0.06), (0, 0, 0.82), bois, biseau=0.008)
    boite('Corps de buffet', (2.6, 0.42, 0.62), (0, 0.02, 0.48), meuble, biseau=0.004)
    for x in (-1.2, 1.2):
        boite('Pied de buffet', (0.03, 0.36, 0.17), (x, 0.02, 0.085), acier, biseau=0)
    ACCROCHES['buffet'] = {'pose': [(-0.8, 0, 0.85), (0, 0, 0.85), (0.8, 0, 0.85)]}


def k_support():
    """Le petit support d'un accessoire (20 cm) : le site le glisse sous un chapeau, par exemple."""
    cylindre('Pied de présentoir', 0.006, 0.2, (0, 0, 0.1), acier, sommets=12)
    cylindre('Base de présentoir', 0.07, 0.008, (0, 0, 0.004), acier)


def k_banc():
    boite('Banc', (2.4, 0.46, 0.06), (0, 0, 0.42), bois, biseau=0.008)
    for x in (-1.1, 1.1):
        boite('Pied de banc', (0.04, 0.4, 0.39), (x, 0, 0.195), meuble)


def k_miroir():
    """Miroir sur pied."""
    role(plan_debout('Miroir', 0.62, 1.85, (0, -0.012, 1.02), miroir), None)
    boite('Dos de miroir', (0.66, 0.02, 1.89), (0, 0, 1.02), bois, biseau=0)
    for x in (-0.3, 0.3):
        boite('Pied de miroir', (0.04, 0.44, 0.04), (x, 0.05, 0.05), bois, biseau=0.004)
    boite('Appui de miroir', (0.04, 0.04, 1.2), (0, 0.2, 0.62), bois, biseau=0.004).rotation_euler = (math.radians(-17), 0, 0)


def k_plante():
    cylindre('Pot', 0.2, 0.46, (0, 0, 0.23), pot, sommets=24)
    cylindre('Terre', 0.185, 0.01, (0, 0, 0.455), matiere('Terre', '#3a3029', 1.0), sommets=24)
    for n in range(13):
        angle = n * 2.4
        rayon = 0.03 + 0.09 * ((n * 37) % 10) / 10
        longueur = 0.55 + 0.5 * ((n * 53) % 10) / 10
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.045, radius2=0.004, depth=longueur,
                                        location=(rayon * math.cos(angle), rayon * math.sin(angle), 0.45 + longueur / 2))
        lame = bpy.context.object
        lame.name = 'Feuille'
        lame.scale = (1.0, 0.16, 1.0)
        lame.rotation_euler = (0.16 * math.sin(n * 1.7), 0.16 * math.cos(n * 2.3), angle)
        for face in lame.data.polygons:
            face.use_smooth = True
        lame.data.materials.append(feuille)


def k_tapis():
    boite('Tapis', (3.0, 2.0, 0.012), (0, 0, 0.006), tissu_tapis, biseau=0.004)


def k_cabine():
    """Cabine d'essayage : trois cloisons, un rideau côté rue, un miroir au fond."""
    for x in (-0.92, 0.92):
        boite('Cloison de cabine', (0.06, 1.7, 2.4), (x, 0.05, 1.2), meuble, biseau=0.003)
    boite('Fond de cabine', (1.9, 0.06, 2.4), (0, 0.87, 1.2), meuble, biseau=0.003)
    cylindre('Tringle', 0.012, 1.84, (0, -0.76, 2.32), acier, axe='X')
    plis_x = 60
    sommets, faces = [], []
    for i in range(plis_x + 1):
        u = i / plis_x
        sommets += [(-0.86 + u * 1.3, -0.76 + 0.04 * math.sin(u * math.pi * 2 * 8), 0.05), (-0.86 + u * 1.3, -0.76 + 0.04 * math.sin(u * math.pi * 2 * 8), 2.3)]
    for i in range(plis_x):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    mesh = bpy.data.meshes.new('Rideau')
    mesh.from_pydata(sommets, [], faces)
    for face in mesh.polygons:
        face.use_smooth = True
    mesh.materials.append(tissu_rideau)
    rideau = poser(bpy.data.objects.new('Rideau', mesh))
    rideau.modifiers.new('Épaisseur', 'SOLIDIFY').thickness = 0.006
    plan_debout('Miroir', 0.62, 1.85, (0, 0.83, 1.2), miroir)
    boite('Cadre de miroir', (0.68, 0.016, 1.91), (0, 0.836, 1.2), bois, biseau=0)


def k_comptoir():
    """Le comptoir. La personne qui tient la boutique se place devant, côté rue."""
    boite('Comptoir', (1.9, 0.62, 0.98), (0, 0, 0.49), meuble, biseau=0.005)
    boite('Plateau de comptoir', (2.0, 0.7, 0.045), (0, 0, 1.0025), bois, biseau=0.008)
    boite('Terminal', (0.09, 0.16, 0.05), (0.55, 0.12, 1.05), unie('Rail', NOIR, 0.7), biseau=0.008)
    ACCROCHES['comptoir'] = {'vendeur': [(-0.2, -1.0, 0)], 'logo': [(0, -0.313, 0.52)]}


MEUBLES_KIT = {
    'portant': k_portant, 'mural': k_mural, 'valet': k_valet, 'table': k_table, 'socle': k_socle, 'buffet': k_buffet,
    'banc': k_banc, 'miroir': k_miroir, 'plante': k_plante, 'tapis': k_tapis, 'cabine': k_cabine, 'comptoir': k_comptoir,
}


def sortir_le_kit():
    os.makedirs(SORTIE_WEB, exist_ok=True)
    # Les formes du site, pour dessiner chaque type de vêtement (voir blender/donnees.mjs).
    with open(os.path.join(ICI, 'donnees.json'), encoding='utf-8') as fichier:
        globals()['DONNEES'] = json.load(fichier)

    # --- On ne garde que la pièce nue : le mobilier posé par le script est retiré ---
    gardes = set(OBJETS_PIECE)
    for objet in list(scene.objects):
        if objet not in gardes:
            bpy.data.objects.remove(objet, do_unlink=True)
    # Le plafond à part : l'aperçu de l'Espace boutique le retire pour regarder la boutique d'en haut.
    haut = [o for o in gardes if o.name.split('.')[0] in ('Plafond', 'Rail')]
    livres = [souder([o for o in gardes if o not in haut], 'piece'), souder(haut, 'plafond')]
    tailles = {}
    emprises = {}

    def livrer(nom, fabriquer):
        """Fabrique une pièce du kit autour de l'origine et la soude sous son nom."""
        avant = set(scene.objects)
        resultat = fabriquer()
        nouveaux = [o for o in scene.objects if o not in avant and o.type == 'MESH']
        objet = souder(nouveaux, nom)
        objet.hide_render = False
        tailles[nom] = [round(objet.dimensions.x, 3), round(objet.dimensions.z, 3), round(objet.dimensions.y, 3)]
        coins = [Vector(coin) for coin in objet.bound_box]
        # Son emprise au sol, dans le repère du site : x mini, z mini, x maxi, z maxi (z du site = -Y de Blender).
        emprises[nom] = [round(min(c.x for c in coins), 3), round(-max(c.y for c in coins), 3), round(max(c.x for c in coins), 3), round(-min(c.y for c in coins), 3)]
        livres.append(objet)
        return resultat

    for nom, fabriquer in MEUBLES_KIT.items():
        livrer(nom, fabriquer)
    livrer('support', k_support)

    # --- Les vêtements : un par forme, blanc, de face et de profil (version très simple, pour les portants) ---
    formes = {}
    for forme in DONNEES['formes']:
        chemin, hauteur = image_vetement(forme)
        dessin = matiere_image('photo ' + forme, lire_image(chemin)[0], 0.9)
        livrer('vetement-' + forme, lambda: volume_photo(forme, chemin, hauteur=hauteur, epaisseur=0.024, bord=8, plis=0.006, origine='haut', finesse=0.3, matieres=[dessin, dessin]))
        livrer('vetement-' + forme + '-profil', lambda: volume_photo(forme + ' profil', chemin, hauteur=hauteur, epaisseur=0.024, bord=8, plis=0.006, origine='haut', finesse=0.1, matieres=[dessin, dessin]))
        formes[forme] = round(hauteur, 3)
    livrer('plie', lambda: boite('Vêtement plié', (0.3, 0.25, 0.036), (0, 0, 0.018), unie('Tissu', '#ffffff'), biseau=0.012))

    # --- Les articles d'une vraie marque, à partir de leurs photos ---
    articles = {}

    def couleur_moyenne(chemin):
        """La couleur d'un article d'après sa photo : le site s'en sert pour le montrer plié."""
        _, px = lire_image(chemin)
        visible = px[..., 3] > 0.5
        r, v, b = (int(round(float(px[..., k][visible].mean()) * 255)) for k in range(3))
        return f'#{r:02x}{v:02x}{b:02x}'

    for article in F['articles'].values():
        if 'photo' not in article:
            continue
        chemin = fichier_marque(article['photo'])
        nom = 'article-' + article['id']
        if article.get('presentation') == 'socle':
            livrer(nom, lambda: volume_photo(article['nom'], chemin, hauteur=0.19, epaisseur=0.011, bord=3, cases=70, origine='bas', rugosite=0.75, finesse=0.25))
            articles[article['id']] = {'piece': nom, 'genre': 'pose', 'hauteur': 0.19, 'couleur': couleur_moyenne(chemin)}
        elif article.get('presentation') == 'buffet':
            if article.get('a_detourer'):
                chemin = detourer(chemin, os.path.join(TEXTURES, 'buffet-detoure.png'))
            livrer(nom, lambda: volume_photo(article['nom'], chemin, hauteur=0.36, epaisseur=0.085, bord=13, cases=90, origine='bas', rugosite=1.0, finesse=0.3))
            articles[article['id']] = {'piece': nom, 'genre': 'pose', 'hauteur': 0.36, 'support': True, 'couleur': couleur_moyenne(chemin)}
        else:
            livrer(nom, lambda: volume_photo(article['nom'], chemin, hauteur=article['hauteur'], epaisseur=0.024, bord=8, plis=0.006, origine='haut'))
            livrer(nom + '-profil', lambda: volume_photo(article['nom'] + ' profil', chemin, hauteur=article['hauteur'], epaisseur=0.024, bord=8, plis=0.006, origine='haut', finesse=0.16))
            articles[article['id']] = {'piece': nom, 'genre': 'suspendu', 'hauteur': article['hauteur'], 'couleur': couleur_moyenne(chemin)}

    # --- Les matières en aplats : la couleur de base seule, sans dessin calculé ---
    for mat in bpy.data.materials:
        if mat.get('aplat') and mat.use_nodes:
            bsdf = noeud_principal(mat)
            for lien in list(mat.node_tree.links):
                if lien.to_socket == bsdf.inputs['Base Color']:
                    mat.node_tree.links.remove(lien)
            bsdf.inputs['Base Color'].default_value = lin(mat['aplat'])

    selectionner(livres)
    chemin_kit = os.path.join(SORTIE_WEB, 'kit.glb')
    bpy.ops.export_scene.gltf(
        filepath=chemin_kit, export_format='GLB', use_selection=True,
        export_apply=True, export_yup=True, export_normals=True, export_cameras=False, export_lights=False,
        export_image_format='WEBP', export_image_quality=86,
    )
    print('KIT', BOUTIQUE, len(livres), 'pièces,', sum(triangles(o) for o in livres), 'triangles,', os.path.getsize(chemin_kit) // 1024, 'Ko')

    # --- Ce que le site doit savoir du kit ---
    chemin_json = os.path.join(ICI, '..', 'src', 'kit-boutique.json')
    kit = {}
    if os.path.exists(chemin_json):
        with open(chemin_json, encoding='utf-8') as fichier:
            kit = json.load(fichier)
    kit['meubles'] = {
        nom: {'taille': tailles[nom], 'emprise': emprises[nom], 'accroches': {cle: [vers_site(p) for p in points] for cle, points in ACCROCHES.get(nom, {}).items()}}
        for nom in MEUBLES_KIT
    }
    kit['formes'] = formes
    kit.setdefault('marques', {})[BOUTIQUE] = {'style': F['style'], 'articles': articles}
    with open(chemin_json, 'w', encoding='utf-8') as fichier:
        json.dump(kit, fichier, ensure_ascii=False, indent=1)


if KIT:
    sortir_le_kit()
elif WEB:
    sortir_pour_le_web()
else:
    rendre_les_images()
