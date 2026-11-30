import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  Lightbulb,
  ListChecks,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { PageLoader } from "../components/Loading";
import type { RecipeList } from "../types";
import { displayTitle, formatRelative, pluralize } from "../utils";

export function PendingPage() {
  const [data, setData] = useState<RecipeList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .listRecipes({ status: "borrador", sort: "recientes", limit: 100 })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudieron cargar los borradores.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <div className="page-container">
      <header className="page-heading">
        <span className="eyebrow">
          <FileText size={15} />
          Revisión
        </span>
        <h1>Borradores pendientes</h1>
        <p>
          Recetas que han llegado como texto libre y todavía no tienen todos los campos.
          Revísalas sin inventar nada y publícalas cuando estén completas.
        </p>
      </header>

      {error ? (
        <div className="error-panel">
          <h3>No hemos podido cargar los pendientes</h3>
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
        <PageLoader label="Buscando borradores…" />
      ) : data && data.items.length > 0 ? (
        <div className="pending-layout">
          <div className="pending-list">
            <div className="pending-list-head">
              <span>
                {data.total} {pluralize(data.total, "borrador", "borradores")} en cola
              </span>
            </div>
            {data.items.map((recipe) => (
              <article className="review-card" key={recipe.id}>
                <span className="review-icon">
                  <FileText size={20} />
                </span>
                <div className="review-copy">
                  <span className="review-meta">
                    Borrador · {formatRelative(recipe.updated_at)}
                    {recipe.creator ? ` · ${recipe.creator}` : ""}
                  </span>
                  <h2>{displayTitle(recipe.title, recipe.status)}</h2>
                  <p>
                    {recipe.description ||
                      "Todavía no tiene descripción. Abre el borrador para leer el texto original."}
                  </p>
                  <div className="review-stats">
                    <span>{recipe.ingredients_count} ingredientes</span>
                    <span>{recipe.steps_count} pasos</span>
                    {recipe.total_minutes != null && <span>{recipe.total_minutes} min</span>}
                  </div>
                </div>
                <div className="review-actions">
                  <Link to={`/recetas/${recipe.id}`} className="btn btn-ghost btn-sm">
                    Ver borrador
                  </Link>
                  <Link
                    to={`/recetas/${recipe.id}/editar`}
                    className="btn btn-primary btn-sm"
                  >
                    Revisar y estructurar
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <aside className="pending-aside">
            <section className="sidebar-card">
              <header>
                <ListChecks size={18} />
                <h2>Revisión sin inventar</h2>
              </header>
              <ol className="workflow-list">
                <li>
                  <span>1</span>
                  <div>
                    <strong>Lee el texto original</strong>
                    <p>Es la única fuente válida para completar los campos.</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <strong>Completa lo que aparece</strong>
                    <p>
                      Ingredientes, cantidades, pasos, tiempos y consejos. Si falta un dato,
                      se deja vacío.
                    </p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <strong>Publica cuando esté listo</strong>
                    <p>La receta pasará a estar disponible para todo el equipo.</p>
                  </div>
                </li>
              </ol>
            </section>

            <section className="agent-card">
              <span className="agent-card-icon">
                <Bot size={21} />
              </span>
              <h2>También pueden ayudar agentes</h2>
              <p>
                La API permite listar borradores, rellenar los campos y publicarlos. La
                regla es la misma: nada de inventar.
              </p>
              <Link to="/agentes" className="text-link">
                Ver claves y guía de API →
              </Link>
            </section>

            <section className="tip-card">
              <Lightbulb size={18} />
              <p>
                Consejo: conserva el texto original en la receta. Ayuda a revisar después y
                a mantener la trazabilidad.
              </p>
            </section>
          </aside>
        </div>
      ) : (
        <EmptyState
          icon={<CheckCircle2 size={30} />}
          title="Todo revisado por aquí"
          message="No hay borradores pendientes. Cuando llegue uno nuevo aparecerá en esta cola."
          action={
            <Link to="/recetas/nueva" className="btn btn-primary">
              <Sparkles size={17} />
              Crear un borrador
            </Link>
          }
        />
      )}
    </div>
  );
}
