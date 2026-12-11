import { useI18n } from "@/lib/i18n";

/**
 * Carte editoriale — SIG House View (maquette p08_global_impl).
 *
 * Depuis la refonte du 2026-12-11, ce n'est plus une carte : c'est la
 * premiere case de la bande des chiffres cles, que la page enveloppe. Le
 * texte passe en taille courante — en 12 px gris sur fond sombre, le seul
 * paragraphe redige de l'accueil etait aussi le moins lisible. La tuile
 * d'icone est retiree : elle n'apprenait rien.
 */
export function HouseViewCard() {
  const { t } = useI18n();

  return (
    <div className="px-4 py-3">
      <h2 className="text-sm font-semibold text-foreground">{t("house.title")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("house.summary")}</p>
    </div>
  );
}
