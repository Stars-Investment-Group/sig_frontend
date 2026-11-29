/* =========================================================================
 * La courbe des taux souverains UMOA-Titres — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/courbes-vers-fixture.py`, depuis
 * la sortie de `scripts/lire-courbes-taux.py` sur les classeurs publies par
 * UMOA-Titres. Ne pas editer a la main — toute correction se fait en relisant
 * les classeurs, puis en regenerant.
 *
 * Arrete du 2026-11-06, compare au 2026-10-30 pour la variation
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
 * en points de base. **66 des 122 points sont a zero**, et ce n'est pas une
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
export const COURBE_ARRETE = "2026-11-06";

/** Releve auquel la variation se compare. */
export const COURBE_COMPARAISON = "2026-10-30";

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
  { pays: "BFA",  mois:    3, maturite: "3 mois",   apresLissage:  10.4872, zeroCoupon:   9.8403, varBps:    2 },
  { pays: "BFA",  mois:    6, maturite: "6 mois",   apresLissage:   6.7618, zeroCoupon:   8.8550, varBps:   -6 },
  { pays: "BFA",  mois:    9, maturite: "9 mois",   apresLissage:   5.0060, zeroCoupon:   3.7048, varBps:  -11 },
  { pays: "BFA",  mois:   12, maturite: "1 an",     apresLissage:   4.3258, zeroCoupon:   3.6285, varBps:  -14 },
  { pays: "BFA",  mois:   24, maturite: "2 ans",    apresLissage:   5.0726, zeroCoupon:   5.2850, varBps:  -13 },
  { pays: "BFA",  mois:   36, maturite: "3 ans",    apresLissage:   6.3580, zeroCoupon:   7.0725, varBps:   -8 },
  { pays: "BFA",  mois:   48, maturite: "4 ans",    apresLissage:   7.1066, zeroCoupon:   7.2819, varBps:   -5 },
  { pays: "BFA",  mois:   60, maturite: "5 ans",    apresLissage:   7.4240, zeroCoupon:   7.5093, varBps:   -3 },
  { pays: "BFA",  mois:   72, maturite: "6 ans",    apresLissage:   7.4604, zeroCoupon:   7.4987, varBps:   -2 },
  { pays: "BFA",  mois:   84, maturite: "7 ans",    apresLissage:   7.3222, zeroCoupon:   7.4941, varBps:   -1 },
  { pays: "BFA",  mois:   96, maturite: "8 ans",    apresLissage:   7.0804, zeroCoupon:   6.9575, varBps:   -1 },
  { pays: "BFA",  mois:  108, maturite: "9 ans",    apresLissage:   6.7822, zeroCoupon:   6.4260, varBps:    0 },
  { pays: "BFA",  mois:  120, maturite: "10 ans",   apresLissage:   6.4582, zeroCoupon:   5.8984, varBps:    0 },
  { pays: "CIV",  mois:    1, maturite: "1 mois",   apresLissage:   4.5583, zeroCoupon:   4.2906, varBps:    1 },
  { pays: "CIV",  mois:    3, maturite: "3 mois",   apresLissage:   4.2500, zeroCoupon:   4.5838, varBps:    0 },
  { pays: "CIV",  mois:    6, maturite: "6 mois",   apresLissage:   4.2108, zeroCoupon:   4.7954, varBps:   -2 },
  { pays: "CIV",  mois:    9, maturite: "9 mois",   apresLissage:   4.4263, zeroCoupon:   3.9854, varBps:   -3 },
  { pays: "CIV",  mois:   12, maturite: "1 an",     apresLissage:   4.7401, zeroCoupon:   3.8941, varBps:   -4 },
  { pays: "CIV",  mois:   24, maturite: "2 ans",    apresLissage:   5.9376, zeroCoupon:   7.1439, varBps:   -3 },
  { pays: "CIV",  mois:   36, maturite: "3 ans",    apresLissage:   6.6562, zeroCoupon:   6.2695, varBps:   -1 },
  { pays: "CIV",  mois:   48, maturite: "4 ans",    apresLissage:   7.0469, zeroCoupon:   7.0431, varBps:    1 },
  { pays: "CIV",  mois:   60, maturite: "5 ans",    apresLissage:   7.2550, zeroCoupon:   7.1185, varBps:    1 },
  { pays: "CIV",  mois:   72, maturite: "6 ans",    apresLissage:   7.3579, zeroCoupon:   7.1797, varBps:    2 },
  { pays: "CIV",  mois:   84, maturite: "7 ans",    apresLissage:   7.3976, zeroCoupon:   7.2451, varBps:    2 },
  { pays: "CIV",  mois:   96, maturite: "8 ans",    apresLissage:   7.3991, zeroCoupon:   7.3388, varBps:    2 },
  { pays: "CIV",  mois:  108, maturite: "9 ans",    apresLissage:   7.3775, zeroCoupon:   7.4369, varBps:    2 },
  { pays: "CIV",  mois:  120, maturite: "10 ans",   apresLissage:   7.3428, zeroCoupon:   7.5395, varBps:    1 },
  { pays: "CIV",  mois:  132, maturite: "11 ans",   apresLissage:   7.3010, zeroCoupon:   7.4513, varBps:    1 },
  { pays: "CIV",  mois:  144, maturite: "12 ans",   apresLissage:   7.2561, zeroCoupon:   7.3640, varBps:    1 },
  { pays: "CIV",  mois:  156, maturite: "13 ans",   apresLissage:   7.2106, zeroCoupon:   7.2767, varBps:    0 },
  { pays: "CIV",  mois:  168, maturite: "14 ans",   apresLissage:   7.1661, zeroCoupon:   7.1891, varBps:    0 },
  { pays: "CIV",  mois:  180, maturite: "15 ans",   apresLissage:   7.1235, zeroCoupon:   7.1008, varBps:    0 },
  { pays: "CIV",  mois:  192, maturite: "16 ans",   apresLissage:   7.0832, zeroCoupon:   7.0574, varBps:    0 },
  { pays: "CIV",  mois:  204, maturite: "17 ans",   apresLissage:   7.0455, zeroCoupon:   7.0130, varBps:   -1 },
  { pays: "CIV",  mois:  216, maturite: "18 ans",   apresLissage:   7.0104, zeroCoupon:   6.9678, varBps:   -1 },
  { pays: "CIV",  mois:  228, maturite: "19 ans",   apresLissage:   6.9778, zeroCoupon:   6.9215, varBps:   -1 },
  { pays: "CIV",  mois:  240, maturite: "20 ans",   apresLissage:   6.9476, zeroCoupon:   6.8741, varBps:   -1 },
  { pays: "GNB",  mois:    3, maturite: "3 mois",   apresLissage:   5.4263, zeroCoupon:   5.3272, varBps:    2 },
  { pays: "GNB",  mois:    6, maturite: "6 mois",   apresLissage:   5.5109, zeroCoupon:   5.9107, varBps:  -10 },
  { pays: "GNB",  mois:    9, maturite: "9 mois",   apresLissage:   5.6934, zeroCoupon:   5.6422, varBps:  -16 },
  { pays: "GNB",  mois:   12, maturite: "1 an",     apresLissage:   5.9296, zeroCoupon:   5.4370, varBps:  -18 },
  { pays: "GNB",  mois:   24, maturite: "2 ans",    apresLissage:   6.9512, zeroCoupon:   6.7891, varBps:  -14 },
  { pays: "GNB",  mois:   36, maturite: "3 ans",    apresLissage:   7.6873, zeroCoupon:   8.2807, varBps:   -6 },
  { pays: "GNB",  mois:   48, maturite: "4 ans",    apresLissage:   8.0566, zeroCoupon:   8.3892, varBps:    0 },
  { pays: "GNB",  mois:   60, maturite: "5 ans",    apresLissage:   8.1370, zeroCoupon:   8.5118, varBps:    3 },
  { pays: "GNB",  mois:   72, maturite: "6 ans",    apresLissage:   8.0187, zeroCoupon:   7.7766, varBps:    5 },
  { pays: "GNB",  mois:   84, maturite: "7 ans",    apresLissage:   7.7745, zeroCoupon:   7.0437, varBps:    7 },
  { pays: "MLI",  mois:    1, maturite: "1 mois",   apresLissage:   6.3912, zeroCoupon:   4.9243, varBps:    0 },
  { pays: "MLI",  mois:    3, maturite: "3 mois",   apresLissage:   6.0401, zeroCoupon:   8.1107, varBps:    0 },
  { pays: "MLI",  mois:    6, maturite: "6 mois",   apresLissage:   5.7358, zeroCoupon:   6.2435, varBps:    0 },
  { pays: "MLI",  mois:    9, maturite: "9 mois",   apresLissage:   5.6235, zeroCoupon:   5.2054, varBps:    0 },
  { pays: "MLI",  mois:   12, maturite: "1 an",     apresLissage:   5.6403, zeroCoupon:   4.5607, varBps:    0 },
  { pays: "MLI",  mois:   24, maturite: "2 ans",    apresLissage:   6.2649, zeroCoupon:   6.1118, varBps:    0 },
  { pays: "MLI",  mois:   36, maturite: "3 ans",    apresLissage:   6.9846, zeroCoupon:   7.7999, varBps:    0 },
  { pays: "MLI",  mois:   48, maturite: "4 ans",    apresLissage:   7.4786, zeroCoupon:   7.7205, varBps:    0 },
  { pays: "MLI",  mois:   60, maturite: "5 ans",    apresLissage:   7.7407, zeroCoupon:   7.6523, varBps:    0 },
  { pays: "MLI",  mois:   72, maturite: "6 ans",    apresLissage:   7.8293, zeroCoupon:   7.4151, varBps:    0 },
  { pays: "MLI",  mois:   84, maturite: "7 ans",    apresLissage:   7.8017, zeroCoupon:   7.5781, varBps:    0 },
  { pays: "MLI",  mois:   96, maturite: "8 ans",    apresLissage:   7.7016, zeroCoupon:   7.6053, varBps:    0 },
  { pays: "MLI",  mois:  108, maturite: "9 ans",    apresLissage:   7.5594, zeroCoupon:   7.6302, varBps:    0 },
  { pays: "MLI",  mois:  120, maturite: "10 ans",   apresLissage:   7.3955, zeroCoupon:   7.6291, varBps:    0 },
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
  { pays: "SEN",  mois:    1, maturite: "1 mois",   apresLissage:   6.0497, zeroCoupon:   6.4577, varBps:   -1 },
  { pays: "SEN",  mois:    3, maturite: "3 mois",   apresLissage:   6.9780, zeroCoupon:   6.2744, varBps:    3 },
  { pays: "SEN",  mois:    6, maturite: "6 mois",   apresLissage:   7.5735, zeroCoupon:   7.1399, varBps:    0 },
  { pays: "SEN",  mois:    9, maturite: "9 mois",   apresLissage:   7.7188, zeroCoupon:   8.6335, varBps:   -5 },
  { pays: "SEN",  mois:   12, maturite: "1 an",     apresLissage:   7.7009, zeroCoupon:   8.1183, varBps:  -10 },
  { pays: "SEN",  mois:   24, maturite: "2 ans",    apresLissage:   7.6080, zeroCoupon:   6.9098, varBps:  -17 },
  { pays: "SEN",  mois:   36, maturite: "3 ans",    apresLissage:   7.8178, zeroCoupon:   7.3097, varBps:  -15 },
  { pays: "SEN",  mois:   48, maturite: "4 ans",    apresLissage:   8.0366, zeroCoupon:   7.9205, varBps:  -12 },
  { pays: "SEN",  mois:   60, maturite: "5 ans",    apresLissage:   8.1411, zeroCoupon:   8.5456, varBps:   -9 },
  { pays: "SEN",  mois:   72, maturite: "6 ans",    apresLissage:   8.1219, zeroCoupon:   8.2540, varBps:   -6 },
  { pays: "SEN",  mois:   84, maturite: "7 ans",    apresLissage:   8.0016, zeroCoupon:   7.9633, varBps:   -4 },
  { pays: "SEN",  mois:   96, maturite: "8 ans",    apresLissage:   7.8076, zeroCoupon:   7.8970, varBps:   -1 },
  { pays: "SEN",  mois:  108, maturite: "9 ans",    apresLissage:   7.5639, zeroCoupon:   7.8296, varBps:    0 },
  { pays: "SEN",  mois:  120, maturite: "10 ans",   apresLissage:   7.2897, zeroCoupon:   7.7608, varBps:    2 },
  { pays: "SEN",  mois:  132, maturite: "11 ans",   apresLissage:   6.9997, zeroCoupon:   7.2478, varBps:    3 },
  { pays: "SEN",  mois:  144, maturite: "12 ans",   apresLissage:   6.7044, zeroCoupon:   6.7439, varBps:    4 },
  { pays: "SEN",  mois:  156, maturite: "13 ans",   apresLissage:   6.4114, zeroCoupon:   6.2490, varBps:    5 },
  { pays: "SEN",  mois:  168, maturite: "14 ans",   apresLissage:   6.1258, zeroCoupon:   5.7636, varBps:    5 },
  { pays: "SEN",  mois:  180, maturite: "15 ans",   apresLissage:   5.8509, zeroCoupon:   5.2882, varBps:    6 },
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
