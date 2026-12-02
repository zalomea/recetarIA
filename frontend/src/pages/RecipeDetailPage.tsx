import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  FileText,
  Flame,
  Gauge,
  Lightbulb,
  Pencil,
  Printer,
  Star,
  Trash2,
  Undo2,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { FavoriteButton } from "../components/FavoriteButton";
import { PageLoader } from "../components/Loading";
import { Modal } from "../components/Modal";
import { RecipeImage } from "../components/RecipeImage";
import { useToast } from "../toast";
import type { Recipe } from "../types";
import {
  displayTitle,
  formatDate,
  formatDateTime,
  formatMinutes,
  pluralize,
} from "../utils";

function ingredientAmount(quantity?: string | null, unit?: string | null): string {
  return [quantity, unit].filter((part) => part && part.trim()).join(" ");
}

export function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isEditor } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [rawOpen, setRawOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [unpublishOpen, setUnpublishOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const result = await api.getRecipe(id);
      setRecipe(result);
      setChecked(new Set());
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

  useEffect(() => {
    if (!recipe) return;
    document.title = `${displayTitle(recipe.title, recipe.status)} · RecetarIA`;
    return () => {
      document.title = "RecetARIA · Recetario compartido";
    };
  }, [recipe]);

  const toggleChecked = (index: number) => {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handlePublish = async () => {
    if (!recipe) return;
    setBusy(true);
    try {
      const updated = await api.publishRecipe(recipe.id);
      setRecipe(updated);
      setPublishOpen(false);
      toast.success("Receta publicada. Ya es visible para todo el equipo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo publicar la receta.");
    } finally {
      setBusy(false);
    }
  };

  const handleUnpublish = async () => {
    if (!recipe) return;
    setBusy(true);
    try {
      const updated = await api.unpublishRecipe(recipe.id);
      setRecipe(updated);
      setUnpublishOpen(false);
      toast.success("La receta vuelve a ser un borrador. Solo el equipo editor puede verla.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo volver a borrador.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!recipe) return;
    setBusy(true);
    try {
      await api.deleteRecipe(recipe.id);
      toast.success("Receta eliminada.");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la receta.");
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <PageLoader label="Preparando la receta…" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="page-container narrow-container">
        <EmptyState
          icon={<UtensilsCrossed size={30} />}
          title="Esta receta no está disponible"
          message="Puede que se haya eliminado o que todavía sea un borrador."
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
          <h3>No hemos podido abrir la receta</h3>
          <p>{error || "Inténtalo de nuevo en unos segundos."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const nutrition = recipe.nutrition;
  const hasNutrition =
    nutrition != null &&
    Object.values(nutrition).some((value) => value != null && value !== 0);
  const hasSteps = recipe.steps.length > 0;
  const hasIngredients = recipe.ingredients.length > 0;
  const isDraft = recipe.status === "borrador";
  const isStructuredDraft = isDraft && hasIngredients && hasSteps;

  return (
    <div className="page-container detail-page">
      <div className="detail-topbar">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} />
          Recetas
        </Link>
        <div className="detail-actions">
          <FavoriteButton
            recipeId={recipe.id}
            initial={recipe.is_favorite}
            withLabel
            className="favorite-detail"
            onChange={(isFavorite) =>
              setRecipe((current) =>
                current ? { ...current, is_favorite: isFavorite } : current,
              )
            }
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
            <Printer size={16} />
            Imprimir
          </button>
          {isEditor && (
            <Link to={`/recetas/${recipe.id}/editar`} className="btn btn-ghost btn-sm">
              <Pencil size={16} />
              Editar
            </Link>
          )}
          {isEditor && isDraft && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setPublishOpen(true)}
            >
              Publicar
            </button>
          )}
          {isEditor && !isDraft && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setUnpublishOpen(true)}
            >
              <Undo2 size={16} />
              Volver a borrador
            </button>
          )}
          {isEditor && (
            <button
              type="button"
              className="btn btn-ghost btn-sm danger-text"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 size={16} />
              Eliminar
            </button>
          )}
        </div>
      </div>

      {isDraft && (
        <div className="draft-callout">
          <span className="draft-callout-icon">
            <FileText size={21} />
          </span>
          <div className="draft-callout-copy">
            <strong>
              {isStructuredDraft ? "Borrador sin publicar" : "Borrador pendiente de estructurar"}
            </strong>
            <p>
              {isStructuredDraft
                ? "Esta receta solo es visible para el equipo editor. Revísala y publícala cuando esté lista."
                : "Revisa el texto original y completa los campos sin inventar ingredientes ni pasos. Solo el equipo editor puede verlo."}
            </p>
          </div>
          <div className="draft-callout-actions">
            {recipe.raw_text && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setRawOpen(true)}
              >
                Ver texto original
              </button>
            )}
            <Link to={`/recetas/${recipe.id}/editar`} className="btn btn-secondary btn-sm">
              <Pencil size={15} />
              {isStructuredDraft ? "Revisar receta" : "Estructurar receta"}
            </Link>
          </div>
        </div>
      )}

      <header className="detail-hero">
        <div className="detail-hero-media">
          <RecipeImage recipe={recipe} eager />
        </div>
        <div className="detail-hero-content">
          <div className="detail-eyebrow-row">
            <span className="eyebrow">
              <ChefHat size={14} />
              {recipe.cuisine || "Receta"}
            </span>
            {isDraft && <span className="badge badge-draft">Borrador</span>}
          </div>
          <h1>{displayTitle(recipe.title, recipe.status)}</h1>
          {recipe.description && <p className="detail-description">{recipe.description}</p>}

          <div className="detail-meta-grid">
            <div className="meta-tile">
              <Clock size={19} />
              <span>
                <small>Tiempo total</small>
                <strong>{formatMinutes(recipe.total_minutes)}</strong>
              </span>
            </div>
            <div className="meta-tile">
              <Flame size={19} />
              <span>
                <small>Por ración</small>
                <strong>{recipe.calories != null ? `${recipe.calories} kcal` : "—"}</strong>
              </span>
            </div>
            <div className="meta-tile">
              <Users size={19} />
              <span>
                <small>Raciones</small>
                <strong>{recipe.servings ?? "—"}</strong>
              </span>
            </div>
            <div className="meta-tile">
              <Gauge size={19} />
              <span>
                <small>Dificultad</small>
                <strong>{recipe.difficulty ?? "—"}</strong>
              </span>
            </div>
          </div>

          {recipe.tags.length > 0 && (
            <div className="tag-row">
              {recipe.tags.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="detail-layout">
        <div className="detail-main">
          {isDraft && recipe.raw_text && !hasIngredients && !hasSteps && (
            <section className="content-card raw-card">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Texto original</span>
                  <h2>La receta tal como llegó</h2>
                </div>
              </div>
              <pre className="raw-text">{recipe.raw_text}</pre>
              <Link
                to={`/recetas/${recipe.id}/editar`}
                className="btn btn-primary"
                style={{ marginTop: "1rem" }}
              >
                <Pencil size={16} />
                Estructurar esta receta
              </Link>
            </section>
          )}

          {hasIngredients && (
            <section className="content-card">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Ingredientes</span>
                  <h2>Lo que necesitas</h2>
                </div>
                <span className="section-count">
                  {recipe.ingredients.length}{" "}
                  {pluralize(recipe.ingredients.length, "ingrediente", "ingredientes")}
                </span>
              </div>
              <ul className="ingredient-list">
                {recipe.ingredients.map((ingredient, index) => {
                  const amount = ingredientAmount(ingredient.quantity, ingredient.unit);
                  const isChecked = checked.has(index);
                  return (
                    <li key={`${ingredient.name}-${index}`} className={isChecked ? "is-checked" : ""}>
                      <label>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleChecked(index)}
                        />
                        <span className="check-box" aria-hidden="true">
                          <Check size={13} />
                        </span>
                        <span className="ingredient-name">{ingredient.name}</span>
                        {amount && <span className="ingredient-amount">{amount}</span>}
                        {ingredient.note && (
                          <span className="ingredient-note">{ingredient.note}</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {hasSteps && (
            <section className="content-card">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Paso a paso</span>
                  <h2>Cómo se hace</h2>
                </div>
                <span className="section-count">
                  {recipe.steps.length} {pluralize(recipe.steps.length, "paso", "pasos")}
                </span>
              </div>
              <ol className="step-list">
                {recipe.steps.map((step, index) => (
                  <li key={index} className={step.important ? "is-important" : ""}>
                    <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
                    <div className="step-content">
                      <p>{step.text}</p>
                      {(step.important || step.duration_minutes != null) && (
                        <div className="step-meta">
                          {step.important && (
                            <span className="badge badge-important">
                              <Star size={13} fill="currentColor" />
                              Paso importante
                            </span>
                          )}
                          {step.duration_minutes != null && (
                            <span className="badge badge-soft">
                              <Clock size={13} />
                              {formatMinutes(step.duration_minutes)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {recipe.important_notes.length > 0 && (
            <section className="notes-card">
              <header>
                <span className="notes-icon">
                  <Lightbulb size={19} />
                </span>
                <h2>Consejos y avisos</h2>
              </header>
              <ul>
                {recipe.important_notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </section>
          )}

          {!isDraft && recipe.raw_text && (
            <details className="raw-details">
              <summary>Ver el texto original de la receta</summary>
              <pre className="raw-text">{recipe.raw_text}</pre>
            </details>
          )}
        </div>

        <aside className="detail-sidebar">
          <section className="nutrition-card">
            <span className="eyebrow">Valor nutricional</span>
            {hasNutrition && nutrition ? (
              <>
                <div className="nutrition-calories">
                  <strong>{nutrition.calories ?? "—"}</strong>
                  <span>kcal / ración</span>
                </div>
                <div className="nutrition-grid">
                  {[
                    ["Proteínas", nutrition.protein_g],
                    ["Carbohidratos", nutrition.carbs_g],
                    ["Grasas", nutrition.fat_g],
                    ["Fibra", nutrition.fiber_g],
                  ].map(([label, value]) =>
                    value != null ? (
                      <div key={String(label)}>
                        <span>{label}</span>
                        <strong>{value} g</strong>
                      </div>
                    ) : null,
                  )}
                </div>
                <p className="muted-small">Valores orientativos por ración.</p>
              </>
            ) : (
              <p className="nutrition-empty">Esta receta todavía no tiene datos nutricionales.</p>
            )}
          </section>

          {recipe.tools.length > 0 && (
            <section className="sidebar-card">
              <header>
                <Wrench size={17} />
                <h2>Herramientas</h2>
              </header>
              <ul className="tool-list">
                {recipe.tools.map((tool) => (
                  <li key={tool}>{tool}</li>
                ))}
              </ul>
            </section>
          )}

          {recipe.source && (
            <section className="sidebar-card">
              <header>
                <UtensilsCrossed size={17} />
                <h2>Fuente</h2>
              </header>
              {recipe.source.startsWith("http") ? (
                <a
                  href={recipe.source}
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  {recipe.source}
                </a>
              ) : (
                <p>{recipe.source}</p>
              )}
            </section>
          )}

          <section className="sidebar-card about-card">
            <header>
              <FileText size={17} />
              <h2>Sobre esta receta</h2>
            </header>
            <dl>
              <div>
                <dt>Creada</dt>
                <dd>{formatDate(recipe.created_at)}</dd>
              </div>
              <div>
                <dt>Actualizada</dt>
                <dd>{formatDateTime(recipe.updated_at)}</dd>
              </div>
              {recipe.published_at && (
                <div>
                  <dt>Publicada</dt>
                  <dd>{formatDate(recipe.published_at)}</dd>
                </div>
              )}
              <div>
                <dt>Estado</dt>
                <dd>
                  <span className={isDraft ? "status-text draft" : "status-text published"}>
                    {isDraft ? "Borrador" : "Publicada"}
                  </span>
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <Modal
        open={rawOpen}
        onClose={() => setRawOpen(false)}
        title="Texto original del borrador"
        eyebrow="Sin modificar"
        size="lg"
      >
        <pre className="raw-text">{recipe.raw_text || "Este borrador no tiene texto original."}</pre>
      </Modal>

      <ConfirmDialog
        open={publishOpen}
        title="Publicar esta receta"
        message="La receta pasará a estar visible para todas las personas del recetario. Asegúrate de que los campos están revisados."
        confirmLabel="Sí, publicar"
        busy={busy}
        onConfirm={() => void handlePublish()}
        onClose={() => setPublishOpen(false)}
      />

      <ConfirmDialog
        open={unpublishOpen}
        title="Volver a borrador"
        message="La receta dejará de ser visible para los perfiles de visualización. Podrás publicarla de nuevo cuando quieras."
        confirmLabel="Volver a borrador"
        busy={busy}
        onConfirm={() => void handleUnpublish()}
        onClose={() => setUnpublishOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Eliminar la receta"
        message="Esta acción no se puede deshacer. También se eliminarán sus favoritos y su foto."
        confirmLabel="Eliminar receta"
        danger
        busy={busy}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
