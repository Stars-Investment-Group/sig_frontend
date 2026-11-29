import { useMemo } from "react";
import { Link, Redirect, useLocation, useSearch } from "wouter";
import { Lock, UserPlus } from "lucide-react";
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
    <div className="mx-auto w-full max-w-md py-6" data-page-access="A">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
            {inscription ? (
              <UserPlus className="h-5 w-5 text-primary" />
            ) : (
              <Lock className="h-5 w-5 text-primary" />
            )}
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">
              {inscription ? "Créer un compte" : "Connexion"}
            </h1>
            <p className="text-xs text-muted-foreground">
              SIG Global Macro Tracker
            </p>
          </div>
        </div>

        {/* Ici, reussir doit naviguer : la page visee n'est pas montee. */}
        <FormulaireAuth
          next={next}
          inscriptionParDefaut={inscription}
          onReussite={() => navigate(next, { replace: true })}
        />
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground hover:underline">
          Revenir aux pages publiques
        </Link>
      </p>
    </div>
  );
}
