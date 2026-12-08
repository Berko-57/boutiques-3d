# Le personnage : construit dans Blender un corps aux proportions humaines, habillé (haut, pantalon, chaussures),
# sans visage comme les avatars de la charte, avec un squelette pour le faire marcher.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/personnage.py -- apercu
#
# « apercu » : images rapides, pour régler. Sans ce mot : images soignées, dans blender/rendus/personnage.
# « web » : au lieu des images, fabrique le modèle que le site charge (public/personnage/personnage.glb).
#
# Repère : Z = hauteur, le personnage regarde vers les Y négatifs, sa gauche est du côté des X positifs.
# Une unité = un mètre. Il mesure 1,75 m.
#
# Méthode : chaque partie (peau, haut, pantalon...) est un assemblage de formes simples qui se chevauchent
# (tubes, boules). Blender les fond en une seule surface lisse, puis l'allège.
# Les vêtements sont des pièces à part, un peu plus larges que le corps : on pourra en changer.
# Chaque pièce porte une matière à son nom (peau, cheveux, haut, bas, chaussures, semelle) : le site s'en sert pour la couleur.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Quaternion, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
RENDUS = os.path.join(ICI, 'rendus', 'personnage')
SORTIE_WEB = os.path.join(ICI, '..', 'public', 'personnage')
MOTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
APERCU = 'apercu' in MOTS
WEB = 'web' in MOTS

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def lin(hexa):
    h = hexa.lstrip('#')
    def canal(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (canal(h[0:2]), canal(h[2:4]), canal(h[4:6]), 1.0)


def matiere(nom, couleur, rugosite):
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = lin(couleur)
    bsdf.inputs['Roughness'].default_value = rugosite
    return mat


# ---------------------------------------------------------------- les mesures du corps
# Tout est donné pour le côté gauche (X positif) ; le côté droit est son reflet.

ANGLE_BRAS = math.radians(40)                 # les bras sont écartés du corps : c'est la pose dans laquelle on fabrique
BAISSE = math.radians(32)                     # ce dont on les rabat ensuite, sur les images comme sur le site
EPAULE = Vector((0.178, 0.0, 1.398))
VERS_MAIN = Vector((math.sin(ANGLE_BRAS), 0, -math.cos(ANGLE_BRAS)))
COUDE = EPAULE + VERS_MAIN * 0.285
POIGNET = COUDE + VERS_MAIN * 0.255 + Vector((0, -0.012, 0))
BOUT_MAIN = POIGNET + VERS_MAIN * 0.185
HANCHE = Vector((0.092, 0.004, 0.90))
GENOU = Vector((0.097, -0.012, 0.50))
CHEVILLE = Vector((0.100, 0.014, 0.085))
POINTE = Vector((0.100, -0.175, 0.03))


def reflet(p):
    return Vector((-p.x, p.y, p.z))


# ---------------------------------------------------------------- les formes

def tube(bm, sections, repere=X, n=28, puissance=2.0, bouts=(True, True)):
    """Tube qui suit une suite de sections. Une section : (centre, demi-largeur, demi-épaisseur côté 1, côté 2 facultatif).
    `repere` : direction de la largeur. `puissance` : 2 = section ovale, plus = section plus carrée."""
    centres = [Vector(s[0]) for s in sections]
    anneaux = []
    for i, section in enumerate(sections):
        a, b1 = section[1], section[2]
        b2 = section[3] if len(section) > 3 else b1
        t = (centres[min(i + 1, len(centres) - 1)] - centres[max(i - 1, 0)]).normalized()
        e1 = (repere - t * repere.dot(t)).normalized()
        e2 = t.cross(e1)
        anneau = []
        for k in range(n):
            angle = 2 * math.pi * k / n
            c, s = math.cos(angle), math.sin(angle)
            u = a * math.copysign(abs(c) ** (2 / puissance), c)
            v = (b1 if s < 0 else b2) * math.copysign(abs(s) ** (2 / puissance), s)
            anneau.append(bm.verts.new(centres[i] + e1 * u + e2 * v))
        anneaux.append(anneau)
    for a, b in zip(anneaux, anneaux[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if bouts[0]:
        bm.faces.new(list(reversed(anneaux[0])))
    if bouts[1]:
        bm.faces.new(anneaux[-1])


def boule(bm, centre, rayons, axes=None):
    """Boule aplatie ou étirée. `axes` : trois directions, pour l'orienter autrement que selon X, Y, Z."""
    m = Matrix.Identity(4)
    if axes:
        for colonne, axe in enumerate(axes):
            for ligne in range(3):
                m[ligne][colonne] = axe[ligne]
    m = Matrix.Translation(centre) @ m @ Matrix.Diagonal((*rayons, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1.0, matrix=m)


def fondre(nom, construire, mat, voxel, lissage=6, triangles=4000):
    """Fond des formes qui se chevauchent en une seule surface lisse, puis l'allège à `triangles` triangles environ."""
    bm = bmesh.new()
    construire(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    brut = bpy.data.meshes.new(nom + '-brut')
    bm.to_mesh(brut)
    bm.free()
    objet = bpy.data.objects.new(nom + '-brut', brut)
    scene.collection.objects.link(objet)
    fonte = objet.modifiers.new('fonte', 'REMESH')
    fonte.mode = 'VOXEL'
    fonte.voxel_size = voxel
    fonte.use_smooth_shade = True
    lisse = objet.modifiers.new('lissage', 'SMOOTH')
    lisse.factor = 0.5
    lisse.iterations = lissage
    graphe = bpy.context.evaluated_depsgraph_get()
    nombre = len(objet.evaluated_get(graphe).data.loop_triangles) or sum(len(f.vertices) - 2 for f in objet.evaluated_get(graphe).data.polygons)
    allege = objet.modifiers.new('allegement', 'DECIMATE')
    allege.ratio = min(1.0, triangles / max(nombre, 1))
    graphe = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(objet.evaluated_get(graphe))
    mesh.name = nom
    bpy.data.objects.remove(objet)
    bpy.data.meshes.remove(brut)
    mesh.materials.clear()
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth = True
    final = bpy.data.objects.new(nom, mesh)
    scene.collection.objects.link(final)
    return final


def des_deux_cotes(f):
    """Appelle f pour le côté gauche (+1) puis pour le côté droit (-1)."""
    for cote in (1, -1):
        f(cote, (lambda p: Vector(p)) if cote == 1 else (lambda p: reflet(Vector(p))))


# ---------------------------------------------------------------- la peau : tête, cou, bras, mains

def construire_peau(bm):
    # Tête : un crâne, une mâchoire un peu en avant, deux oreilles. Pas de visage.
    boule(bm, (0, 0.006, 1.655), (0.080, 0.097, 0.100))
    boule(bm, (0, -0.022, 1.592), (0.067, 0.072, 0.078))
    boule(bm, (0, -0.040, 1.552), (0.042, 0.042, 0.032))
    for cote in (1, -1):
        boule(bm, (cote * 0.080, 0.012, 1.632), (0.011, 0.017, 0.030))
    # Cou
    tube(bm, [((0, 0.016, 1.39), 0.060, 0.060), ((0, 0.010, 1.47), 0.056, 0.056), ((0, 0.002, 1.56), 0.052, 0.053)], n=20)

    def bras(cote, m):
        d = m(VERS_MAIN)
        epaule, coude, poignet = m(EPAULE), m(COUDE), m(POIGNET)
        # L'épaisseur de la main est dans le plan du bras ; sa largeur va d'avant en arrière.
        travers = Vector((d.z, 0, -d.x)) * cote
        tube(bm, [
            (epaule + d * 0.10, 0.046, 0.048), (epaule + d * 0.20, 0.041, 0.043),
            (coude, 0.037, 0.039), (coude + d * 0.07, 0.039, 0.041), (coude + d * 0.16, 0.033, 0.035),
            (poignet - d * 0.01, 0.024, 0.029), (poignet + d * 0.02, 0.021, 0.030),
        ], repere=travers, n=20)
        # La main : la paume, les doigts réunis, le pouce.
        boule(bm, poignet + d * 0.058, (0.056, 0.041, 0.017), axes=(d, Y, travers))
        boule(bm, poignet + d * 0.120, (0.060, 0.036, 0.013), axes=(d, Y, travers))
        pouce = (d * 0.75 - Y * 0.66).normalized()
        boule(bm, poignet + d * 0.050 - Y * 0.040, (0.040, 0.013, 0.013), axes=(pouce, pouce.cross(travers).normalized(), travers))

    des_deux_cotes(bras)


# ---------------------------------------------------------------- le haut : un tee-shirt

def construire_haut(bm):
    # Le buste, du bas du tee-shirt au col. Demi-largeur, puis demi-épaisseur devant et derrière.
    tube(bm, [
        ((0, 0, 0.875), 0.184, 0.128, 0.130), ((0, 0, 0.96), 0.182, 0.128, 0.126), ((0, 0, 1.08), 0.174, 0.122, 0.112),
        ((0, 0, 1.20), 0.176, 0.126, 0.110), ((0, 0, 1.30), 0.184, 0.128, 0.116), ((0, 0, 1.365), 0.184, 0.118, 0.112),
        ((0, 0.004, 1.412), 0.158, 0.098, 0.098), ((0, 0.006, 1.446), 0.118, 0.080, 0.080), ((0, 0.008, 1.472), 0.078, 0.070, 0.066),
    ], n=36, puissance=2.2)

    def manche(cote, m):
        d = m(VERS_MAIN)
        epaule = m(EPAULE)
        boule(bm, epaule + Vector((-cote * 0.010, 0, -0.006)), (0.062, 0.066, 0.058))
        tube(bm, [(epaule - d * 0.02, 0.060, 0.064), (epaule + d * 0.08, 0.058, 0.061), (epaule + d * 0.170, 0.056, 0.058)],
             repere=Vector((d.z, 0, -d.x)), n=22)

    des_deux_cotes(manche)


# ---------------------------------------------------------------- le bas : un pantalon droit

def construire_bas(bm):
    tube(bm, [
        ((0, 0, 0.815), 0.140, 0.092, 0.100), ((0, 0, 0.86), 0.160, 0.104, 0.114), ((0, 0, 0.91), 0.164, 0.106, 0.112),
        ((0, 0, 0.96), 0.158, 0.104, 0.102), ((0, 0, 0.995), 0.152, 0.100, 0.096),
    ], n=36, puissance=2.3)

    def jambe(cote, m):
        hanche, genou, cheville = m(HANCHE), m(GENOU), m(CHEVILLE)
        tube(bm, [
            (hanche + Vector((0, 0, 0.03)), 0.086, 0.096, 0.100), (hanche.lerp(genou, 0.35), 0.082, 0.088, 0.090),
            (hanche.lerp(genou, 0.75), 0.070, 0.074, 0.074), (genou, 0.065, 0.070, 0.066),
            (genou.lerp(cheville, 0.4), 0.062, 0.062, 0.068), (genou.lerp(cheville, 0.8), 0.058, 0.060, 0.062),
            (cheville + Vector((0, 0, 0.005)), 0.058, 0.064, 0.060),
        ], n=24)

    des_deux_cotes(jambe)


# ---------------------------------------------------------------- les chaussures : des baskets

def profil_chaussure(m, elargi=0.0, bas=0.022, haut=None):
    """Sections d'une chaussure, du talon à la pointe : (position d'avant en arrière, demi-largeur, hauteur du dessus)."""
    cheville = m(CHEVILLE)
    sections = []
    for y, demi, dessus in ((0.088, 0.026, 0.075), (0.070, 0.041, 0.108), (0.020, 0.047, 0.122), (-0.040, 0.049, 0.108),
                            (-0.100, 0.052, 0.082), (-0.150, 0.048, 0.064), (-0.182, 0.036, 0.052), (-0.197, 0.018, 0.040)):
        sommet = dessus if haut is None else haut
        sections.append(((cheville.x, cheville.y + y, (sommet + bas) / 2), demi + elargi, (sommet - bas) / 2))
    return sections


def construire_chaussures(bm):
    def chaussure(cote, m):
        tube(bm, profil_chaussure(m), repere=X, n=24, puissance=2.6)
        cheville = m(CHEVILLE)
        tube(bm, [((cheville.x, cheville.y + 0.012, 0.07), 0.042, 0.048), ((cheville.x, cheville.y + 0.012, 0.135), 0.040, 0.046)], n=20)

    des_deux_cotes(chaussure)


def construire_semelles(bm):
    des_deux_cotes(lambda cote, m: tube(bm, profil_chaussure(m, elargi=0.004, bas=0.0, haut=0.028), repere=X, n=24, puissance=3.2))


# ---------------------------------------------------------------- les cheveux : courts

def construire_cheveux(bm):
    boule(bm, (0, 0.016, 1.666), (0.089, 0.106, 0.103))
    boule(bm, (0, -0.020, 1.722), (0.076, 0.072, 0.046))      # un peu de volume au-dessus du front


def couper_cheveux(objet):
    """Les cheveux s'arrêtent sur une ligne qui part du haut du front et descend vers la nuque."""
    bm = bmesh.new()
    bm.from_mesh(objet.data)
    front, nuque = Vector((0, -0.088, 1.712)), Vector((0, 0.105, 1.562))
    normale = Vector((0, -(nuque.z - front.z), nuque.y - front.y)).normalized()      # vers le haut et l'arrière
    coupe = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=front, plane_no=normale, clear_inner=True)
    bords = [e for e in coupe['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    bmesh.ops.holes_fill(bm, edges=bords)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(objet.data)
    bm.free()
    for face in objet.data.polygons:
        face.use_smooth = True


# ---------------------------------------------------------------- fabrication des pièces

fin = 0.7 if not APERCU else 1.0          # en aperçu, la fonte est un peu plus grossière : c'est plus rapide
PIECES = {
    'peau': fondre('peau', construire_peau, matiere('peau', '#e2c4a6', 0.75), voxel=0.006 * fin, lissage=5, triangles=5200),
    'haut': fondre('haut', construire_haut, matiere('haut', '#f1ece2', 0.95), voxel=0.008 * fin, lissage=8, triangles=3600),
    'bas': fondre('bas', construire_bas, matiere('bas', '#2c3242', 0.95), voxel=0.008 * fin, lissage=8, triangles=3600),
    'chaussures': fondre('chaussures', construire_chaussures, matiere('chaussures', '#f6f3ec', 0.7), voxel=0.005 * fin, lissage=4, triangles=1800),
    'semelle': fondre('semelle', construire_semelles, matiere('semelle', '#fbfaf6', 0.6), voxel=0.005 * fin, lissage=2, triangles=700),
    'cheveux': fondre('cheveux', construire_cheveux, matiere('cheveux', '#3b2f28', 0.85), voxel=0.006 * fin, lissage=4, triangles=1500),
}
couper_cheveux(PIECES['cheveux'])


# ---------------------------------------------------------------- le squelette

OS = {}        # nom -> (tête de l'os, bout de l'os, parent)


def os_(nom, tete, bout, parent=None):
    OS[nom] = (Vector(tete), Vector(bout), parent)


os_('bassin', (0, 0, 0.94), (0, 0, 1.08))
os_('colonne', (0, 0, 1.08), (0, 0, 1.27), 'bassin')
os_('poitrine', (0, 0, 1.27), (0, 0.004, 1.45), 'colonne')
os_('cou', (0, 0.008, 1.45), (0, 0.002, 1.56), 'poitrine')
os_('tete', (0, 0.002, 1.56), (0, 0.002, 1.75), 'cou')
for lettre, m in (('G', lambda p: Vector(p)), ('D', reflet)):
    os_('bras' + lettre, m(EPAULE), m(COUDE), 'poitrine')
    os_('avantBras' + lettre, m(COUDE), m(POIGNET), 'bras' + lettre)
    os_('main' + lettre, m(POIGNET), m(BOUT_MAIN), 'avantBras' + lettre)
    os_('cuisse' + lettre, m(HANCHE), m(GENOU), 'bassin')
    os_('tibia' + lettre, m(GENOU), m(CHEVILLE), 'cuisse' + lettre)
    os_('pied' + lettre, m(CHEVILLE), m(POINTE), 'tibia' + lettre)

donnees = bpy.data.armatures.new('squelette')
squelette = bpy.data.objects.new('squelette', donnees)
scene.collection.objects.link(squelette)
bpy.context.view_layer.objects.active = squelette
bpy.ops.object.mode_set(mode='EDIT')
for nom, (tete, bout, parent) in OS.items():
    un_os = donnees.edit_bones.new(nom)
    un_os.head, un_os.tail = tete, bout
    if parent:
        un_os.parent = donnees.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

# Chaque pièce est attachée au squelette. Blender répartit seul l'influence des os...
bpy.ops.object.select_all(action='DESELECT')
for piece in PIECES.values():
    piece.select_set(True)
squelette.select_set(True)
bpy.context.view_layer.objects.active = squelette
bpy.ops.object.parent_set(type='ARMATURE_AUTO')


def tout_a(objet, choix):
    """...sauf pour ce qui doit rester rigide : chaque point choisi suit un seul os."""
    for point in objet.data.vertices:
        nom = choix(point.co)
        if not nom:
            continue
        for groupe in objet.vertex_groups:
            groupe.remove([point.index])
        objet.vertex_groups[nom].add([point.index], 1.0, 'REPLACE')


def sans(objet, choix, interdits):
    """Pour les points choisis, retire l'influence de certains os, et redonne le reste aux autres."""
    for point in objet.data.vertices:
        if not choix(point.co):
            continue
        for groupe in objet.vertex_groups:
            if any(groupe.name.startswith(nom) for nom in interdits):
                groupe.remove([point.index])
        poids = [(g.group, g.weight) for g in point.groups]
        total = sum(w for _, w in poids)
        if total < 1e-4:
            objet.vertex_groups['bassin'].add([point.index], 1.0, 'REPLACE')
            continue
        for indice, w in poids:
            objet.vertex_groups[indice].add([point.index], w / total, 'REPLACE')


# Le bas du tee-shirt et la taille du pantalon ne suivent pas les jambes : sinon l'un traverse l'autre en marchant.
sans(PIECES['haut'], lambda p: p.z < 1.10, ('cuisse', 'tibia', 'bras', 'avantBras', 'main'))
sans(PIECES['bas'], lambda p: p.z > 0.925, ('cuisse', 'tibia'))
tout_a(PIECES['cheveux'], lambda p: 'tete')
tout_a(PIECES['peau'], lambda p: 'tete' if p.z > 1.565 and abs(p.x) < 0.12 else None)
for nom in ('chaussures', 'semelle'):
    tout_a(PIECES[nom], lambda p: 'piedG' if p.x > 0 else 'piedD')


# ---------------------------------------------------------------- poses, pour vérifier que le corps se plie bien

def tourner(nom, rotation):
    """Tourne un os par une rotation donnée dans le repère du personnage."""
    pose = squelette.pose.bones[nom]
    repos = squelette.data.bones[nom].matrix_local.to_quaternion()
    pose.rotation_mode = 'QUATERNION'
    pose.rotation_quaternion = repos.inverted() @ rotation @ repos


def autour(axe, angle):
    return Quaternion(axe, angle)


def prendre_la_pose(phase, allure):
    """La même marche que sur le site (src/personnage.js) : `phase` avance avec les pas, `allure` va de 0 à 1."""
    s, c = math.sin(phase), math.cos(phase)
    for lettre, cote in (('G', 1), ('D', -1)):
        baisse = autour(Y, cote * BAISSE)                                # les bras le long du corps
        pas = cote * s
        # Autour de X, un angle positif envoie le pied ou la main vers l'arrière.
        tourner('cuisse' + lettre, autour(X, -pas * 0.48 * allure))
        tourner('tibia' + lettre, autour(X, max(0.0, cote * c) * 0.8 * allure + 0.04))
        tourner('bras' + lettre, autour(X, pas * 0.34 * allure) @ baisse)
        tourner('avantBras' + lettre, baisse.inverted() @ autour(X, -(0.10 + (0.22 + max(0.0, -pas) * 0.25) * allure)) @ baisse)
    tourner('bassin', autour(Z, -s * 0.07 * allure))
    tourner('colonne', autour(Z, s * 0.12 * allure) @ autour(X, 0.05 * allure))
    squelette.pose.bones['bassin'].location = (0, abs(c) * 0.022 * allure, 0)


# ---------------------------------------------------------------- images de contrôle

def camera(nom, position, cible, focale=70):
    cam = bpy.data.cameras.new(nom)
    cam.lens = focale
    objet = bpy.data.objects.new(nom, cam)
    scene.collection.objects.link(objet)
    objet.location = position
    objet.rotation_euler = (Vector(cible) - Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    return objet


def rendre_les_images():
    sol_mesh = bpy.data.meshes.new('sol')
    sol_mesh.from_pydata([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [], [(0, 1, 2, 3)])
    sol_mesh.materials.append(matiere('sol', '#d9d2c4', 0.9))
    scene.collection.objects.link(bpy.data.objects.new('sol', sol_mesh))
    monde = bpy.data.worlds.new('ciel')
    monde.use_nodes = True
    monde.node_tree.nodes['Background'].inputs['Color'].default_value = lin('#dfe8f0')
    monde.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    scene.world = monde
    soleil = bpy.data.lights.new('soleil', 'SUN')
    soleil.energy = 3.5
    soleil.angle = math.radians(4)
    lampe = bpy.data.objects.new('soleil', soleil)
    scene.collection.objects.link(lampe)
    lampe.rotation_euler = Vector((0.5, 0.7, -1.0)).to_track_quat('-Z', 'Y').to_euler()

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
    scene.cycles.samples = 32 if APERCU else 160
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.5
    scene.render.resolution_x, scene.render.resolution_y = (560, 800) if APERCU else (1120, 1600)
    scene.render.image_settings.file_format = 'PNG'

    vues = [
        ('1-dos', (1.6, 3.4, 1.5), 0.0, 0.0),            # de trois quarts dos : c'est ce qu'on voit le plus sur le site
        ('2-face', (-1.5, -3.5, 1.4), 0.0, 0.0),
        ('3-profil', (3.8, 0.0, 1.2), 0.0, 0.0),
        ('4-marche-dos', (1.6, 3.4, 1.5), 1.2, 1.0),
        ('5-marche-profil', (3.8, -0.3, 1.2), 1.2, 1.0),
        ('6-marche-face', (-1.5, -3.5, 1.4), 2.6, 1.0),
    ]
    demandees = [mot for mot in MOTS if mot.isdigit()]
    for nom, position, phase, allure in vues:
        if demandees and nom[0] not in demandees:
            continue
        prendre_la_pose(phase, allure)
        scene.camera = camera(nom, position, (0, 0, 0.9))
        scene.render.filepath = os.path.join(RENDUS, ('apercu-' if APERCU else '') + nom + '.png')
        bpy.ops.render.render(write_still=True)
        print('IMAGE', scene.render.filepath)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ICI, 'personnage.blend'))


def sortir_pour_le_web():
    os.makedirs(SORTIE_WEB, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for objet in [squelette, *PIECES.values()]:
        objet.select_set(True)
    bpy.context.view_layer.objects.active = squelette
    chemin = os.path.join(SORTIE_WEB, 'personnage.glb')
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_skins=True, export_animations=False, export_cameras=False, export_lights=False, export_all_influences=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
    )
    print('FICHIER personnage.glb', os.path.getsize(chemin) // 1024, 'Ko')


for nom, piece in PIECES.items():
    print('TRIANGLES', nom, sum(len(f.vertices) - 2 for f in piece.data.polygons))
if WEB:
    sortir_pour_le_web()
else:
    rendre_les_images()
