import { ChefHat } from "lucide-react";
import { cx, recipeEmoji } from "../utils";

interface RecipeImageProps {
  recipe: {
    id: number;
    title: string;
    photo_url: string | null;
    cuisine?: string | null;
  };
  className?: string;
  eager?: boolean;
}

export function RecipeImage({ recipe, className, eager = false }: RecipeImageProps) {
  if (recipe.photo_url) {
    return (
      <img
        className={cx("recipe-image", className)}
        src={recipe.photo_url}
        alt={recipe.title || "Foto de la receta"}
        loading={eager ? "eager" : "lazy"}
      />
    );
  }

  const variant = Math.abs(recipe.id) % 5;
  const emoji = recipeEmoji(recipe.title, recipe.cuisine);
  return (
    <div
      className={cx("recipe-image", "recipe-placeholder", `placeholder-${variant}`, className)}
      role="img"
      aria-label={recipe.title ? `Ilustración de ${recipe.title}` : "Receta sin foto"}
    >
      <span className="placeholder-emoji" aria-hidden="true">
        {emoji}
      </span>
      {recipe.cuisine && (
        <span className="placeholder-cuisine">
          <ChefHat size={13} />
          {recipe.cuisine}
        </span>
      )}
    </div>
  );
}
