import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Pencil } from "lucide-react";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { PageLoader } from "../components/Loading";
import { useToast } from "../toast";
import type { Recipe, RecipeInput } from "../types";
import { displayTitle } from "../utils";
import { RecipeForm } from "./RecipeForm";

export function EditRecipePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const result = await api.getRecipe(id);
      setRecipe(result);
    } catch (err) {
      const status = err && typeof err === "object" && "status" in err ? Number(err.status) : 0;
      if (status === 404) setNotFound(true);
      else setError(err instanceof Error ? err.message : "No se pudo cargar la receta.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (
    payload: RecipeInput,
    action: "save" | "publish",
    pendingPhoto: File | null,
  ) => {
    if (!recipe) return;
    setSaving(true);
    try {
      const updated = await api.updateRecipe(recipe.id, {
        ...payload,
        ...(action === "publish" ? { status: "publicada" as const } : {}),
      });
      if (pendingPhoto) {
        await api.uploadRecipePhoto(updated.id, pendingPhoto);
      }
      toast.success(
        action === "publish" ? "Receta publicada." : "Cambios guardados correctamente.",
      );
      navigate(`/recetas/${updated.id}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <PageLoader label="Abriendo el editor…" />
      </div>
    );
  }

  if (notFound || (!recipe && !error)) {
    return (
      <div className="page-container narrow-container">
        <EmptyState
          icon={<FileText size={30} />}
          title="No encontramos esa receta"
          message="Puede que se haya eliminado o que el enlace no sea correcto."
          action={
            <Link to="/" className="btn btn-primary">
              <ArrowLeft size={17} />
              Volver al recetario
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !recipe) {
    return (
      <div className="page-container narrow-container">
        <div className="error-panel">
          <h3>No hemos podido abrir el editor</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const isDraft = recipe.status === "borrador";
  const isStructuredDraft = isDraft && recipe.ingredients.length > 0 && recipe.steps.length > 0;

  return (
    <div className="page-container form-page">
      <div className="page-topbar">
        <Link to={`/recetas/${recipe.id}`} className="back-link">
          <ArrowLeft size={17} />
          Volver a la receta
        </Link>
      </div>

      <header className="page-heading page-heading-row">
        <div>
          <span className="eyebrow">
            <Pencil size={15} />
            {isDraft ? "Revisión de borrador" : "Edición"}
          </span>
          <h1>
            {isStructuredDraft
              ? "Revisa la receta"
              : isDraft
                ? "Estructura la receta"
                : "Edita la receta"}
          </h1>
          <p>
            {isStructuredDraft
              ? "La receta está completa pero no publicada. Revisa los campos y publícala cuando quieras."
              : isDraft
                ? "Completa los campos usando el texto original como única fuente. No inventes datos."
                : `Estás editando «${displayTitle(recipe.title, recipe.status)}». Los cambios serán visibles para todo el equipo.`}
          </p>
        </div>
        <span className={isDraft ? "badge badge-draft" : "badge badge-published"}>
          {isDraft ? "Borrador" : "Publicada"}
        </span>
      </header>

      <RecipeForm
        recipe={recipe}
        saving={saving}
        onSubmit={handleSubmit}
        onPhotoUpdated={setRecipe}
      />
    </div>
  );
}
