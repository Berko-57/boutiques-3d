# Les personnes du site : de vrais humains habillés, avec leurs animations, venus de la bibliothèque Microsoft Rocketbox
# (licence MIT). Le script les convertit pour le site.
#
#   sh blender/telecharger-rocketbox.sh        (une fois : remet les fichiers d'origine dans blender/sources/rocketbox)
#   /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/humains.py
#   ... -- personnes     seulement les personnes
#   ... -- animations    seulement les animations
#
# Il écrit dans public/personnage :
#   personnes/<nom>.glb       une personne : son corps, son squelette, ses images allégées ;
#   animations/<f|m>-<nom>.glb  une animation, en version féminine ou masculine ;
#   animations/reglages.json  pour chaque animation : sa durée, la distance d'un cycle de marche, l'instant du pas gauche.
#
# Toutes les personnes ont le même squelette (« Bip01 ») : une animation va à n'importe laquelle.

import bpy
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
SOURCES = os.path.join(ICI, 'sources', 'rocketbox')
SORTIE = os.path.join(ICI, '..', 'public', 'personnage')
MOTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# nom sur le site -> dossier d'origine. Pour en ajouter : compléter aussi blender/telecharger-rocketbox.sh et src/personnes.js.
PERSONNES = {
    'femme-08': 'Female_Adult_08',
    'femme-14': 'Female_Adult_14',
    'homme-02': 'Male_Adult_02',
    'homme-05': 'Male_Adult_05',
    'homme-09': 'Male_Adult_09',
    'homme-12': 'Male_Adult_12',
    'homme-16': 'Male_Adult_16',
}

# nom sur le site -> fichier d'origine (précédé de f_ ou m_). `trajet` : l'animation avance, on la remet sur place.
ANIMATIONS = {
    'repos': 'idle_neutral_01',
    'marche': 'walk_neutral_01',
    'course': 'run_neutral_01',
    'parle': 'gestic_talk_neutral_01',
    'assis': 'sit_chair_idle_neutral_01',
}
TAILLE_IMAGE = 1024
# Les os gardés dans les animations (les noms contiennent l'un de ces mots).
OS_DU_CORPS = ('Pelvis', 'Spine', 'Neck', 'Head', 'Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger', 'Thigh', 'Calf', 'Foot', 'Toe')


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


def exporter(chemin, animations, pas=1):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=chemin, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_skins=True, export_animations=animations, export_animation_mode='SCENE',
        export_force_sampling=True, export_optimize_animation_size=True, export_frame_step=pas,
        export_cameras=False, export_lights=False, export_all_influences=False,
        export_image_format='WEBP', export_image_quality=82,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
    )
    print(f'ÉCRIT {os.path.relpath(chemin, SORTIE)} : {os.path.getsize(chemin) / 1000:.0f} ko')


def personne(nom, dossier):
    vider()
    ici = os.path.join(SOURCES, dossier)
    bpy.ops.import_scene.fbx(filepath=os.path.join(ici, f'{dossier}.fbx'))
    squelette = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    corps = next(o for o in bpy.data.objects if o.type == 'MESH')
    for objet in list(bpy.data.objects):
        if objet not in (squelette, corps):
            bpy.data.objects.remove(objet)
    squelette.animation_data_clear()
    images = {f.rsplit('_', 2)[1]: os.path.join(ici, f) for f in os.listdir(ici) if f.endswith('_color.tga')}  # body, head, opacity

    # Une matière simple par partie : son image de couleur, allégée. « opacity » : cheveux et cils ajourés.
    for matiere in corps.data.materials:
        partie = next((p for p in images if matiere.name.endswith(p) or f'_{p}' in matiere.name), None)
        if partie is None:
            print(f'MATIÈRE SANS IMAGE {matiere.name}')
            continue
        image = bpy.data.images.load(images[partie])
        image.scale(TAILLE_IMAGE, TAILLE_IMAGE)
        matiere.name = partie
        arbre = matiere.node_tree
        arbre.nodes.clear()
        sortie = arbre.nodes.new('ShaderNodeOutputMaterial')
        surface = arbre.nodes.new('ShaderNodeBsdfPrincipled')
        texture = arbre.nodes.new('ShaderNodeTexImage')
        texture.image = image
        surface.inputs['Roughness'].default_value = 0.85
        arbre.links.new(texture.outputs['Color'], surface.inputs['Base Color'])
        arbre.links.new(surface.outputs['BSDF'], sortie.inputs['Surface'])
        if partie == 'opacity':
            arbre.links.new(texture.outputs['Alpha'], surface.inputs['Alpha'])
    haut = max((corps.matrix_world @ s.co).z for s in corps.data.vertices)
    print(f'PERSONNE {nom} : {haut:.2f} m, {sum(len(p.vertices) - 2 for p in corps.data.polygons)} triangles, matières {[m.name for m in corps.data.materials]}')

    bpy.ops.object.select_all(action='DESELECT')
    squelette.select_set(True)
    corps.select_set(True)
    exporter(os.path.join(SORTIE, 'personnes', f'{nom}.glb'), animations=False)
    return round(haut, 3)


def animation(genre, nom, fichier):
    vider()
    scene = bpy.context.scene
    bpy.ops.import_scene.fbx(filepath=os.path.join(SOURCES, 'animations', f'{genre}_{fichier}.fbx'))
    squelette = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    for objet in list(bpy.data.objects):
        if objet is not squelette:
            bpy.data.objects.remove(objet)
    debut, fin = (int(round(v)) for v in squelette.animation_data.action.frame_range)
    scene.frame_start, scene.frame_end = debut, fin

    # Mesures : la distance parcourue par le bassin, et l'image où le pied gauche est le plus en avant (l'avant : -Y).
    os_ = squelette.pose.bones
    lieu = lambda nom_os: squelette.matrix_world @ os_[nom_os].head
    bassins, ecarts = [], []
    for image in range(debut, fin + 1):
        scene.frame_set(image)
        bassins.append(lieu('Bip01 Pelvis').copy())
        ecarts.append(lieu('Bip01 L Foot').y - bassins[-1].y)
    distance = (bassins[-1] - bassins[0]).length
    pas_gauche = ecarts.index(min(ecarts)) / (fin - debut)
    reglage = {'duree': round((fin - debut) / scene.render.fps, 3), 'distance': round(distance, 3), 'pasGauche': round(pas_gauche, 3), 'bassin': round(bassins[0].z, 3)}
    print(f'ANIMATION {genre}-{nom} : {reglage}')

    # Pour alléger : on retire les os du visage et les bouts d'os, que le site n'anime pas,
    # et les longues animations lentes ne gardent qu'une pose sur deux.
    bpy.ops.object.select_all(action='DESELECT')
    squelette.select_set(True)
    bpy.context.view_layer.objects.active = squelette
    bpy.ops.object.mode_set(mode='EDIT')
    for os_edit in list(squelette.data.edit_bones):
        if not any(mot in os_edit.name for mot in OS_DU_CORPS) or os_edit.name.endswith('Nub'):
            squelette.data.edit_bones.remove(os_edit)
    bpy.ops.object.mode_set(mode='OBJECT')
    exporter(os.path.join(SORTIE, 'animations', f'{genre}-{nom}.glb'), animations=True, pas=2 if fin - debut > 150 else 1)
    return reglage


chemin_reglages = os.path.join(SORTIE, 'animations', 'reglages.json')
reglages = json.load(open(chemin_reglages)) if os.path.exists(chemin_reglages) else {}
if 'animations' not in MOTS:
    reglages['tailles'] = {nom: personne(nom, dossier) for nom, dossier in PERSONNES.items() if not any(m in PERSONNES for m in MOTS) or nom in MOTS}
if 'personnes' not in MOTS and not any(m in PERSONNES for m in MOTS):
    for genre in ('f', 'm'):
        reglages[genre] = {nom: animation(genre, nom, fichier) for nom, fichier in ANIMATIONS.items()}
os.makedirs(os.path.dirname(chemin_reglages), exist_ok=True)
json.dump(reglages, open(chemin_reglages, 'w'), indent=1, ensure_ascii=False)
