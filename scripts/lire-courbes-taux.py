"""Lecteur des courbes de taux UMOA-Titres.

UMOA-Titres publie un classeur `COURBES-DE-TAUX...xlsx` portant, pour chacun
des huit États de l'Union, la courbe des taux souverains : une ligne par
maturité, deux colonnes — le taux zéro coupon et le taux après lissage. Ce
script transforme une arborescence de ces classeurs en un JSON que
`sovereign_yields` peut recevoir.

    python -I scripts/lire-courbes-taux.py <dossier> [sortie.json]

Le dossier est parcouru **récursivement** : le partage de la direction range
les classeurs en `<année>/<mois>/`, et il y en a **un par semaine**, pas un
par mois — août 2026 en compte quatre. Les noms ne sont pas réguliers pour
autant : « Copie-de-… », « … (1).xlsx », et un schéma entièrement différent
avant 2019 (`UMOA_Courbes_Taux_31-12-2018.xlsx`). Le script se repère donc
sur la date lue **dans** le classeur, pas sur le nom du fichier, et écarte
les doublons de date.

Pourquoi un script Python dans un dépôt JavaScript
--------------------------------------------------
Un `.xlsx` est une archive zip, et Node n'a pas de décompression en
bibliothèque standard : il faudrait une dépendance pour un outil qui tourne
une fois par mois, hors build. Python, lui, lit le format sans rien installer.
Le script ne dépend donc de rien et n'entre pas dans le bundle.

Ce qu'il ne fait pas
--------------------
Il n'écrit pas en base. Il produit un fichier que l'on relit — l'injection
reste une étape séparée et explicite, comme pour `seed-neon.mjs`.

Relevé sur les classeurs du 2024-04-08 et du 2026-08-14 : **la structure est
identique entre les deux**, seuls l'ordre des onglets et la grille des
maturités changent. Le lecteur ne présume donc ni l'un ni l'autre.
"""

import json
import re
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, timedelta
from pathlib import Path

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

# Les onglets portent le nom du pays, l'application parle en ISO alpha-3.
PAYS = {
    "benin": "BEN",
    "burkina": "BFA",
    "cote divoire": "CIV",
    "cote d ivoire": "CIV",
    "guinee bissau": "GNB",
    "mali": "MLI",
    "niger": "NER",
    "senegal": "SEN",
    "togo": "TGO",
}

# Excel compte les jours depuis le 1900-01-00, avec le bogue de l'année
# bissextile de 1900 ; l'origine pratique est donc le 30 décembre 1899.
ORIGINE_EXCEL = date(1899, 12, 30)


def sans_accent(texte):
    t = unicodedata.normalize("NFD", texte or "")
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", t.lower()).strip()


# Les onglets dont l'absence est normale : ni un pays, ni une erreur.
ONGLETS_ATTENDUS_SANS_PAYS = ("feuil", "sheet", "umoa", "umao", "ensemble", "union",
                              "synthese", "graph", "donnees", "data")

# Tout nom d'onglet non reconnu passe ici, pour etre signale en fin de lecture.
onglets_inconnus: dict[str, str] = {}


def code_pays(nom_onglet):
    """Le code ISO d'un onglet pays, ou None.

    La correspondance ne peut pas etre une egalite : le 2026-11-29, deux
    classeurs ont fait disparaitre le Burkina Faso de tout le produit, sans
    la moindre erreur, parce qu'ils nomment leur onglet « BURKINA FASO » la
    ou les precedents disaient « Burkina ». Treize points de courbe et un
    Etat entier evapores, avec un fichier parfaitement lisible.

    On cherche donc le mot-cle **dans** le libelle, et surtout : tout onglet
    non reconnu est collecte et affiche a la fin. Une orthographe nouvelle
    doit se voir, pas se traduire par un pays manquant.
    """
    cle = re.sub(r"\s+", " ", sans_accent(nom_onglet))
    if not cle:
        return None

    direct = PAYS.get(cle)
    if direct:
        return direct

    for mot, code in PAYS.items():
        if mot in cle:
            return code

    if not any(cle.startswith(p) for p in ONGLETS_ATTENDUS_SANS_PAYS):
        onglets_inconnus.setdefault(cle, nom_onglet)
    return None


def colonne(ref):
    lettres = re.match(r"[A-Z]+", ref or "A").group(0)
    n = 0
    for c in lettres:
        n = n * 26 + (ord(c) - 64)
    return n - 1


def mois_de(maturite):
    """« 3 mois » / « 10 ans » -> un nombre de mois, pour trier la courbe."""
    m = re.search(r"(\d+)\s*(mois|an)", sans_accent(maturite))
    if not m:
        return None
    n = int(m.group(1))
    return n if m.group(2) == "mois" else n * 12


def lignes_de(z, nom_fichier, chaines):
    """Rend les lignes d'une feuille, chacune en dict {index colonne: valeur}."""
    racine = ET.fromstring(z.read(nom_fichier))
    for row in racine.iter(f"{NS}row"):
        cells = {}
        for c in row.iter(f"{NS}c"):
            v = c.find(f"{NS}v")
            isx = c.find(f"{NS}is")
            if c.get("t") == "s" and v is not None:
                val = chaines[int(v.text)]
            elif isx is not None:
                val = "".join(t.text or "" for t in isx.iter(f"{NS}t"))
            elif v is not None:
                val = v.text
            else:
                continue
            val = (val or "").strip()
            if val:
                cells[colonne(c.get("r"))] = val
        if cells:
            yield cells


def date_du_classeur(chemin, toutes_cellules):
    """La date d'arrêté : celle du classeur, le nom du fichier en recours.

    Le classeur porte un numéro de série Excel isolé sous le tableau. On ne
    retient que ceux qui tombent dans une fenêtre plausible — un taux et une
    date sont tous deux des nombres, et rien ne les distingue autrement.
    """
    for brut in toutes_cellules:
        try:
            n = float(brut)
        except (TypeError, ValueError):
            continue
        if n.is_integer() and 40000 <= n <= 60000:  # 2009 à 2064
            return (ORIGINE_EXCEL + timedelta(days=int(n))).isoformat()

    m = re.search(r"(\d{2})[.\-](\d{2})[.\-](\d{4})", Path(chemin).name)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    return None


def lire_classeur(chemin):
    """Rend (date, [points]) pour un classeur."""
    z = zipfile.ZipFile(chemin)

    chaines = []
    if "xl/sharedStrings.xml" in z.namelist():
        racine = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in racine.iter(f"{NS}si"):
            chaines.append("".join(t.text or "" for t in si.iter(f"{NS}t")))

    noms = []
    if "xl/workbook.xml" in z.namelist():
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        noms = [sh.get("name") for sh in wb.iter(f"{NS}sheet")]

    feuilles = sorted(
        n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)
    )

    points = []
    brutes = []
    for i, f in enumerate(feuilles):
        nom = noms[i] if i < len(noms) else f
        code = code_pays(nom)
        if code is None:
            continue  # « Feuil1 » et tout onglet hors des huit États.

        col_mat = col_zc = col_lisse = None
        for cells in lignes_de(z, f, chaines):
            brutes.extend(cells.values())

            # L'en-tête donne la position des colonnes : elles ne sont pas
            # au même endroit d'un classeur à l'autre, et les présumer
            # produirait des taux décalés sans rien signaler.
            if col_mat is None:
                for idx, val in cells.items():
                    s = sans_accent(val)
                    if s.startswith("maturite"):
                        col_mat = idx
                    elif "zero coupon" in s:
                        col_zc = idx
                    elif "apres lissage" in s:
                        col_lisse = idx
                continue

            maturite = cells.get(col_mat)
            mois = mois_de(maturite or "")
            if mois is None:
                continue

            def taux(col):
                if col is None or col not in cells:
                    return None
                try:
                    # Le classeur stocke des fractions : 0,0984 vaut 9,84 %.
                    return round(float(cells[col]) * 100, 4)
                except ValueError:
                    return None

            points.append(
                {
                    "countryCode": code,
                    "maturity": re.sub(r"\s+", " ", maturite.strip()),
                    "mois": mois,
                    "zeroCoupon": taux(col_zc),
                    "apresLissage": taux(col_lisse),
                }
            )

    return date_du_classeur(chemin, brutes), points


def rang_de_preference(nom):
    """Départage deux classeurs portant la même date.

    Le dossier partagé contient des doublons — un « (1) » laissé par un
    second téléchargement, un « Copie de » produit par Drive. Ils portent la
    même date et souvent la même taille. On garde le nom le plus propre,
    faute de quoi la même semaine compterait deux fois et la variation
    hebdomadaire tomberait à zéro.
    """
    n = sans_accent(nom)
    return (1 if "copie" in n else 0, 1 if re.search(r"\(\d+\)", nom) else 0, len(nom))


def main(dossier, sortie=None):
    # L'arborescence partagée est année / mois / fichiers : on descend.
    #
    # On ne filtre **pas** sur le nom. Le partage mélange au moins trois
    # conventions — `COURBES-DE-TAUX-au-28.08.2026`, `Copie-de-…` et
    # `YC-02.janv_.26` — et un filtre sur « courbe » écartait silencieusement
    # les quinze fichiers `YC-…`, qui comblent précisément les trous de 2026.
    # C'est le contenu qui décide : un classeur sans onglet pays reconnu est
    # ignoré, et on le dit.
    fichiers = sorted(
        f for f in Path(dossier).rglob("*.xls*") if not f.name.startswith("~$")
    )
    if not fichiers:
        print(f"aucun classeur sous {dossier}")
        return 1

    print(f"{len(fichiers)} classeurs trouvés sous {dossier}\n")

    releves, origine, doublons = {}, {}, []
    illisibles, hors_sujet = 0, []
    for f in sorted(fichiers, key=lambda x: rang_de_preference(x.name)):
        try:
            quand, points = lire_classeur(f)
        except Exception as e:  # un classeur abîmé ne doit pas tout arrêter
            print(f"  ILLISIBLE  {f.name[:58]:<60} {str(e)[:50]}")
            illisibles += 1
            continue
        if not points:
            hors_sujet.append(f.name)
            continue
        if not quand:
            print(f"  SANS DATE  {f.name[:58]}")
            continue
        if quand in releves:
            doublons.append((quand, f.name))
            continue
        releves[quand] = points
        origine[quand] = f.name

    for quand in sorted(releves):
        points = releves[quand]
        pays = len({p["countryCode"] for p in points})
        print(f"  {quand}  {len(points):>4} points · {pays} pays   {origine[quand][:50]}")

    if doublons:
        print(f"\n{len(doublons)} doublons écartés (même date qu'un classeur déjà lu) :")
        for quand, nom in doublons[:8]:
            print(f"   {quand}  {nom[:62]}")
        if len(doublons) > 8:
            print(f"   … et {len(doublons) - 8} autres")
    if hors_sujet:
        print(f"\n{len(hors_sujet)} classeurs sans onglet pays reconnu, ignorés :")
        for nom in hors_sujet[:6]:
            print(f"   {nom[:66]}")
        if len(hors_sujet) > 6:
            print(f"   … et {len(hors_sujet) - 6} autres")
    if onglets_inconnus:
        print(f"\n⚠ {len(onglets_inconnus)} onglet(s) NON RECONNU(S) — un pays "
              "manque peut-être dans la courbe :")
        for nom in list(onglets_inconnus.values())[:10]:
            print(f"   « {nom} »")
        print("   Ajoutez le libellé à PAYS si c'est bien un État.")
    if illisibles:
        print(f"\n{illisibles} classeurs illisibles")

    if not releves:
        return 1

    dates = sorted(releves)
    dernier, precedent = dates[-1], (dates[-2] if len(dates) > 1 else None)

    # La variation en points de base, calculée contre le relevé précédent.
    # C'est ce que la maquette affiche aujourd'hui avec un chiffre inventé.
    avant = {}
    if precedent:
        avant = {
            (p["countryCode"], p["maturity"]): p["apresLissage"]
            for p in releves[precedent]
        }

    courbe = []
    for p in sorted(releves[dernier], key=lambda x: (x["countryCode"], x["mois"])):
        ancien = avant.get((p["countryCode"], p["maturity"]))
        bps = None
        if ancien is not None and p["apresLissage"] is not None:
            bps = round((p["apresLissage"] - ancien) * 100)
        courbe.append(
            {
                # Le prefixe « UMOA-Titres » n'est pas cosmetique : c'est le
                # seul moyen pour l'injecteur de reconnaitre **ses** lignes
                # dans `sovereign_yields`, qui n'a ni cle unique ni colonne
                # de source. Il doit donc les supprimer avant de reecrire, et
                # ne surtout pas emporter les autres.
                #
                # « Rendement … » etait le nom precedent, et il etait
                # dangereux : les quatre taux etrangers fabriques de la table
                # s'appellent « Rendement 10Y Allemagne », « Rendement 10Y
                # Japon »… Un nettoyage par prefixe « Rendement » les aurait
                # effaces. C'est la meme faute que l'injecteur d'eurobonds a
                # evitee en s'ancrant sur l'ISIN plutot que sur un `contains`.
                "instrumentName": f"UMOA-Titres {p['maturity']} {p['countryCode']}",
                "countryCode": p["countryCode"],
                "maturity": p["maturity"],
                "yieldRate": p["apresLissage"],
                "zeroCoupon": p["zeroCoupon"],
                "changeBps": bps,
                "asOf": dernier,
            }
        )

    resultat = {
        "source": "UMOA-Titres — courbes des taux",
        "arrete": dernier,
        "comparaison": precedent,
        "releves": len(releves),
        "courbe": courbe,
        "historique": releves,
    }

    print()
    print(f"relevés distincts  : {len(dates)}  de {dates[0]} à {dates[-1]}")
    print(f"arrêté retenu      : {dernier}")
    print(f"comparé à          : {precedent or '— (un seul relevé)'}")
    print(f"points de la courbe: {len(courbe)}")
    manquants = sum(1 for c in courbe if c["changeBps"] is None)
    if manquants:
        print(f"variations absentes: {manquants} (maturité sans équivalent au relevé précédent)")

    # Les classeurs sont hebdomadaires : un trou de plus de dix jours entre
    # deux relevés signale une semaine manquante, pas un rythme mensuel.
    trous = []
    for a, b in zip(dates, dates[1:]):
        ecart = (date.fromisoformat(b) - date.fromisoformat(a)).days
        if ecart > 10:
            trous.append((a, b, ecart))
    if trous:
        print(f"interruptions      : {len(trous)} (plus de dix jours entre deux relevés)")
        for a, b, j in trous[:6]:
            print(f"   {a} → {b}   {j} jours")
        if len(trous) > 6:
            print(f"   … et {len(trous) - 6} autres")

    if sortie:
        Path(sortie).write_text(
            json.dumps(resultat, ensure_ascii=False, indent=1), encoding="utf-8"
        )
        print(f"écrit              : {sortie}")
    return 0


if __name__ == "__main__":
    # La console Windows est en cp1252 par défaut, et un simple « → » y fait
    # lever une UnicodeEncodeError au beau milieu d'un traitement réussi.
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None))
