"""Lecteur des bulletins trimestriels d'UMOA-Titres.

    python -I scripts/lire-bulletins.py <dossier> [sortie.json]

Trente et un PDF, de T1 2019 a T3 2026. On en tire deux choses que rien
d'autre ne donne :

  - **les Eurobonds** : ISIN, coupon, encours, devise et *yield to
    maturity*. Ce sont de vrais rendements de marche, la ou la page
    Marches affiche aujourd'hui un « Eurobond Cote d'Ivoire 2032 a
    6,30 % » ecrit a la main.
  - **l'inflation et les finances publiques**, par Etat et pour l'Union,
    recoupables avec EDEN.

Pourquoi un troisieme regard sur les memes grandeurs
----------------------------------------------------
Parce qu'il tranche. DBnomics donnait le solde budgetaire du Benin 2024 a
-479,4 et EDEN a -392,4 ; le bulletin dit **-392,4**. Deux sources
independantes contre une : la revision d'EDEN est la bonne. Sans ce
troisieme avis, l'ecart restait une question ouverte.

Ce que le format impose
-----------------------
1. **Les graphiques se font passer pour des tableaux.** Un histogramme
   decoupe en cellules ressort avec 28 colonnes et des cases du genre
   « 6, » et « 5 ». On ne les reconnait pas a leur forme mais a leur
   **en-tete** : sans intitule connu, on jette.

2. **Les nombres ne s'ecrivent pas comme dans EDEN.** Ici l'espace
   separe les milliers et la virgule les decimales — « 1 387,7 ». Un
   lecteur ecrit pour les CSV d'EDEN lirait 1 ou echouerait.

3. **Une colonne « 2025* » est une projection, pas une observation.**
   L'asterisque est tout ce qui les distingue. Les melanger ferait
   entrer des previsions dans une serie historique, ou plus personne ne
   saurait les retrouver.
"""

import io
import json
import os
import re
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

try:
    import pymupdf as fitz
except ImportError:
    print("PyMuPDF manquant :  pip install pymupdf")
    raise SystemExit(2)

PAYS = {
    "BENIN": "BEN", "BÉNIN": "BEN",
    "BURKINA": "BFA",
    "COTE D'IVOIRE": "CIV", "CÔTE D'IVOIRE": "CIV", "COTE D’IVOIRE": "CIV",
    "CÔTE D’IVOIRE": "CIV",
    "GUINEE-BISSAU": "GNB", "GUINÉE-BISSAU": "GNB", "GUINEE BISSAU": "GNB",
    "MALI": "MLI", "NIGER": "NER",
    "SENEGAL": "SEN", "SÉNÉGAL": "SEN",
    "TOGO": "TGO",
}

# Les lignes qu'on retient dans les deux tableaux de synthese.
LIGNES = {
    "production industrielle": "production_industrielle",
    "prix a la consommation": "inflation",
    "masse monetaire": "masse_monetaire",
    "recettes et dons": "recettes_et_dons",
    "depenses": "depenses",
    "solde budgetaire total": "solde_budgetaire",
    "% du pib": "solde_budgetaire_pct_pib",
}

MOIS = {"janv": 1, "fevr": 2, "fev": 2, "mars": 3, "avr": 4, "mai": 5,
        "juin": 6, "juil": 7, "aout": 8, "sept": 9, "oct": 10, "nov": 11,
        "dec": 12}


def sans_accent(s):
    import unicodedata
    t = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in t if unicodedata.category(c) != "Mn").lower().strip()


def nombre(brut):
    """« 1 387,7 » -> 1387.7, « -6 233,4 » -> -6233.4. None sinon.

    L'espace (y compris insecable) separe les milliers, la virgule les
    decimales. C'est l'inverse de la convention anglaise, et different des
    CSV d'EDEN qui n'ont aucun separateur de milliers.
    """
    if brut is None:
        return None
    v = str(brut).replace(" ", " ").replace(" ", " ").strip()
    v = v.replace("*", "").strip()
    if v in ("", "-", "—", "ND", "NA", "n.d."):
        return None
    v = v.replace(" ", "").replace(",", ".")
    if not re.fullmatch(r"-?\d+(\.\d+)?%?", v):
        return None
    return float(v.rstrip("%"))


def periode(entete):
    """« 2026-T1 » -> 2026-Q1 ; « juil.-26 » -> 2026-07 ; « 2024 » -> 2024."""
    if not entete:
        return None, False
    # L'asterisque marque une projection. Il doit partir **avant** la
    # reconnaissance, sinon « 2025* » ne ressemble a aucune periode connue
    # et la colonne entiere disparait — ce qui est pire que de melanger :
    # on perd la donnee sans que rien ne le signale.
    projection = "*" in str(entete)
    e = sans_accent(entete).replace(".", "").replace("*", "").strip()
    m = re.fullmatch(r"(\d{4})-?t([1-4])", e)
    if m:
        return f"{m.group(1)}-Q{m.group(2)}", projection
    m = re.fullmatch(r"([a-z]{3,5})-(\d{2})", e)
    if m and m.group(1)[:4] in MOIS:
        return f"20{m.group(2)}-{MOIS[m.group(1)[:4]]:02d}", projection
    m = re.fullmatch(r"(\d{4})", e)
    if m:
        return m.group(1), projection
    return None, projection


# Les etiquettes de mois corrigees, et celles qu'on a du abandonner. Des
# compteurs de module : ces listes ne servent qu'au rapport final, et les
# faire remonter par les signatures alourdirait les deux lecteurs.
MOIS_CORRIGES = []
MOIS_ABANDONNES = []


def _fin_de_trimestre(t):
    """« 2026-Q1 » -> « 2026-03 »."""
    m = re.fullmatch(r"(\d{4})-Q([1-4])", t or "")
    return f"{m.group(1)}-{int(m.group(2)) * 3:02d}" if m else None


def _plus_un_an(p):
    return f"{int(p[:4]) + 1}-{p[5:]}"


def corrige_mois(periodes, trimestre, ou):
    """Verifie les etiquettes de mois d'un tableau contre ses trimestres.

    **Les bulletins se trompent d'etiquette**, et les deux cas rencontres
    faussent la donnee sans rien casser :

      - T4 2025, fiche du Benin : colonnes trimestrielles « 2025-T2 » et
        « 2025-T3 », colonnes mensuelles « Mars-25 » et « Avr-25 ». Un
        bulletin du quatrieme trimestre ne commente pas mars : l'en-tete du
        trimestre precedent a ete recopie sans etre mis a jour. La meme page
        porte « Sources : BCEAO, janvier 2025 » dans un bulletin de T4.
      - T1 2026, fiche de la Cote d'Ivoire : « dec.-25 » puis
        « janv.-25 ». Decembre suivi de janvier de la **meme** annee est
        impossible : l'annee n'a pas ete incrementee.

    Sans controle, ces valeurs prennent la place des bonnes a la reduction,
    puisqu'elles viennent d'un bulletin plus recent : c'est ainsi que
    l'inflation beninoise de mars 2025 passait de 0,7 (juste, confirme par
    EDEN) a 1,8.

    La regle : un bulletin trimestriel commente des mois **recents**. La
    fenetre admise va donc de six mois avant la fin de son trimestre
    jusqu'a cette fin. Hors fenetre, on tente « + un an » — ce qui repare
    le second cas sans ambiguite — et a defaut on **jette** : une etiquette
    fausse de trois trimestres ne se devine pas.

    La fenetre se cale sur le trimestre du bulletin, **pas sur ses colonnes
    trimestrielles**. Premiere version essayee, et c'etait une erreur : la
    fiche ivoirienne de T4 2024 porte les colonnes « 2024T2 » et « 2024T4 »
    — un intitule deja suspect — et des mois « sept-24 » et « oct-24 » tout
    a fait legitimes, que le plancher ainsi calcule rejetait. On ne valide
    pas une etiquette douteuse avec une autre.

    Rend {periode_lue: periode_retenue}, sans les abandons.
    """
    mois = [p for p in periodes if re.fullmatch(r"\d{4}-\d{2}", p)]
    if not mois:
        return {p: p for p in periodes}

    plafond = _fin_de_trimestre(trimestre)
    if not plafond:
        return {p: p for p in periodes}

    # Six mois avant la fin du trimestre du bulletin.
    t = int(plafond[:4]) * 12 + int(plafond[5:]) - 1 - 6
    plancher = f"{t // 12:04d}-{t % 12 + 1:02d}"

    sortie = {p: p for p in periodes if p not in mois}
    for p in mois:
        if plancher <= p <= plafond:
            sortie[p] = p
            continue
        repare = _plus_un_an(p)
        if plancher <= repare <= plafond:
            sortie[p] = repare
            MOIS_CORRIGES.append(f"{ou} : {p} → {repare}")
        else:
            MOIS_ABANDONNES.append(f"{ou} : {p} (hors [{plancher}, {plafond}])")
    return sortie


def trimestre_du_nom(nom):
    m = re.search(r"(\d{4})_T(\d)", nom)
    return f"{m.group(1)}-Q{m.group(2)}" if m else nom


def lire_eurobonds(page, bulletin, trimestre):
    """Les Eurobonds d'une page, lus **par la forme** et non par l'en-tete.

    Les lignes de ce tableau sont decalees les unes par rapport aux
    autres : l'emetteur tombe tantot en premiere colonne, tantot en
    seconde, et le rendement se retrouve en position 9 la ou l'en-tete
    annonce 10. Lire par index donnait un rendement sur quatre.

    On s'ancre donc sur l'ISIN, qui se reconnait a son motif et pas a sa
    place, puis on classe les cellules suivantes par ce qu'elles sont :
    une devise est un mot, un montant depasse le million, un rendement
    est un petit nombre a decimales. Tout ce qui reste ambigu est laisse
    vide plutot que devine.
    """
    sorties = []
    for tb in page.find_tables().tables:
        lignes = tb.extract()
        if not lignes:
            continue
        if not any("isin" in sans_accent(c or "") for c in lignes[0]):
            continue

        for row in lignes[1:]:
            cases = [(c or "").replace(chr(10), " ").strip() for c in row]
            pos = next((i for i, c in enumerate(cases)
                        if re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}\d", c)), None)
            if pos is None:
                continue

            suite = cases[pos + 1:]
            devise = next((c for c in suite
                           if re.fullmatch(r"(euro|eur|usd|dollar[s]?|us ?\$)", c, re.I)), None)
            nombres = [(i, nombre(c)) for i, c in enumerate(suite)]
            nombres = [(i, v) for i, v in nombres if v is not None]

            montants = [(i, v) for i, v in nombres if abs(v) >= 1_000_000]
            petits = [(i, v) for i, v in nombres if 0 < v < 100]

            # Le coupon precede les montants ; le rendement les suit.
            apres = max((i for i, _ in montants), default=-1)
            coupon = next((v for i, v in petits if i < apres), None)
            rendement = next((v for i, v in petits if i > apres), None)

            sorties.append({
                "bulletin": bulletin,
                "trimestre": trimestre,
                "isin": cases[pos],
                "libelle": next((c for c in cases[:pos]
                                 if len(c) > 8 and any(ch.isdigit() for ch in c)), None),
                "emetteur": next((c for c in cases[:pos]
                                  if c and not any(ch.isdigit() for ch in c)), None),
                "coupon": coupon,
                "montantEmis": montants[0][1] if montants else None,
                "encours": montants[1][1] if len(montants) > 1 else None,
                "devise": devise,
                "yieldToMaturity": rendement,
            })
    return sorties


def lire_synthese(page, bulletin, trimestre, pays):
    """Les deux tableaux de la fiche : conjoncture et finances publiques."""
    sorties = []
    for tb in page.find_tables().tables:
        lignes = tb.extract()
        if len(lignes) < 3:
            continue

        # L'en-tete de periodes est la premiere ligne qui en contient
        # au moins deux reconnaissables. Un graphique n'en a aucune.
        entetes = None
        depart = 0
        for k, row in enumerate(lignes[:3]):
            trouvees = [(i, *periode(c)) for i, c in enumerate(row)]
            trouvees = [(i, p, proj) for i, p, proj in trouvees if p]
            if len(trouvees) >= 2:
                entetes, depart = trouvees, k + 1
                break
        if not entetes:
            continue

        # Une colonne abandonnee est marquee `None`, jamais retiree : dans
        # le lecteur par position, retirer une colonne ferait tomber ses
        # nombres sur la colonne voisine.
        corr = corrige_mois([pp for _, pp, _ in entetes], trimestre,
                            f"{bulletin} {pays}")
        entetes = [(i, corr.get(pp), pr) for i, pp, pr in entetes]

        for row in lignes[depart:]:
            intitule = sans_accent(row[0] or "")
            if not intitule:
                continue
            cle = next((v for k, v in LIGNES.items() if intitule.startswith(k)), None)
            if not cle:
                continue
            for i, per, proj in entetes:
                if per is None or i >= len(row):
                    continue
                val = nombre(row[i])
                if val is None:
                    continue
                sorties.append({
                    "bulletin": bulletin,
                    "trimestre": trimestre,
                    "pays": pays,
                    "indicateur": cle,
                    "periode": per,
                    "valeur": val,
                    # Une projection n'est pas une observation. Les melanger
                    # ferait entrer des previsions dans l'historique.
                    "projection": proj,
                })
    return sorties


# --------------------------------------------------------------------------
# Le complement par position — et ce qu'il corrige vraiment
# --------------------------------------------------------------------------
# `find_tables()` ne detecte pas tous les tableaux : plusieurs fiches pays
# n'ont aucun filet, et la fonction rend alors zero tableau exploitable. Le
# lecteur par index ne lit donc **rien** sur ces pages, sans le signaler —
# 621 observations manquaient a l'appel sur les 31 bulletins, soit un quart
# du bloc conjoncturel.
#
# Ce que ce complement n'est pas : une correction de l'attribution des
# periodes. Celle-ci a ete soupconnee le 2026-11-29 a cause de 22 valeurs
# qui semblaient appartenir a un autre mois, puis **mise hors de cause** :
# la ou les deux methodes voient la meme cellule, elles donnent la meme
# valeur, 1 889 fois sur 1 889. Les 22 cas etaient des coincidences — sur
# des taux a un decimal dans une plage etroite, une valeur retrouvee a
# douze mois d'ecart ne prouve rien.
#
# L'ecart restant avec EDEN (13 % des valeurs d'inflation mensuelle) n'a pas
# bouge avec la couverture etendue : 87,3 % avant, 87,1 % apres. Ce n'est
# donc pas une faute de lecture mais une **difference de source** — les
# bulletins impriment ce qui etait connu au trimestre, EDEN porte la serie
# revisee. Le meme phenomene que DBnomics contre EDEN, et il se traite de
# la meme facon : par la colonne `provider`, pas en jetant des donnees.

SIGNES = {"-", "−", "‐", "–"}


def recolle_signes(mots):
    """Recolle un signe moins detache au nombre qui le suit.

    Dans les bulletins recents « -45,4 » sort en deux mots, « - » puis
    « 45,4 ». Separes, le signe est jete et 45,4 subsiste : une chute de
    45 % de la production industrielle devient une hausse de 45 %.
    L'extracteur de tableaux rend la cellule entiere et ignore ce piege ;
    une lecture par mots doit le rattraper elle-meme. Dix valeurs etaient
    concernees, toutes dans le bulletin de T2 2025.
    """
    sortie, i = [], 0
    while i < len(mots):
        w = mots[i]
        suivant = mots[i + 1] if i + 1 < len(mots) else None
        # w[2] est le bord droit du mot : le signe doit toucher le nombre.
        if w[4].strip() in SIGNES and suivant and suivant[0] - w[2] < 8:
            sortie.append((w[0], suivant[1], suivant[2], suivant[3], "-" + suivant[4]))
            i += 2
        else:
            sortie.append(w)
            i += 1
    return sortie


def par_ligne_de_base(mots, tol=3.0):
    """Regroupe les mots par ligne de base, signes recolles."""
    g = {}
    for w in mots:
        cle = next((k for k in g if abs(k - w[1]) <= tol), None)
        g.setdefault(w[1] if cle is None else cle, []).append(w)
    return {y: recolle_signes(sorted(v, key=lambda w: w[0]))
            for y, v in sorted(g.items())}


def lire_conjoncture_par_position(page, bulletin, trimestre, pays):
    """Le tableau de conjoncture, lu par position plutot que par index.

    Volontairement limite a ce tableau : c'est la que la couverture
    manquait. Le tableau des finances publiques, lui, sort complet du
    lecteur par index — 461 observations sur 468 possibles — et ses
    intitules tiennent sur une seule ligne, ce qui rendrait la fenetre de
    regroupement ci-dessous ambigue.

    La restriction a la bande du tableau est indispensable : le graphique du
    bas porte un axe « 2013 2014 ... 2019 », soit sept etiquettes de periode
    — davantage que l'en-tete du tableau. Sans elle c'est l'axe qui est pris
    pour en-tete, et plus rien ne s'aligne.
    """
    titres = page.search_for("Indicateurs conjoncturels")
    if not titres:
        return []
    haut = titres[0].y1
    apres = [s.y0 for s in page.search_for("Source") if s.y0 > haut]
    bas = min(apres, default=haut + 150)

    mots = [w for w in page.get_text("words") if haut <= w[1] <= bas]
    if not mots:
        return []
    lignes = par_ligne_de_base(mots)

    # L'en-tete : la ligne qui porte le plus d'etiquettes de periode.
    entete, colonnes = None, []
    for y, ws in lignes.items():
        trouvees = [(w, *periode(w[4])) for w in ws]
        trouvees = [(w, p, pr) for w, p, pr in trouvees if p]
        if len(trouvees) > len(colonnes):
            entete, colonnes = y, trouvees
    if len(colonnes) < 2:
        return []

    corr = corrige_mois([pp for _, pp, _ in colonnes], trimestre,
                        f"{bulletin} {pays}")
    colonnes = [(w, corr.get(pp), pr) for w, pp, pr in colonnes]

    # Une etiquette posee dans la colonne des libelles n'est pas une colonne
    # de donnees — « 2018T2 » a x=74 sur la fiche du Mali, la ou les
    # intitules commencent. Aucun nombre ne s'aligne dessous, et l'exigence
    # de proximite ci-dessous suffit a l'ecarter.
    bord = min(w[0] for w, _, _ in colonnes) - 10

    sorties = []
    for y, ws in lignes.items():
        if y <= entete:
            continue
        nombres = [(w[0], nombre(w[4])) for w in ws if w[0] > bord]
        nombres = [(x, v) for x, v in nombres if v is not None]
        if not nombres:
            continue
        # Les intitules s'etalent sur deux ou trois lignes et la ligne des
        # valeurs tombe entre elles : on les rassemble autour d'elle. Les
        # trois lignes du tableau sont a ~27 points l'une de l'autre, donc
        # une fenetre de 16 ne deborde pas sur la voisine.
        intitule = sans_accent(" ".join(
            w[4] for yy in lignes if abs(yy - y) < 16
            for w in lignes[yy] if w[0] < bord
        ))
        cle = next((v for k, v in LIGNES.items() if k in intitule), None)
        if not cle:
            continue
        for x, v in nombres:
            w, per, proj = min(colonnes, key=lambda c: abs(c[0][0] - x))
            if per is None or abs(w[0] - x) > 40:
                continue
            sorties.append({
                "bulletin": bulletin,
                "trimestre": trimestre,
                "pays": pays,
                "indicateur": cle,
                "periode": per,
                "valeur": v,
                "projection": proj,
            })
    return sorties


def main(dossier, sortie):
    d = Path(dossier)
    fichiers = sorted(d.glob("*.pdf"))
    if not fichiers:
        print(f"aucun PDF dans {d}")
        return 2

    eurobonds, macro = [], []
    n_pos_total = 0
    illisibles = []
    par_fichier = {}

    for f in fichiers:
        trimestre = trimestre_du_nom(f.name)
        try:
            doc = fitz.open(f)
        except Exception as e:
            illisibles.append((f.name, type(e).__name__))
            continue

        pays_courant = "UMOA"
        n_eb, n_ma, n_pos = 0, 0, 0

        # Ne detecter les tableaux que sur les pages qui en portent un
        # d'interet. `find_tables()` coute environ une demi-seconde par
        # page : lance sur tout, il demanderait onze minutes pour les
        # 31 bulletins, contre deux ici.
        #
        # Le filtre des Eurobonds doit exiger un **rendement** en plus de
        # l'ISIN. Sans cela il attrape aussi les encours domestiques de
        # chaque fiche pays — 37 pages au lieu d'une sur un bulletin
        # recent, pour des obligations qui n'ont pas de « yield ».
        textes = [pg.get_text() for pg in doc]
        utiles = {
            i for i, x in enumerate(textes)
            if re.search(r"Indicateurs\s+conjonctur", x, re.I)
            or ("ISIN" in x.upper()
                and re.search(r"yield|rendement\s+a\s+l|euro-?bond", x, re.I))
        }

        for numero, page in enumerate(doc):
            texte = textes[numero]
            # Le titre de section fixe le pays des pages qui suivent.
            #
            # Deux precautions, et sans elles le resultat est faux sans
            # en avoir l'air. Le **sommaire** enumere les huit Etats : le
            # lire comme un titre de section fixait « Benin » des la page
            # 2, et la fiche de l'Union, trois pages plus loin, etait
            # alors versee au Benin. Huit bulletins sur trente et un
            # n'avaient plus aucune ligne « UMOA », et le Benin portait
            # deux valeurs pour chaque grandeur — 205 doublons, aucune
            # erreur.
            #
            # Un titre de section est aussi **en haut** de sa page. S'en
            # tenir aux premieres lignes evite qu'une mention de pays
            # perdue dans un tableau ne redirige tout ce qui suit.
            if "SOMMAIRE" in texte.upper()[:600]:
                continue
            m = re.search(r"(?:ETAT|ÉTAT)\s+(?:DE\s+LA\s+|DU\s+|D[E']\s*)?([A-ZÉÈÔÎ'’\- ]{4,25})", texte[:500])
            if m:
                cle = m.group(1).strip().upper()
                for nom, code in PAYS.items():
                    if cle.startswith(nom[:6]):
                        pays_courant = code
                        break
            elif re.search(r"\bBURKINA\s+FASO\b", texte) and "SOMMAIRE" not in texte:
                pays_courant = "BFA"

            if numero not in utiles:
                continue
            if "ISIN" in texte.upper():
                eb = lire_eurobonds(page, f.name, trimestre)
                eurobonds.extend(eb)
                n_eb += len(eb)
            if re.search(r"Indicateurs\s+conjonctur", texte, re.I):
                ma = lire_synthese(page, f.name, trimestre, pays_courant)
                # Le lecteur par index reste primaire : il est verifie, et
                # il lit la cellule entiere donc ne perd pas les signes.
                # Le complement ne comble que ses trous.
                vues = {(m["indicateur"], m["periode"]) for m in ma}
                pos = [
                    m for m in lire_conjoncture_par_position(
                        page, f.name, trimestre, pays_courant)
                    if (m["indicateur"], m["periode"]) not in vues
                ]
                n_pos += len(pos)
                macro.extend(ma)
                macro.extend(pos)
                n_ma += len(ma) + len(pos)
        n_pos_total += n_pos
        par_fichier[f.name] = (n_eb, n_ma)
        doc.close()

    # ------------------------------------------------------- le rapport
    print(f"{len(fichiers)} bulletins lus"
          + (f", {len(illisibles)} illisibles" if illisibles else ""))
    for n, e in illisibles:
        print(f"   {n} — {e}")
    vides = [n for n, (a, b) in par_fichier.items() if a == 0 and b == 0]
    print(f"obligations (Eurobonds) : {len(eurobonds)}  "
          f"— {len({e['isin'] for e in eurobonds})} ISIN distincts")
    print(f"observations macro      : {len(macro)}")
    obs = [m for m in macro if not m["projection"]]
    print(f"   dont projections     : {len(macro) - len(obs)} (marquées, pas mélangées)")
    if vides:
        print(f"\n{len(vides)} bulletin(s) n'ont rien donné :")
        for n in vides[:8]:
            print(f"   {n}")

    # Un bulletin decrit l'Union plus ses huit Etats : neuf entites, ni
    # plus ni moins. En compter huit signifie qu'une fiche a ete versee a
    # la mauvaise, et le total general ne le montre pas.
    if macro:
        import collections as _c
        par_bulletin = _c.defaultdict(set)
        for m in macro:
            par_bulletin[m["bulletin"]].add(m["pays"])
        boiteux = {b: sorted(p) for b, p in par_bulletin.items() if len(p) != 9}
        doubles = _c.Counter(
            (m["bulletin"], m["pays"], m["indicateur"], m["periode"]) for m in macro)
        doubles = [k for k, n in doubles.items() if n > 1]
        if boiteux or doubles:
            print()
            if boiteux:
                print(f"⚠ {len(boiteux)} bulletin(s) n'ont pas les 9 entités attendues :")
                for b, p in list(boiteux.items())[:4]:
                    print(f"   {b} → {len(p)} : {', '.join(p)}")
            if doubles:
                print(f"⚠ {len(doubles)} clé(s) en double "
                      "(même bulletin, pays, indicateur et période)")
                for k in doubles[:3]:
                    print(f"   {k}")
        else:
            print()
            print("9 entités dans chaque bulletin, aucune clé en double.")

    if macro:
        pays = sorted({m["pays"] for m in macro})
        pers = sorted({m["periode"] for m in macro})
        print(f"\npays couverts : {', '.join(pays)}")
        print(f"périodes      : {pers[0]} → {pers[-1]}")
        ind = sorted({m["indicateur"] for m in macro})
        print(f"indicateurs   : {', '.join(ind)}")
        print(f"récupérées par position : {n_pos_total} "
              "(tableaux que find_tables() ne détecte pas)")
        if MOIS_CORRIGES or MOIS_ABANDONNES:
            print()
            print("Étiquettes de mois incohérentes dans les bulletins :")
            print(f"   corrigées (+1 an)  : {len(MOIS_CORRIGES)}")
            for e in MOIS_CORRIGES[:4]:
                print(f"      {e}")
            print(f"   abandonnées        : {len(MOIS_ABANDONNES)}")
            for e in MOIS_ABANDONNES[:4]:
                print(f"      {e}")

    if eurobonds:
        avec_yield = [e for e in eurobonds if e["yieldToMaturity"] is not None]
        print(f"\nEurobonds avec un rendement : {len(avec_yield)} sur {len(eurobonds)}")
        for e in sorted(avec_yield, key=lambda x: x["trimestre"])[-4:]:
            print(f"   {e['trimestre']}  {e['isin']}  {e['yieldToMaturity']}%  "
                  f"{(e['libelle'] or '')[:30]}")

    if sortie:
        with io.open(sortie, "w", encoding="utf-8", newline="\n") as fh:
            json.dump({
                "source": "UMOA-Titres — bulletins trimestriels",
                "eurobonds": eurobonds,
                "macro": macro,
            }, fh, ensure_ascii=False)
        print(f"\nécrit : {sortie} ({os.path.getsize(sortie) / 1e6:.1f} Mo)")
        print("Rien n'est injecté : l'écriture en base reste séparée.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None))
