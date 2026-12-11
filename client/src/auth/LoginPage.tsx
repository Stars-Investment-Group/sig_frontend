import { useMemo } from "react";
import { Link, Redirect, useLocation, useSearch } from "wouter";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { FormulaireAuth } from "@/auth/FormulaireAuth";

/* =========================================================================
 * La page `/login`.
 *
 * Depuis le 2026-11-29, la connexion se fait d'ordinaire dans une fenetre
 * modale posee sur la page courante (`auth/ModalAuth.tsx`), qui evite
 * d'aller-retour et garde l'endroit ou l'on regardait. Cette page reste
 * necessaire pour les deux cas ou il n'y a **pas** de page derriere :
 *
 *   - une redirection de niveau C ou D, ou `<PagePrivee>` a refuse le
 *     rendu ; il n'y a alors rien a flouter, et rien a garder monte.
 *   - un lien partage ou mis en favori, qui doit ouvrir quelque chose.
 *
 * Les deux presentations consomment le meme `FormulaireAuth`, donc elles
 * ne peuvent pas diverger : une regle de mot de passe changee ici l'est
 * aussi dans la modale.
 *
 * Refonte du 2026-12-11 : l'enveloppe seulement. La pastille ronde a icone
 * (cadenas ou silhouette) disparait, le titre suffit a dire ce qu'on fait ;
 * une phrase dit a quoi sert un compte ; la carte prend le rayon et la bordure
 * des autres cartes au lieu d'un `rounded-2xl` a part. Le formulaire, `next`,
 * la redirection d'un compte deja connecte et le message du mode
 * demonstration sont inchanges : ils vivent dans `FormulaireAuth`.
 * ========================================================================= */

export function LoginPage() {
  const { status } = useAuth();
  const [, navigate] = useLocation();
  const search = useSearch();

  const params = useMemo(() => new URLSearchParams(search), [search]);
  const next = params.get("next") || "/";
  const inscription = params.get("mode") === "inscription";

  // Deja connecte : on ne montre pas un formulaire, on va ou l'on allait.
  if (status === "authenticated") return <Redirect to={next} replace />;

  return (
    <div className="mx-auto w-full max-w-[25rem] py-4 sm:py-10" data-page-access="A">
      <section aria-labelledby="titre-connexion" className="card-surface p-6 sm:p-8">
        <h1 id="titre-connexion" className="text-xl font-semibold text-foreground">
          {inscription ? "Créer un compte" : "Connexion"}
        </h1>
        {/* Hors ligne, l'explication est le message du formulaire juste en
            dessous (aucun compte possible) : promettre ici ce qu'un compte
            ouvre le contredirait. */}
        {status !== "offline" && (
          <p className="mt-1 text-sm text-muted-foreground">
            Un compte gratuit ouvre la liste de suivi, les alertes et le détail des analyses.
          </p>
        )}

        {/* Ici, reussir doit naviguer : la page visee n'est pas montee. */}
        <FormulaireAuth
          next={next}
          inscriptionParDefaut={inscription}
          onReussite={() => navigate(next, { replace: true })}
        />
      </section>

      <p className="mt-4 text-center text-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
          Revenir aux pages publiques
        </Link>
      </p>
    </div>
  );
}
