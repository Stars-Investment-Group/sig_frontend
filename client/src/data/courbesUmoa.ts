/* =========================================================================
 * La courbe des taux souverains UMOA-Titres — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/courbes-vers-fixture.py`, depuis
 * la sortie de `scripts/lire-courbes-taux.py` sur les classeurs publies par
 * UMOA-Titres. Ne pas editer a la main — toute correction se fait en relisant
 * les classeurs, puis en regenerant.
 *
 * Arrete du 2026-11-20, compare au 2026-11-13 pour la variation
 * hebdomadaire. 122 points sur 8 Etats.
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
 * en points de base. **65 des 122 points sont a zero**, et ce n'est pas une
 * erreur : sur ces maturites-la, aucune transaction n'a bouge le taux dans la
 * semaine. Un marche souverain regional n'est pas liquide a tous les termes.
 * ========================================================================= */

export interface PointCourbe {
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
}

/** Date de l'arrete, au format ISO. */
export const COURBE_ARRETE = "2026-11-20";

/** Releve auquel la variation se compare. */
export const COURBE_COMPARAISON = "2026-11-13";

/** Les Etats presents a cet arrete, dans l'ordre de l'Union. */
export const COURBE_PAYS: readonly string[] = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO"];

/** Le nom affichable d'un Etat. */
export const NOM_PAYS: Record<string, string> = {
  BEN:    "Bénin",
  BFA:    "Burkina Faso",
  CIV:    "Côte d'Ivoire",
  GNB:    "Guinée-Bissau",
  MLI:    "Mali",
  NER:    "Niger",
  SEN:    "Sénégal",
  TGO:    "Togo",
};

export const COURBE_UMOA: readonly PointCourbe[] = [
  { pays: "BEN",  mois:    3, maturite: "3 mois",   apresLissage:   2.8153, zeroCoupon:   3.1299, varBps:    0 },
  { pays: "BEN",  mois:    6, maturite: "6 mois",   apresLissage:   4.6204, zeroCoupon:   3.4594, varBps:    0 },
  { pays: "BEN",  mois:    9, maturite: "9 mois",   apresLissage:   5.6336, zeroCoupon:   6.6377, varBps:    0 },
  { pays: "BEN",  mois:   12, maturite: "1 an",     apresLissage:   6.1913, zeroCoupon:   6.3440, varBps:    0 },
  { pays: "BEN",  mois:   24, maturite: "2 ans",    apresLissage:   6.7001, zeroCoupon:   6.3524, varBps:    0 },
  { pays: "BEN",  mois:   36, maturite: "3 ans",    apresLissage:   6.6027, zeroCoupon:   6.4285, varBps:    0 },
  { pays: "BEN",  mois:   48, maturite: "4 ans",    apresLissage:   6.5396, zeroCoupon:   6.3606, varBps:    0 },
  { pays: "BEN",  mois:   60, maturite: "5 ans",    apresLissage:   6.5717, zeroCoupon:   6.7112, varBps:    0 },
  { pays: "BEN",  mois:   72, maturite: "6 ans",    apresLissage:   6.6803, zeroCoupon:   6.8581, varBps:    0 },
  { pays: "BEN",  mois:   84, maturite: "7 ans",    apresLissage:   6.8390, zeroCoupon:   7.0019, varBps:    0 },
  { pays: "BEN",  mois:   96, maturite: "8 ans",    apresLissage:   7.0262, zeroCoupon:   7.0989, varBps:    0 },
  { pays: "BEN",  mois:  108, maturite: "9 ans",    apresLissage:   7.2262, zeroCoupon:   7.1963, varBps:    0 },
  { pays: "BEN",  mois:  120, maturite: "10 ans",   apresLissage:   7.4284, zeroCoupon:   7.2977, varBps:    0 },
  { pays: "BFA",  mois:    3, maturite: "3 mois",   apresLissage:  10.5136, zeroCoupon:   9.8403, varBps:    3 },
  { pays: "BFA",  mois:    6, maturite: "6 mois",   apresLissage:   6.6584, zeroCoupon:   8.8550, varBps:  -10 },
  { pays: "BFA",  mois:    9, maturite: "9 mois",   apresLissage:   4.8433, zeroCoupon:   3.4621, varBps:  -16 },
  { pays: "BFA",  mois:   12, maturite: "1 an",     apresLissage:   4.1373, zeroCoupon:   3.3978, varBps:  -19 },
  { pays: "BFA",  mois:   24, maturite: "2 ans",    apresLissage:   4.8668, zeroCoupon:   5.1346, varBps:  -21 },
  { pays: "BFA",  mois:   36, maturite: "3 ans",    apresLissage:   6.1486, zeroCoupon:   7.0039, varBps:  -21 },
  { pays: "BFA",  mois:   48, maturite: "4 ans",    apresLissage:   6.8953, zeroCoupon:   7.0525, varBps:  -21 },
  { pays: "BFA",  mois:   60, maturite: "5 ans",    apresLissage:   7.2148, zeroCoupon:   7.1163, varBps:  -21 },
  { pays: "BFA",  mois:   72, maturite: "6 ans",    apresLissage:   7.2566, zeroCoupon:   7.1487, varBps:  -20 },
  { pays: "BFA",  mois:   84, maturite: "7 ans",    apresLissage:   7.1261, zeroCoupon:   7.1867, varBps:  -20 },
  { pays: "BFA",  mois:   96, maturite: "8 ans",    apresLissage:   6.8934, zeroCoupon:   6.7768, varBps:  -19 },
  { pays: "BFA",  mois:  108, maturite: "9 ans",    apresLissage:   6.6048, zeroCoupon:   6.3704, varBps:  -18 },
  { pays: "BFA",  mois:  120, maturite: "10 ans",   apresLissage:   6.2905, zeroCoupon:   5.9659, varBps:  -17 },
  { pays: "CIV",  mois:    1, maturite: "1 mois",   apresLissage:   4.5579, zeroCoupon:   4.2906, varBps:    0 },
  { pays: "CIV",  mois:    3, maturite: "3 mois",   apresLissage:   4.2491, zeroCoupon:   4.5838, varBps:    0 },
  { pays: "CIV",  mois:    6, maturite: "6 mois",   apresLissage:   4.2120, zeroCoupon:   4.7954, varBps:    0 },
  { pays: "CIV",  mois:    9, maturite: "9 mois",   apresLissage:   4.4295, zeroCoupon:   3.9854, varBps:    0 },
  { pays: "CIV",  mois:   12, maturite: "1 an",     apresLissage:   4.7436, zeroCoupon:   3.8941, varBps:    0 },
  { pays: "CIV",  mois:   24, maturite: "2 ans",    apresLissage:   5.9316, zeroCoupon:   7.1439, varBps:   -1 },
  { pays: "CIV",  mois:   36, maturite: "3 ans",    apresLissage:   6.6384, zeroCoupon:   6.2695, varBps:   -2 },
  { pays: "CIV",  mois:   48, maturite: "4 ans",    apresLissage:   7.0222, zeroCoupon:   7.0431, varBps:   -2 },
  { pays: "CIV",  mois:   60, maturite: "5 ans",    apresLissage:   7.2277, zeroCoupon:   7.0470, varBps:   -3 },
  { pays: "CIV",  mois:   72, maturite: "6 ans",    apresLissage:   7.3308, zeroCoupon:   7.1239, varBps:   -3 },
  { pays: "CIV",  mois:   84, maturite: "7 ans",    apresLissage:   7.3726, zeroCoupon:   7.2048, varBps:   -2 },
  { pays: "CIV",  mois:   96, maturite: "8 ans",    apresLissage:   7.3773, zeroCoupon:   7.3147, varBps:   -2 },
  { pays: "CIV",  mois:  108, maturite: "9 ans",    apresLissage:   7.3595, zeroCoupon:   7.4293, varBps:   -2 },
  { pays: "CIV",  mois:  120, maturite: "10 ans",   apresLissage:   7.3288, zeroCoupon:   7.5492, varBps:   -1 },
  { pays: "CIV",  mois:  132, maturite: "11 ans",   apresLissage:   7.2910, zeroCoupon:   7.4601, varBps:   -1 },
  { pays: "CIV",  mois:  144, maturite: "12 ans",   apresLissage:   7.2501, zeroCoupon:   7.3721, varBps:   -1 },
  { pays: "CIV",  mois:  156, maturite: "13 ans",   apresLissage:   7.2084, zeroCoupon:   7.2842, varBps:    0 },
  { pays: "CIV",  mois:  168, maturite: "14 ans",   apresLissage:   7.1674, zeroCoupon:   7.1960, varBps:    0 },
  { pays: "CIV",  mois:  180, maturite: "15 ans",   apresLissage:   7.1281, zeroCoupon:   7.1072, varBps:    0 },
  { pays: "CIV",  mois:  192, maturite: "16 ans",   apresLissage:   7.0909, zeroCoupon:   7.0634, varBps:    1 },
  { pays: "CIV",  mois:  204, maturite: "17 ans",   apresLissage:   7.0560, zeroCoupon:   7.0187, varBps:    1 },
  { pays: "CIV",  mois:  216, maturite: "18 ans",   apresLissage:   7.0234, zeroCoupon:   6.9731, varBps:    1 },
  { pays: "CIV",  mois:  228, maturite: "19 ans",   apresLissage:   6.9932, zeroCoupon:   6.9266, varBps:    2 },
  { pays: "CIV",  mois:  240, maturite: "20 ans",   apresLissage:   6.9653, zeroCoupon:   6.8789, varBps:    2 },
  { pays: "GNB",  mois:    3, maturite: "3 mois",   apresLissage:   5.4972, zeroCoupon:   5.3272, varBps:    7 },
  { pays: "GNB",  mois:    6, maturite: "6 mois",   apresLissage:   5.3857, zeroCoupon:   5.9107, varBps:  -13 },
  { pays: "GNB",  mois:    9, maturite: "9 mois",   apresLissage:   5.4868, zeroCoupon:   5.4467, varBps:  -21 },
  { pays: "GNB",  mois:   12, maturite: "1 an",     apresLissage:   5.7020, zeroCoupon:   5.0550, varBps:  -23 },
  { pays: "GNB",  mois:   24, maturite: "2 ans",    apresLissage:   6.8149, zeroCoupon:   6.7568, varBps:  -14 },
  { pays: "GNB",  mois:   36, maturite: "3 ans",    apresLissage:   7.6473, zeroCoupon:   8.3792, varBps:   -4 },
  { pays: "GNB",  mois:   48, maturite: "4 ans",    apresLissage:   8.0746, zeroCoupon:   8.4497, varBps:    2 },
  { pays: "GNB",  mois:   60, maturite: "5 ans",    apresLissage:   8.1880, zeroCoupon:   8.5123, varBps:    5 },
  { pays: "GNB",  mois:   72, maturite: "6 ans",    apresLissage:   8.0881, zeroCoupon:   7.7769, varBps:    7 },
  { pays: "GNB",  mois:   84, maturite: "7 ans",    apresLissage:   7.8536, zeroCoupon:   7.0439, varBps:    8 },
  { pays: "MLI",  mois:    1, maturite: "1 mois",   apresLissage:   6.4287, zeroCoupon:   4.9243, varBps:    0 },
  { pays: "MLI",  mois:    3, maturite: "3 mois",   apresLissage:   6.0365, zeroCoupon:   8.1107, varBps:    0 },
  { pays: "MLI",  mois:    6, maturite: "6 mois",   apresLissage:   5.6853, zeroCoupon:   6.2435, varBps:    0 },
  { pays: "MLI",  mois:    9, maturite: "9 mois",   apresLissage:   5.5410, zeroCoupon:   5.2054, varBps:    0 },
  { pays: "MLI",  mois:   12, maturite: "1 an",     apresLissage:   5.5379, zeroCoupon:   4.3637, varBps:    0 },
  { pays: "MLI",  mois:   24, maturite: "2 ans",    apresLissage:   6.1568, zeroCoupon:   5.9770, varBps:    0 },
  { pays: "MLI",  mois:   36, maturite: "3 ans",    apresLissage:   6.9171, zeroCoupon:   7.7284, varBps:    0 },
  { pays: "MLI",  mois:   48, maturite: "4 ans",    apresLissage:   7.4519, zeroCoupon:   7.7062, varBps:    0 },
  { pays: "MLI",  mois:   60, maturite: "5 ans",    apresLissage:   7.7419, zeroCoupon:   7.6886, varBps:    0 },
  { pays: "MLI",  mois:   72, maturite: "6 ans",    apresLissage:   7.8448, zeroCoupon:   7.4233, varBps:    0 },
  { pays: "MLI",  mois:   84, maturite: "7 ans",    apresLissage:   7.8211, zeroCoupon:   7.5851, varBps:    0 },
  { pays: "MLI",  mois:   96, maturite: "8 ans",    apresLissage:   7.7176, zeroCoupon:   7.6116, varBps:    0 },
  { pays: "MLI",  mois:  108, maturite: "9 ans",    apresLissage:   7.5673, zeroCoupon:   7.6359, varBps:    0 },
  { pays: "MLI",  mois:  120, maturite: "10 ans",   apresLissage:   7.3927, zeroCoupon:   7.6343, varBps:    0 },
  { pays: "NER",  mois:    1, maturite: "1 mois",   apresLissage:   5.3147, zeroCoupon:   5.3171, varBps:    0 },
  { pays: "NER",  mois:    3, maturite: "3 mois",   apresLissage:  10.1947, zeroCoupon:  10.1666, varBps:    0 },
  { pays: "NER",  mois:    6, maturite: "6 mois",   apresLissage:  10.4701, zeroCoupon:  10.6913, varBps:    0 },
  { pays: "NER",  mois:    9, maturite: "9 mois",   apresLissage:  10.1728, zeroCoupon:  10.4904, varBps:    0 },
  { pays: "NER",  mois:   12, maturite: "1 an",     apresLissage:   9.9015, zeroCoupon:   8.8008, varBps:    0 },
  { pays: "NER",  mois:   24, maturite: "2 ans",    apresLissage:   9.0497, zeroCoupon:   9.5089, varBps:    0 },
  { pays: "NER",  mois:   36, maturite: "3 ans",    apresLissage:   8.4132, zeroCoupon:   8.7997, varBps:    0 },
  { pays: "NER",  mois:   48, maturite: "4 ans",    apresLissage:   7.9266, zeroCoupon:   7.3908, varBps:    0 },
  { pays: "NER",  mois:   60, maturite: "5 ans",    apresLissage:   7.5584, zeroCoupon:   8.5558, varBps:    0 },
  { pays: "NER",  mois:   72, maturite: "6 ans",    apresLissage:   7.2856, zeroCoupon:   7.4293, varBps:    0 },
  { pays: "NER",  mois:   84, maturite: "7 ans",    apresLissage:   7.0902, zeroCoupon:   6.2263, varBps:    0 },
  { pays: "SEN",  mois:    1, maturite: "1 mois",   apresLissage:   7.1981, zeroCoupon:   6.4577, varBps:  115 },
  { pays: "SEN",  mois:    3, maturite: "3 mois",   apresLissage:   7.2235, zeroCoupon:   7.2015, varBps:   25 },
  { pays: "SEN",  mois:    6, maturite: "6 mois",   apresLissage:   7.2765, zeroCoupon:   7.1399, varBps:  -30 },
  { pays: "SEN",  mois:    9, maturite: "9 mois",   apresLissage:   7.3423, zeroCoupon:   8.6335, varBps:  -38 },
  { pays: "SEN",  mois:   12, maturite: "1 an",     apresLissage:   7.4164, zeroCoupon:   8.1183, varBps:  -28 },
  { pays: "SEN",  mois:   24, maturite: "2 ans",    apresLissage:   7.7312, zeroCoupon:   6.9098, varBps:   12 },
  { pays: "SEN",  mois:   36, maturite: "3 ans",    apresLissage:   7.9861, zeroCoupon:   7.2320, varBps:   17 },
  { pays: "SEN",  mois:   48, maturite: "4 ans",    apresLissage:   8.1319, zeroCoupon:   7.8359, varBps:   10 },
  { pays: "SEN",  mois:   60, maturite: "5 ans",    apresLissage:   8.1647, zeroCoupon:   8.4534, varBps:    2 },
  { pays: "SEN",  mois:   72, maturite: "6 ans",    apresLissage:   8.0992, zeroCoupon:   8.2144, varBps:   -2 },
  { pays: "SEN",  mois:   84, maturite: "7 ans",    apresLissage:   7.9560, zeroCoupon:   7.9768, varBps:   -5 },
  { pays: "SEN",  mois:   96, maturite: "8 ans",    apresLissage:   7.7554, zeroCoupon:   7.9090, varBps:   -5 },
  { pays: "SEN",  mois:  108, maturite: "9 ans",    apresLissage:   7.5154, zeroCoupon:   7.8404, varBps:   -5 },
  { pays: "SEN",  mois:  120, maturite: "10 ans",   apresLissage:   7.2507, zeroCoupon:   7.7706, varBps:   -4 },
  { pays: "SEN",  mois:  132, maturite: "11 ans",   apresLissage:   6.9727, zeroCoupon:   7.2561, varBps:   -3 },
  { pays: "SEN",  mois:  144, maturite: "12 ans",   apresLissage:   6.6901, zeroCoupon:   6.7509, varBps:   -1 },
  { pays: "SEN",  mois:  156, maturite: "13 ans",   apresLissage:   6.4094, zeroCoupon:   6.2550, varBps:    0 },
  { pays: "SEN",  mois:  168, maturite: "14 ans",   apresLissage:   6.1349, zeroCoupon:   5.7687, varBps:    1 },
  { pays: "SEN",  mois:  180, maturite: "15 ans",   apresLissage:   5.8698, zeroCoupon:   5.2925, varBps:    2 },
  { pays: "TGO",  mois:    3, maturite: "3 mois",   apresLissage:   5.9706, zeroCoupon:   5.8632, varBps:    0 },
  { pays: "TGO",  mois:    6, maturite: "6 mois",   apresLissage:   5.6383, zeroCoupon:   6.1831, varBps:    0 },
  { pays: "TGO",  mois:    9, maturite: "9 mois",   apresLissage:   5.5777, zeroCoupon:   5.0716, varBps:    0 },
  { pays: "TGO",  mois:   12, maturite: "1 an",     apresLissage:   5.6496, zeroCoupon:   5.1696, varBps:    0 },
  { pays: "TGO",  mois:   24, maturite: "2 ans",    apresLissage:   6.2533, zeroCoupon:   7.3484, varBps:    0 },
  { pays: "TGO",  mois:   36, maturite: "3 ans",    apresLissage:   6.7306, zeroCoupon:   6.1193, varBps:    0 },
  { pays: "TGO",  mois:   48, maturite: "4 ans",    apresLissage:   6.9771, zeroCoupon:   7.7952, varBps:    0 },
  { pays: "TGO",  mois:   60, maturite: "5 ans",    apresLissage:   7.0459, zeroCoupon:   6.9872, varBps:    0 },
  { pays: "TGO",  mois:   72, maturite: "6 ans",    apresLissage:   6.9945, zeroCoupon:   6.4268, varBps:    0 },
  { pays: "TGO",  mois:   84, maturite: "7 ans",    apresLissage:   6.8674, zeroCoupon:   7.5790, varBps:    0 },
  { pays: "TGO",  mois:   96, maturite: "8 ans",    apresLissage:   6.6961, zeroCoupon:   6.8686, varBps:    0 },
  { pays: "TGO",  mois:  108, maturite: "9 ans",    apresLissage:   6.5022, zeroCoupon:   6.1679, varBps:    0 },
  { pays: "TGO",  mois:  120, maturite: "10 ans",   apresLissage:   6.3001, zeroCoupon:   5.4817, varBps:    0 },
  { pays: "TGO",  mois:  132, maturite: "11 ans",   apresLissage:   6.0990, zeroCoupon:   5.5776, varBps:    0 },
  { pays: "TGO",  mois:  144, maturite: "12 ans",   apresLissage:   5.9045, zeroCoupon:   5.6701, varBps:    0 },
  { pays: "TGO",  mois:  156, maturite: "13 ans",   apresLissage:   5.7199, zeroCoupon:   5.7605, varBps:    0 },
  { pays: "TGO",  mois:  168, maturite: "14 ans",   apresLissage:   5.5469, zeroCoupon:   5.8499, varBps:    0 },
  { pays: "TGO",  mois:  180, maturite: "15 ans",   apresLissage:   5.3861, zeroCoupon:   5.9391, varBps:    0 },
];

/** La courbe d'un Etat, deja ordonnee par maturite croissante. */
export function courbeDe(pays: string): PointCourbe[] {
  return COURBE_UMOA.filter((p) => p.pays === pays);
}
