import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Heart, Search } from "lucide-react";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { CardGridSkeleton } from "../components/Loading";
import { RecipeCard } from "../components/RecipeCard";
import type { RecipeList } from "../types";
import { pluralize } from "../utils";

export function FavoritesPage() {
  const [data, setData] = useState<RecipeList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .listRecipes({ favorites: true, sort: "recientes", limit: 100 })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudieron cargar tus favoritos.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleFavoriteChange = (recipeId: number, isFavorite: boolean) => {
    if (isFavorite) return;
    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        items: current.items.filter((recipe) => recipe.id !== recipeId),
        total: Math.max(0, current.total - 1),
      };
    });
  };

  return (
    <div className="page-container">
      <header className="page-heading">
        <span className="eyebrow">
          <Heart size={15} />
          Tu selección
        </span>
        <h1>Recetas favoritas</h1>
        <p>
          Las recetas que habéis guardado para volver a ellas. Los favoritos son personales,
          aunque las recetas sean de todo el equipo.
        </p>
      </header>

      {error ? (
        <div className="error-panel">
          <h3>No hemos podido cargar tus favoritos</h3>
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setRefreshKey((key) => key + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : loading ? (
        <CardGridSkeleton count={3} />
      ) : data && data.items.length > 0 ? (
        <>
          <p className="results-count">
            {data.total} {pluralize(data.total, "receta guardada", "recetas guardadas")}.
          </p>
          <div className="recipe-grid">
            {data.items.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                onFavoriteChange={handleFavoriteChange}
              />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          icon={<Heart size={30} />}
          title="Aún no tienes favoritos"
          message="Pulsa el corazón de cualquier receta para tenerla siempre a mano."
          action={
            <Link to="/" className="btn btn-primary">
              <Search size={17} />
              Buscar recetas
            </Link>
          }
        />
      )}

      <div className="back-row">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} />
          Volver a todas las recetas
        </Link>
      </div>
    </div>
  );
}
