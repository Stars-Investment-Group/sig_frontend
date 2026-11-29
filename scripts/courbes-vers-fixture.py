"""Transforme la sortie de `lire-courbes-taux.py` en module TypeScript.

    python -I scripts/courbes-vers-fixture.py <courbes.json> <sortie.ts>

Pourquoi un generateur plutot qu'une saisie
-------------------------------------------
Les 122 points de la courbe sont des chiffres **mesures**. Les recopier a la
main dans un `.ts` en ferait une fixture comme les autres : plausible, jamais
verifiable, et fausse des la premiere coquille. Le module est donc genere, et
l'en-tete du fichier produit dit de quel arrete il vient et avec quelle
commande le refaire.

Ce qui entre dans le bundle, et ce qui n'y entre pas
---------------------------------------------------
Seul le **dernier arrete** y entre — 122 points, environ 12 Ko. Les 400
releves de l'historique font 5 Mo et n'ont rien a faire dans un bundle
navigateur : ils vont en base, par l'injecteur. La fixture est le repli de la
page, pas l'archive.
"""

import json
import io
import os
import sys

# L'ordre d'affichage des Etats, celui de l'UEMOA.
ORDRE_PAYS = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO"]

NOM_PAYS = {
    "BEN": "Bénin",
    "BFA": "Burkina Faso",
    "CIV": "Côte d'Ivoire",
    "GNB": "Guinée-Bissau",
    "MLI": "Mali",
    "NER": "Niger",
    "SEN": "Sénégal",
    "TGO": "Togo",
}


def mois_de(maturite: str) -> int:
    """« 3 mois » -> 3, « 2 ans » -> 24. Sert a ordonner la courbe."""
    morceaux = maturite.split()
    n = int(morceaux[0])
    return n if morceaux[1].startswith("mois") else n * 12


def main(entree: str, sortie: str) -> int:
    donnees = json.load(io.open(entree, encoding="utf-8"))
    points = donnees["courbe"]
    arrete = donnees["arrete"]
    compare = donnees["comparaison"]

    # Un point porte les deux taux ou il ne sert a rien : une courbe a trou
    # se trace, mais elle mentirait sur la forme.
    retenus = [
        p
        for p in points
        if p.get("yieldRate") is not None and p.get("zeroCoupon") is not None
    ]
    ecartes = len(points) - len(retenus)

    retenus.sort(key=lambda p: (ORDRE_PAYS.index(p["countryCode"]), mois_de(p["maturity"])))

    lignes = []
    for p in retenus:
        lignes.append(
            "  { pays: %-7s mois: %4d, maturite: %-11s apresLissage: %8.4f, zeroCoupon: %8.4f, varBps: %4d },"
            % (
                '"%s",' % p["countryCode"],
                mois_de(p["maturity"]),
                '"%s",' % p["maturity"],
                p["yieldRate"],
                p["zeroCoupon"],
                p["changeBps"] if p.get("changeBps") is not None else 0,
            )
        )

    pays_vus = [c for c in ORDRE_PAYS if any(p["countryCode"] == c for p in retenus)]
    bouge = sum(1 for p in retenus if p.get("changeBps"))

    texte = f'''/* =========================================================================
 * La courbe des taux souverains UMOA-Titres — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/courbes-vers-fixture.py`, depuis
 * la sortie de `scripts/lire-courbes-taux.py` sur les classeurs publies par
 * UMOA-Titres. Ne pas editer a la main — toute correction se fait en relisant
 * les classeurs, puis en regenerant.
 *
 * Arrete du {arrete}, compare au {compare} pour la variation
 * hebdomadaire. {len(retenus)} points sur {len(pays_vus)} Etats.
 *
 * Ce que ces chiffres ne sont pas
 * ------------------------------
 * Ce sont les **seules** donnees de marche mesurees du depot. Tout le reste
 * du bloc Marches est une fixture de maquette. Ne jamais melanger les deux
 * sans etiquette : `BONDS`, juste a cote, est une liste de cinq rendements
 * mondiaux ecrits a la main, et n'a aucun rapport avec cette courbe.
 *
 * Les deux taux sont conserves tous les deux, sur demande du proprietaire du
 * produit : le site d'UMOA-Titres les affiche cote a cote, et l'un ne se
 * deduit pas de l'autre.
 *
 *   - `zeroCoupon`   le taux zero coupon, tel que publie.
 *   - `apresLissage` le taux apres lissage, la courbe ajustee.
 *
 * `varBps` est la variation du taux apres lissage depuis le releve precedent,
 * en points de base. **{len(retenus) - bouge} des {len(retenus)} points sont a zero**, et ce n'est pas une
 * erreur : sur ces maturites-la, aucune transaction n'a bouge le taux dans la
 * semaine. Un marche souverain regional n'est pas liquide a tous les termes.
 * ========================================================================= */

export interface PointCourbe {{
  /** Code ISO alpha-3 de l'Etat emetteur. */
  pays: string;
  /** Maturite en mois — c'est elle qui ordonne la courbe, pas le libelle. */
  mois: number;
  /** Le libelle d'origine du classeur (« 3 mois », « 10 ans »). */
  maturite: string;
  /** Taux apres lissage, en pourcentage. */
  apresLissage: number;
  /** Taux zero coupon, en pourcentage. */
  zeroCoupon: number;
  /** Variation du taux apres lissage depuis le releve precedent, en bps. */
  varBps: number;
}}

/** Date de l'arrete, au format ISO. */
export const COURBE_ARRETE = "{arrete}";

/** Releve auquel la variation se compare. */
export const COURBE_COMPARAISON = "{compare}";

/** Les Etats presents a cet arrete, dans l'ordre de l'Union. */
export const COURBE_PAYS: readonly string[] = {json.dumps(pays_vus)};

/** Le nom affichable d'un Etat. */
export const NOM_PAYS: Record<string, string> = {{
{chr(10).join('  %-7s "%s",' % ('%s:' % c, NOM_PAYS[c]) for c in pays_vus)}
}};

export const COURBE_UMOA: readonly PointCourbe[] = [
{chr(10).join(lignes)}
];

/** La courbe d'un Etat, deja ordonnee par maturite croissante. */
export function courbeDe(pays: string): PointCourbe[] {{
  return COURBE_UMOA.filter((p) => p.pays === pays);
}}
'''

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)

    print(f"points retenus     : {len(retenus)}")
    if ecartes:
        print(f"points ecartes     : {ecartes} (un des deux taux manquant)")
    print(f"Etats              : {len(pays_vus)} — {', '.join(pays_vus)}")
    print(f"variations non nulles : {bouge} sur {len(retenus)}")
    print(f"ecrit              : {sortie} ({os.path.getsize(sortie) / 1024:.1f} Ko)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
