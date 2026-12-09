#!/bin/sh
# Télécharge les personnes et les animations de la bibliothèque Microsoft Rocketbox (licence MIT) dont blender/humains.py a besoin.
# Les fichiers d'origine sont lourds (40 Mo par personne) : ils ne sont pas dans le dépôt, ce script les remet en place.
#
#   sh blender/telecharger-rocketbox.sh
#
# Source : https://github.com/microsoft/Microsoft-Rocketbox
set -e
ICI="$(cd "$(dirname "$0")" && pwd)/sources/rocketbox"
BASE="https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets"
prendre() { # prendre <adresse> <fichier>
  [ -s "$2" ] || { mkdir -p "$(dirname "$2")"; curl -sfL --retry 3 -o "$2" "$1" || { echo "ÉCHEC $1"; rm -f "$2"; }; }
}

# Les personnes : <dossier> <préfixe des textures> <images>. Toutes n'ont pas l'image « opacity » (cheveux et cils ajourés).
while read -r nom prefixe images; do
  [ -n "$nom" ] || continue
  prendre "$BASE/Avatars/Adults/$nom/Export/$nom.fbx" "$ICI/$nom/$nom.fbx"
  for image in $images; do
    prendre "$BASE/Avatars/Adults/$nom/Textures/${prefixe}_${image}_color.tga" "$ICI/$nom/${prefixe}_${image}_color.tga"
  done
done <<LISTE
Female_Adult_08 f008 body head opacity
Female_Adult_14 f017 body head opacity
Male_Adult_02 m003 body head opacity
Male_Adult_05 m009 body head opacity
Male_Adult_09 m017 body head opacity
Male_Adult_12 m007 body head
Male_Adult_16 m019 body head
LISTE

# Les animations, en version féminine (f) et masculine (m)
for genre in f m; do
  for anim in idle_neutral_01 gestic_talk_neutral_01 sit_chair_idle_neutral_01; do
    prendre "$BASE/Animations/all_animations_max_motextr_static/${genre}_$anim.max.fbx" "$ICI/animations/${genre}_$anim.fbx"
  done
  for anim in walk_neutral_01 run_neutral_01; do
    prendre "$BASE/Animations/all_animations_max_motextr_xy/${genre}_$anim.max.fbx" "$ICI/animations/${genre}_$anim.fbx"
  done
done
prendre "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/LICENSE.md" "$ICI/LICENSE.md"
echo "Fichiers Rocketbox en place dans $ICI"
