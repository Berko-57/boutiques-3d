# Le fauteuil roulant de la posture « en fauteuil » : un modèle libre de droits, préparé pour le site.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/fauteuil.py
#
# Source (dans blender/sources, licence CC0 : voir blender/sources/SOURCES.txt) :
#   « Wheelchair 01 » de Garreth Dean, Poly Haven.
#
# Le script détache les deux grandes roues pour qu'elles puissent tourner, puis écrit public/personnage/fauteuil.glb.
#
# Repère Blender : Z = hauteur, l'avant est du côté des Y négatifs. Une unité = un mètre.

import bpy
import math
import os
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
SOURCES = os.path.join(ICI, 'sources')
SORTIE = os.path.join(ICI, '..', 'public', 'personnage')


def exporter(chemin):
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_animations=False, export_cameras=False, export_lights=False, export_image_format='AUTO',
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
    )
    print(f'ÉCRIT {os.path.relpath(chemin, ICI)} : {os.path.getsize(chemin) / 1000:.0f} ko')


def fauteuil():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SOURCES, 'fauteuil-polyhaven', 'wheelchair_01_1k.gltf'))
    entier = next(o for o in bpy.data.objects if o.type == 'MESH')
    bpy.context.view_layer.objects.active = entier
    entier.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')
    morceaux = [o for o in bpy.data.objects if o.type == 'MESH']

    def boite(objet):
        points = [objet.matrix_world @ Vector(coin) for coin in objet.bound_box]
        return (Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points))),
                Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points))))

    # L'essieu des grandes roues : le centre du plus grand pneu.
    pneu = max(morceaux, key=lambda o: (boite(o)[1].z - boite(o)[0].z) * (len(o.data.vertices) > 800))
    mini, maxi = boite(pneu)
    essieu_y, essieu_z = (mini.y + maxi.y) / 2, (mini.z + maxi.z) / 2
    rayon = (maxi.z - mini.z) / 2
    print(f'ROUE essieu y={essieu_y:.3f} z={essieu_z:.3f} rayon={rayon:.3f}')

    # Un morceau fait partie d'une grande roue s'il est tout entier dans sa tranche (assez loin du milieu) et dans son cercle.
    BORD = float(os.environ.get('BORD_ROUE', '0.325'))
    lots = {'fauteuil': [], 'roueG': [], 'roueD': []}
    for morceau in morceaux:
        mini, maxi = boite(morceau)
        loin = max(math.hypot(y - essieu_y, z - essieu_z) for y in (mini.y, maxi.y) for z in (mini.z, maxi.z))
        dans_le_cercle = loin <= rayon * 1.45  # la boîte d'un pneu rond dépasse de son cercle : racine de 2
        if dans_le_cercle and mini.x >= BORD:
            lots['roueG'].append(morceau)
        elif dans_le_cercle and maxi.x <= -BORD:
            lots['roueD'].append(morceau)
        else:
            lots['fauteuil'].append(morceau)
    print('MORCEAUX', {nom: len(lot) for nom, lot in lots.items()})

    finis = []
    for nom, lot in lots.items():
        bpy.ops.object.select_all(action='DESELECT')
        for morceau in lot:
            morceau.select_set(True)
        bpy.context.view_layer.objects.active = lot[0]
        bpy.ops.object.join()
        objet = bpy.context.view_layer.objects.active
        objet.name = objet.data.name = nom
        if nom != 'fauteuil':
            # L'origine sur l'essieu : la roue tourne autour.
            mini, maxi = boite(objet)
            bpy.context.scene.cursor.location = ((mini.x + maxi.x) / 2, essieu_y, essieu_z)
            bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        finis.append(objet)
    for matiere in bpy.data.materials:
        matiere.name = 'fauteuil'

    bpy.ops.object.select_all(action='DESELECT')
    for objet in finis:
        objet.select_set(True)
    exporter(os.path.join(SORTIE, 'fauteuil.glb'))


fauteuil()
