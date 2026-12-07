import { Chart } from "chart.js";

/* =========================================================================
 * Les graphiques respectent le reglage « reduire les animations ».
 *
 * Chart.js anime en JavaScript, pas en CSS : la regle
 * `prefers-reduced-motion` de `index.css` ne l'atteint pas. Quand le systeme
 * demande moins de mouvement, les courbes s'affichent directement a leur
 * place au lieu de se dessiner. Rien ne change pour les autres.
 *
 * Importe par les fichiers qui enregistrent Chart.js, et non par `main.tsx`,
 * pour que Chart.js reste hors du premier chargement de l'appli.
 * ========================================================================= */

if (
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
) {
  Chart.defaults.animation = false;
}
