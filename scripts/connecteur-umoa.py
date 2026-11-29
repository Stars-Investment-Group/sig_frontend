"""Connecteur UMOA-Titres : recupere les nouvelles courbes de taux.

    python -I scripts/connecteur-umoa.py <dossier_archive> [--ecrire]

Sans `--ecrire`, le script ne telecharge rien : il dit seulement ce qu'il
ferait. C'est volontaire — on regarde avant d'ecrire.

Pourquoi la page et non l'API
-----------------------------
Le site est un WordPress, et son API REST (`/wp-json/wp/v2/media`) repond.
Mais elle est **inutilisable ici**, et le constat est mesure, pas suppose :
interrogee le 2026-11-29, le classeur le plus recent qu'elle expose date du
2026-05-18 — et c'est un calendrier de 2022. La derniere courbe qu'elle voit
est celle du 2025-06-02, alors que le site en publie une au 2026-11-20.

La cause tient a la facon dont les fichiers sont ranges : ils sont rattaches
a des pages d'emission (`/emission/...`), et WordPress ne sert aux visiteurs
non authentifies que les fichiers attaches a des contenus publics. L'API rend
donc un echantillon **troue**, sans le dire — exactement le genre de panne
silencieuse qui fait croire qu'on a tout.

La page `/courbes-des-taux/`, elle, est l'index reel : 406 publications au
2026-11-29. Le connecteur la lit.

Ce que ce script ne fait pas, et pourquoi
-----------------------------------------
**Il ne lit jamais la date dans le nom du fichier.** Ce depot s'est deja fait
piéger une fois : un filtre sur le mot « courbe » avait ecarte quinze
classeurs nommes `YC-02.janv_.26.xlsx`, et ces quinze-la etaient precisement
les trous de 2026. Le site emploie au moins six conventions de nommage :

    COURBES-DE-TAUX-au.02.06.2025.xlsx      COURBES-DE-TAUX-au-15.07.2024.xlsx
    COURBES-DE-TAUX-au-07-10-22.xlsx        COURBES-DES-TAUX-au-03.04.26.xlsx
    UMOA_Courbes_Taux_31-12-2018.xlsx       YC-02.janv_.26.xlsx

Aucune regle ne les couvre toutes. Le script prend donc **tout `.xlsx`** de la
page, ecarte ce qui est deja sur le disque par son nom de fichier exact, et
laisse `lire-courbes-taux.py` lire la date **a l'interieur** du classeur. Un
fichier hors sujet sera signale a la lecture, pas devine au telechargement.
"""

import os
import re
import ssl
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import unquote, urljoin

PAGE = "https://umoatitres.org/courbes-des-taux/"

# Un identifiant clair plutot qu'un deguisement. Si le site refuse les
# clients automatises, on veut le savoir et en discuter, pas le contourner.
AGENT = "SIG-Tracker-Connecteur/1.0 (lecture des courbes de taux publiees)"

DELAI = 45


def recuperer(url: str, agent: str) -> bytes:
    requete = urllib.request.Request(url, headers={
        "User-Agent": agent,
        "Accept": "*/*",
        "Accept-Language": "fr-FR,fr;q=0.9",
    })
    contexte = ssl.create_default_context()
    with urllib.request.urlopen(requete, timeout=DELAI, context=contexte) as r:
        return r.read()


def liens_classeurs(html: str, base: str) -> list[str]:
    """Toutes les adresses de classeurs de la page, sans doublon.

    On ne filtre **que** sur l'extension. Pas sur le nom, pas sur un chemin
    attendu : c'est la seule chose que les six conventions ont en commun.
    """
    vus: list[str] = []
    for brut in re.findall(r'''(?:href|src)=["']([^"']+\.xlsx?)["']''', html, re.I):
        absolu = urljoin(base, brut.strip())
        if absolu not in vus:
            vus.append(absolu)
    return vus


def nom_de(url: str) -> str:
    return unquote(url.rsplit("/", 1)[-1])


def deja_la(dossier: Path) -> set[str]:
    """Les classeurs deja presents, par nom de fichier en minuscules.

    La comparaison est volontairement sur le **nom exact** : deduire une date
    du nom pour comparer, ce serait reintroduire le defaut que ce script
    evite. Au pire on retelecharge un fichier, ce qui ne coute rien ; le
    lecteur ecarte ensuite les doublons sur la date lue dans le classeur.
    """
    if not dossier.exists():
        return set()
    return {f.name.lower() for f in dossier.rglob("*.xls*") if not f.name.startswith("~$")}


def main(archive: str, ecrire: bool, agent: str) -> int:
    dossier = Path(archive)
    sortie = dossier / "_nouveaux"

    print(f"page       : {PAGE}")
    print(f"archive    : {dossier}")
    print()

    try:
        html = recuperer(PAGE, agent).decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        print(f"REFUS DU SITE : HTTP {e.code} {e.reason}")
        print()
        print("Le site refuse les clients automatises — mesure le 2026-11-29")
        print("depuis deux reseaux differents, alors qu'un navigateur passe.")
        print("Le blocage porte donc sur le client, pas sur l'adresse.")
        print()
        print("On ne deguise pas ce script en navigateur : ce serait defaire")
        print("une protection posee volontairement, et un contournement")
        print("remarque couterait l'acces entier, y compris manuel.")
        print()
        print("Marche a suivre, qui automatise tout sauf le clic :")
        print(f"  1. ouvrir {PAGE} dans un navigateur")
        print("  2. telecharger les releves plus recents que le dernier connu")
        print(f"  3. les deposer n'importe ou sous {dossier}")
        print("     (le lecteur parcourt l'arborescence, le rangement est libre)")
        print("  4. relancer la chaine :")
        print(f'       python -I scripts/lire-courbes-taux.py "{dossier}" courbes.json')
        print("       python -I scripts/courbes-vers-fixture.py courbes.json \\")
        print("              client/src/data/courbesUmoa.ts")
        print()
        print("Une demande d'acces officielle a l'agence reste la bonne")
        print("solution de fond : umoatitres@umoatitres.org")
        return 2
    except Exception as e:  # reseau, DNS, TLS
        print(f"ECHEC RESEAU : {type(e).__name__} — {e}")
        return 2

    print(f"page lue   : {len(html) // 1024} Ko")

    liens = liens_classeurs(html, PAGE)
    if not liens:
        print()
        print("AUCUN CLASSEUR TROUVE sur la page.")
        print("La page se remplit peut-etre apres coup, par un appel separe.")
        print("Dites-le-moi : on passera par ce que le navigateur affiche.")
        return 3

    presents = deja_la(dossier)
    manquants = [u for u in liens if nom_de(u).lower() not in presents]

    print(f"classeurs listes   : {len(liens)}")
    print(f"deja dans l'archive: {len(liens) - len(manquants)}")
    print(f"a recuperer        : {len(manquants)}")
    print()

    if not manquants:
        print("Rien de nouveau. L'archive est a jour.")
        return 0

    for u in manquants:
        print(f"   {nom_de(u)}")
    print()

    if not ecrire:
        print("Essai a blanc — rien n'a ete telecharge.")
        print("Relancez avec --ecrire pour recuperer ces fichiers.")
        return 0

    sortie.mkdir(parents=True, exist_ok=True)
    recuperes = 0
    for u in manquants:
        cible = sortie / nom_de(u)
        try:
            donnees = recuperer(u, agent)
        except Exception as e:
            print(f"   echec  {nom_de(u)} — {type(e).__name__}")
            continue
        # Un classeur xlsx est une archive zip : elle commence par « PK ».
        # Sans ce controle, une page d'erreur HTML serait enregistree sous
        # un nom en .xlsx et ne planterait qu'au moment de la lecture.
        if not donnees.startswith(b"PK"):
            print(f"   ignore {nom_de(u)} — ce n'est pas un classeur ({len(donnees)} octets)")
            continue
        cible.write_bytes(donnees)
        recuperes += 1
        print(f"   ok     {nom_de(u)}  ({len(donnees) // 1024} Ko)")

    print()
    print(f"{recuperes} classeur(s) ecrit(s) dans {sortie}")
    print()
    print("Etape suivante :")
    print(f'   python -I scripts/lire-courbes-taux.py "{dossier}" courbes.json')
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(
        args[0],
        "--ecrire" in sys.argv,
        os.environ.get("UMOA_AGENT", AGENT),
    ))
