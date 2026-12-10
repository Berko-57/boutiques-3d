#!/usr/bin/env python3
"""Fabrique les sons du monde Boutik (dossier public/sons/) avec ElevenLabs.

Deux temps :
  python3 outils/sons.py generer [nom...]   demande les sons à ElevenLabs (payant, en crédits du compte)
  <python avec numpy> outils/sons.py monter  les prépare pour le site (découpe, boucles, niveaux, mp3)

- La clé n'est pas dans le dépôt : elle est lue dans ~/.config/elevenlabs/cle.env (ELEVENLABS_API_KEY=...).
- Les fichiers bruts vont dans ~/Sites/boutik-essais/sons-bruts/. Un son déjà là n'est jamais redemandé :
  pour le refaire, effacer son fichier brut. `generer` affiche les crédits dépensés.
- `monter` a besoin de ffmpeg (~/reel/bin/ffmpeg sur ce Mac) et de numpy.
- Les vendeurs parlent « en yaourt », lettre par lettre : on enregistre une syllabe par lettre, dite par deux voix
  d'origine d'ElevenLabs, et le site les enchaîne vite et aigu. Aucun texte du site n'est envoyé.
"""
import json, os, sys, time, urllib.request, urllib.error

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRUTS = os.path.expanduser('~/Sites/boutik-essais/sons-bruts')
SORTIE = os.path.join(RACINE, 'public', 'sons')
LISTE = os.path.join(RACINE, 'src', 'sons.json')
FF = os.path.expanduser('~/reel/bin/ffmpeg')
API = 'https://api.elevenlabs.io'

VOIX = {'femme': 'cgSgspJ2msm6clMCkdW9', 'homme': 'bIHbv24MWmeRgasZH58o'}  # Jessica et Will, voix d'origine
# Les vendeurs parlent lettre par lettre : chaque lettre du texte déclenche une courte syllabe, jouée vite et aiguë
# (voir `parler` dans src/sons.js). Une syllabe par lettre, dite une fois par chaque voix.
SYLLABES = {
    'a': 'A !', 'e': 'Eu !', 'é': 'É !', 'i': 'I !', 'o': 'O !', 'u': 'U !',
    'b': 'Ba !', 'c': 'Ko !', 'd': 'Di !', 'f': 'Fa !', 'g': 'Gou !', 'j': 'Ji !', 'k': 'Ké !', 'l': 'Lo !', 'm': 'Mi !',
    'n': 'Na !', 'p': 'Pou !', 'q': 'Ku !', 'r': 'Ro !', 's': 'Si !', 't': 'Ta !', 'v': 'Vé !', 'w': 'Wa !', 'x': 'Xi !', 'z': 'Zo !',
}
NOM_LETTRE = {'é': 'e-aigu'}  # pour les noms de fichiers

# nom du fichier brut -> (genre de demande, réglages)
SONS = {
    'musique': ('musique', {
        'prompt': 'Lofi hip hop instrumental for a calm shopping stroll. Mellow Rhodes electric piano chords, soft boom bap drums, '
                  'warm round bass, light vinyl crackle. Sunny, relaxed, unobtrusive background music. 80 bpm, the same steady groove '
                  'from the very first second to the very last, no intro, no build-up, no breakdown, no outro, no vocals.',
        'music_length_ms': 66000, 'model_id': 'music_v1', 'force_instrumental': True}),
    'ambiance': ('bruit', {
        'text': 'Calm pedestrian shopping street ambience on a sunny morning, soft distant indistinct chatter, light breeze, '
                'a few small birds far away, no traffic, no music, no close footsteps', 'duration_seconds': 22, 'loop': True, 'prompt_influence': 0.45}),
    'carillon': ('bruit', {'text': 'Small brass shop door bell, one gentle short ding as the door opens, clean, close', 'duration_seconds': 1.5, 'prompt_influence': 0.6}),
    'commande': ('bruit', {'text': 'Gentle short success chime, two soft marimba notes rising, user interface sound', 'duration_seconds': 1.2, 'prompt_influence': 0.6}),
}
# Les pas : demandés un par un, ils sortent presque muets. On demande donc une marche de quelques secondes,
# et `monter` y découpe les pas les plus nets.
SONS['pas-rue'] = ('bruit', {'text': 'Slow steady footsteps, one person walking in sneakers on stone pavement, close microphone, dry, '
                                     'isolated, clear separate steps, no background noise', 'duration_seconds': 6, 'prompt_influence': 0.7})
SONS['pas-boutique'] = ('bruit', {'text': 'Slow steady footsteps, one person walking in sneakers on a wooden shop floor indoors, close microphone, '
                                          'dry, isolated, clear separate steps, no background noise', 'duration_seconds': 6, 'prompt_influence': 0.7})
for genre, voix in VOIX.items():
    for lettre, texte in SYLLABES.items():
        SONS[f'syllabe-{genre}-{NOM_LETTRE.get(lettre, lettre)}'] = ('voix', {'voix': voix, 'text': texte, 'model_id': 'eleven_flash_v2_5', 'language_code': 'fr',
                                                                      'voice_settings': {'stability': 0.6, 'similarity_boost': 0.75, 'style': 0.1, 'speed': 1.0}})

def cle():
    for ligne in open(os.path.expanduser('~/.config/elevenlabs/cle.env')):
        if ligne.startswith('ELEVENLABS_API_KEY='):
            return ligne.split('=', 1)[1].strip().strip('"')
    raise SystemExit('Clé ElevenLabs introuvable')


def appel(chemin, corps=None):
    requete = urllib.request.Request(API + chemin, data=json.dumps(corps).encode() if corps is not None else None,
                                     headers={'xi-api-key': cle(), 'Content-Type': 'application/json'})
    for essai in range(5):
        try:
            with urllib.request.urlopen(requete, timeout=600) as reponse:
                return reponse.read()
        except urllib.error.HTTPError as erreur:
            if erreur.code == 429 and essai < 4:  # trop de demandes à la suite : on attend, puis on redemande
                time.sleep(8 * (essai + 1))
                continue
            raise SystemExit(f'ElevenLabs a refusé {chemin} : {erreur.code} {erreur.read()[:400].decode(errors="replace")}')


def credits():
    return json.loads(appel('/v1/user/subscription'))['character_count']


def generer(noms):
    os.makedirs(BRUTS, exist_ok=True)
    depart = credits()
    for nom in noms or SONS:
        genre, reglages = SONS[nom]
        brut = os.path.join(BRUTS, nom + '.mp3')
        if os.path.exists(brut):
            print(f'{nom} : déjà là')
            continue
        if genre == 'musique':
            audio = appel('/v1/music?output_format=mp3_44100_128', reglages)
        elif genre == 'bruit':
            audio = appel('/v1/sound-generation?output_format=mp3_44100_128', {'model_id': 'eleven_text_to_sound_v2', **reglages})
        else:
            corps = {k: v for k, v in reglages.items() if k != 'voix'}
            audio = appel(f"/v1/text-to-speech/{reglages['voix']}?output_format=mp3_44100_128", corps)
        open(brut, 'wb').write(audio)
        print(f'{nom} : {len(audio) // 1024} Ko')
        time.sleep(1.5)
    time.sleep(6)  # le compteur du compte se met à jour avec un peu de retard
    print(f'Crédits dépensés : {credits() - depart} (il en reste {json.loads(appel("/v1/user/subscription"))["character_limit"] - credits()})')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'generer':
        generer(sys.argv[2:])
    elif len(sys.argv) > 1 and sys.argv[1] == 'monter':
        from sons_montage import monter  # voir outils/sons_montage.py
        monter(SONS, BRUTS, SORTIE, LISTE, FF, SYLLABES, NOM_LETTRE)
    else:
        print(__doc__)
