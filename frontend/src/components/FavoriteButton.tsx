import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { api } from "../api";
import { useToast } from "../toast";
import { cx } from "../utils";

interface FavoriteButtonProps {
  recipeId: number;
  initial: boolean;
  className?: string;
  withLabel?: boolean;
  onChange?: (isFavorite: boolean) => void;
}

export function FavoriteButton({
  recipeId,
  initial,
  className,
  withLabel = false,
  onChange,
}: FavoriteButtonProps) {
  const [active, setActive] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    setActive(initial);
  }, [initial]);

  const toggle = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      const recipe = active
        ? await api.removeFavorite(recipeId)
        : await api.addFavorite(recipeId);
      setActive(recipe.is_favorite);
      onChange?.(recipe.is_favorite);
      toast.success(
        recipe.is_favorite ? "Añadida a tus favoritos." : "Quitada de tus favoritos.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar el favorito.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={cx(
        "favorite-button",
        active && "is-active",
        withLabel && "favorite-with-label",
        className,
      )}
      onClick={toggle}
      disabled={busy}
      aria-pressed={active}
      aria-label={active ? "Quitar de favoritos" : "Añadir a favoritos"}
      title={active ? "Quitar de favoritos" : "Añadir a favoritos"}
    >
      <Heart size={withLabel ? 18 : 19} fill={active ? "currentColor" : "none"} />
      {withLabel && <span>{active ? "En favoritos" : "Guardar"}</span>}
    </button>
  );
}
