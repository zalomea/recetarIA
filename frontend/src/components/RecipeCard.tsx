import { Link } from "react-router-dom";
import { Clock, Flame, ListChecks, Users } from "lucide-react";
import type { RecipeSummary } from "../types";
import { displayTitle, formatMinutes, pluralize } from "../utils";
import { FavoriteButton } from "./FavoriteButton";
import { RecipeImage } from "./RecipeImage";

interface RecipeCardProps {
  recipe: RecipeSummary;
  onFavoriteChange?: (recipeId: number, isFavorite: boolean) => void;
}

export function RecipeCard({ recipe, onFavoriteChange }: RecipeCardProps) {
  return (
    <article className="recipe-card">
      <Link className="recipe-card-link" to={`/recetas/${recipe.id}`}>
        <div className="card-media">
          <RecipeImage recipe={recipe} />
          <div className="card-badges">
            {recipe.status === "borrador" && (
              <span className="badge badge-draft">Borrador</span>
            )}
            {recipe.total_minutes != null && (
              <span className="badge badge-time">
                <Clock size={13} />
                {formatMinutes(recipe.total_minutes)}
              </span>
            )}
          </div>
        </div>
        <div className="card-body">
          <span className="card-eyebrow">{recipe.cuisine || "Sin cocina asignada"}</span>
          <h3>{displayTitle(recipe.title, recipe.status)}</h3>
          {recipe.description ? (
            <p className="card-description">{recipe.description}</p>
          ) : (
            <p className="card-description card-description-muted">
              {recipe.status === "borrador"
                ? "Pendiente de estructurar. Abre el borrador para revisarlo."
                : "Una receta del recetario compartido."}
            </p>
          )}

          <div className="card-meta">
            {recipe.calories != null && (
              <span>
                <Flame size={15} />
                {recipe.calories} kcal
              </span>
            )}
            {recipe.servings != null && (
              <span>
                <Users size={15} />
                {recipe.servings} {pluralize(recipe.servings, "ración", "raciones")}
              </span>
            )}
            <span>
              <ListChecks size={15} />
              {recipe.ingredients_count} ingr.
            </span>
          </div>

          {recipe.tags.length > 0 && (
            <div className="card-tags">
              {recipe.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="tag tag-soft">
                  {tag}
                </span>
              ))}
              {recipe.tags.length > 3 && (
                <span className="tag tag-soft">+{recipe.tags.length - 3}</span>
              )}
            </div>
          )}
        </div>
      </Link>
      <FavoriteButton
        recipeId={recipe.id}
        initial={recipe.is_favorite}
        className="card-favorite"
        onChange={(isFavorite) => onFavoriteChange?.(recipe.id, isFavorite)}
      />
    </article>
  );
}
