"""Prépare les sons bruts pour le site : découpe, boucles sans couture, niveaux, mp3. Appelé par outils/sons.py monter.

Ce qui est fait, et pourquoi :
- la musique : elle commence par une intro puis tient un rythme stable. On cherche dans la partie stable deux
  moments qui se ressemblent le plus, à un nombre entier de mesures l'un de l'autre, et on fond l'un dans l'autre.
  Le site joue l'intro une fois, puis tourne sur cette boucle (repères « debut » et « fin » de src/sons.json) ;
- l'ambiance : demandée « en boucle » à ElevenLabs, elle se raccorde déjà ;
- les deux boucles finissent par un court rappel de leur début : le décodage d'un mp3 décale le son de quelques
  millièmes de seconde, et ce rappel rend le raccord insensible à ce décalage ;
- les pas : la marche brute est découpée pas par pas, on garde les plus nets ;
- les voix : une syllabe par lettre. Chacune est coupée à son attaque, raccourcie, mise au même niveau, puis toutes
  sont rangées dans un seul fichier par voix, une case de 0,4 seconde par lettre (le site retrouve chaque attaque
  en lisant le fichier : voir `parler` dans src/sons.js).
"""
import json, os, subprocess, tempfile, wave
import numpy as np

SR = 44100


def lire(ff, chemin, canaux):
    brut = subprocess.run([ff, '-v', 'error', '-i', chemin, '-f', 'f32le', '-ac', str(canaux), '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(brut, dtype=np.float32).reshape(-1, canaux).copy()


def ecrire(ff, x, chemin, debit):
    x = np.clip(x, -1, 1)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        temporaire = f.name
    with wave.open(temporaire, 'wb') as w:
        w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    subprocess.run([ff, '-v', 'error', '-y', '-i', temporaire, '-codec:a', 'libmp3lame', '-b:a', debit, chemin], check=True)
    os.remove(temporaire)
    return os.path.getsize(chemin)


def niveau(x, pic_db):
    """Met le plus fort du son à `pic_db` décibels."""
    return x * (10 ** (pic_db / 20) / max(np.abs(x).max(), 1e-9))


def fondus(x, entree=0.004, sortie=0.03):
    x = x.copy()
    a, b = int(entree * SR), int(sortie * SR)
    x[:a] *= np.linspace(0, 1, a)[:, None]
    x[-b:] *= np.linspace(1, 0, b)[:, None]
    return x


def enveloppe(x, pas):
    mono = x.mean(axis=1)
    n = int(SR * pas)
    m = len(mono) // n
    return np.sqrt((mono[:m * n].reshape(m, n) ** 2).mean(axis=1))


def boucle_musique(x):
    """Renvoie (son prêt, début de boucle, fin de boucle) en secondes."""
    mono = x.mean(axis=1)
    n, saut = 2048, 1024
    m = (len(mono) - n) // saut
    spectre = np.abs(np.fft.rfft(np.stack([mono[i * saut:i * saut + n] for i in range(m)]) * np.hanning(n), axis=1))
    f = np.fft.rfftfreq(n, 1 / SR)
    bords = np.geomspace(60, 12000, 37)
    bandes = np.log1p(20 * np.stack([spectre[:, (f >= bords[k]) & (f < bords[k + 1])].sum(axis=1) for k in range(36)], axis=1))
    pas = saut / SR
    fenetre = int(3.0 / pas)
    # Fin du son utile : avant le fondu de fin du morceau.
    env = enveloppe(x, 0.5)
    fin_utile = (np.where(env > env.max() * 0.25)[0][-1]) * 0.5 - 4.5
    meilleur = (0, 0, 0)
    for a in range(int(20 / pas), int(30 / pas)):
        A = bandes[a:a + fenetre]
        for b in range(a + int(28 / pas), min(m - fenetre, int(fin_utile / pas))):  # au moins 28 secondes de boucle
            Bm = bandes[b:b + fenetre]
            s = float((A * Bm).sum() / (np.linalg.norm(A) * np.linalg.norm(Bm)))
            if s > meilleur[0]:
                meilleur = (s, a, b)
    ressemblance, a, b = meilleur
    a, b = a * saut, b * saut
    # Au millième près : on cale les deux moments sur la forme d'onde.
    ref = mono[a:a + SR]
    ecarts = range(-1500, 1501, 4)
    b += max(ecarts, key=lambda d: float(np.dot(ref, mono[b + d:b + d + SR])))
    fondu = int(0.3 * SR)
    rampe = np.linspace(0, 1, fondu)[:, None]
    raccord = x[b:b + fondu] * (1 - rampe) + x[a:a + fondu] * rampe  # la fin de la boucle se fond dans son début
    corps = np.concatenate([x[a + fondu:b], raccord])                  # une boucle entière, qui se referme sur elle-même
    rappel = corps[:int(0.4 * SR)]
    pret = np.concatenate([x[:a + fondu], corps, rappel])
    debut = (a + fondu) / SR + 0.15
    return pret, debut, debut + len(corps) / SR, ressemblance


def decouper_pas(x, combien=5):
    env = enveloppe(x, 0.004)
    seuil = env.max() * 0.25
    departs, i = [], 0
    while i < len(env):
        if env[i] > seuil:
            departs.append(i)
            i += int(0.25 / 0.004)  # deux pas ne se suivent pas à moins d'un quart de seconde
        else:
            i += 1
    morceaux = []
    for k, d in enumerate(departs):
        debut = max(0, int(d * 0.004 * SR) - int(0.012 * SR))
        suivant = int(departs[k + 1] * 0.004 * SR) - int(0.03 * SR) if k + 1 < len(departs) else len(x)
        fin = min(suivant, debut + int(0.32 * SR), len(x))
        if fin - debut > 0.12 * SR:
            morceaux.append(x[debut:fin])
    # Les plus nets : ceux dont l'attaque domine le plus leur propre queue.
    morceaux.sort(key=lambda p: -float(np.abs(p[:int(0.06 * SR)]).max() / (np.abs(p[int(0.15 * SR):]).mean() + 1e-6)))
    return [fondus(niveau(p, -6), 0.002, 0.06) for p in morceaux[:combien]]


def sans_silences(x, marge=0.02):
    env = enveloppe(x, 0.005)
    actif = np.where(env > env.max() * 0.04)[0]
    return x[max(0, int(actif[0] * 0.005 * SR) - int(marge * SR)):min(len(x), int((actif[-1] + 1) * 0.005 * SR) + int(marge * 2 * SR))]


CASE = 0.4  # secondes par lettre dans le fichier d'une voix


def syllabe(x):
    """Le début d'une syllabe : de son attaque à un quart de seconde plus loin, à un niveau commun."""
    env = enveloppe(x, 0.002)
    depart = int(np.argmax(env > env.max() * 0.1)) * 0.002
    morceau = x[max(0, int(depart * SR) - int(0.004 * SR)):][:int(0.25 * SR)]
    coeur = morceau[:int(0.14 * SR)]
    morceau = morceau * (0.16 / max(float(np.sqrt((coeur ** 2).mean())), 1e-6))  # même force pour toutes
    return fondus(np.clip(morceau, -0.9, 0.9), 0.002, 0.05)


def monter(sons, bruts, sortie, liste, ff, syllabes, nom_lettre):
    os.makedirs(sortie, exist_ok=True)
    brut = lambda nom: os.path.join(bruts, nom + '.mp3')
    poids = 0
    fiche = {'pas': {}, 'voix': {}}

    musique, debut, fin, ressemblance = boucle_musique(lire(ff, brut('musique'), 2))
    poids += ecrire(ff, niveau(musique, -3), os.path.join(sortie, 'musique.mp3'), '112k')
    fiche['musique'] = {'fichier': 'musique.mp3', 'debut': round(debut, 4), 'fin': round(fin, 4)}
    print(f'musique : intro de {debut:.1f} s puis boucle de {fin - debut:.2f} s (ressemblance {ressemblance:.4f})')

    ambiance = lire(ff, brut('ambiance'), 2)
    poids += ecrire(ff, niveau(np.concatenate([ambiance, ambiance[:int(0.4 * SR)]]), -8), os.path.join(sortie, 'ambiance.mp3'), '96k')
    fiche['ambiance'] = {'fichier': 'ambiance.mp3', 'debut': 0.15, 'fin': round(0.15 + len(ambiance) / SR, 4)}

    for sol in ('rue', 'boutique'):
        fiche['pas'][sol] = []
        for i, pas in enumerate(decouper_pas(lire(ff, brut(f'pas-{sol}'), 1)), 1):
            nom = f'pas-{sol}-{i}.mp3'
            poids += ecrire(ff, pas, os.path.join(sortie, nom), '64k')
            fiche['pas'][sol].append(nom)
        print(f'pas ({sol}) : {len(fiche["pas"][sol])} gardés')

    for genre in ('femme', 'homme'):
        lettres = list(syllabes)
        planche = np.zeros((int(CASE * SR) * len(lettres), 1), dtype=np.float32)
        for i, lettre in enumerate(lettres):
            son = syllabe(lire(ff, brut(f'syllabe-{genre}-{nom_lettre.get(lettre, lettre)}'), 1))
            depart = i * int(CASE * SR) + int(0.08 * SR)
            planche[depart:depart + len(son)] = son
        poids += ecrire(ff, planche, os.path.join(sortie, f'voix-{genre}.mp3'), '96k')
        fiche['voix'][genre] = {'fichier': f'voix-{genre}.mp3', 'case': CASE, 'lettres': lettres}

    for nom in ('carillon', 'commande'):
        son = fondus(niveau(sans_silences(lire(ff, brut(nom), 1), 0.01), -4), 0.002, 0.08)
        poids += ecrire(ff, son, os.path.join(sortie, nom + '.mp3'), '64k')
        fiche[nom] = nom + '.mp3'

    json.dump(fiche, open(liste, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print(f'{poids // 1024} Ko en tout, liste écrite dans {os.path.relpath(liste)}')
