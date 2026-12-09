// Prépare les personnages du style dessin (Quaternius, domaine public, téléchargés sur poly.pizza) :
// ne garde que les animations utiles au site, et range les fichiers dans public/personnage/dessin.
// Les fichiers d'origine sont dans blender/sources/personnages-dessin (voir SOURCES.txt).
//
//   node blender/alleger-personnages-dessin.mjs   (avec @gltf-transform/core et @gltf-transform/functions installés)
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup } from '@gltf-transform/functions';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ici = path.dirname(fileURLToPath(import.meta.url));
const GARDER = ['Idle', 'Walk', 'Run', 'Wave'];
const PERSONNES = ['homme-tee', 'homme-sweat', 'homme-crete', 'femme-robe', 'femme-veste', 'femme-rose'];

const io = new NodeIO();
for (const nom of PERSONNES) {
  const document = await io.read(path.join(ici, 'sources', 'personnages-dessin', `${nom}.glb`));
  for (const animation of document.getRoot().listAnimations()) {
    const court = animation.getName().split('|').pop();
    if (GARDER.includes(court)) {
      animation.setName(court);
      continue;
    }
    animation.listChannels().forEach((canal) => canal.dispose());
    animation.listSamplers().forEach((courbe) => courbe.dispose());
    animation.dispose();
  }
  await document.transform(prune(), dedup());
  const sortie = path.join(ici, '..', 'public', 'personnage', 'dessin', `${nom}.glb`);
  await io.write(sortie, document);
  console.log(nom, document.getRoot().listAnimations().map((a) => a.getName()).join(' '));
}
