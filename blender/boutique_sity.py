# Boutique Sity : construit toute la scène dans Blender, puis calcule des images.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/boutique_sity.py -- apercu
#
# « apercu » : images rapides, pour régler. Sans ce mot : images soignées.
# « web » : au lieu des images, fabrique ce que le site charge, dans public/boutiques/sity :
#   le modèle allégé (boutique.glb), la lumière calculée une fois pour toutes (lumiere-*.webp)
#   et les photos des articles pour les fiches. Avec « apercu » en plus : calcul rapide, moins fin.
# Le fichier boutique_sity.blend est enregistré à côté, pour ouvrir la scène dans Blender.
#
# Repère : X = largeur de la boutique (de -5 à 5), Y = profondeur (la rue est du côté -4,
# le mur du fond à +4), Z = hauteur (plafond à 3,2). Une unité = un mètre.

import bpy
import math
import os
import sys
import numpy as np
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
MARQUE = os.path.join(ICI, '..', 'marque')
TEXTURES = os.path.join(ICI, 'textures')
RENDUS = os.path.join(ICI, 'rendus')
APERCU = 'apercu' in sys.argv
WEB = 'web' in sys.argv
SORTIE_WEB = os.path.join(ICI, '..', 'public', 'boutiques', 'sity')

# ---------------------------------------------------------------- la fiche de la marque
# Tout ce qui est propre à la marque est ici. Le reste du fichier est le style « Galerie » :
# la pièce, le mobilier et la lumière, qui resservent tels quels pour une autre marque.
FICHE = {
    'nom': 'Sity',
    'logo': 'logo black.png',
    'logo_clair': 'sity-logo-blanc.png',
    'signature': 'WORLDWIDE SITYZEN',
    'mur': '#eef1ea',                               # le fond du site de la marque
    'photo_ambiance': 'site/apercu-video.jpg',      # grand tirage au mur
    'articles': {
        'portant': {'id': 'camo-shirt', 'nom': 'Camo Shirt', 'prix': '44,95 €', 'photo': 'camo_shirt.png'},
        'buffet': {'id': 'chapka', 'nom': 'Chapka', 'prix': '29,95 €', 'photo': 'site/chapka-face.png', 'a_detourer': True},
        'socle': {'id': 'travel-wallet', 'nom': 'Travel Wallet', 'prix': '39,95 €', 'photo': 'travel_wallet_gpt.png'},
    },
}
A_PORTANT, A_BUFFET, A_SOCLE = (FICHE['articles'][k] for k in ('portant', 'buffet', 'socle'))


def fichier_marque(nom):
    return os.path.join(MARQUE, *nom.split('/'))


L, P, H = 10.0, 8.0, 3.2          # largeur, profondeur, hauteur de la pièce
BLANC_CASSE = FICHE['mur']
NOIR = '#141414'
CHENE = '#d6bf9b'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
police = bpy.data.fonts.load(os.path.join(ICI, 'polices', 'FunnelSans.ttf'))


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


def matiere_beton():
    mat = matiere('Béton ciré', '#a3a29d', 0.34)
    arbre = mat.node_tree
    bsdf = noeud_principal(mat)
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    nuages = arbre.nodes.new('ShaderNodeTexNoise')
    nuages.inputs['Scale'].default_value = 0.55
    nuages.inputs['Detail'].default_value = 7
    nuages.inputs['Roughness'].default_value = 0.62
    rampe = arbre.nodes.new('ShaderNodeValToRGB')
    rampe.color_ramp.elements[0].position = 0.3
    rampe.color_ramp.elements[0].color = lin('#8f8e89')
    rampe.color_ramp.elements[1].position = 0.75
    rampe.color_ramp.elements[1].color = lin('#b3b2ad')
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


def matiere_bois():
    mat = matiere('Chêne clair', CHENE, 0.5)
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
    rampe.color_ramp.elements[0].color = lin('#c8ae87')
    rampe.color_ramp.elements[1].position = 0.72
    rampe.color_ramp.elements[1].color = lin('#e0cba8')
    arbre.links.new(coord.outputs['Object'], etire.inputs['Vector'])
    arbre.links.new(etire.outputs['Vector'], veines.inputs['Vector'])
    arbre.links.new(veines.outputs['Fac'], rampe.inputs['Fac'])
    arbre.links.new(rampe.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def matiere_camouflage(nom, tons, echelle=1.5):
    """Taches de camouflage, dans l'esprit du logo camouflage de la marque."""
    mat = matiere(nom, tons[0], 0.95)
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


def texte(nom, contenu, taille, position, mat, tourne=0.0, alignement='CENTER', espacement=1.0):
    """Texte posé à plat sur un mur. Même sens que plan_debout."""
    courbe = bpy.data.curves.new(nom, 'FONT')
    courbe.body = contenu
    courbe.font = police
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
    profil = np.clip(distance / bord, 0, 1)
    gonfle = epaisseur * np.sqrt(1 - (1 - profil) ** 2)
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


# ---------------------------------------------------------------- matières communes

mur = matiere('Mur', BLANC_CASSE, 0.92)
plafond = matiere('Plafond', '#f7f7f4', 0.95)
beton = matiere_beton()
bois = matiere_bois()
acier = matiere('Acier noir', NOIR, 0.42, metal=1.0)
noir_mat = matiere('Noir mat', NOIR, 0.7)
encre = matiere('texte', '#101010', 0.6)
tissu_blanc = matiere('Coton blanc', '#f1efea', 0.95)
tissu_noir = matiere('Coton noir', '#1b1b1c', 0.95)
tissu_sauge = matiere('Coton sauge', '#b9c2ad', 0.95)
verre = matiere('verre', '#ffffff', 0.0, transmission=1.0)
miroir = matiere('miroir', '#e9ecec', 0.02, metal=1.0)
camo_gris = matiere_camouflage('Camouflage gris', ['#f2f2ef', '#d3d4d0', '#a8a9a6', '#6c6d6b'], 1.7)
camo_tapis = matiere_camouflage('Camouflage tapis', ['#e6e4dc', '#d6d4ca', '#c6c4b9', '#b4b2a7'], 0.9)
terre_cuite = matiere('Pot en béton', '#8f8d88', 0.8)
feuille = matiere('Feuillage', '#3d5a41', 0.55)
alu = matiere('Aluminium', '#c9cbcc', 0.32, metal=1.0)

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
    paroi('Sol', [(-l, -p_, 0), (l, -p_, 0), (l, p_, 0), (-l, p_, 0)], centre, beton)
    paroi('Plafond', [(-l, -p_, H), (l, -p_, H), (l, p_, H), (-l, p_, H)], centre, plafond)
    paroi('Mur du fond', [(-l, p_, 0), (l, p_, 0), (l, p_, H), (-l, p_, H)], centre, mur)
    paroi('Mur gauche', [(-l, -p_, 0), (-l, p_, 0), (-l, p_, H), (-l, -p_, H)], centre, mur)
    paroi('Mur droit', [(l, -p_, 0), (l, p_, 0), (l, p_, H), (l, -p_, H)], centre, mur)
else:
    boite('Sol', (L + 0.6, P + 0.6, 0.2), (0, 0, -0.1), beton, biseau=0)
    boite('Plafond', (L + 0.6, P + 0.6, 0.2), (0, 0, H + 0.1), plafond, biseau=0)
    boite('Mur du fond', (L + 0.6, 0.2, H), (0, P / 2 + 0.1, H / 2), mur, biseau=0)
    boite('Mur gauche', (0.2, P, H), (-L / 2 - 0.1, 0, H / 2), mur, biseau=0)
    boite('Mur droit', (0.2, P, H), (L / 2 + 0.1, 0, H / 2), mur, biseau=0)
for nom, taille, centre in [
    ('Plinthe fond', (L, 0.012, 0.08), (0, P / 2 - 0.006, 0.04)),
    ('Plinthe gauche', (0.012, P, 0.08), (-L / 2 + 0.006, 0, 0.04)),
    ('Plinthe droite', (0.012, P, 0.08), (L / 2 - 0.006, 0, 0.04)),
]:
    boite(nom, taille, centre, mur, biseau=0)

# Devanture, vue de l'intérieur : une porte au milieu, une vitrine de chaque côté.
yf = -P / 2 - 0.125
for nom, x1, x2, z1, z2 in [
    ('Pilier gauche', -5.3, -4.35, 0, H), ('Pilier droit', 4.35, 5.3, 0, H),
    ('Trumeau gauche', -1.45, -0.75, 0, H), ('Trumeau droit', 0.75, 1.45, 0, H),
    ('Allège gauche', -4.35, -1.45, 0, 0.55), ('Allège droite', 1.45, 4.35, 0, 0.55),
    ('Linteau gauche', -4.35, -1.45, 2.7, H), ('Linteau droit', 1.45, 4.35, 2.7, H),
    ('Linteau porte', -0.75, 0.75, 2.5, H),
]:
    role(boite(nom, (x2 - x1, 0.25, z2 - z1), ((x1 + x2) / 2, yf, (z1 + z2) / 2), noir_mat, biseau=0), 'exterieur')
for x in (-2.9, 2.9):
    role(boite('Montant de vitrine', (0.04, 0.05, 2.15), (x, yf, 1.625), noir_mat, biseau=0), 'exterieur')
bord_rue = -P / 2 if WEB else -P / 2 - 0.25
role(boite('Rue', (40, 14, 0.2), (0, bord_rue - 7, -0.1), matiere('Pavés', '#e4dccb', 0.9), biseau=0), 'exterieur')
role(boite('Façade d\'en face', (40, 0.3, 11), (0, -11.4, 5.5), matiere('Façade d\'en face', '#dcd4c4', 0.9), biseau=0), 'exterieur')

# ---------------------------------------------------------------- plafond : rails et projecteurs

for x in (-2.3, 2.3):
    boite('Rail', (0.04, 6.6, 0.03), (x, 0.2, H - 0.015), noir_mat, biseau=0)


def spot(position_rail, cible, puissance, angle=40):
    x, y = position_rail
    tete = cylindre('Projecteur', 0.045, 0.15, (x, y, H - 0.14), noir_mat)
    viser(tete, cible)
    cylindre('Tige de projecteur', 0.008, 0.07, (x, y, H - 0.055), noir_mat)
    direction = (Vector(cible) - tete.location).normalized()
    projecteur('Lumière', tete.location + direction * 0.09, cible, puissance, angle)


# ---------------------------------------------------------------- mur gauche : le Camo Shirt

X_MUR_G = -L / 2
tshirt = volume_photo(A_PORTANT['nom'], fichier_marque(A_PORTANT['photo']), hauteur=0.76, epaisseur=0.024, bord=8, plis=0.006, origine='haut')
Z_BARRE = 1.82
Y1, Y2 = 0.1, 2.5
barre = cylindre('Portant', 0.014, Y2 - Y1, (X_MUR_G + 0.36, (Y1 + Y2) / 2, Z_BARRE), acier, axe='Y')
for y in (Y1 + 0.03, Y2 - 0.03):
    cylindre('Bras de portant', 0.011, 0.36, (X_MUR_G + 0.18, y, Z_BARRE), acier, axe='X')
    cylindre('Platine', 0.035, 0.008, (X_MUR_G + 0.004, y, Z_BARRE), acier, axe='X')


def cintre(x, y, z, tourne):
    """Un crochet et une barre d'épaules, sous le vêtement."""
    bpy.ops.mesh.primitive_torus_add(major_radius=0.02, minor_radius=0.0028, location=(x, y, z + 0.02), major_segments=12 if WEB else 24, minor_segments=5 if WEB else 8)
    crochet = bpy.context.object
    crochet.name = 'Crochet de cintre'
    crochet.rotation_euler = (math.pi / 2, 0, tourne)
    crochet.data.materials.append(acier)
    for face in crochet.data.polygons:
        face.use_smooth = True
    tige = cylindre('Tige de cintre', 0.0028, 0.05, (x, y, z - 0.025), acier, sommets=10)
    return crochet, tige


# Sur le portant : la même pièce, serrée, de profil. Pour le site, une version très simplifiée suffit.
tshirt_portant = tshirt
if WEB:
    tshirt_portant = volume_photo(A_PORTANT['nom'] + ' (portant)', fichier_marque(A_PORTANT['photo']), hauteur=0.76, epaisseur=0.024, bord=8, plis=0.006,
                                  origine='haut', finesse=0.16, matieres=list(tshirt.data.materials))
    tshirt_portant.hide_render = True
    tshirt_portant['role'] = 'modele'
for n in range(9):
    y = 0.42 + n * 0.115
    copie(tshirt_portant, 'Camo Shirt sur portant', (X_MUR_G + 0.36, y, Z_BARRE - 0.075), tourne=0.07 * math.sin(n * 2.1))
    cintre(X_MUR_G + 0.36, y, Z_BARRE, 0)

# La pièce vedette, à plat sur le mur, face à la boutique.
Y_VEDETTE = -1.15
tshirt.location = (X_MUR_G + 0.07, Y_VEDETTE, 1.86)
tshirt.rotation_euler = (0, 0, math.pi / 2)
cylindre('Patère', 0.007, 0.09, (X_MUR_G + 0.045, Y_VEDETTE, 1.9), acier, axe='X')
texte('Nom', A_PORTANT['nom'], 0.09, (X_MUR_G + 0.004, Y_VEDETTE - 0.5, 0.95), encre, tourne=math.pi / 2, alignement='LEFT')
texte('Prix', A_PORTANT['prix'], 0.06, (X_MUR_G + 0.004, Y_VEDETTE - 0.5, 0.84), encre, tourne=math.pi / 2, alignement='LEFT')

# Sous le portant : un banc bas en chêne et des piles pliées.
boite('Banc bas', (0.5, 3.0, 0.06), (X_MUR_G + 0.27, 1.3, 0.39), bois, biseau=0.008)
for y in (0.05, 2.55):
    boite('Pied de banc', (0.44, 0.04, 0.36), (X_MUR_G + 0.27, y, 0.18), noir_mat)


def pile(x, y, z, matieres, tourne=0.0, taille=(0.3, 0.25, 0.036)):
    for etage, mat in enumerate(matieres):
        plie = boite('Vêtement plié', taille, (x, y, z + taille[2] / 2 + etage * (taille[2] + 0.002)), mat, biseau=0.012)
        plie.rotation_euler = (0, 0, tourne + 0.03 * math.sin(etage * 3.7 + x * 5 + y * 3))


pile(X_MUR_G + 0.27, 0.55, 0.42, [tissu_blanc] * 4, math.pi / 2)
pile(X_MUR_G + 0.27, 1.0, 0.42, [tissu_blanc, tissu_sauge, tissu_blanc], math.pi / 2)
pile(X_MUR_G + 0.27, 2.1, 0.42, [tissu_noir, tissu_noir, tissu_blanc, tissu_blanc, tissu_noir], math.pi / 2)

# ---------------------------------------------------------------- mur du fond : le logo, le banc, le Travel Wallet

Y_FOND = P / 2
X_LOGO = -1.1
image_logo, _ = lire_image(fichier_marque(FICHE['logo']))
logo = role(plan_debout('Logo Sity', 2.5, 2.5, (X_LOGO, Y_FOND - 0.004, 1.95), matiere_image('logo noir', image_logo, 0.55)), 'logo')
texte('Signature', FICHE['signature'], 0.12, (X_LOGO, Y_FOND - 0.004, 0.8), encre, espacement=1.5)

boite('Banc', (2.4, 0.46, 0.06), (X_LOGO, Y_FOND - 0.4, 0.42), bois, biseau=0.008)
for x in (X_LOGO - 1.1, X_LOGO + 1.1):
    boite('Pied de banc', (0.04, 0.4, 0.39), (x, Y_FOND - 0.4, 0.195), noir_mat)

X_SOCLE, Y_SOCLE = 2.05, Y_FOND - 0.75
boite('Socle', (0.46, 0.46, 1.02), (X_SOCLE, Y_SOCLE, 0.51), noir_mat, biseau=0.004)
bpy.ops.mesh.primitive_cube_add(size=1, location=(X_SOCLE, Y_SOCLE, 1.02 + 0.19))
cloche = bpy.context.object
cloche.name = 'Cloche en verre'
cloche.scale = (0.42, 0.42, 0.38)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
paroi = cloche.modifiers.new('Paroi', 'SOLIDIFY')
paroi.thickness = 0.004
cloche.data.materials.append(verre)
role(cloche, 'verre')
wallet = volume_photo(A_SOCLE['nom'], fichier_marque(A_SOCLE['photo']), hauteur=0.19, epaisseur=0.011, bord=3, cases=70, origine='bas', rugosite=0.75, finesse=0.25 if WEB else None)
wallet.location = (X_SOCLE, Y_SOCLE, 1.02 + 0.03)
wallet.rotation_euler = (math.radians(-8), 0, math.radians(-14))
boite('Présentoir du wallet', (0.16, 0.1, 0.03), (X_SOCLE, Y_SOCLE + 0.01, 1.02 + 0.015), bois, biseau=0.004)
texte('Nom', A_SOCLE['nom'], 0.09, (X_SOCLE - 0.3, Y_FOND - 0.004, 1.86), encre, alignement='LEFT')
texte('Prix', A_SOCLE['prix'], 0.06, (X_SOCLE - 0.3, Y_FOND - 0.004, 1.74), encre, alignement='LEFT')

# Une valise à côté du socle : la marque parle de voyage.
XV, YV = 2.85, Y_FOND - 0.42
boite('Valise', (0.46, 0.25, 0.66), (XV, YV, 0.08 + 0.33), alu, biseau=0.035)
for k in range(7):
    boite('Nervure de valise', (0.022, 0.262, 0.6), (XV - 0.165 + k * 0.055, YV, 0.08 + 0.33), alu, biseau=0.008)
boite('Poignée de valise', (0.14, 0.02, 0.018), (XV, YV, 0.08 + 0.66 + 0.03), noir_mat, biseau=0.006)
for x in (XV - 0.05, XV + 0.05):
    boite('Montant de poignée', (0.012, 0.014, 0.04), (x, YV, 0.08 + 0.66 + 0.012), noir_mat, biseau=0)
for x in (XV - 0.17, XV + 0.17):
    for y in (YV - 0.08, YV + 0.08):
        cylindre('Roulette', 0.03, 0.022, (x, y, 0.035), noir_mat, axe='X', sommets=16)

# ---------------------------------------------------------------- mur droit : la montagne et la Chapka

X_MUR_D = L / 2
image_montagne, _ = lire_image(fichier_marque(FICHE['photo_ambiance']))
YM, ZM, LM = 0.3, 2.02, 2.8
HM = LM * 450 / 800
plan_debout('Photo de montagne', LM, HM, (X_MUR_D - 0.03, YM, ZM), matiere_image('tirage montagne', image_montagne, 0.6, avec_alpha=False), tourne=-math.pi / 2)
for nom, taille, centre in [
    ('Cadre haut', (0.035, LM + 0.05, 0.025), (X_MUR_D - 0.02, YM, ZM + HM / 2 + 0.0125)),
    ('Cadre bas', (0.035, LM + 0.05, 0.025), (X_MUR_D - 0.02, YM, ZM - HM / 2 - 0.0125)),
    ('Cadre gauche', (0.035, 0.025, HM), (X_MUR_D - 0.02, YM - LM / 2 - 0.0125, ZM)),
    ('Cadre droit', (0.035, 0.025, HM), (X_MUR_D - 0.02, YM + LM / 2 + 0.0125, ZM)),
]:
    boite(nom, taille, centre, noir_mat, biseau=0)

boite('Buffet', (0.46, 2.7, 0.06), (X_MUR_D - 0.25, YM, 0.82), bois, biseau=0.008)
boite('Corps de buffet', (0.42, 2.6, 0.62), (X_MUR_D - 0.23, YM, 0.48), noir_mat, biseau=0.004)
for y in (YM - 1.2, YM + 1.2):
    boite('Pied de buffet', (0.36, 0.03, 0.17), (X_MUR_D - 0.23, y, 0.085), acier, biseau=0)

chemin_chapka = fichier_marque(A_BUFFET['photo'])
if A_BUFFET.get('a_detourer'):
    chemin_chapka = detourer(chemin_chapka, os.path.join(TEXTURES, 'buffet-detoure.png'))
chapka = volume_photo(A_BUFFET['nom'], chemin_chapka, hauteur=0.36, epaisseur=0.085, bord=13, cases=90, origine='bas', rugosite=1.0, finesse=0.3 if WEB else None)
chapka.location = (X_MUR_D - 0.27, YM, 0.855 + 0.2)
chapka.rotation_euler = (0, 0, -math.pi / 2)
for y in (YM - 0.8, YM + 0.8):
    copie(chapka, 'Chapka', (X_MUR_D - 0.27, y, 0.855 + 0.2), tourne=-math.pi / 2 + (0.25 if y < YM else -0.25))
for y in (YM - 0.8, YM, YM + 0.8):
    cylindre('Pied de présentoir', 0.006, 0.27, (X_MUR_D - 0.27, y, 0.855 + 0.135), acier, sommets=12)
    cylindre('Base de présentoir', 0.07, 0.008, (X_MUR_D - 0.27, y, 0.854), acier)
texte('Nom', A_BUFFET['nom'], 0.09, (X_MUR_D - 0.004, YM - LM / 2, 1.1), encre, tourne=-math.pi / 2, alignement='RIGHT')
texte('Prix', A_BUFFET['prix'], 0.06, (X_MUR_D - 0.004, YM - LM / 2, 0.99), encre, tourne=-math.pi / 2, alignement='RIGHT')

# ---------------------------------------------------------------- cabine d'essayage, au fond à droite

X_CAB, Y_CAB = 3.15, 2.25
boite('Cloison de cabine', (0.06, Y_FOND - Y_CAB, 2.4), (X_CAB, (Y_FOND + Y_CAB) / 2, 1.2), noir_mat, biseau=0.003)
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
mesh.materials.append(camo_gris)
rideau = poser(bpy.data.objects.new('Rideau camouflage', mesh))
epais = rideau.modifiers.new('Épaisseur', 'SOLIDIFY')
epais.thickness = 0.006
role(plan_debout('Miroir', 0.62, 1.85, (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2), miroir, tourne=-math.pi / 2), 'miroir')
for nom, taille, centre in [
    ('Cadre miroir haut', (0.02, 0.66, 0.02), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2 + 0.935)),
    ('Cadre miroir bas', (0.02, 0.66, 0.02), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2, 1.2 - 0.935)),
    ('Cadre miroir a', (0.02, 0.02, 1.85), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2 - 0.32, 1.2)),
    ('Cadre miroir b', (0.02, 0.02, 1.85), (X_CAB - 0.04, (Y_FOND + Y_CAB) / 2 + 0.32, 1.2)),
]:
    boite(nom, taille, centre, bois, biseau=0)

# ---------------------------------------------------------------- centre : table basse et tapis

boite('Tapis', (3.0, 2.0, 0.012), (-0.4, 0.5, 0.006), camo_tapis, biseau=0.004)
XT, YT = -0.4, 0.5
boite('Plateau de table', (1.8, 0.85, 0.05), (XT, YT, 0.745), bois, biseau=0.008)
for x in (XT - 0.84, XT + 0.84):
    boite('Piètement', (0.03, 0.75, 0.72), (x, YT, 0.36), acier, biseau=0)
boite('Traverse', (1.68, 0.03, 0.03), (XT, YT, 0.2), acier, biseau=0)
pile(XT - 0.55, YT - 0.05, 0.77, [tissu_blanc] * 5, 0.05)
pile(XT - 0.15, YT + 0.1, 0.77, [tissu_noir, tissu_blanc, tissu_noir], -0.08)
copie(wallet, 'Travel Wallet sur table', (XT + 0.5, YT - 0.05, 0.775), tourne=0.5).rotation_euler = (math.radians(-90), 0, 0.5)
boite('Plateau noir', (0.36, 0.26, 0.012), (XT + 0.5, YT - 0.05, 0.776), noir_mat, biseau=0.004)

# ---------------------------------------------------------------- comptoir, à droite de l'entrée

XC, YC = 3.6, -2.85
boite('Comptoir', (1.9, 0.62, 0.98), (XC, YC, 0.49), noir_mat, biseau=0.005)
boite('Plateau de comptoir', (2.0, 0.7, 0.045), (XC, YC, 1.0025), bois, biseau=0.008)
image_logo_blanc, _ = lire_image(fichier_marque(FICHE['logo_clair']))
role(plan_debout('Logo du comptoir', 0.5, 0.5, (XC, YC + 0.313, 0.52), matiere_image('logo blanc', image_logo_blanc, 0.5), tourne=math.pi), 'logo')
boite('Terminal', (0.09, 0.16, 0.05), (XC + 0.55, YC + 0.12, 1.05), noir_mat, biseau=0.008)

# ---------------------------------------------------------------- plante, à gauche de l'entrée

XP, YP = -4.3, -3.2
cylindre('Pot', 0.2, 0.46, (XP, YP, 0.23), terre_cuite, sommets=40)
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
    lampe.energy = 230
    lampe.color = lin('#fffaf3')[:3]
    objet = poser(bpy.data.objects.new(nom, lampe))
    objet.location = (x, 0.3, H - 0.02)

spot((-2.3, -1.2), tshirt.location - Vector((0, 0, 0.4)), 260)
spot((-2.3, 0.6), (X_MUR_G + 0.36, 0.9, 1.4), 260)
spot((-2.3, 2.0), (X_MUR_G + 0.36, 1.9, 1.3), 220)
spot((-2.3, 3.0), (X_LOGO - 0.5, Y_FOND, 1.9), 420, angle=52)
spot((2.3, 3.0), (X_LOGO + 0.6, Y_FOND, 1.9), 420, angle=52)
spot((2.3, 2.2), (X_SOCLE, Y_SOCLE, 1.15), 160, angle=26)
spot((2.3, -0.6), (X_MUR_D, YM - 0.7, 1.5), 300, angle=50)
spot((2.3, 1.0), (X_MUR_D, YM + 0.7, 1.5), 300, angle=50)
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
    ('2-camo-shirt', camera('Vue Camo Shirt', (-2.2, -2.4, 1.5), (-4.9, 0.5, 1.3), 24), (1600, 1000)),
    ('3-chapka', camera('Vue Chapka', (1.6, -1.6, 1.5), (4.9, 0.9, 1.25), 24), (1600, 1000)),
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
scene.view_settings.exposure = -0.2
scene.render.image_settings.file_format = 'PNG'

def rendre_les_images():
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'boutique_sity.blend'))
    demandees = [a for a in sys.argv if a[:1].isdigit()]
    for nom, cam, (largeur, hauteur) in vues:
        if demandees and nom[0] not in demandees:
            continue
        scene.camera = cam
        echelle = 0.5 if APERCU else 1.0
        scene.render.resolution_x = int(largeur * echelle)
        scene.render.resolution_y = int(hauteur * echelle)
        scene.render.filepath = os.path.join(RENDUS, ('apercu-' if APERCU else '') + nom + '.png')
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
    textes, logos, vitrine, glace, cuit = (souder(objets, nom) for nom, objets in groupes.items())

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

    for objet in (textes, logos):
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
    for objet in (textes, logos):
        objet.hide_render = False

    livres = [cuit, articles, textes, logos, vitrine, glace]
    for objet in livres:
        print('TRIANGLES', objet.name, triangles(objet))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'boutique_sity_web.blend'))
    selectionner(livres)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(SORTIE_WEB, 'boutique.glb'), export_format='GLB', use_selection=True,
        export_apply=True, export_yup=True, export_normals=False, export_cameras=False, export_lights=False,
        export_image_format='WEBP', export_image_quality=86,
    )

    # --- Photos pour les fiches du site, logo pour l'enseigne ---
    for article, chemin in ((A_PORTANT, fichier_marque(A_PORTANT['photo'])), (A_BUFFET, chemin_chapka), (A_SOCLE, fichier_marque(A_SOCLE['photo']))):
        photo_pour_fiche(chemin, article['id'])
    photo_pour_fiche(fichier_marque(FICHE['logo_clair']), 'logo-clair')
    photo_pour_fiche(fichier_marque(FICHE['logo']), 'logo')
    for nom in sorted(os.listdir(SORTIE_WEB)):
        print('FICHIER', nom, os.path.getsize(os.path.join(SORTIE_WEB, nom)) // 1024, 'Ko')


if WEB:
    sortir_pour_le_web()
else:
    rendre_les_images()
