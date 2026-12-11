# La rue piétonne : construit dans Blender les immeubles, les devantures, le sol et le mobilier,
# puis calcule des images de contrôle ou fabrique les fichiers que le site charge.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/rue.py -- apercu
#
# « apercu » : images rapides, pour régler. Sans ce mot : images soignées, dans blender/rendus/rue.
# « web » : au lieu des images, fabrique ce que le site charge, dans public/rue :
#   le modèle (rue.glb) et la lumière calculée une fois pour toutes (lumiere-bas-*.webp pour le sol,
#   les devantures et le mobilier, lumiere-haut-*.webp pour les étages et les toits).
#   Il écrit aussi src/plan-rue.json : ce qui gêne la marche dans la rue.
# « web dessin » : la rue en style dessin, dans public/rue-dessin. Des aplats et des ombres nettes à la place
#   de la lumière douce, plus les stores violets, les fanions, les chevalets et les jardinières de la charte Boutik.
#   Le calcul est court (le soleil seul, sans rebond). Les fichiers de la rue réaliste ne sont pas touchés.
# Des chiffres (1 2 3...) : ne refaire que ces vues.
#
# Repère : X = travers de la rue (de -3,5 à 3,5), Y = longueur (on arrive vers -2, on avance vers +53),
# Z = hauteur. Une unité = un mètre. Sur le site : x = X, hauteur = Z, z = -Y.
#
# Un « lot » est une parcelle : une devanture au rez-de-chaussée, des étages au-dessus.
# Repère d'un lot, le même que dans boutique.py : X = largeur, la rue est du côté des Y négatifs,
# la face de la façade est à Y = -4,25.

import bpy
import json
import math
import os
import random
import sys
import numpy as np
from contextlib import contextmanager
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from fiches import FICHES  # noqa: E402

MARQUE = os.path.join(ICI, '..', 'marque')
TEXTURES = os.path.join(ICI, 'textures')
RENDUS = os.path.join(ICI, 'rendus', 'rue')
SORTIE_WEB = os.path.join(ICI, '..', 'public', 'rue')
MOTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
APERCU = 'apercu' in MOTS
WEB = 'web' in MOTS
DESSIN = 'dessin' in MOTS            # avec « web » : la rue en style dessin, dans public/rue-dessin
if DESSIN:
    SORTIE_WEB = os.path.join(ICI, '..', 'public', 'rue-dessin')
SEULS_GENRES = 'genres' in MOTS      # avec « web » : ne refait que les images des genres, en une minute, sans recalculer la lumière

with open(os.path.join(ICI, 'donnees.json'), encoding='utf-8') as fichier:
    BOUTIQUES = json.load(fichier)['boutiques']

# Les mêmes mesures que sur le site (src/rue.js et src/monde.js).
LARGEUR_RUE = 7.0
LOT = 10.6               # largeur d'un lot
LOTS_PAR_COTE = 6
Y_DEBUT, Y_FIN = -LOT, LOT * (LOTS_PAR_COTE - 1)
Y0 = -4.25               # face de la façade, dans le repère du lot
EP = 0.25                # épaisseur de la devanture
H_BOUTIQUE = 3.7

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

OBSTACLES = []           # ce qui gêne la marche : x1, x2, y1, y2


# ---------------------------------------------------------------- couleurs et matières

def lin(hexa, alpha=1.0):
    """Couleur écrite comme sur le web -> valeurs attendues par Blender."""
    h = hexa.lstrip('#')
    def canal(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (canal(h[0:2]), canal(h[2:4]), canal(h[4:6]), alpha)


def melange(a, b, t):
    """Couleur entre a et b (t = 0 : a, t = 1 : b)."""
    a, b = a.lstrip('#'), b.lstrip('#')
    return '#' + ''.join(f'{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}' for i in (0, 2, 4))


def fonce(couleur, t=0.25):
    return melange(couleur, '#000000', t)


def clair(couleur, t=0.25):
    return melange(couleur, '#ffffff', t)


def principal(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


matieres = {}


# De quoi une surface est faite. Le site s'en sert en mode réaliste : il pose sur chaque surface la photo de sa matière.
# L'ordre compte : c'est le numéro écrit dans les images « genres ».
GENRES = ['lisse', 'pierre', 'crepi', 'bois', 'boiserie', 'ardoise', 'tuile', 'fonte', 'zinc', 'brique', 'ecorce', 'feuillage']


def uni(couleur, rugosite=0.9, metal=0.0, genre=None):
    """Matière d'une seule couleur, créée une fois. `genre` : de quoi elle est faite (voir GENRES), « lisse » par défaut."""
    cle = (couleur, rugosite, metal)
    if cle in matieres and genre and matieres[cle].get('genre', genre) != genre:
        print('GENRE en conflit pour', cle, ':', matieres[cle]['genre'], 'gardé,', genre, 'ignoré')
    if cle in matieres and genre and 'genre' not in matieres[cle]:
        matieres[cle]['genre'] = genre
    if cle not in matieres:
        mat = bpy.data.materials.new(f'c {couleur}')
        mat.use_nodes = True
        bsdf = principal(mat)
        bsdf.inputs['Base Color'].default_value = lin(couleur)
        bsdf.inputs['Roughness'].default_value = rugosite
        bsdf.inputs['Metallic'].default_value = metal
        if genre:
            mat['genre'] = genre
        matieres[cle] = mat
    return matieres[cle]


def lueur(couleur, force=0.0):
    """Matière affichée telle quelle sur le site, sans lumière calculée : ampoules, fils, lanternes.
    Le site relit la couleur dans le nom."""
    cle = ('lueur', couleur)
    if cle not in matieres:
        mat = bpy.data.materials.new(f'lueur {couleur}')
        mat.use_nodes = True
        bsdf = principal(mat)
        bsdf.inputs['Base Color'].default_value = lin(couleur)
        bsdf.inputs['Roughness'].default_value = 0.5
        if force:
            bsdf.inputs['Emission Color'].default_value = lin(couleur)
            bsdf.inputs['Emission Strength'].default_value = force
        matieres[cle] = mat
    return matieres[cle]


def encre(couleur):
    cle = ('texte', couleur)
    if cle not in matieres:
        mat = bpy.data.materials.new(f'texte {couleur}')
        mat.use_nodes = True
        principal(mat).inputs['Base Color'].default_value = lin(couleur)
        matieres[cle] = mat
    return matieres[cle]


def matiere_verre():
    mat = bpy.data.materials.new('verre')
    mat.use_nodes = True
    bsdf = principal(mat)
    bsdf.inputs['Base Color'].default_value = lin('#ffffff')
    bsdf.inputs['Roughness'].default_value = 0.0
    bsdf.inputs['Transmission Weight'].default_value = 1.0
    bsdf.inputs['IOR'].default_value = 1.46
    return mat


def matiere_image(nom, image, rugosite=0.85, repete=False, avec_alpha=False):
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    arbre = mat.node_tree
    bsdf = principal(mat)
    tex = arbre.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.extension = 'REPEAT' if repete else 'CLIP'
    arbre.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if avec_alpha:
        arbre.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = rugosite
    return mat


polices = {}


def police(fichier):
    if fichier not in polices:
        polices[fichier] = bpy.data.fonts.load(os.path.join(ICI, 'polices', fichier))
    return polices[fichier]


# ---------------------------------------------------------------- un maillage écrit à la main
#
# Toute la rue tient en quelques gros objets. Chacun est une « Maille » : on y ajoute des boîtes,
# des cylindres, des formes tournées, et l'objet Blender n'est créé qu'à la fin.

# Place accordée à une face dans l'image de lumière : 1 = la finesse normale, 0,4 = deux fois et demie moins fin.
# Ce qu'on voit de loin, de biais ou à travers une vitrine n'a pas besoin de la même finesse que le reste.
FINESSE = [1.0]
CARTES = [0]             # numéro de la dernière surface arrondie mise à plat


def finesse(valeur=None):
    """finesse(0.4) : ce qui suit est moins fin dans l'image de lumière. finesse() : retour au réglage d'avant."""
    if valeur is None:
        FINESSE.pop()
    else:
        FINESSE.append(valeur)


class Maille:
    def __init__(self, nom, atlas=None, role=None, angle=40):
        self.nom, self.atlas, self.role, self.angle = nom, atlas, role, angle
        self.pile = [Matrix.Identity(4)]
        self.sommets, self.faces, self.indices, self.lisses, self.uvs, self.finesses = [], [], [], [], [], []
        self.cartes, self.plans = [], []
        self.mats, self.rangs = [], {}
        self.avec_uv = False

    def _mat(self, mat):
        if mat.name not in self.rangs:
            self.rangs[mat.name] = len(self.mats)
            self.mats.append(mat)
        return self.rangs[mat.name]

    def _points(self, points):
        M = self.pile[-1]
        base = len(self.sommets)
        self.sommets.extend((M @ Vector(p))[:] for p in points)
        return base

    def face(self, points, mat, lisse=False, uv=None, finesse=1.0):
        """Une face seule. Les points tournent dans le sens inverse des aiguilles d'une montre, vus de dehors."""
        base = self._points(points)
        self.faces.append(tuple(range(base, base + len(points))))
        self.indices.append(self._mat(mat))
        self.lisses.append(lisse)
        self.uvs.append(uv)
        self.finesses.append(FINESSE[-1] * finesse)
        self.cartes.append(0)
        self.plans.append(None)
        self.avec_uv = self.avec_uv or uv is not None

    def forme(self, points, faces, mat, lisse=True, plans=None):
        """Plusieurs faces qui partagent leurs sommets (surfaces arrondies).
        `plans` : pour chaque face, ses coins mis à plat (en mètres). Toutes les faces vont alors ensemble,
        côte à côte, dans l'image de lumière : la lumière passe de l'une à l'autre sans marche."""
        base = self._points(points)
        rang = self._mat(mat)
        if plans:
            CARTES[0] += 1
        for k, f in enumerate(faces):
            self.cartes.append(CARTES[0] if plans else 0)
            self.plans.append(plans[k] if plans else None)
            self.faces.append(tuple(base + i for i in f))
            self.indices.append(rang)
            self.lisses.append(lisse)
            self.uvs.append(None)
            self.finesses.append(FINESSE[-1])

    def boite(self, x1, x2, y1, y2, z1, z2, mat, sans='', discret=''):
        """Boîte droite. `sans` : les faces à ne pas faire (x- x+ y- y+ z- z+), celles qu'on ne voit jamais.
        `discret` : les faces qu'on voit peu, moins fines dans l'image de lumière."""
        x1, x2 = min(x1, x2), max(x1, x2)
        y1, y2 = min(y1, y2), max(y1, y2)
        z1, z2 = min(z1, z2), max(z1, z2)
        cotes = {
            'x-': [(x1, y1, z1), (x1, y1, z2), (x1, y2, z2), (x1, y2, z1)],
            'x+': [(x2, y1, z1), (x2, y2, z1), (x2, y2, z2), (x2, y1, z2)],
            'y-': [(x1, y1, z1), (x2, y1, z1), (x2, y1, z2), (x1, y1, z2)],
            'y+': [(x1, y2, z1), (x1, y2, z2), (x2, y2, z2), (x2, y2, z1)],
            'z-': [(x1, y1, z1), (x1, y2, z1), (x2, y2, z1), (x2, y1, z1)],
            'z+': [(x1, y1, z2), (x2, y1, z2), (x2, y2, z2), (x1, y2, z2)],
        }
        for cle, points in cotes.items():
            if cle not in sans:
                self.face(points, mat, finesse=0.4 if cle in discret else 1.0)

    def tour(self, profil, mat, centre=(0, 0), n=12, lisse=True, decalage=0.0):
        """Forme tournée autour de la verticale. profil : liste de (rayon, hauteur), de bas en haut."""
        cx, cy = centre
        points, faces = [], []
        for r, z in profil:
            for j in range(n):
                a = 2 * math.pi * j / n + decalage
                points.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
        # Mise à plat : le tour de la forme en largeur, le profil en hauteur.
        tour_ = 2 * math.pi * max(r for r, _ in profil)
        longs = [0.0]
        for (r1, z1), (r2, z2) in zip(profil, profil[1:]):
            longs.append(longs[-1] + math.hypot(r2 - r1, z2 - z1))
        plans = []
        for i in range(len(profil) - 1):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                faces.append((a, b, b + n, a + n))
                plans.append([(tour_ * j / n, longs[i]), (tour_ * (j + 1) / n, longs[i]), (tour_ * (j + 1) / n, longs[i + 1]), (tour_ * j / n, longs[i + 1])])
        self.forme(points, faces, mat, lisse, plans)
        k = len(profil)
        self.forme(points[:n], [tuple(reversed(range(n)))], mat, False)
        self.forme(points[(k - 1) * n:], [tuple(range(n))], mat, False)

    def cylindre(self, p1, p2, rayon, mat, n=8, rayon2=None, bouts=True, lisse=True):
        """Cylindre (ou cône tronqué) entre deux points."""
        p1, p2 = Vector(p1), Vector(p2)
        axe = (p2 - p1).normalized()
        u = axe.orthogonal().normalized()
        v = axe.cross(u)
        r2 = rayon if rayon2 is None else rayon2
        points = []
        for p, r in ((p1, rayon), (p2, r2)):
            for j in range(n):
                a = 2 * math.pi * j / n
                points.append((p + (u * math.cos(a) + v * math.sin(a)) * r)[:])
        faces = [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
        tour_, long_ = 2 * math.pi * max(rayon, r2), (p2 - p1).length
        plans = [[(tour_ * j / n, 0), (tour_ * (j + 1) / n, 0), (tour_ * (j + 1) / n, long_), (tour_ * j / n, long_)] for j in range(n)]
        self.forme(points, faces, mat, lisse, plans)
        if bouts:
            self.forme(points[:n], [tuple(reversed(range(n)))], mat, False)
            self.forme(points[n:], [tuple(range(n))], mat, False)

    def fil(self, points, rayon, mat, n=4):
        for a, b in zip(points, points[1:]):
            self.cylindre(a, b, rayon, mat, n=n, bouts=False)

    def boule(self, centre, rayon, mat, n=12, m=8, echelle=(1, 1, 1), bosses=0.0, graine=0.0, lisse=True):
        """Sphère, que l'on peut aplatir (`echelle`) et bosseler (`bosses`) pour un feuillage."""
        cx, cy, cz = centre
        ex, ey, ez = echelle

        def point(dx, dy, dz):
            f = 1.0
            if bosses:
                f += bosses * (math.sin(dx * 4.1 + graine) * math.cos(dy * 3.7 + graine * 1.7) + math.sin(dz * 4.6 + graine * 2.3)
                               + 0.6 * math.sin((dx + dy) * 7.3 + graine * 0.7) * math.cos(dz * 6.1)) / 2.1
            return (cx + dx * rayon * ex * f, cy + dy * rayon * ey * f, cz + dz * rayon * ez * f)

        points = [point(0, 0, -1)]
        for i in range(1, m):
            phi = math.pi * i / m
            for j in range(n):
                a = 2 * math.pi * j / n
                points.append(point(math.sin(phi) * math.cos(a), math.sin(phi) * math.sin(a), -math.cos(phi)))
        points.append(point(0, 0, 1))
        haut = len(points) - 1
        # Mise à plat comme une carte du monde : les méridiens en largeur, les parallèles en hauteur.
        tour_, demi_ = 2 * math.pi * rayon * (ex + ey) / 2, math.pi * rayon * (ez + (ex + ey) / 2) / 2
        en_plan = lambda i, j: (tour_ * j / n, demi_ * i / m)
        faces = [(0, 1 + (j + 1) % n, 1 + j) for j in range(n)]
        plans = [[en_plan(0, j + 0.5), en_plan(1, j + 1), en_plan(1, j)] for j in range(n)]
        for i in range(m - 2):
            for j in range(n):
                a, b = 1 + i * n + j, 1 + i * n + (j + 1) % n
                faces.append((a, b, b + n, a + n))
                plans.append([en_plan(i + 1, j), en_plan(i + 1, j + 1), en_plan(i + 2, j + 1), en_plan(i + 2, j)])
        dernier = 1 + (m - 2) * n
        faces += [(haut, dernier + j, dernier + (j + 1) % n) for j in range(n)]
        plans += [[en_plan(m, j + 0.5), en_plan(m - 1, j), en_plan(m - 1, j + 1)] for j in range(n)]
        self.forme(points, faces, mat, lisse, plans)

    def creer(self):
        if not self.faces:
            return None
        mesh = bpy.data.meshes.new(self.nom)
        mesh.from_pydata(self.sommets, [], self.faces)
        for mat in self.mats:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', self.indices)
        mesh.polygons.foreach_set('use_smooth', self.lisses)
        mesh.attributes.new('finesse', 'FLOAT', 'FACE').data.foreach_set('value', self.finesses)
        mesh.attributes.new('carte', 'INT', 'FACE').data.foreach_set('value', self.cartes)
        a_plat = mesh.uv_layers.new(name='a-plat')
        for face, plan in zip(mesh.polygons, self.plans):
            if plan:
                for boucle, coord in zip(face.loop_indices, plan):
                    a_plat.data[boucle].uv = coord
        # Tous les objets ont ce calque, même vide : ils seront réunis avant le calcul de la lumière.
        calque = mesh.uv_layers.new(name='UVMap')
        if self.avec_uv:
            for face, uv in zip(mesh.polygons, self.uvs):
                if uv:
                    for boucle, coord in zip(face.loop_indices, uv):
                        calque.data[boucle].uv = coord
        mesh.update()
        mesh.set_sharp_from_angle(angle=math.radians(self.angle))
        objet = bpy.data.objects.new(self.nom, mesh)
        scene.collection.objects.link(objet)
        if self.atlas:
            objet['atlas'] = self.atlas
        if self.role:
            objet['role'] = self.role
        return objet


# Les objets de la rue. « bas » et « haut » disent dans quelle image de lumière va l'objet.
BAS = Maille('bas', atlas='bas')            # devantures, mobilier
SOL = Maille('sol', atlas='bas')            # pavés : leur dessin est une image répétée, la lumière vient par-dessus
HAUT = Maille('haut', atlas='haut')         # étages, toits, boutiques à louer vues par la vitrine
FEUILLES = Maille('feuilles', atlas='haut', angle=180)   # le feuillage des arbres, tout en rondeurs
VITRES = Maille('vitres', role='verre')
LUEURS = Maille('lueurs', role='lueur')
FANTOMES = Maille('fantomes', role='fantome')   # l'intérieur des boutiques où l'on entre : il n'est pas livré, il sert au calcul
TOUTES = [BAS, SOL, HAUT, FEUILLES, VITRES, LUEURS, FANTOMES]
VERRE = matiere_verre()
FER = uni('#24282b', 0.45, genre='fonte')
LUMIERES = []            # (position, taille, puissance) des lampes placées à l'intérieur des boutiques
# Les locaux à louer où une boutique ouverte depuis l'Espace boutique peut s'installer (style dessin) :
# (numéro du lot, repère du lot). Leur porte fermée, leur pièce vide et leurs textes sont livrés à part,
# nommés « louer-<numéro>-… » : le site les retire quand une boutique s'y installe (src/rue.js).
LOCAUX = []
LOCAL_EN_COURS = None


@contextmanager
def repere(matrice):
    """Tout ce qui est construit dans ce bloc est placé par `matrice`."""
    for maille in TOUTES:
        maille.pile.append(maille.pile[-1] @ matrice)
    try:
        yield BAS.pile[-1]
    finally:
        for maille in TOUTES:
            maille.pile.pop()


def place(x, y, angle=0.0, z=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(angle, 4, 'Z')


def obstacle(x1, x2, y1, y2):
    """Rectangle où l'on ne marche pas, donné dans le repère courant."""
    M = BAS.pile[-1]
    a, b = M @ Vector((x1, y1, 0)), M @ Vector((x2, y2, 0))
    OBSTACLES.append((min(a.x, b.x), max(a.x, b.x), min(a.y, b.y), max(a.y, b.y)))


def texte(contenu, taille, position, couleur, fonte, tourne=0.0, espacement=1.0, interligne=1.0):
    """Texte debout, tourné vers la rue (les Y négatifs du repère courant). `tourne` le fait pivoter autour de la verticale."""
    courbe = bpy.data.curves.new('Texte', 'FONT')
    courbe.body = contenu
    courbe.font = police(fonte)
    courbe.size = taille
    courbe.align_x = 'CENTER'
    courbe.align_y = 'CENTER'
    courbe.space_character = espacement
    courbe.space_line = interligne
    courbe.resolution_u = 2
    courbe.materials.append(encre(couleur))
    objet = bpy.data.objects.new('Texte', courbe)
    scene.collection.objects.link(objet)
    objet.matrix_world = BAS.pile[-1] @ Matrix.Translation(position) @ Matrix.Rotation(tourne, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    objet['role'] = 'texte'
    if LOCAL_EN_COURS is not None:
        objet['local'] = LOCAL_EN_COURS      # texte d'un local à louer : livré à part (voir detacher_locaux)
    return objet


images_lues = {}


def lire_image(chemin):
    chemin = os.path.abspath(chemin)
    if chemin not in images_lues:
        images_lues[chemin] = bpy.data.images.load(chemin)
    return images_lues[chemin]


def enregistrer_image(nom, pixels, chemin):
    """Tableau de pixels (hauteur, largeur, 4) -> fichier PNG, et l'image Blender qui va avec."""
    hauteur, largeur = pixels.shape[:2]
    image = bpy.data.images.new(nom, largeur, hauteur, alpha=True)
    image.pixels.foreach_set(np.ascontiguousarray(pixels, dtype=np.float32).ravel())
    image.filepath_raw = chemin
    image.file_format = 'PNG'
    image.save()
    return image


# ---------------------------------------------------------------- outils pour les façades
# v = distance en avant de la façade, vers la rue.

def b(x1, x2, v1, v2, z1, z2, mat, sans='', maille=None):
    (maille or BAS).boite(x1, x2, Y0 - v2, Y0 - v1, z1, z2, mat, sans, discret='y+')   # y+ : le dos, côté intérieur


def cadre(x1, x2, z1, z2, largeur, saillie, mat, v0=0.0, maille=None):
    """Quatre baguettes qui dessinent un rectangle en relief sur la façade."""
    b(x1, x2, v0, v0 + saillie, z1, z1 + largeur, mat, 'y+', maille)
    b(x1, x2, v0, v0 + saillie, z2 - largeur, z2, mat, 'y+', maille)
    b(x1, x1 + largeur, v0, v0 + saillie, z1 + largeur, z2 - largeur, mat, 'y+z-z+', maille)
    b(x2 - largeur, x2, v0, v0 + saillie, z1 + largeur, z2 - largeur, mat, 'y+z-z+', maille)


def mur_perce(maille, x1, x2, z1, z2, ouvertures, mat, y=Y0):
    """Pan de mur tourné vers la rue, avec des ouvertures (xa, xb, za, zb)."""
    xs = sorted({x1, x2, *[v for o in ouvertures for v in o[:2]]})
    zs = sorted({z1, z2, *[v for o in ouvertures for v in o[2:]]})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(o[0] < cx < o[1] and o[2] < cz < o[3] for o in ouvertures):
                continue
            maille.face([(xs[i], y, zs[j]), (xs[i + 1], y, zs[j]), (xs[i + 1], y, zs[j + 1]), (xs[i], y, zs[j + 1])], mat)


def garde_corps(x1, x2, z, v, hauteur=0.95):
    """Garde-corps en fer : trois lisses et des barreaux. Trop fin pour l'image de lumière : il est affiché tel quel."""
    y = Y0 - v
    for za, zb in ((z + 0.05, z + 0.08), (z + hauteur - 0.16, z + hauteur - 0.14), (z + hauteur, z + hauteur + 0.035)):
        LUEURS.boite(x1, x2, y - 0.014, y + 0.014, za, zb, FER_FIN)
    n = max(2, round((x2 - x1) / 0.11))
    for k in range(n + 1):
        x = x1 + (x2 - x1) * k / n
        LUEURS.boite(x - 0.008, x + 0.008, y - 0.008, y + 0.008, z + 0.08, z + hauteur, FER_FIN, 'z-z+')


def feuillage(maille, centre, rayon, tons, graine, n=12, m=8, echelle=(1, 1, 0.85), bosses=0.16):
    maille.boule(centre, rayon, uni(tons[int(graine) % len(tons)], 0.95, genre='feuillage'), n=n, m=m, echelle=echelle, bosses=bosses, graine=graine)


FER_FIN = lueur('#2c3034')
VERTS = ['#6f9558', '#7ea463', '#63894f']
if DESSIN:
    VERTS = ['#2fae5c', '#3fc06c', '#259a4e']      # un vert franc, bien distinct du vert néon de la charte
# Les couleurs de la charte Boutik, pour ce qui est propre au style dessin.
BK_VIOLET, BK_VERT, BK_ORANGE, BK_NUIT, BK_BLANC = '#b27ffe', '#cff933', '#ff5a40', '#181d30', '#f3f3f1'
FLEURS = ['#c94f4f', '#e7a6b3', '#f3ead9', '#d9793a', '#b25c9a']


def fleurs(maille, centre, rayon, hasard, nombre=7, hauteur=0.6):
    """Quelques fleurs posées sur un feuillage."""
    ton = hasard.choice(FLEURS)
    for _ in range(nombre):
        a, e = hasard.uniform(0, 2 * math.pi), hasard.uniform(0.15, 1.0)
        maille.boule((centre[0] + math.cos(a) * rayon * (1 - e * 0.5), centre[1] + math.sin(a) * rayon * (1 - e * 0.5), centre[2] + rayon * hauteur * e),
                     rayon * 0.2, uni(ton, 0.8), n=6, m=4)


# ---------------------------------------------------------------- la devanture d'un lot

def construire_devanture(demi, d):
    """Rez-de-chaussée : piliers, vitrines, porte au centre, bandeau qui porte le nom.
    d : couleur, ouverte (on peut entrer), texte, police, taille, encre, espacement, logo."""
    if DESSIN:
        return construire_devanture_dessin(demi, d)
    c = d['couleur']
    mc, mf, ml = uni(c, 0.6, genre='boiserie'), uni(fonce(c, 0.3), 0.6, genre='boiserie'), uni(clair(c, 0.22), 0.6, genre='boiserie')
    pile = 0.95 if demi > 5 else 0.5
    xf = demi - pile                                   # bord extérieur des vitrines

    # Les pleins : piliers et trumeaux, chacun avec sa plinthe, sa base, son pilastre et son chapiteau.
    for x1, x2 in ((-demi, -xf), (-1.45, -0.75), (0.75, 1.45), (xf, demi)):
        b(x1, x2, -EP, 0, 0, 2.7, mc, 'z-z+y-')
        for xa, xb in ((x1, x1 + 0.1), (x2 - 0.1, x2)):      # la face avant est cachée par le pilastre, sauf ses deux bords
            BAS.face([(xa, Y0, 0), (xb, Y0, 0), (xb, Y0, 2.7), (xa, Y0, 2.7)], mc)
        b(x1, x2, 0, 0.04, 0, 0.14, mf, 'y+z-')
        b(x1 + 0.06, x2 - 0.06, 0, 0.05, 0.14, 0.24, mc, 'y+z-')
        b(x1 + 0.1, x2 - 0.1, 0, 0.03, 0.24, 2.5, mc, 'y+z-z+')
        b(x1 + 0.06, x2 - 0.06, 0, 0.055, 2.5, 2.7, mc, 'y+z+')

    # Les vitrines : soubassement à panneaux, appui, menuiserie, verre.
    for sens in (-1, 1):
        xa, xb = sorted((sens * 1.45, sens * xf))
        b(xa, xb, -EP, 0, 0, 0.55, mc, 'z-x-x+')
        b(xa, xb, 0, 0.04, 0, 0.14, mf, 'y+z-x-x+')
        n = 2 if xb - xa > 2 else 1
        for k in range(n):
            cadre(xa + (xb - xa) * k / n + 0.12, xa + (xb - xa) * (k + 1) / n - 0.12, 0.21, 0.47, 0.035, 0.02, mc)
        b(xa - 0.03, xb + 0.03, 0, 0.06, 0.55, 0.6, ml, 'y+')
        v1, v2 = -0.16, -0.10
        b(xa, xb, v1, v2, 0.55, 0.62, mf, 'x-x+z-')
        b(xa, xb, v1, v2, 2.64, 2.7, mf, 'x-x+z+')
        b(xa, xa + 0.05, v1, v2, 0.62, 2.64, mf, 'x-z-z+')
        b(xb - 0.05, xb, v1, v2, 0.62, 2.64, mf, 'x+z-z+')
        for k in (1, 2):
            x = xa + (xb - xa) * k / 3
            b(x - 0.02, x + 0.02, v1, v2, 0.62, 2.64, mf, 'z-z+')
        b(xa + 0.05, xb - 0.05, v1, v2, 2.2, 2.24, mf, 'x-x+')
        VITRES.face([(xa, Y0 + 0.13, 0.55), (xb, Y0 + 0.13, 0.55), (xb, Y0 + 0.13, 2.7), (xa, Y0 + 0.13, 2.7)], VERRE)

    # Au-dessus : linteau de la porte, bandeau, moulures, corniche.
    b(-0.75, 0.75, -EP, 0, 2.5, 2.7, mc, 'x-x+z+')
    b(-demi, demi, -EP, 0, 2.7, H_BOUTIQUE, mc, 'y-z+')
    # La face avant du bandeau est cachée par son panneau : on n'en garde que le tour.
    mur_perce(BAS, -demi, demi, 2.7, H_BOUTIQUE, [(-demi + 0.1, demi - 0.1, 2.86, 3.48)], mc)
    b(-demi, demi, 0, 0.06, 2.7, 2.77, ml, 'y+')
    b(-demi + 0.1, demi - 0.1, 0, 0.025, 2.86, 3.48, mc, 'y+')
    cadre(-demi + 0.1, demi - 0.1, 2.86, 3.48, 0.04, 0.02, mc, v0=0.025)
    b(-demi, demi, 0, 0.08, 3.55, 3.61, mc, 'y+')
    b(-demi, demi, 0, 0.16, 3.61, H_BOUTIQUE, ml, 'y+')
    BAS.boite(-0.75, 0.75, Y0 - 0.05, Y0 + EP, 0, 0.02, uni('#c9c2b4', 0.8), 'z-')

    # La porte : deux battants vitrés, ouverts vers l'intérieur ou fermés.
    if d['ouverte']:
        for sens in (-1, 1):
            xa, xb = sorted((sens * 0.71, sens * 0.75))
            ya, yb = Y0 + EP, Y0 + EP + 0.72
            BAS.boite(xa, xb, ya, ya + 0.07, 0.02, 2.46, mf)
            BAS.boite(xa, xb, yb - 0.07, yb, 0.02, 2.46, mf)
            BAS.boite(xa, xb, ya + 0.07, yb - 0.07, 0.02, 0.24, mf, 'y-y+')
            BAS.boite(xa, xb, ya + 0.07, yb - 0.07, 2.38, 2.46, mf, 'y-y+')
            xm = (xa + xb) / 2
            VITRES.face([(xm, ya + 0.07, 0.24), (xm, yb - 0.07, 0.24), (xm, yb - 0.07, 2.38), (xm, ya + 0.07, 2.38)], VERRE)
            BAS.boite(xm - sens * 0.05, xm - sens * 0.02, yb - 0.16, yb - 0.13, 0.95, 1.25, uni('#b9a26a', 0.35, 1.0))
    else:
        ya, yb = Y0 + 0.1, Y0 + 0.15
        for xa, xb in ((-0.75, 0), (0, 0.75)):
            BAS.boite(xa, xa + 0.07, ya, yb, 0.02, 2.5, mf)
            BAS.boite(xb - 0.07, xb, ya, yb, 0.02, 2.5, mf)
            BAS.boite(xa + 0.07, xb - 0.07, ya, yb, 0.02, 0.26, mf, 'x-x+')
            BAS.boite(xa + 0.07, xb - 0.07, ya, yb, 2.42, 2.5, mf, 'x-x+')
        VITRES.face([(-0.75, Y0 + 0.125, 0.26), (0.75, Y0 + 0.125, 0.26), (0.75, Y0 + 0.125, 2.42), (-0.75, Y0 + 0.125, 2.42)], VERRE)
        for x in (-0.1, 0.07):
            BAS.boite(x, x + 0.03, ya - 0.05, ya - 0.02, 0.95, 1.25, uni('#b9a26a', 0.35, 1.0))

    # Le nom sur le bandeau.
    texte(d['texte'], d['taille'], (0, Y0 - 0.05, 3.17), d['encre'], d['police'], espacement=d.get('espacement', 1.0))

    # Une lanterne sur le pilier de droite.
    xl = demi - pile / 2
    BAS.boite(xl - 0.012, xl + 0.012, Y0 - 0.24, Y0 - 0.03, 2.44, 2.465, FER)
    BAS.boite(xl - 0.085, xl + 0.085, Y0 - 0.305, Y0 - 0.135, 2.37, 2.4, FER)
    BAS.boite(xl - 0.085, xl + 0.085, Y0 - 0.305, Y0 - 0.135, 2.09, 2.11, FER)
    BAS.tour([(0.1, 2.4), (0.03, 2.47), (0.012, 2.5)], FER, centre=(xl, Y0 - 0.22), n=4, lisse=False, decalage=math.pi / 4)
    LUEURS.boite(xl - 0.065, xl + 0.065, Y0 - 0.285, Y0 - 0.155, 2.11, 2.37, lueur('#fff0cf', 1.5))

    if not d['ouverte']:
        return

    # Enseigne en drapeau : elle se lit en marchant dans la rue, là où le bandeau est vu de biais.
    xd = -1.1
    BAS.boite(xd - 0.012, xd + 0.012, Y0 - 1.06, Y0 - 0.03, 3.5, 3.525, FER)
    BAS.cylindre((xd, Y0 - 0.06, 3.1), (xd, Y0 - 0.5, 3.5), 0.01, FER, n=5)
    for y in (Y0 - 0.46, Y0 - 0.9):
        BAS.boite(xd - 0.006, xd + 0.006, y - 0.006, y + 0.006, 3.43, 3.5, FER, 'z-z+')
    BAS.boite(xd - 0.022, xd + 0.022, Y0 - 1.0, Y0 - 0.36, 2.91, 3.43, mc)
    for sens in (-1, 1):
        x = xd + sens * 0.024
        if d.get('logo'):
            image = lire_image(os.path.join(MARQUE, d['logo']))
            l, h = 0.25, 0.25 * image.size[1] / image.size[0]
            yc, zc = Y0 - 0.68, 3.17
            coins = [(x, yc + sens * l, zc - h), (x, yc - sens * l, zc - h), (x, yc - sens * l, zc + h), (x, yc + sens * l, zc + h)]
            LOGOS.face(coins, matiere_logo(image), uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
        else:
            mots = d['texte'].split(' ')
            taille = min(0.17, 1.05 / max(len(mot) for mot in mots))
            texte('\n'.join(mots), taille, (x, Y0 - 0.68, 3.17), d['encre'], d['police'], tourne=sens * math.pi / 2, interligne=0.95)

    # Un buis en pot de chaque côté de la porte.
    for x in (-1.1, 1.1):
        pot_de_buis(x, Y0 - 0.36)

    if DESSIN:
        # Un store violet au-dessus de chaque vitrine : c'est à lui qu'on reconnaît une boutique Boutik.
        for sens in (-1, 1):
            xa, xb = sorted((sens * 1.45, sens * xf))
            store(xa + 0.05, xb - 0.05)
        chevalet(2.35, Y0 - 0.75, BK_VERT)


LOGOS = Maille('logos', role='logo')
TOUTES.append(LOGOS)
logos_faits = {}


def matiere_logo(image):
    if image.name not in logos_faits:
        logos_faits[image.name] = matiere_image('logo ' + image.name, image, 0.5, avec_alpha=True)
    return logos_faits[image.name]


def store(xa, xb, avancee=0.95, haut=2.74, bas=2.36):
    """Store banne au-dessus d'une vitrine : une toile en pente et son lambrequin."""
    toile, bord = uni(BK_VIOLET, 0.9), uni(BK_NUIT, 0.9)
    ya, yb = Y0 - avancee, Y0
    dessus = [(xa, ya, bas), (xb, ya, bas), (xb, yb, haut), (xa, yb, haut)]
    BAS.face(dessus, toile)
    BAS.face([(x, y, z - 0.025) for x, y, z in reversed(dessus)], toile)
    for x, sens in ((xa, 1), (xb, -1)):      # les deux joues, visibles de biais
        joue = [(x, ya, bas - 0.025), (x, ya, bas), (x, yb, haut), (x, yb, haut - 0.025)]
        BAS.face(joue if sens > 0 else list(reversed(joue)), toile)
    BAS.boite(xa, xb, ya - 0.02, ya, bas - 0.2, bas, toile)
    BAS.boite(xa, xb, ya - 0.024, ya + 0.004, bas - 0.225, bas - 0.2, bord)


def chevalet(x, y, couleur):
    """Chevalet de trottoir : deux panneaux en A, une face de couleur, un rond de la charte."""
    cadre_, face_ = uni(BK_NUIT, 0.8), uni(couleur, 0.85)
    for sens in (-1, 1):
        with repere(Matrix.Translation((x, y + sens * 0.21, 0)) @ Matrix.Rotation(sens * math.radians(13), 4, 'X')):
            BAS.boite(-0.28, 0.28, -0.014, 0.014, 0.0, 0.95, cadre_, 'z-')
            yf = sens * 0.018
            panneau = [(-0.23, yf, 0.12), (0.23, yf, 0.12), (0.23, yf, 0.9), (-0.23, yf, 0.9)]
            BAS.face(panneau if sens < 0 else list(reversed(panneau)), face_)
            yr = sens * 0.021
            rond = [(0.13 * math.cos(a), yr, 0.56 + 0.13 * math.sin(a)) for a in (k * math.tau / 20 for k in range(20))]
            BAS.face(rond if sens < 0 else list(reversed(rond)), cadre_)
    obstacle(x - 0.32, x + 0.32, y - 0.3, y + 0.3)


def jardiniere(x, y, graine):
    """Bac long posé au pied d'une façade, avec une haie taillée en boules."""
    with repere(place(x, y)):
        BAS.boite(-0.28, 0.28, -0.85, 0.85, 0.0, 0.5, uni(BK_BLANC, 0.8), 'z-')
        BAS.boite(-0.3, 0.3, -0.87, 0.87, 0.5, 0.56, uni(BK_NUIT, 0.8))
        for k, dy in enumerate((-0.56, 0.0, 0.56)):
            feuillage(BAS, (0, dy, 0.82), 0.36, VERTS, graine=graine + k, n=12, m=8, echelle=(0.85, 1, 0.85), bosses=0.08)
        obstacle(-0.32, 0.32, -0.9, 0.9)


def fanions(y, hauteur=4.9, fleche=0.55):
    """Guirlande de fanions tendue d'une façade à l'autre : triangles, carrés et demi-ronds aux couleurs de la charte."""
    n = 16
    points = [(-3.5 + 7.0 * k / n, y, hauteur - fleche * 4 * (k / n) * (1 - k / n)) for k in range(n + 1)]
    LUEURS.fil(points, 0.008, lueur(BK_NUIT), n=3)
    couleurs = [BK_VIOLET, BK_VERT, BK_ORANGE, BK_BLANC, BK_NUIT]
    for k in range(n):
        (x1, _, z1), (x2, _, z2) = points[k], points[k + 1]
        xa, xb = x1 + 0.05, x2 - 0.05
        za, zb = z1 + (z2 - z1) * 0.11, z2 - (z2 - z1) * 0.11
        xm, zm, l = (xa + xb) / 2, (za + zb) / 2, xb - xa
        forme = (k + int(y)) % 3
        if forme == 0:
            contour = [(xa, y, za), (xm, y, zm - 0.42), (xb, y, zb)]
        elif forme == 1:
            contour = [(xa, y, za), (xa, y, za - 0.34), (xb, y, zb - 0.34), (xb, y, zb)]
        else:
            contour = [(xa, y, za)] + [(xm - l / 2 * math.cos(a), y, zm - l / 2 * math.sin(a)) for a in (j * math.pi / 8 for j in range(1, 8))] + [(xb, y, zb)]
        mat = uni(couleurs[(k + int(y) // 2) % len(couleurs)], 0.9)
        HAUT.face(contour, mat)
        HAUT.face([(px, py + 0.004, pz) for px, py, pz in reversed(contour)], mat)


def pot_de_buis(x, y):
    pot = uni(BK_NUIT if DESSIN else '#3b4043', 0.7, genre='fonte')
    BAS.tour([(0.2, 0), (0.27, 0.46), (0.29, 0.46), (0.29, 0.5), (0.25, 0.5)], pot, centre=(x, y), n=4, lisse=False, decalage=math.pi / 4)
    BAS.tour([(0.25, 0.47), (0.0, 0.48)], uni('#3a3029', 1.0), centre=(x, y), n=4, lisse=False, decalage=math.pi / 4)
    BAS.boule((x, y, 0.78), 0.3, uni(VERTS[2] if DESSIN else '#4f7246', 0.95, genre='feuillage'), n=14, m=9, bosses=0.06, graine=x * 3 + y)
    obstacle(x - 0.22, x + 0.22, y - 0.22, y + 0.22)


def construire_coquille(demi):
    """Boutique à louer : une pièce vide, que l'on voit par la vitrine."""
    l, prof, haut = min(demi - 0.3, 5.0), 3.4, 3.2
    finesse(0.3)
    y1, y2 = Y0 + EP, Y0 + EP + prof
    mur, sol, plafond = uni('#ebe7df', 0.95), uni('#b7b1a6', 0.85), uni('#f3f1ec', 0.95)
    HAUT.face([(-l, y1, 0.004), (l, y1, 0.004), (l, y2, 0.004), (-l, y2, 0.004)], sol)
    HAUT.face([(-l, y1, haut), (-l, y2, haut), (l, y2, haut), (l, y1, haut)], plafond)
    HAUT.face([(-l, y2, 0), (l, y2, 0), (l, y2, haut), (-l, y2, haut)], mur)
    HAUT.face([(-l, y1, 0), (-l, y2, 0), (-l, y2, haut), (-l, y1, haut)], mur)
    HAUT.face([(l, y2, 0), (l, y1, 0), (l, y1, haut), (l, y2, haut)], mur)
    # Une affiche sur un chevalet, derrière la vitrine.
    xa = -2.9 if demi > 5 else -2.2
    HAUT.boite(xa - 0.5, xa + 0.5, y1 + 0.32, y1 + 0.35, 0.95, 1.65, uni('#f7f3ec', 0.8))
    for x in (xa - 0.4, xa + 0.4):
        HAUT.boite(x - 0.015, x + 0.015, y1 + 0.35, y1 + 0.38, 0, 1.65, uni('#bfa57d', 0.7))
    texte('Local\ndisponible', 0.15, (xa, y1 + 0.31, 1.3), '#3a3936', 'FunnelSans.ttf')
    lampe((0, (y1 + y2) / 2, haut - 0.05), (2 * l - 1, prof - 1), 22 * l)
    finesse()


def lampe(position, taille, puissance):
    """Plafonnier d'une boutique : sans lui, on ne verrait que du noir derrière les vitrines."""
    LUMIERES.append((BAS.pile[-1] @ Matrix.Translation(position), taille, puissance))


def construire_fantome(couleur):
    """L'intérieur d'une boutique où l'on entre : juste ses murs, pour que la lumière du calcul soit juste côté rue."""
    mur = uni(couleur, 0.95)
    y1, y2, haut = Y0 + EP, 4.0, 3.2
    FANTOMES.face([(-5, y1, 0), (5, y1, 0), (5, y2, 0), (-5, y2, 0)], mur)
    FANTOMES.face([(-5, y1, haut), (-5, y2, haut), (5, y2, haut), (5, y1, haut)], mur)
    FANTOMES.face([(-5, y2, 0), (5, y2, 0), (5, y2, haut), (-5, y2, haut)], mur)
    FANTOMES.face([(-5, y1, 0), (-5, y2, 0), (-5, y2, haut), (-5, y1, haut)], mur)
    FANTOMES.face([(5, y2, 0), (5, y1, 0), (5, y1, haut), (5, y2, haut)], mur)
    lampe((0, 0, haut - 0.05), (8, 6), 320)


# ---------------------------------------------------------------- les étages d'un lot

# Six styles d'immeuble. niveaux : hauteur de l'étage et genre de fenêtre
# (pf = porte-fenêtre, f = fenêtre, a = petite fenêtre d'attique).
STYLES = {
    'pierre': dict(mur='#dccfb2', mod='#ece3cf', matiere='pierre', niveaux=[(3.4, 'pf'), (3.0, 'f')], balcon='filant', chapeau=True, denticules=True,
                   toit='mansarde', lucarnes='toutes'),
    'creme': dict(mur='#ece4d2', mod='#f6f1e6', matiere='pierre', niveaux=[(3.3, 'pf'), (3.0, 'f'), (2.4, 'a')], balcon='gardecorps', chapeau=True, denticules=True,
                  toit='mansarde', lucarnes='toutes'),
    'ocre': dict(mur='#e3c996', mod='#f0e4c9', volets='#6f8b85', niveaux=[(3.1, 'f'), (2.9, 'f')], fleurs=0.5, toit='tuiles'),
    'rose': dict(mur='#e4cfc2', mod='#f3e9e0', volets='#f1ece4', niveaux=[(3.2, 'pf'), (3.0, 'f')], balcon='gardecorps', fleurs=0.3,
                 toit='mansarde', lucarnes='milieu'),
    'perle': dict(mur='#d5d9d6', mod='#eef0ec', volets='#4f6078', niveaux=[(3.3, 'pf'), (3.1, 'pf'), (2.6, 'f')], balcon='gardecorps',
                  toit='mansarde', lucarnes='milieu'),
    'blanc': dict(mur='#efe9dc', mod='#ddd0b8', volets='#5f7355', niveaux=[(3.0, 'f'), (2.9, 'f'), (2.3, 'a')], fleurs=0.4, toit='tuiles'),
}


def fenetre(xa, xb, za, zb, genre, s, hasard):
    """Une fenêtre : l'embrasure, la menuiserie, les rideaux, l'encadrement, et selon le style volets, garde-corps, fleurs."""
    mur, mod = uni(s['mur'], 0.92, genre=s.get('matiere', 'crepi')), uni(s['mod'], 0.9)
    blanc = uni('#f4f1e9', 0.6, genre='boiserie')
    p = 0.16
    yf = Y0 + p
    HAUT.face([(xa, Y0, za), (xa, yf, za), (xa, yf, zb), (xa, Y0, zb)], mod)
    HAUT.face([(xb, Y0, za), (xb, Y0, zb), (xb, yf, zb), (xb, yf, za)], mod)
    HAUT.face([(xa, Y0, za), (xb, Y0, za), (xb, yf, za), (xa, yf, za)], mod)
    HAUT.face([(xa, Y0, zb), (xa, yf, zb), (xb, yf, zb), (xb, Y0, zb)], mod)
    # Derrière la vitre : l'ombre de la pièce, et souvent des rideaux ou un store.
    HAUT.face([(xa, yf + 0.05, za), (xb, yf + 0.05, za), (xb, yf + 0.05, zb), (xa, yf + 0.05, zb)], uni('#3a434e', 0.4))
    voile = uni(hasard.choice(['#efe9dd', '#e7e1d3', '#dcd6c8']), 0.95)
    tirage = hasard.random()
    yr = yf + 0.03
    w = xb - xa
    if tirage < 0.55:
        for cote, part in ((0, hasard.uniform(0.16, 0.36)), (1, hasard.uniform(0.16, 0.36))):
            x1, x2 = (xa, xa + w * part) if cote == 0 else (xb - w * part, xb)
            HAUT.face([(x1, yr, za), (x2, yr, za), (x2, yr, zb), (x1, yr, zb)], voile)
    elif tirage < 0.75:
        z1 = zb - (zb - za) * hasard.uniform(0.3, 0.6)
        HAUT.face([(xa, yr, z1), (xb, yr, z1), (xb, yr, zb), (xa, yr, zb)], voile)
    # Menuiserie
    y1, y2 = yf - 0.045, yf
    HAUT.boite(xa, xa + 0.055, y1, y2, za, zb, blanc, 'y+x-z-z+')
    HAUT.boite(xb - 0.055, xb, y1, y2, za, zb, blanc, 'y+x+z-z+')
    HAUT.boite(xa + 0.055, xb - 0.055, y1, y2, za, za + 0.07, blanc, 'y+x-x+z-')
    HAUT.boite(xa + 0.055, xb - 0.055, y1, y2, zb - 0.06, zb, blanc, 'y+x-x+z+')
    xm = (xa + xb) / 2
    HAUT.boite(xm - 0.028, xm + 0.028, y1, y2, za + 0.07, zb - 0.06, blanc, 'y+z-z+')
    for part in {'pf': (1 / 3, 2 / 3), 'f': (0.5,), 'a': ()}[genre]:
        z = za + (zb - za) * part
        HAUT.boite(xa + 0.055, xb - 0.055, y1 + 0.01, y2, z - 0.014, z + 0.014, blanc, 'y+x-x+')
    # Encadrement en pierre, appui
    b(xa - 0.13, xa, 0, 0.035, za, zb + 0.13, mod, 'y+z-', HAUT)
    b(xb, xb + 0.13, 0, 0.035, za, zb + 0.13, mod, 'y+z-', HAUT)
    b(xa, xb, 0, 0.035, zb, zb + 0.13, mod, 'y+x-x+', HAUT)
    b(xa - 0.19, xb + 0.19, 0, 0.09, za - 0.09, za, mod, 'y+', HAUT)
    if s.get('chapeau') and genre != 'a':
        b(xa - 0.2, xb + 0.2, 0, 0.1, zb + 0.13, zb + 0.2, mod, 'y+', HAUT)
        b(xm - 0.07, xm + 0.07, 0.035, 0.06, zb, zb + 0.13, mod, 'y+z+', HAUT)
    if genre == 'pf' and s.get('balcon') == 'gardecorps':
        garde_corps(xa - 0.08, xb + 0.08, za, 0.11)
    volets = s.get('volets')
    if volets and genre != 'a':
        mv = uni(volets, 0.8, genre='boiserie')
        lv = w / 2 - 0.01
        for x1, x2 in ((xa - 0.15 - lv, xa - 0.15), (xb + 0.15, xb + 0.15 + lv)):
            b(x1, x2, 0, 0.028, za, zb, mv, 'y+', HAUT)
            cadre(x1, x2, za, zb, 0.05, 0.016, mv, v0=0.028, maille=HAUT)
            n = max(3, int((zb - za - 0.1) / 0.17))
            for k in range(n):
                z = za + 0.07 + (zb - za - 0.14) * (k + 0.5) / n
                b(x1 + 0.05, x2 - 0.05, 0.028, 0.04, z - 0.03, z + 0.03, mv, 'y+x-x+', HAUT)
    if genre == 'f' and hasard.random() < s.get('fleurs', 0.0):
        b(xa + 0.04, xb - 0.04, 0.0, 0.19, za, za + 0.15, uni('#40464a', 0.7), 'y+z-', HAUT)
        for k in range(3):
            x = xa + w * (0.22 + 0.28 * k)
            feuillage(HAUT, (x, Y0 - 0.1, za + 0.19), 0.17, VERTS, graine=x * 5 + za, n=8, m=6, echelle=(1.15, 0.75, 0.7))
        fleurs(HAUT, (xm, Y0 - 0.1, za + 0.2), 0.3, hasard, nombre=8, hauteur=0.45)


def construire_etages(demi, s, graine, travees):
    """Les étages d'habitation et le toit, au-dessus d'une devanture."""
    hasard = random.Random(graine)
    mur, mod = uni(s['mur'], 0.92, genre=s.get('matiere', 'crepi')), uni(s['mod'], 0.9)
    z = H_BOUTIQUE
    premier_appui = None
    finesse(0.8)
    for i, (h, genre) in enumerate(s['niveaux']):
        ouvertures = []
        for x in travees:
            w = 0.95 if genre == 'a' else 1.06
            za, zb = {'pf': (z + 0.14, z + h - 0.62), 'f': (z + 0.92, z + h - 0.55), 'a': (z + 0.7, z + h - 0.5)}[genre]
            ouvertures.append((x - w / 2, x + w / 2, za, zb))
        mur_perce(HAUT, -demi, demi, z, z + h, ouvertures, mur)
        for ouverture in ouvertures:
            fenetre(*ouverture, genre, s, hasard)
        if i == 0:
            premier_appui = ouvertures[0][2]
        else:
            b(-demi, demi, 0, 0.06, z - 0.08, z + 0.08, mod, 'y+', HAUT)
        z += h
    H = z + 0.45
    mur_perce(HAUT, -demi, demi, z, H, [], mur)

    # Balcon filant au premier étage.
    if s.get('balcon') == 'filant':
        x1, x2, zb = -demi + 0.5, demi - 0.5, premier_appui
        b(x1, x2, 0, 0.72, zb - 0.14, zb, mod, 'y+', HAUT)
        b(x1 + 0.05, x2 - 0.05, 0, 0.66, zb - 0.2, zb - 0.14, mod, 'y+z+', HAUT)
        garde_corps(x1 + 0.03, x2 - 0.03, zb, 0.68, hauteur=1.0)
        for x in (x1 + 0.03, x2 - 0.03):
            for za, zc in ((zb + 0.05, zb + 0.08), (zb + 0.84, zb + 0.86), (zb + 1.0, zb + 1.035)):
                LUEURS.boite(x - 0.014, x + 0.014, Y0 - 0.68, Y0, za, zc, FER_FIN)
            for k in range(1, 6):
                y = Y0 - 0.68 * k / 6
                LUEURS.boite(x - 0.008, x + 0.008, y - 0.008, y + 0.008, zb + 0.08, zb + 1.0, FER_FIN, 'z-z+')

    # Chaînes d'angle, corniche.
    for x1, x2 in ((-demi, -demi + 0.32), (demi - 0.32, demi)):
        b(x1, x2, 0, 0.035, H_BOUTIQUE, H - 0.5, mod, 'y+z-z+', HAUT)
    b(-demi, demi, 0, 0.05, H - 0.5, H - 0.32, mod, 'y+z+', HAUT)
    if s.get('denticules'):
        n = int(2 * demi / 0.24)
        for k in range(n):
            x = -demi + (k + 0.5) * 2 * demi / n
            b(x - 0.055, x + 0.055, 0.05, 0.13, H - 0.42, H - 0.32, mod, 'y+z+', HAUT)
    b(-demi, demi, 0, 0.2, H - 0.32, H - 0.2, mod, 'y+z+', HAUT)
    b(-demi, demi, 0, 0.3, H - 0.2, H - 0.1, mod, 'y+z+', HAUT)
    b(-demi, demi, 0, 0.36, H - 0.1, H, mod, 'y+', HAUT)

    # Descente d'eau en zinc, au bord du lot.
    zinc = uni('#98a1a6', 0.45, 0.6, genre='zinc')
    HAUT.cylindre((demi - 0.16, Y0 - 0.09, H_BOUTIQUE + 0.02), (demi - 0.16, Y0 - 0.09, H - 0.5), 0.045, zinc, n=8, bouts=False)

    # Murs de côté, visibles quand le voisin est plus bas. Avec les toits, c'est ce qu'on voit le moins bien d'en bas.
    finesse(0.4)
    fond = Y0 + 5.0
    HAUT.face([(-demi, Y0, H_BOUTIQUE), (-demi, Y0, H), (-demi, fond, H), (-demi, fond, H_BOUTIQUE)], mur)
    HAUT.face([(demi, Y0, H_BOUTIQUE), (demi, fond, H_BOUTIQUE), (demi, fond, H), (demi, Y0, H)], mur)

    if s['toit'] == 'mansarde':
        ardoise = uni('#4c5562', 0.55, genre='ardoise')
        ya, yb, zb = Y0 - 0.2, Y0 + 0.8, H + 1.9
        HAUT.face([(-demi, ya, H), (demi, ya, H), (demi, yb, zb), (-demi, yb, zb)], ardoise)
        HAUT.face([(-demi, yb, zb), (demi, yb, zb), (demi, fond, zb + 0.7), (-demi, fond, zb + 0.7)], uni('#8f989d', 0.5, 0.5, genre='zinc'))
        HAUT.boite(-demi, demi, yb - 0.07, yb + 0.07, zb - 0.04, zb + 0.06, zinc)
        HAUT.face([(-demi, fond, H), (-demi, fond, zb + 0.7), (-demi, yb, zb), (-demi, Y0, H)], mur)
        HAUT.face([(demi, Y0, H), (demi, yb, zb), (demi, fond, zb + 0.7), (demi, fond, H)], mur)
        choix = travees if s.get('lucarnes') == 'toutes' else [x for x in travees if abs(x) < 2.5]
        for x in choix:
            lucarne(x, H, zinc, mod)
        z_souche = zb + 0.2
    else:
        tuile = uni('#b06a4c', 0.85, genre='tuile')
        ya, za = Y0 - 0.55, H + 0.02
        HAUT.face([(-demi, ya, za), (demi, ya, za), (demi, fond, za + 2.6), (-demi, fond, za + 2.6)], tuile)
        HAUT.face([(-demi, ya, za - 0.06), (-demi, Y0, za - 0.06), (demi, Y0, za - 0.06), (demi, ya, za - 0.06)], uni('#d9cdb8', 0.9))
        HAUT.boite(-demi, demi, ya - 0.02, ya, za - 0.14, za + 0.03, uni('#d9cdb8', 0.9))
        n = int(2 * demi / 0.6)
        for k in range(n + 1):
            x = -demi + 0.08 + (2 * demi - 0.16) * k / n
            HAUT.boite(x - 0.04, x + 0.04, ya + 0.03, Y0, za - 0.16, za - 0.06, uni('#8a6a4a', 0.8, genre='bois'), 'y+z+')
        HAUT.face([(-demi, fond, H), (-demi, fond, za + 2.6), (-demi, Y0, H)], mur)
        HAUT.face([(demi, Y0, H), (demi, fond, za + 2.6), (demi, fond, H)], mur)
        z_souche = H + 0.9

    # Souches de cheminée.
    brique = uni('#a9684f', 0.9, genre='brique')
    for x in ([-demi + 0.9, demi - 0.9] if demi > 5 else [demi - 0.9]):
        y = Y0 + 1.7
        HAUT.boite(x - 0.26, x + 0.26, y - 0.5, y + 0.5, z_souche - 0.9, z_souche + 1.1, brique, 'z-')
        HAUT.boite(x - 0.3, x + 0.3, y - 0.54, y + 0.54, z_souche + 1.1, z_souche + 1.17, mod)
        for dy in (-0.3, 0, 0.3):
            HAUT.cylindre((x, y + dy, z_souche + 1.17), (x, y + dy, z_souche + 1.5), 0.085, uni('#b5673f', 0.85), n=8, rayon2=0.07)
    finesse()
    finesse()
    return H


def lucarne(x, H, zinc, mod):
    """Petite fenêtre de toit, dans la pente du brisis."""
    y1, y2 = Y0 + 0.02, Y0 + 0.75
    z1, z2 = H + 0.3, H + 1.42
    HAUT.boite(x - 0.52, x + 0.52, y1, y2, z1, z2, mod, 'y+z-')
    HAUT.face([(x - 0.4, y1 - 0.004, z1 + 0.12), (x + 0.4, y1 - 0.004, z1 + 0.12), (x + 0.4, y1 - 0.004, z2 - 0.1), (x - 0.4, y1 - 0.004, z2 - 0.1)], uni('#3a434e', 0.4))
    blanc = uni('#f4f1e9', 0.6, genre='boiserie')
    HAUT.boite(x - 0.02, x + 0.02, y1 - 0.025, y1 - 0.004, z1 + 0.12, z2 - 0.1, blanc, 'y+')
    HAUT.boite(x - 0.4, x + 0.4, y1 - 0.025, y1 - 0.004, (z1 + z2) / 2, (z1 + z2) / 2 + 0.03, blanc, 'y+')
    # Petit toit à deux pentes
    HAUT.face([(x - 0.62, y1 - 0.08, z2), (x, y1 - 0.08, z2 + 0.34), (x, y2 + 0.3, z2 + 0.34), (x - 0.62, y2 + 0.3, z2)], zinc)
    HAUT.face([(x, y1 - 0.08, z2 + 0.34), (x + 0.62, y1 - 0.08, z2), (x + 0.62, y2 + 0.3, z2), (x, y2 + 0.3, z2 + 0.34)], zinc)
    HAUT.face([(x - 0.52, y1, z2), (x + 0.52, y1, z2), (x, y1, z2 + 0.29)], mod)


# ---------------------------------------------------------------- le style dessin : devantures et immeubles
#
# En style dessin, la rue n'imite plus une rue ancienne : des volumes simples, de grands aplats aux teintes de la
# charte Boutik, des fenêtres franches, et les formes du logo (l'arche, le point, le pas) pour seul ornement.
# Les portes et les vitrines restent aux mêmes endroits : l'intérieur des boutiques et les passages ne changent pas.

POLICE_DESSIN = 'Lexend-Bold.ttf'
TEINTES_DESSIN = ['#f3f3f1', '#e9dcff', '#f7ead6', '#dfe8f7', '#f3f3f1']      # les devantures des boutiques à louer
VITRE_DESSIN, REFLET_DESSIN = '#bcd6f7', '#e8f2ff'


def portique(couleur, r=0.75, large=0.28, haut=2.86, saillie=0.32, n=12):
    """Portique devant la porte d'une boutique ouverte : deux montants et une voûte en demi-cercle,
    la forme « arche » de la charte. C'est à lui qu'on voit de loin où l'on peut entrer."""
    mat = uni(couleur, 0.8)
    zc = 2.5 - r                       # naissance de la voûte : son sommet arrive en haut de la porte
    ya, yb, xe = Y0 - saillie, Y0, r + large
    BAS.boite(-xe, -r, ya, yb, 0, zc, mat, 'z-z+y+')
    BAS.boite(r, xe, ya, yb, 0, zc, mat, 'z-z+y+')
    BAS.boite(-xe, -r, ya, yb, zc, haut, mat, 'z-z+y+x+')
    BAS.boite(r, xe, ya, yb, zc, haut, mat, 'z-z+y+x-')
    BAS.face([(-xe, ya, haut), (xe, ya, haut), (xe, yb, haut), (-xe, yb, haut)], mat)
    arc = [(-r * math.cos(math.pi * k / n), zc + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    for (x1, z1), (x2, z2) in zip(arc, arc[1:]):
        BAS.face([(x1, ya, z1), (x2, ya, z2), (x2, ya, haut), (x1, ya, haut)], mat)       # le devant
        BAS.face([(x1, ya, z1), (x1, yb, z1), (x2, yb, z2), (x2, ya, z2)], mat)           # le dessous de la voûte
    obstacle(-xe, -r, ya, yb)
    obstacle(r, xe, ya, yb)


def enseigne_ronde(x, d):
    """Enseigne en drapeau du style dessin : un disque (le « point » de la charte), lisible en marchant dans la rue."""
    yc, zc = Y0 - 0.62, 3.22
    BAS.boite(x - 0.015, x + 0.015, Y0 - 0.3, Y0, zc - 0.02, zc + 0.02, uni(BK_NUIT, 0.8), 'y+')
    BAS.cylindre((x - 0.012, yc, zc), (x + 0.012, yc, zc), 0.37, uni(BK_NUIT, 0.8), n=28)
    BAS.cylindre((x - 0.022, yc, zc), (x + 0.022, yc, zc), 0.33, uni(d['couleur'], 0.8), n=28)
    for sens in (-1, 1):
        xs = x + sens * 0.025
        if d.get('logo'):
            image = lire_image(os.path.join(MARQUE, d['logo']))
            l, h = 0.2, 0.2 * image.size[1] / image.size[0]
            coins = [(xs, yc + sens * l, zc - h), (xs, yc - sens * l, zc - h), (xs, yc - sens * l, zc + h), (xs, yc + sens * l, zc + h)]
            LOGOS.face(coins, matiere_logo(image), uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
        else:
            mots = d['texte'].split(' ')
            taille = min(0.14, 0.8 / max(len(mot) for mot in mots))
            texte('\n'.join(mots), taille, (xs, yc, zc), d['encre'], d['police'], tourne=sens * math.pi / 2, interligne=0.95)


def construire_devanture_dessin(demi, d):
    """Rez-de-chaussée du style dessin : des aplats, de grandes vitrines au cadre bleu nuit, le nom en grand.
    Une boutique ouverte a en plus son portique en arche, ses stores violets, son enseigne ronde et son chevalet."""
    mc, nuit = uni(d['couleur'], 0.8), uni(BK_NUIT, 0.8)
    pile = 0.95 if demi > 5 else 0.5
    xf = demi - pile                                   # bord extérieur des vitrines

    # Les pleins, avec un filet bleu nuit au ras du sol.
    for x1, x2 in ((-demi, -xf), (-1.45, -0.75), (0.75, 1.45), (xf, demi)):
        b(x1, x2, -EP, 0, 0, 2.7, mc, 'z-z+')
        b(x1, x2, 0, 0.03, 0, 0.12, nuit, 'y+z-')

    # Les vitrines : une allège, un cadre, un seul montant au milieu.
    for sens in (-1, 1):
        xa, xb = sorted((sens * 1.45, sens * xf))
        b(xa, xb, -EP, 0, 0, 0.55, mc, 'z-x-x+')
        b(xa, xb, 0, 0.03, 0, 0.12, nuit, 'y+z-x-x+')
        v1, v2 = -0.16, -0.10
        b(xa, xb, v1, v2, 0.55, 0.62, nuit, 'x-x+z-')
        b(xa, xb, v1, v2, 2.63, 2.7, nuit, 'x-x+z+')
        b(xa, xa + 0.06, v1, v2, 0.62, 2.63, nuit, 'x-z-z+')
        b(xb - 0.06, xb, v1, v2, 0.62, 2.63, nuit, 'x+z-z+')
        xm = (xa + xb) / 2
        b(xm - 0.025, xm + 0.025, v1, v2, 0.62, 2.63, nuit, 'z-z+')
        VITRES.face([(xa, Y0 + 0.13, 0.55), (xb, Y0 + 0.13, 0.55), (xb, Y0 + 0.13, 2.7), (xa, Y0 + 0.13, 2.7)], VERRE)

    # Au-dessus : le linteau de la porte, le bandeau qui porte le nom, un filet bleu nuit pour le fermer.
    b(-0.75, 0.75, -EP, 0, 2.5, 2.7, mc, 'x-x+z+')
    b(-demi, demi, -EP, 0, 2.7, H_BOUTIQUE, mc, 'z+')
    b(-demi, demi, 0, 0.1, H_BOUTIQUE - 0.12, H_BOUTIQUE, nuit, 'y+')
    BAS.boite(-0.75, 0.75, Y0 - 0.05, Y0 + EP, 0, 0.02, uni(BK_BLANC, 0.8), 'z-')

    # La porte : deux battants vitrés, ouverts vers l'intérieur ou fermés.
    if d['ouverte']:
        for sens in (-1, 1):
            xa, xb = sorted((sens * 0.71, sens * 0.75))
            ya, yb = Y0 + EP, Y0 + EP + 0.72
            BAS.boite(xa, xb, ya, ya + 0.07, 0.02, 2.46, nuit)
            BAS.boite(xa, xb, yb - 0.07, yb, 0.02, 2.46, nuit)
            BAS.boite(xa, xb, ya + 0.07, yb - 0.07, 0.02, 0.24, nuit, 'y-y+')
            BAS.boite(xa, xb, ya + 0.07, yb - 0.07, 2.38, 2.46, nuit, 'y-y+')
            xm = (xa + xb) / 2
            VITRES.face([(xm, ya + 0.07, 0.24), (xm, yb - 0.07, 0.24), (xm, yb - 0.07, 2.38), (xm, ya + 0.07, 2.38)], VERRE)
    else:
        ya, yb = Y0 + 0.1, Y0 + 0.15
        for xa, xb in ((-0.75, 0), (0, 0.75)):
            BAS.boite(xa, xa + 0.07, ya, yb, 0.02, 2.5, nuit)
            BAS.boite(xb - 0.07, xb, ya, yb, 0.02, 2.5, nuit)
            BAS.boite(xa + 0.07, xb - 0.07, ya, yb, 0.02, 0.26, nuit, 'x-x+')
            BAS.boite(xa + 0.07, xb - 0.07, ya, yb, 2.42, 2.5, nuit, 'x-x+')
        VITRES.face([(-0.75, Y0 + 0.125, 0.26), (0.75, Y0 + 0.125, 0.26), (0.75, Y0 + 0.125, 2.42), (-0.75, Y0 + 0.125, 2.42)], VERRE)
        for x in (-0.1, 0.07):
            BAS.boite(x, x + 0.03, ya - 0.05, ya - 0.02, 0.95, 1.25, nuit)

    texte(d['texte'], d['taille'], (0, Y0 - 0.05, 3.2), d['encre'], d['police'], espacement=d.get('espacement', 1.0))
    if not d['ouverte']:
        return

    portique(BK_BLANC)
    enseigne_ronde(-(xf + pile / 2), d)
    for x in (-1.52, 1.52):
        pot_de_buis(x, Y0 - 0.36)
    for sens in (-1, 1):
        xa, xb = sorted((sens * 1.45, sens * xf))
        store(xa + 0.05, xb - 0.05)
    chevalet(2.6, Y0 - 0.75, BK_VERT)


# Six immeubles du style dessin. niveaux : la hauteur de chaque étage. baie : la forme des fenêtres
# (large = un grand rectangle, arche = un rectangle coiffé d'un demi-cercle, ronde = un hublot).
# toit : plat, ou « pas » (deux blocs en marches, le « pas » de la charte). Les autres mots sont de petits ajouts.
STYLES_DESSIN = {
    'blanc': dict(mur='#f3f3f1', accent=BK_VIOLET, niveaux=[3.3, 3.1], baie='large', toit='pas', auvents=True),
    'violet': dict(mur='#ece3ff', accent=BK_NUIT, niveaux=[3.2, 3.0, 3.0], baie='arche', toit='plat', points=True),
    'sable': dict(mur='#f7e7cf', accent=BK_ORANGE, niveaux=[3.4, 3.0], baie='ronde', toit='plat', bandes=True),
    'ciel': dict(mur='#d6e4f8', accent=BK_VIOLET, niveaux=[3.1, 3.0, 2.8], baie='large', toit='plat', bacs=True),
    'nuit': dict(mur='#2b3350', accent=BK_VERT, niveaux=[3.3, 3.1], baie='arche', toit='pas', bandes=True),
    'creme': dict(mur='#fbf3e3', accent=BK_VIOLET, niveaux=[3.2, 3.0, 2.9], baie='ronde', toit='plat', points=True),
}


def baie_dessin(contour, mur, vitre, p=0.14):
    """Une fenêtre du style dessin : son embrasure et sa vitre, un aplat bleu.
    contour : ses points (x, z), dans le sens inverse des aiguilles d'une montre vus de la rue."""
    yf = Y0 + p
    for (ax, az), (bx, bz) in zip(contour, contour[1:] + contour[:1]):
        HAUT.face([(ax, Y0, az), (bx, Y0, bz), (bx, yf, bz), (ax, yf, az)], mur)
    HAUT.face([(x, yf, z) for x, z in contour], vitre)


def reflet_dessin(xa, xb, za, zb, p=0.14):
    """Un reflet en biais sur une vitre : une bande plus claire."""
    w, y = xb - xa, Y0 + p - 0.012
    HAUT.face([(xa + 0.2 * w, y, za), (xa + 0.38 * w, y, za), (xa + 0.72 * w, y, zb), (xa + 0.54 * w, y, zb)], uni(REFLET_DESSIN, 0.5))


def demi_cercle(cx, cz, r, n, bas=False):
    """Les points d'un demi-cercle : par le haut de droite à gauche, ou par le bas de gauche à droite."""
    s = -1 if bas else 1
    return [(cx + s * r * math.cos(math.pi * k / n), cz + s * r * math.sin(math.pi * k / n)) for k in range(n + 1)]


def pans_arrondis(x, cz, r, n, mur, haut=None, bas=None):
    """Le mur entre un demi-cercle et le bord droit du rectangle percé autour de lui : une seule grande face.
    (Des lamelles, ou un sommet ajouté au milieu du bord, laissaient des points sombres le long du raccord.)"""
    if haut is not None:
        arc = demi_cercle(x, cz, r, n)                    # de droite à gauche, par le haut
        HAUT.face([(px, Y0, pz) for px, pz in [(x + r, haut), (x - r, haut)] + arc[::-1]], mur)
    if bas is not None:
        arc = demi_cercle(x, cz, r, n, bas=True)          # de gauche à droite, par le bas
        HAUT.face([(px, Y0, pz) for px, pz in [(x - r, bas), (x + r, bas)] + arc[::-1]], mur)


def construire_etages_dessin(demi, s, graine, travees):
    """Les étages d'un immeuble du style dessin, au-dessus d'une devanture : un grand aplat, des fenêtres franches,
    un toit plat ou en marches."""
    hasard = random.Random(graine)
    mur, accent, vitre = uni(s['mur'], 0.9), uni(s['accent'], 0.85), uni(VITRE_DESSIN, 0.5)
    filet = accent if s['mur'] == '#2b3350' else uni(BK_NUIT, 0.8)
    n = 10
    z = H_BOUTIQUE
    finesse(0.8)
    for i, h in enumerate(s['niveaux']):
        ouvertures = []
        for x in travees:
            if s['baie'] == 'large':
                xa, xb, za, zb = x - 0.85, x + 0.85, z + 0.8, z + h - 0.55
                ouvertures.append((xa, xb, za, zb))
                baie_dessin([(xa, za), (xb, za), (xb, zb), (xa, zb)], mur, vitre)
                reflet_dessin(xa, xb, za, zb)
                b(xa - 0.1, xb + 0.1, 0, 0.12, za - 0.1, za, accent, 'y+', HAUT)
                if s.get('auvents'):
                    b(xa - 0.1, xb + 0.1, 0, 0.5, zb + 0.06, zb + 0.13, accent, 'y+', HAUT)
                if s.get('bacs') and hasard.random() < 0.6:
                    b(xa + 0.05, xb - 0.05, 0.12, 0.34, za - 0.1, za + 0.16, uni(BK_BLANC, 0.8), 'y+', HAUT)
                    for k in range(3):
                        xk = xa + (xb - xa) * (0.2 + 0.3 * k)
                        feuillage(HAUT, (xk, Y0 - 0.23, za + 0.27), 0.2, VERTS, graine=xk * 5 + za, n=8, m=6, echelle=(1.25, 0.8, 0.75), bosses=0.06)
            elif s['baie'] == 'arche':
                r = 0.62
                za, cz = z + 0.8, z + h - 0.55 - r
                ouvertures.append((x - r, x + r, za, cz + r + 0.1))
                arc = demi_cercle(x, cz, r, n)
                baie_dessin([(x - r, za), (x + r, za)] + arc[1:-1] + [(x - r, cz)], mur, vitre)
                pans_arrondis(x, cz, r, n, mur, haut=cz + r + 0.1)
                reflet_dessin(x - r, x + r, za, cz)
                b(x - r - 0.1, x + r + 0.1, 0, 0.12, za - 0.1, za, accent, 'y+', HAUT)
            else:
                r, cz = 0.7, z + h / 2 + 0.12
                ouvertures.append((x - r, x + r, cz - r - 0.1, cz + r + 0.1))
                haut_, bas_ = demi_cercle(x, cz, r, n), demi_cercle(x, cz, r, n, bas=True)
                baie_dessin(haut_[:-1] + bas_[:-1], mur, vitre)
                pans_arrondis(x, cz, r, n, mur, haut=cz + r + 0.1, bas=cz - r - 0.1)
        mur_perce(HAUT, -demi, demi, z, z + h, ouvertures, mur)
        if i and s.get('bandes'):
            b(-demi, demi, 0, 0.05, z - 0.07, z + 0.07, accent, 'y+', HAUT)
        z += h
    H = z + (0.95 if s.get('points') else 0.5)
    mur_perce(HAUT, -demi, demi, z, H, [], mur)
    if s.get('points'):
        # Une ligne de points sous le toit.
        nombre = int(2 * demi / 1.3)
        for k in range(nombre):
            x = -demi + (k + 0.5) * 2 * demi / nombre
            HAUT.cylindre((x, Y0 - 0.035, z + 0.4), (x, Y0, z + 0.4), 0.17, accent, n=16)
    b(-demi, demi, 0, 0.12, H - 0.16, H, filet, 'y+', HAUT)

    # Murs de côté et toit : ce qu'on voit le moins bien d'en bas.
    finesse(0.4)
    fond = Y0 + 5.0
    HAUT.face([(-demi, Y0, H_BOUTIQUE), (-demi, Y0, H), (-demi, fond, H), (-demi, fond, H_BOUTIQUE)], mur)
    HAUT.face([(demi, Y0, H_BOUTIQUE), (demi, fond, H_BOUTIQUE), (demi, fond, H), (demi, Y0, H)], mur)
    HAUT.face([(-demi, Y0, H), (demi, Y0, H), (demi, fond, H), (-demi, fond, H)], mur)
    if s['toit'] == 'pas':
        # Deux blocs en marches au-dessus de la façade, du côté tiré au sort.
        sens = hasard.choice((-1, 1))
        for part1, part2, haut in ((0.0, 0.36, 1.5), (0.36, 0.68, 0.75)):
            x1, x2 = sorted((sens * (demi - 2 * demi * part1), sens * (demi - 2 * demi * part2)))
            HAUT.boite(x1, x2, Y0, fond, H, H + haut, mur, 'z-')
            b(x1, x2, 0, 0.12, H + haut - 0.16, H + haut, filet, 'y+', HAUT)
    finesse()
    finesse()
    return H


def lampadaire_dessin(x, y):
    """Lampadaire du style dessin : un mât bleu nuit et un globe, le « point » de la charte."""
    nuit = uni(BK_NUIT, 0.8)
    with repere(place(x, y)):
        BAS.tour([(0.17, 0), (0.17, 0.08), (0.065, 0.14), (0.05, 3.2), (0.11, 3.24), (0.11, 3.3)], nuit, n=12)
        LUEURS.boule((0, 0, 3.58), 0.3, lueur('#fff6dd', 1.5), n=14, m=9)
        obstacle(-0.17, 0.17, -0.17, 0.17)


def banc_dessin(x, y, angle):
    """Banc du style dessin : une dalle claire posée sur deux blocs bleu nuit."""
    with repere(place(x, y, angle)):
        BAS.boite(-0.27, 0.27, -0.9, 0.9, 0.36, 0.47, uni(BK_BLANC, 0.8))
        for ys in (-0.6, 0.6):
            BAS.boite(-0.2, 0.2, ys - 0.12, ys + 0.12, 0, 0.36, uni(BK_NUIT, 0.8), 'z-z+')
        obstacle(-0.4, 0.3, -0.9, 0.9)


# ---------------------------------------------------------------- les lots

NEUTRES = ['#b9b4a6', '#a9afae', '#bdb2a0', '#aeb1a4', '#b3aca6']


def construire_lot(x, y, angle, numero, style, boutique=None, demi=LOT / 2, travees=(-3.9, -1.3, 1.3, 3.9)):
    global LOCAL_EN_COURS
    with repere(place(x, y, angle)):
        # Un local à louer de pleine largeur, en style dessin : une boutique pourra s'y installer.
        a_louer = DESSIN and not boutique and demi == LOT / 2
        if a_louer:
            LOCAUX.append((numero, BAS.pile[-1].copy()))
            LOCAL_EN_COURS = numero
        if boutique:
            fiche = FICHES[boutique['id']]
            d = dict(couleur=fiche.get('devanture', boutique['accent']), ouverte=True, texte=fiche.get('enseigne', boutique['nom']), police=fiche['police'],
                     taille=fiche.get('taille_devanture', 0.55), espacement=fiche.get('espacement_devanture', 1.0),
                     encre=fiche.get('encre_enseigne', '#f7f3ec'), logo=fiche.get('logo_clair'))
            construire_fantome(fiche['mur'])
        else:
            d = dict(couleur=NEUTRES[numero % len(NEUTRES)], ouverte=False, texte='Votre boutique ici', police='DMSerifDisplay-Italic.ttf',
                     taille=0.42, encre='#f4f1ea')
            if DESSIN:
                d.update(couleur=TEINTES_DESSIN[numero % len(TEINTES_DESSIN)], police=POLICE_DESSIN, taille=0.36, encre=BK_NUIT)
            construire_coquille(demi)
        construire_devanture(demi, d)
        LOCAL_EN_COURS = None
        if DESSIN:
            construire_etages_dessin(demi, STYLES_DESSIN[style], numero * 7 + 3, travees)
        else:
            construire_etages(demi, STYLES[style], numero * 7 + 3, travees)


ouvertes = list(BOUTIQUES)
ordre = {'gauche': ['ocre', 'pierre', 'perle', 'rose', 'creme', 'blanc'], 'droite': ['blanc', 'rose', 'creme', 'ocre', 'perle', 'pierre']}
if DESSIN:
    ordre = {'gauche': ['sable', 'blanc', 'violet', 'ciel', 'nuit', 'creme'], 'droite': ['ciel', 'creme', 'sable', 'violet', 'blanc', 'sable']}
numero = 0
X_LOT = LARGEUR_RUE / 2 + 4.25
for k in range(LOTS_PAR_COTE):
    yc = Y_DEBUT + LOT * (k + 0.5)
    ouverte = k in (1, 2)
    construire_lot(-X_LOT, yc, math.pi / 2, numero, ordre['gauche'][k], ouvertes.pop(0) if ouverte else None)
    construire_lot(X_LOT, yc, -math.pi / 2, numero + 1, ordre['droite'][k], ouvertes.pop(0) if ouverte else None)
    numero += 2
# Un immeuble ferme la rue à chaque bout : plus étroit, trois fenêtres par étage.
construire_lot(0, Y_FIN + 4.25, 0, numero, 'violet' if DESSIN else 'creme', demi=3.5, travees=(-2.2, 0, 2.2))
construire_lot(0, Y_DEBUT - 4.25, math.pi, numero + 1, 'blanc' if DESSIN else 'pierre', demi=3.5, travees=(-2.2, 0, 2.2))


# ---------------------------------------------------------------- le sol

# Le sol est fait de deux choses : une teinte de base, la même partout, et une image qui se répète
# et ne porte que le dessin des pierres (chaque pierre un peu plus ou un peu moins sombre, les joints).
# Sur le site, la teinte est dans l'image de lumière et le dessin vient par-dessus.
TEINTE_SOL = '#e0d6c3'


def matiere_sol(nom, image):
    mat = matiere_image(nom, image, 0.85, repete=True)
    arbre = mat.node_tree
    tex = next(n for n in arbre.nodes if n.type == 'TEX_IMAGE')
    teinte = arbre.nodes.new('ShaderNodeMix')
    teinte.data_type = 'RGBA'
    teinte.blend_type = 'MULTIPLY'
    teinte.inputs['Factor'].default_value = 1.0
    teinte.inputs['B'].default_value = lin(TEINTE_SOL)
    arbre.links.new(tex.outputs['Color'], teinte.inputs['A'])
    arbre.links.new(teinte.outputs['Result'], principal(mat).inputs['Base Color'])
    return mat


def image_paves():
    """Dessin des pavés : des rangs décalés, chaque pierre a son ton. L'image se répète tous les 2,4 m."""
    hasard = np.random.default_rng(7)
    t = 1024
    px = np.zeros((t, t, 3), dtype=np.float32)
    rangs, par_rang = 16, 8
    h, l = t // rangs, t // par_rang
    base = np.ones(3, dtype=np.float32)
    for r in range(rangs):
        decal = (l // 2) * (r % 2)
        for c in range(par_rang):
            ton = base * hasard.uniform(0.86, 1.0) * np.array([1.0, hasard.uniform(0.98, 1.0), hasard.uniform(0.95, 1.0)], dtype=np.float32)
            xs = (np.arange(c * l, (c + 1) * l) + decal) % t
            px[r * h:(r + 1) * h, xs] = ton
    px *= hasard.uniform(0.94, 1.0, (t, t, 1)).astype(np.float32)
    # Les joints
    joint = np.ones((t, t), dtype=np.float32)
    for r in range(rangs):
        joint[r * h:r * h + 3, :] = 0.7
        decal = (l // 2) * (r % 2)
        for c in range(par_rang):
            x = (c * l + decal) % t
            joint[r * h:(r + 1) * h, x:x + 3] = 0.7
    px *= joint[..., None]
    # Blender garde les couleurs en valeurs linéaires : on repasse en valeurs d'écran pour le fichier.
    ecran = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.clip(px, 0, 1) ** (1 / 2.4) - 0.055)
    return enregistrer_image('paves', np.concatenate([ecran, np.ones((t, t, 1), dtype=np.float32)], axis=-1), os.path.join(TEXTURES, 'rue-paves.png'))


def image_dalles():
    """Grandes dalles du caniveau et des bordures : une dalle et son joint."""
    hasard = np.random.default_rng(11)
    l, h = 512, 128
    px = np.empty((h, l, 3), dtype=np.float32)
    base = np.array(lin('#c4baa6')[:3], dtype=np.float32) / np.array(lin(TEINTE_SOL)[:3], dtype=np.float32)
    for c in range(4):
        px[:, c * 128:(c + 1) * 128] = base * hasard.uniform(0.9, 1.0)
    px *= hasard.uniform(0.95, 1.0, (h, l, 1)).astype(np.float32)
    for c in range(4):
        px[:, c * 128:c * 128 + 3] *= 0.7
    ecran = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.clip(px, 0, 1) ** (1 / 2.4) - 0.055)
    return enregistrer_image('dalles', np.concatenate([ecran, np.ones((h, l, 1), dtype=np.float32)], axis=-1), os.path.join(TEXTURES, 'rue-dalles.png'))


PAVES = matiere_sol('tirage paves', image_paves())
DALLES = matiere_sol('tirage dalles', image_dalles())
BORD = LARGEUR_RUE / 2 + EP + 0.01
# Le sol est découpé par longueur de lot : de grands morceaux égaux se rangent mieux dans l'image de lumière.
for k in range(LOTS_PAR_COTE):
    y1, y2 = Y_DEBUT + LOT * k, Y_DEBUT + LOT * (k + 1)
    if k == 0:
        y1 -= EP + 0.01
    if k == LOTS_PAR_COTE - 1:
        y2 += EP + 0.01
    if DESSIN:
        # Un seul morceau par lot : en style dessin le sol est d'une seule couleur, et le moindre raccord se verrait au trait.
        SOL.face([(-BORD, y1, 0), (BORD, y1, 0), (BORD, y2, 0), (-BORD, y2, 0)], PAVES, uv=[(-BORD / 2.4, y1 / 2.4), (BORD / 2.4, y1 / 2.4), (BORD / 2.4, y2 / 2.4), (-BORD / 2.4, y2 / 2.4)])
        continue
    for x1, x2 in ((-3.2, -0.17), (0.17, 3.2)):
        SOL.face([(x1, y1, 0), (x2, y1, 0), (x2, y2, 0), (x1, y2, 0)], PAVES, uv=[(x1 / 2.4, y1 / 2.4), (x2 / 2.4, y1 / 2.4), (x2 / 2.4, y2 / 2.4), (x1 / 2.4, y2 / 2.4)])
    for x1, x2 in ((-BORD, -3.2), (-0.17, 0.17), (3.2, BORD)):
        # Les dalles sont posées dans le sens de la rue.
        SOL.face([(x1, y1, 0), (x2, y1, 0), (x2, y2, 0), (x1, y2, 0)], DALLES, uv=[(y1 / 2.4, 0), (y1 / 2.4, 1), (y2 / 2.4, 1), (y2 / 2.4, 0)])


# ---------------------------------------------------------------- le mobilier

ARBRES = []     # le pied de chaque arbre, pour le site : c'est là que le vent agite le feuillage


def arbre(x, y, graine):
    hasard = random.Random(graine)
    ARBRES.append((round(x, 3), round(-y, 3)))      # dans le repère du site : x, z
    with repere(place(x, y, hasard.uniform(0, 6.28))):
        if DESSIN:
            # Le pied de l'arbre : un rond bleu nuit, tout simple.
            BAS.tour([(0.72, 0), (0.72, 0.03)], uni(BK_NUIT, 0.8), n=24)
        else:
            # Grille d'arbre en fonte, autour du pied.
            BAS.face([(-0.65, -0.65, 0.006), (0.65, -0.65, 0.006), (0.65, 0.65, 0.006), (-0.65, 0.65, 0.006)], uni('#3a332c', 1.0))
            for a, c in ((0.65, 0.57), (0.5, 0.42), (0.35, 0.27)):
                for x1, x2, y1, y2 in ((-a, a, -a, -c), (-a, a, c, a), (-a, -c, -c, c), (c, a, -c, c)):
                    BAS.boite(x1, x2, y1, y2, 0, 0.014, FER, 'z-')
            for k in range(4):
                with repere(Matrix.Rotation(k * math.pi / 2, 4, 'Z')):
                    BAS.boite(-0.02, 0.02, 0.24, 0.6, 0, 0.014, FER, 'z-')
        ecorce = uni('#6d5c4b', 0.95, genre='ecorce')
        BAS.tour([(0.15, 0), (0.115, 0.25), (0.095, 1.4), (0.085, 2.75)], ecorce, n=10)
        sommet = (0.0, 0.0, 2.7)
        for bx, by, bz in ((0.7, 0.2, 3.85), (-0.65, -0.3, 3.95), (0.1, -0.65, 4.0), (-0.1, 0.7, 4.1), (0.1, 0.05, 4.6)):
            BAS.cylindre(sommet, (bx, by, bz), 0.06, ecorce, n=6, rayon2=0.03, bouts=False)
        e = hasard.uniform(0.93, 1.06)
        for i, (bx, by, bz, r) in enumerate(((0, 0, 4.45, 1.15), (0.75, 0.2, 4.05, 0.8), (-0.7, -0.3, 4.15, 0.85), (0.15, -0.7, 4.2, 0.75),
                                             (-0.1, 0.75, 4.3, 0.8), (0.2, 0.1, 5.25, 0.85), (-0.5, 0.4, 4.95, 0.7), (0.55, -0.35, 4.9, 0.7))):
            finesse(0.6)
            feuillage(FEUILLES, (bx * e, by * e, 2.7 + (bz - 2.7) * e), r * e, VERTS, graine=graine * 3.1 + i, n=18, m=12, bosses=0.11)
            finesse()
        obstacle(-0.2, 0.2, -0.2, 0.2)


def lampadaire(x, y, graine):
    if DESSIN:
        return lampadaire_dessin(x, y)
    hasard = random.Random(graine)
    with repere(place(x, y)):
        BAS.tour([(0.17, 0), (0.17, 0.06), (0.13, 0.1), (0.13, 0.42), (0.15, 0.46), (0.15, 0.5), (0.09, 0.58)], FER, n=8, lisse=False)
        BAS.tour([(0.09, 0.58), (0.075, 0.9), (0.088, 0.94), (0.088, 0.98), (0.06, 1.04), (0.045, 3.0), (0.07, 3.04), (0.07, 3.1), (0.04, 3.16), (0.04, 3.3),
                  (0.12, 3.32), (0.12, 3.35)], FER, n=10)
        # La lanterne : une cage de verre qui s'évase, un chapeau, une pointe.
        LUEURS.tour([(0.1, 3.35), (0.18, 3.8)], lueur('#fff0cf', 1.5), n=4, lisse=False, decalage=math.pi / 4)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            BAS.cylindre((0.105 * math.cos(a), 0.105 * math.sin(a), 3.35), (0.185 * math.cos(a), 0.185 * math.sin(a), 3.8), 0.009, FER, n=4, bouts=False)
        BAS.tour([(0.24, 3.8), (0.25, 3.83), (0.06, 4.02), (0.03, 4.05), (0.04, 4.09), (0.0, 4.15)], FER, n=4, lisse=False, decalage=math.pi / 4)
        # Deux bras, une suspension fleurie à chacun.
        for sens in (-1, 1):
            BAS.fil([(0, 0, 2.62), (0, sens * 0.2, 2.8), (0, sens * 0.48, 2.84), (0, sens * 0.55, 2.78)], 0.014, FER, n=5)
            BAS.cylindre((0, sens * 0.55, 2.78), (0, sens * 0.55, 2.6), 0.005, FER, n=4, bouts=False)
            BAS.boule((0, sens * 0.55, 2.47), 0.17, uni('#3b4043', 0.7, genre='fonte'), n=10, m=6, echelle=(1, 1, 0.8))
            feuillage(BAS, (0, sens * 0.55, 2.56), 0.24, VERTS, graine=graine + sens, n=10, m=7, echelle=(1, 1, 0.7))
            fleurs(BAS, (0, sens * 0.55, 2.56), 0.26, hasard, nombre=9, hauteur=0.55)
        obstacle(-0.17, 0.17, -0.17, 0.17)


def banc(x, y, angle):
    """Banc à lattes de bois sur piètement en fonte. Il regarde vers les X positifs de son repère."""
    if DESSIN:
        return banc_dessin(x, y, angle)
    bois = uni('#a67c52', 0.7, genre='bois')
    with repere(place(x, y, angle)):
        for k in range(4):
            xs = -0.2 + k * 0.125
            BAS.boite(xs, xs + 0.1, -0.85, 0.85, 0.43, 0.46, bois)
        with repere(Matrix.Translation((-0.25, 0, 0.5)) @ Matrix.Rotation(math.radians(-14), 4, 'Y')):
            for k in range(3):
                zs = 0.02 + k * 0.125
                BAS.boite(-0.015, 0.015, -0.85, 0.85, zs, zs + 0.1, bois)
        for ys in (-0.7, 0.7):
            BAS.boite(-0.24, -0.19, ys - 0.025, ys + 0.025, 0, 0.43, FER, 'z-')
            BAS.boite(0.2, 0.25, ys - 0.025, ys + 0.025, 0, 0.43, FER, 'z-')
            BAS.boite(-0.24, 0.25, ys - 0.025, ys + 0.025, 0.39, 0.43, FER)
            with repere(Matrix.Translation((-0.25, 0, 0.46)) @ Matrix.Rotation(math.radians(-14), 4, 'Y')):
                BAS.boite(-0.05, -0.015, ys - 0.025, ys + 0.025, 0, 0.44, FER)
            BAS.boite(-0.3, 0.26, ys - 0.03, ys + 0.03, 0.64, 0.67, FER)
            BAS.boite(0.2, 0.25, ys - 0.025, ys + 0.025, 0.43, 0.64, FER, 'z-z+')
        obstacle(-0.4, 0.3, -0.9, 0.9)


def corbeille(x, y):
    with repere(place(x, y)):
        gris = uni(BK_NUIT if DESSIN else '#3b4043', 0.6, genre='fonte')
        BAS.tour([(0.05, 0), (0.05, 0.12), (0.19, 0.14), (0.21, 0.8), (0.225, 0.8), (0.225, 0.84), (0.19, 0.84)], gris, n=14)
        BAS.tour([(0.19, 0.82), (0.0, 0.81)], uni('#1c1e20', 0.9), n=14, lisse=False)
        obstacle(-0.22, 0.22, -0.22, 0.22)


def guirlande(y, hauteur=5.75, fleche=0.5):
    """Guirlande d'ampoules tendue d'une façade à l'autre."""
    n = 14
    points = [(-3.5 + 7.0 * k / n, y, hauteur - fleche * 4 * (k / n) * (1 - k / n)) for k in range(n + 1)]
    LUEURS.fil(points, 0.007, lueur('#34352f'), n=3)
    for px, py, pz in points[1:-1]:
        LUEURS.boule((px, py, pz - 0.07), 0.042, lueur('#fff0cf', 1.2), n=6, m=4, echelle=(1, 1, 1.25))


# Un arbre à chaque limite de lot, en alternant les côtés ; un lampadaire en face.
# Rien à la première limite : c'est là qu'on arrive, la vue reste dégagée.
for n, y in enumerate(range(1, LOTS_PAR_COTE - 1), start=1):
    cote = 1 if n % 2 == 0 else -1
    arbre(cote * 1.7, LOT * y, graine=n)
    lampadaire(-cote * 2.4, LOT * y - 0.2, graine=n)
banc(0.75, 2.9, 0)
banc(-0.75, 12.9, math.pi)
banc(0.75, 28.9, 0)
banc(-0.75, 39.5, math.pi)
corbeille(0.75, 4.25)
corbeille(-0.75, 38.15)
for k in range(LOTS_PAR_COTE):
    yc = Y_DEBUT + LOT * (k + 0.5)
    for dy in (-2.6, 2.6):
        (fanions if DESSIN else guirlande)(yc + dy)
if DESSIN:
    # Une jardinière devant chaque boutique à louer, sous une vitrine : la porte reste libre,
    # pour le jour où une boutique s'y installe.
    for k in (0, 3, 4, 5):
        yc = Y_DEBUT + LOT * (k + 0.5)
        jardiniere(-3.08, yc + 2.9, k)
        jardiniere(3.08, yc - 2.9, k + 10)

OBJETS = {maille.nom: maille.creer() for maille in TOUTES}
for matrice, (largeur, profondeur), puissance in LUMIERES:
    donnees = bpy.data.lights.new('Plafonnier', 'AREA')
    donnees.shape = 'RECTANGLE'
    donnees.size, donnees.size_y = largeur, profondeur
    donnees.energy = puissance
    donnees.color = lin('#fff3e2')[:3]
    plafonnier = bpy.data.objects.new('Plafonnier', donnees)
    scene.collection.objects.link(plafonnier)
    plafonnier.matrix_world = matrice     # une lampe de surface éclaire vers le bas
# Le verre ne doit ni faire d'ombre ni retenir la lumière.
for nom in ('vitres',):
    OBJETS[nom].visible_shadow = False
    OBJETS[nom].visible_diffuse = False

# ---------------------------------------------------------------- lumière

monde = bpy.data.worlds.new('Ciel')
scene.world = monde
monde.use_nodes = True
arbre_ciel = monde.node_tree
fond = next(n for n in arbre_ciel.nodes if n.type == 'BACKGROUND')
coord = arbre_ciel.nodes.new('ShaderNodeTexCoord')
separe = arbre_ciel.nodes.new('ShaderNodeSeparateXYZ')
rampe = arbre_ciel.nodes.new('ShaderNodeValToRGB')
rampe.color_ramp.elements[0].position = 0.0
rampe.color_ramp.elements[0].color = lin('#e4eef5')
rampe.color_ramp.elements[1].position = 0.7
rampe.color_ramp.elements[1].color = lin('#8fbbe6')
arbre_ciel.links.new(coord.outputs['Generated'], separe.inputs['Vector'])
arbre_ciel.links.new(separe.outputs['Z'], rampe.inputs['Fac'])
arbre_ciel.links.new(rampe.outputs['Color'], fond.inputs['Color'])
fond.inputs['Strength'].default_value = 1.15

# Le soleil vient de derrière nous, un peu de la droite : il éclaire les façades de gauche et le fond de la rue.
soleil_data = bpy.data.lights.new('Soleil', 'SUN')
soleil_data.energy = 5.0
soleil_data.angle = math.radians(2.0)
soleil_data.color = lin('#fff1dc')[:3]
soleil = bpy.data.objects.new('Soleil', soleil_data)
scene.collection.objects.link(soleil)
soleil.rotation_euler = Vector((-6, 17, -34)).to_track_quat('-Z', 'Y').to_euler()

# ---------------------------------------------------------------- caméras et rendu

def camera(nom, position, cible, focale):
    donnees = bpy.data.cameras.new(nom)
    donnees.lens = focale
    donnees.clip_start = 0.05
    donnees.clip_end = 300
    objet = bpy.data.objects.new(nom, donnees)
    scene.collection.objects.link(objet)
    objet.location = position
    objet.rotation_euler = (Vector(cible) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    return objet


vues = [
    ('1-arrivee', camera('Arrivée', (0.0, -6.2, 2.5), (0.0, 12, 2.3), 20), (1920, 1200)),
    ('2-devantures', camera('Devantures', (2.2, -0.6, 1.7), (-3.5, 6.6, 2.5), 22), (1920, 1200)),
    ('3-facades', camera('Façades', (1.6, 16.5, 1.7), (-3.5, 27, 6.5), 20), (1920, 1200)),
    ('4-mobilier', camera('Mobilier', (2.6, 6.2, 1.6), (-1.2, 11.2, 1.6), 28), (1920, 1200)),
    ('5-fond', camera('Fond de rue', (0.4, 30, 1.7), (0, 53, 4.5), 24), (1920, 1200)),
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
scene.cycles.samples = 48 if APERCU else 256
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6 if APERCU else 10
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except TypeError:
    pass
scene.view_settings.exposure = -0.9
scene.render.image_settings.file_format = 'PNG'


def triangles(objet):
    return sum(len(face.vertices) - 2 for face in objet.data.polygons)


def rendre_les_images():
    for nom, objet in OBJETS.items():
        if objet:
            print('TRIANGLES', nom, triangles(objet))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'rue.blend'))
    demandees = [mot for mot in MOTS if mot.isdigit()]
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


# ---------------------------------------------------------------- les fichiers pour le site

def selectionner(objets):
    bpy.ops.object.select_all(action='DESELECT')
    for objet in objets:
        objet.select_set(True)
    bpy.context.view_layer.objects.active = objets[0]


def souder(objets, nom):
    """Réunit des objets en un seul (les textes deviennent des formes)."""
    selectionner(objets)
    bpy.ops.object.convert(target='MESH')
    if len(objets) > 1:
        bpy.ops.object.join()
    objet = bpy.context.view_layer.objects.active
    objet.name = nom
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return objet


def viser_image(objets, image):
    """Dit à Blender dans quelle image écrire le calcul, pour toutes les matières de ces objets."""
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
            principal(mat).inputs['Metallic'].default_value = 0.0


def deplier(mesh, taille):
    """Donne à chaque face sa place dans l'image de lumière (le calque « lumiere »).
    Chaque face plane reçoit son propre rectangle ; les faces d'une surface arrondie vont ensemble dans le même.
    Un rectangle fait un nombre entier de points, avec un point de marge tout autour.
    Les rectangles sont rangés par hauteur, en rangées. Renvoie leur liste : (x, y, largeur, hauteur, matière)."""
    nombre = len(mesh.polygons)
    finesses = np.empty(nombre, dtype=np.float32)
    mesh.attributes['finesse'].data.foreach_get('value', finesses)
    cartes = np.empty(nombre, dtype=np.int32)
    mesh.attributes['carte'].data.foreach_get('value', cartes)
    plat = np.empty(len(mesh.loops) * 2, dtype=np.float32)       # les coins de chaque face, mis à plat, en mètres
    mesh.uv_layers['a-plat'].data.foreach_get('uv', plat)
    plat = plat.reshape(-1, 2)

    groupes = {}        # un groupe = ce qui va dans un même rectangle : (boucles, matière, finesse)
    for face in mesh.polygons:
        boucles = list(face.loop_indices)
        if cartes[face.index]:
            groupe = groupes.setdefault(('carte', int(cartes[face.index])), ([], face.material_index, finesses[face.index]))
            groupe[0].extend(boucles)
            continue
        # Une face plane : elle est posée à plat, son plus long côté à l'horizontale.
        points = [mesh.vertices[i].co for i in face.vertices]
        n = len(points)
        u = max(((points[(i + 1) % n] - points[i]) for i in range(n)), key=lambda v: v.length_squared)
        u = u.normalized() if u.length_squared > 1e-12 else Vector((1, 0, 0))
        v = face.normal.cross(u)
        for boucle, p in zip(boucles, points):
            plat[boucle] = (p.dot(u), p.dot(v))
        groupes[('face', face.index)] = (boucles, face.material_index, finesses[face.index])
    groupes = list(groupes.values())
    origines, largeurs, hauteurs = [], [], []
    for boucles, _, finesse_ in groupes:
        coins = plat[boucles]
        if np.ptp(coins[:, 1]) > np.ptp(coins[:, 0]):         # toujours couché : plus large que haut
            coins = plat[boucles] = coins[:, ::-1]
        origines.append(coins.min(axis=0))
        largeurs.append(np.ptp(coins[:, 0]) * finesse_)
        hauteurs.append(np.ptp(coins[:, 1]) * finesse_)
    largeurs, hauteurs = np.array(largeurs), np.array(hauteurs)
    matieres_ = np.array([g[1] for g in groupes])

    def ranger(densite):
        """Range tous les rectangles à cette finesse (points par mètre). Renvoie leurs places, ou rien si ça ne tient pas."""
        l = np.clip(np.ceil(largeurs * densite), 2, taille - 2).astype(int)
        h = np.clip(np.ceil(hauteurs * densite), 2, taille - 2).astype(int)
        # Les plus hauts d'abord ; à hauteur égale, les faces d'une même matière se suivent,
        # pour que les voisins dans l'image soient de la même couleur.
        ordre = np.lexsort((l, matieres_, -h))
        places = np.zeros((len(l), 2), dtype=int)
        x = y = rang = 0
        for i in ordre:
            if x + l[i] + 2 > taille:
                x, y, rang = 0, y + rang, 0
            if rang == 0:
                rang = h[i] + 2
                if y + rang > taille:
                    return None
            places[i] = (x, y)
            x += l[i] + 2
        return l, h, places

    # On cherche la plus grande finesse qui tient dans l'image.
    bas, haut = 1.0, 4000.0
    for _ in range(22):
        milieu = (bas + haut) / 2
        if ranger(milieu):
            bas = milieu
        else:
            haut = milieu
    l, h, places = ranger(bas)

    uv = np.zeros((len(mesh.loops), 2), dtype=np.float32)
    rectangles = []
    for i, (boucles, mat, finesse_) in enumerate(groupes):
        x, y = places[i]
        etendue = np.maximum(np.array([largeurs[i], hauteurs[i]]) / finesse_, 1e-9)
        uv[boucles] = ((x + 1, y + 1) + (plat[boucles] - origines[i]) / etendue * (l[i], h[i])) / taille
        rectangles.append((x, y, l[i] + 2, h[i] + 2, mat))
    mesh.uv_layers.new(name='lumiere').data.foreach_set('uv', uv.ravel())
    mesh.uv_layers.remove(mesh.uv_layers['a-plat'])
    remplie = float(np.sum((l + 2) * (h + 2))) / taille ** 2
    print(f'DEPLIAGE {mesh.name} : {nombre} faces, {len(groupes)} rectangles, {bas:.0f} points par mètre, image remplie à {remplie * 100:.0f} %')
    return rectangles


def cuire(nom, objets, taille):
    """Calcule l'image de lumière d'un groupe d'objets et renvoie ce qui sera livré : le décor, et le sol s'il en fait partie."""
    cuit = souder(objets, 'decor-' + nom)
    mesh = cuit.data
    rectangles = deplier(mesh, taille)
    mesh.uv_layers.active = mesh.uv_layers['lumiere']
    mesh.uv_layers['UVMap'].active_render = True

    # La couleur de chaque face est connue (une matière = une couleur) : elle est peinte directement dans son rectangle.
    # Le sol fait exception : il porte une image répétée, et reçoit ici sa teinte de base.
    couleurs = [lin(TEINTE_SOL)[:3] if mat.name.startswith('tirage') else tuple(principal(mat).inputs['Base Color'].default_value)[:3]
                for mat in mesh.materials]
    teintes = np.zeros((taille, taille, 3), dtype=np.float32)
    numeros = np.zeros((taille, taille), dtype=np.int32)      # à quelle face appartient chaque point de l'image
    for numero, (x, y, l, h, mat) in enumerate(rectangles, start=1):
        teintes[y:y + h, x:x + l] = couleurs[mat]
        numeros[y:y + h, x:x + l] = numero

    if not DESSIN:
        ecrire_genres(nom, mesh, rectangles, taille)
    if SEULS_GENRES:
        return []
    return cuire_suite(nom, cuit, mesh, taille, teintes, numeros)


def ecrire_genres(nom, mesh, rectangles, taille):
    # L'image des genres : pour chaque point, de quelle matière est la surface (un numéro, écrit dans le rouge, de 20 en 20).
    genres = np.zeros((taille, taille, 4), dtype=np.float32)
    genres[..., 3] = 1.0
    for x, y, l, h, mat in rectangles:
        genres[y:y + h, x:x + l, 0] = GENRES.index(mesh.materials[mat].get('genre', 'lisse')) * 20 / 255
    carte = bpy.data.images.new('genres-' + nom, taille, taille, alpha=False)
    carte.colorspace_settings.name = 'Non-Color'
    carte.pixels.foreach_set(genres.ravel())
    carte.filepath_raw = os.path.join(SORTIE_WEB, f'genres-{nom}.png')
    carte.file_format = 'PNG'
    carte.save()
    bpy.data.images.remove(carte)
    del genres
    print(f'GENRES {nom} écrits')


def cuire_suite(nom, cuit, mesh, taille, teintes, numeros):
    # Le sol garde son image répétée : il est séparé du reste.
    sol = None
    repetes = {i for i, mat in enumerate(mesh.materials) if mat.name.startswith('tirage')}
    if repetes:
        bpy.context.tool_settings.mesh_select_mode = (False, False, True)
        selectionner([cuit])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        for face in mesh.polygons:
            face.select = face.material_index in repetes
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        sol = next(o for o in bpy.context.selected_objects if o is not cuit)
        sol.name = 'sol'
        for objet in (cuit, sol):
            selectionner([objet])
            bpy.ops.object.material_slot_remove_unused()
    tous = [o for o in (cuit, sol) if o]

    # Le calcul de la lumière.
    lumiere = bpy.data.images.new('lumiere-' + nom, taille, taille, alpha=True, float_buffer=True)
    selectionner(tous)
    viser_image(tous, lumiere)
    scene.cycles.samples = 12 if DESSIN else 48 if APERCU else 320
    scene.render.bake.margin_type = 'EXTEND'
    # En style dessin, seul le soleil compte : où il tape, et sous quel angle.
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'} if DESSIN else {'DIRECT', 'INDIRECT'}, margin=2, use_clear=True, target='IMAGE_TEXTURES')
    print(f'LUMIERE {nom} calculée')

    px = np.empty(taille * taille * 4, dtype=np.float32)
    lumiere.pixels.foreach_get(px)
    px = px.reshape(taille, taille, 4)
    clair = px[..., :3].copy()
    numeros[px[..., 3] < 0.5] = 0        # les points que le calcul n'a pas touchés ne comptent pas
    del px
    if DESSIN:
        clair = fermer(clair.mean(axis=2), numeros)[..., None]
    # La lumière sort avec un peu de grain. Chaque point prend la moyenne de ses voisins,
    # mais seulement de ceux qui sont sur la même face : rien ne déborde d'une face sur l'autre.
    somme = np.zeros_like(clair)
    poids = np.zeros((taille, taille), dtype=np.float32)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            force = math.exp(-(dx * dx + dy * dy) / (2 * 1.3 ** 2))
            ys, yd = slice(max(dy, 0), taille + min(dy, 0)), slice(max(-dy, 0), taille + min(-dy, 0))
            xs, xd = slice(max(dx, 0), taille + min(dx, 0)), slice(max(-dx, 0), taille + min(-dx, 0))
            meme = ((numeros[ys, xs] == numeros[yd, xd]) & (numeros[ys, xs] > 0)) * np.float32(force)
            somme[yd, xd] += clair[ys, xs] * meme[..., None]
            poids[yd, xd] += meme
    clair = somme / np.maximum(poids, 1e-6)[..., None]
    del somme, poids
    if DESSIN:
        ecrire_dessin(nom, lumiere, teintes, clair.mean(axis=2), numeros > 0, taille)
        del teintes, clair, numeros
        return finir_modele(nom, cuit, sol, tous)
    resultat = np.ones((taille, taille, 4), dtype=np.float32)
    resultat[..., :3] = teintes * clair
    del teintes, clair, numeros
    lumiere.pixels.foreach_set(resultat.ravel())
    del resultat

    # L'image est enregistrée avec le même rendu des couleurs que les images de contrôle.
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = 88
    lumiere.save_render(os.path.join(SORTIE_WEB, f'lumiere-{nom}-grande.webp'), scene=scene)
    lumiere.scale(taille // 2, taille // 2)
    lumiere.save_render(os.path.join(SORTIE_WEB, f'lumiere-{nom}-petite.webp'), scene=scene)
    scene.render.image_settings.file_format = 'PNG'
    lumiere.scale(1024, 1024)
    lumiere.save_render(os.path.join(TEXTURES, 'web', f'rue-{nom}-controle.png'), scene=scene)
    bpy.data.images.remove(lumiere)
    return finir_modele(nom, cuit, sol, tous)


def fermer(soleil_, numeros, rayon=2):
    """Efface les ombres trop fines pour être dessinées proprement (barreaux, fils) : elles feraient des pointillés.
    Chaque point prend le plus clair de ses voisins de la même face, puis le plus sombre : seuls les traits fins disparaissent."""
    taille = soleil_.shape[0]

    def filtre(valeurs, prendre):
        sortie = valeurs.copy()
        for dy in range(-rayon, rayon + 1):
            for dx in range(-rayon, rayon + 1):
                if dx == 0 and dy == 0:
                    continue
                ys, yd = slice(max(dy, 0), taille + min(dy, 0)), slice(max(-dy, 0), taille + min(-dy, 0))
                xs, xd = slice(max(dx, 0), taille + min(dx, 0)), slice(max(-dx, 0), taille + min(-dx, 0))
                meme = numeros[ys, xs] == numeros[yd, xd]
                sortie[yd, xd] = np.where(meme, prendre(sortie[yd, xd], valeurs[ys, xs]), sortie[yd, xd])
        return sortie

    return filtre(filtre(soleil_, np.maximum), np.minimum)


def ecrire_dessin(nom, lumiere, teintes, soleil_, valide, taille):
    """L'image du style dessin : la couleur franche de chaque face, et à côté (dans la transparence)
    la part de soleil qu'elle reçoit : 0 à l'ombre, 1 face au soleil. Le site en tire trois tons nets."""
    bpy.data.images.remove(lumiere)
    # Une face tournée droit vers le soleil vaut 1 ; le sol, sous ce soleil, vaut 0,88.
    plein = soleil_data.energy / math.pi * sum(soleil_data.color) / 3
    print(f'SOLEIL {nom} : plein soleil = {plein:.3f}, le plus clair de l\'image = {float(np.percentile(soleil_[valide], 99.8)):.3f}')
    srgb = np.where(teintes <= 0.0031308, teintes * 12.92, 1.055 * np.power(np.maximum(teintes, 1e-9), 1 / 2.4) - 0.055)
    points = np.zeros((taille, taille, 4), dtype=np.float32)
    points[..., :3] = srgb
    points[..., 3] = np.clip(soleil_ / plein, 0.0, 1.0)
    # Les points hors des faces prennent la couleur de leurs voisins : rien de noir ne bave aux bords, même de loin.
    plein_ = valide.copy()
    for _ in range(8):
        for axe, pas in ((0, 1), (0, -1), (1, 1), (1, -1)):
            voisin, voisin_plein = np.roll(points, pas, axis=axe), np.roll(plein_, pas, axis=axe)
            a_remplir = ~plein_ & voisin_plein
            points[a_remplir] = voisin[a_remplir]
            plein_ |= a_remplir
    # Deux images pleines, la couleur et la part de soleil, et non une seule avec le soleil dans la transparence :
    # Safari multiplie la couleur par la transparence, et tout ce qui était à l'ombre sortait noir sur iPhone.
    soleil_plein = points[..., 3].copy()
    points[..., 3] = 1.0
    gris = np.ones_like(points)
    gris[..., :3] = soleil_plein[..., None]
    for role, contenu in (('couleur', points), ('soleil', gris)):
        image = bpy.data.images.new(f'{role}-{nom}', taille, taille, alpha=False)
        image.pixels.foreach_set(contenu.ravel())
        image.file_format = 'PNG'
        image.filepath_raw = os.path.join(SORTIE_WEB, f'{role}-{nom}-grande.png')
        image.save()
        image.scale(taille // 2, taille // 2)
        image.filepath_raw = os.path.join(SORTIE_WEB, f'{role}-{nom}-petite.png')
        image.save()
        bpy.data.images.remove(image)


def finir_modele(nom, cuit, sol, tous):
    # Préparation du modèle : le décor n'a plus qu'une matière, et ses seules coordonnées sont celles de l'image de lumière.
    for objet in tous:
        for mat in objet.data.materials:
            if mat.node_tree.nodes.get('cuisson'):
                mat.node_tree.nodes.remove(mat.node_tree.nodes['cuisson'])
    cuit.data.materials.clear()
    cuit.data.materials.append(uni_nomme('decor ' + nom))
    cuit.data.polygons.foreach_set('material_index', [0] * len(cuit.data.polygons))
    cuit.data.uv_layers.remove(cuit.data.uv_layers['UVMap'])
    if sol:
        # Le modèle ne porte que le dessin des pierres : la teinte est dans l'image de lumière.
        for mat in sol.data.materials:
            arbre = mat.node_tree
            for melange_ in [n for n in arbre.nodes if n.type == 'MIX']:
                dessin = next(l.from_socket for l in arbre.links if l.to_node == melange_ and l.to_socket.identifier == 'A_Color')
                arbre.nodes.remove(melange_)
                arbre.links.new(dessin, principal(mat).inputs['Base Color'])
    return tous


def detacher(objet, dans, nom):
    """Sépare de `objet` les faces dont tous les sommets sont dans la zone. `dans` reçoit les points (N x 3, repère
    de la rue) et dit lesquels y sont. Renvoie le nouvel objet, ou rien si aucune face n'est concernée."""
    mesh = objet.data
    points = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get('co', points)
    points = points.reshape(-1, 3) @ np.array(objet.matrix_world.to_3x3()).T + np.array(objet.matrix_world.translation)
    dedans = dans(points)
    choisies = [all(dedans[v] for v in face.vertices) for face in mesh.polygons]
    if not any(choisies):
        return None
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    selectionner([objet])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.polygons.foreach_set('select', choisies)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    nouveau = next(o for o in bpy.context.selected_objects if o is not objet)
    nouveau.name = nouveau.data.name = nom
    return nouveau


def detacher_locaux(livres):
    """Pour chaque local à louer : sa porte fermée, la vitre de cette porte et sa pièce vide deviennent des objets à part.
    Ils gardent leur place dans les images de lumière : tant qu'on ne les retire pas, la rue est la même qu'avant."""
    par_nom = {objet.name: objet for objet in livres}
    detaches = []
    for numero, matrice in LOCAUX:
        vers_lot = np.array(matrice.inverted())

        def zone(x1, x2, y1, y2, z1, z2):
            def dans(points):
                p = points @ vers_lot[:3, :3].T + vers_lot[:3, 3]
                return ((p[:, 0] >= x1) & (p[:, 0] <= x2) & (p[:, 1] >= y1) & (p[:, 1] <= y2) & (p[:, 2] >= z1) & (p[:, 2] <= z2))
            return dans

        # La porte fermée : ses deux battants et leurs poignées, juste derrière la face de la façade.
        porte = zone(-0.76, 0.76, Y0 + 0.03, Y0 + 0.17, 0.01, 2.51)
        # La pièce vide et son affiche : tout ce qui est derrière la devanture, sous le plafond.
        piece = zone(-5.01, 5.01, Y0 + EP - 0.01, Y0 + EP + 3.41, 0.0, 3.21)
        for source, dans, suffixe in (('decor-bas', porte, 'porte'), ('vitres', porte, 'vitre'), ('decor-haut', piece, 'piece')):
            objet = detacher(par_nom[source], dans, f'louer-{numero}-{suffixe}')
            if objet:
                detaches.append(objet)
            else:
                print(f'LOCAL {numero} : rien à détacher pour « {suffixe} »')
    return detaches


def uni_nomme(nom):
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    principal(mat).inputs['Roughness'].default_value = 1.0
    return mat


def sortir_pour_le_web():
    os.makedirs(SORTIE_WEB, exist_ok=True)
    os.makedirs(os.path.join(TEXTURES, 'web'), exist_ok=True)
    polices_ = [o for o in scene.objects if o.type == 'FONT']
    # Les textes des locaux à louer (« Votre boutique ici », « Local disponible ») sont livrés à part, un objet par local.
    # (Les listes sont faites avant de souder : souder fait disparaître les objets qu'il réunit.)
    communs = [o for o in polices_ if o.get('local') is None]
    par_local = [(numero, [o for o in polices_ if o.get('local') == numero]) for numero, _ in LOCAUX]
    textes_locaux = [souder(objets, f'louer-{numero}-texte') for numero, objets in par_local]
    textes = souder(communs, 'textes')
    logos = OBJETS['logos']
    # Les textes et les logos sont affichés tels quels sur le site : ils ne doivent pas faire d'ombre dans le calcul.
    for objet in (textes, logos, *textes_locaux):
        objet.hide_render = True

    if DESSIN:
        # Le soleil seul, net : ni ciel, ni lampes, ni rebonds.
        fond.inputs['Strength'].default_value = 0.0
        soleil_data.angle = 0.0
        scene.cycles.max_bounces = 0
        scene.cycles.use_denoising = False
        for objet in scene.objects:
            if objet.type == 'LIGHT' and objet.data.type == 'AREA':
                objet.hide_render = True
        OBJETS['lueurs'].hide_render = True
    taille = 2048 if APERCU else 4096
    groupes = {nom: [o for o in OBJETS.values() if o and o.get('atlas') == nom] for nom in ('bas', 'haut')}
    livres = []
    for nom, objets in groupes.items():
        livres += cuire(nom, objets, taille)
    if SEULS_GENRES:
        return      # on ne refait que les images des genres : la lumière et le modèle restent ceux d'avant
    for objet in (textes, logos, *textes_locaux):
        objet.hide_render = False
    livres += [textes, logos, OBJETS['vitres'], OBJETS['lueurs'], *textes_locaux]
    livres += detacher_locaux(livres)
    for objet in livres:
        print('TRIANGLES', objet.name, triangles(objet))
    OBJETS['lueurs'].hide_render = False
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'rue_dessin.blend' if DESSIN else 'rue_web.blend'))
    selectionner(livres)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(SORTIE_WEB, 'rue.glb'), export_format='GLB', use_selection=True,
        export_apply=True, export_yup=True, export_normals=False, export_cameras=False, export_lights=False,
        export_image_format='WEBP', export_image_quality=90,
        # Le modèle est compressé (Draco) : cinq fois moins lourd à télécharger.
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=16, export_draco_texcoord_quantization=15,
    )

    # Ce qui gêne la marche. Le site compte autrement : sa profondeur est notre Y à l'envers.
    # Chaque obstacle : x mini, x maxi, z mini, z maxi.
    lignes = [json.dumps([round(v, 3) for v in (x1, x2, -y2, -y1)]) for x1, x2, y1, y2 in OBSTACLES]
    with open(os.path.join(ICI, '..', 'src', 'plan-rue-dessin.json' if DESSIN else 'plan-rue.json'), 'w', encoding='utf-8') as fichier:
        arbres = ', '.join('[%s, %s]' % pied for pied in ARBRES)
        fichier.write('{\n "obstacles": [\n  ' + ',\n  '.join(lignes) + '\n ],\n "arbres": [' + arbres + ']\n}\n')
    for nom in sorted(os.listdir(SORTIE_WEB)):
        print('FICHIER', nom, os.path.getsize(os.path.join(SORTIE_WEB, nom)) // 1024, 'Ko')


if WEB:
    sortir_pour_le_web()
else:
    rendre_les_images()
