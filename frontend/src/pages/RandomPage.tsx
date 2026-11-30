import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChefHat,
  Clock,
  Dices,
  Flame,
  ListChecks,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { PageLoader } from "../components/Loading";
import { RecipeImage } from "../components/RecipeImage";
import type { Recipe } from "../types";
import { displayTitle, formatMinutes, pluralize } from "../utils";

export function RandomPage() {
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setEmpty(false);
    try {
      const result = await api.randomRecipe();
      setRecipe(result);
      setRound((value) => value + 1);
    } catch (err) {
      const status = err && typeof err === "object" && "status" in err ? Number(err.status) : 0;
      if (status === 404) setEmpty(true);
      else setError(err instanceof Error ? err.message : "No se pudo elegir una receta.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page-container random-page">
      <header className="page-heading random-heading">
        <span className="eyebrow">
          <Dices size={16} />
          La ruleta del recetario
        </span>
        <h1>Hoy toca…</h1>
        <p>
          Deja que el azar elija por ti. Si no te convence, vuelve a girar la ruleta.
        </p>
      </header>

      {loading ? (
        <PageLoader label="Mezclando ingredientes al azar…" />
      ) : empty ? (
        <EmptyState
          icon={<ChefHat size={30} />}
          title="Todavía no hay recetas que sortear"
          message="Cuando el recetario tenga alguna receta publicada, podrás dejar que el azar decida."
          action={
            <Link to="/" className="btn btn-primary">
              Explorar el recetario
            </Link>
          }
        />
      ) : error ? (
        <div className="error-panel">
          <h3>La ruleta se ha atascado</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Volver a intentar
          </button>
        </div>
      ) : recipe ? (
        <article className="random-card" key={round}>
          <div className="random-media">
            <RecipeImage recipe={recipe} eager />
            <span className="random-stamp">
              <Sparkles size={15} />
              Elección al azar
            </span>
          </div>
          <div className="random-content">
            <span className="eyebrow">
              <ChefHat size={14} />
              {recipe.cuisine || "Receta del recetario"}
            </span>
            <h2>{displayTitle(recipe.title, recipe.status)}</h2>
            {recipe.description && <p className="random-description">{recipe.description}</p>}

            <div className="random-meta">
              <span>
                <Clock size={16} />
                {formatMinutes(recipe.total_minutes)}
              </span>
              {recipe.calories != null && (
                <span>
                  <Flame size={16} />
                  {recipe.calories} kcal
                </span>
              )}
              {recipe.servings != null && (
                <span>
                  <Users size={16} />
                  {recipe.servings} {pluralize(recipe.servings, "ración", "raciones")}
                </span>
              )}
              <span>
                <ListChecks size={16} />
                {recipe.ingredients_count} ingredientes
              </span>
            </div>

            {recipe.ingredient_names.length > 0 && (
              <div className="random-ingredients">
                <span className="selected-label">Lleva:</span>
                {recipe.ingredient_names.slice(0, 6).map((name) => (
                  <span key={name} className="tag tag-soft">
                    {name}
                  </span>
                ))}
                {recipe.ingredients_count > 6 && (
                  <span className="tag tag-soft">+{recipe.ingredients_count - 6}</span>
                )}
              </div>
            )}

            <div className="random-actions">
              <Link to={`/recetas/${recipe.id}`} className="btn btn-primary">
                Ver la receta completa
                <ArrowRight size={17} />
              </Link>
              <button type="button" className="btn btn-ghost" onClick={() => void load()}>
                <RefreshCw size={17} />
                Otra idea
              </button>
            </div>
          </div>
        </article>
      ) : null}
    </div>
  );
}
