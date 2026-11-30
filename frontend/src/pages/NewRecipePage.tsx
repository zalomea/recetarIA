import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Bot,
  ChefHat,
  FileText,
  ListChecks,
  Send,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import { useToast } from "../toast";
import type { RecipeInput } from "../types";
import { RecipeForm } from "./RecipeForm";

type Mode = "draft" | "complete";

export function NewRecipePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("draft");
  const [draftTitle, setDraftTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [draftError, setDraftError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleDraftSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setDraftError("");
    if (!rawText.trim()) {
      setDraftError("Pega el texto de la receta para guardarla como borrador.");
      return;
    }
    setSaving(true);
    try {
      const created = await api.createRecipe({
        title: draftTitle.trim() || null,
        raw_text: rawText.trim(),
      });
      toast.success("Borrador guardado. Ya puedes revisarlo y estructurarlo.");
      navigate(`/recetas/${created.id}`);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "No se pudo guardar el borrador.");
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteSubmit = async (
    payload: RecipeInput,
    action: "save" | "publish",
    pendingPhoto: File | null,
  ) => {
    setSaving(true);
    try {
      const created = await api.createRecipe({
        ...payload,
        status: action === "publish" ? "publicada" : "borrador",
      });
      if (pendingPhoto) {
        try {
          await api.uploadRecipePhoto(created.id, pendingPhoto);
        } catch {
          toast.error("La receta se guardó, pero la foto no se pudo subir.");
        }
      }
      toast.success(
        action === "publish"
          ? "Receta publicada. Ya está en el recetario."
          : "Borrador guardado.",
      );
      navigate(`/recetas/${created.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container form-page">
      <div className="page-topbar">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} />
          Recetas
        </Link>
      </div>

      <header className="page-heading">
        <span className="eyebrow">
          <Sparkles size={15} />
          Nueva receta
        </span>
        <h1>Añade algo rico al recetario</h1>
        <p>
          Puedes empezar con el texto completo de una receta y estructurarla después, o
          rellenar todos los campos desde el principio.
        </p>
      </header>

      <div className="mode-tabs" role="tablist" aria-label="Forma de crear la receta">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "draft"}
          className={mode === "draft" ? "mode-tab is-active" : "mode-tab"}
          onClick={() => setMode("draft")}
        >
          <span className="mode-tab-icon">
            <FileText size={20} />
          </span>
          <span>
            <strong>Partir de un texto</strong>
            <small>El flujo pensado para agentes y revisión tranquila</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "complete"}
          className={mode === "complete" ? "mode-tab is-active" : "mode-tab"}
          onClick={() => setMode("complete")}
        >
          <span className="mode-tab-icon">
            <ChefHat size={20} />
          </span>
          <span>
            <strong>Receta completa</strong>
            <small>Rellena ingredientes, pasos y nutrición desde ya</small>
          </span>
        </button>
      </div>

      {mode === "draft" ? (
        <div className="draft-layout">
          <form className="draft-card" onSubmit={handleDraftSubmit}>
            <div className="draft-card-head">
              <span className="eyebrow">Borrador rápido</span>
              <h2>Pega la receta tal como te la contaron</h2>
              <p>
                No hace falta ordenarla ni separar campos. Guárdala así y revisadla entre
                personas y agentes antes de publicarla.
              </p>
            </div>

            <label className="field">
              <span>Título (opcional)</span>
              <input
                type="text"
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                placeholder="Si no lo pones, se puede añadir al estructurarla"
                maxLength={200}
              />
            </label>

            <label className="field">
              <span>Texto completo de la receta</span>
              <textarea
                value={rawText}
                onChange={(event) => setRawText(event.target.value)}
                placeholder={
                  "Pega aquí la receta: ingredientes, cantidades, pasos, tiempos, consejos…\n\nCuanto más completo sea el texto, más fácil será revisarlo después."
                }
                rows={14}
                maxLength={60000}
                required
              />
            </label>

            {draftError && <div className="form-error">{draftError}</div>}

            <div className="draft-card-actions">
              <p>
                <Bot size={16} />
                Los agentes también pueden estructurar este borrador a través de la API.
              </p>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Send size={17} />
                {saving ? "Guardando…" : "Guardar borrador"}
              </button>
            </div>
          </form>

          <aside className="draft-aside">
            <section className="sidebar-card">
              <header>
                <ListChecks size={18} />
                <h2>Cómo funciona</h2>
              </header>
              <ol className="workflow-list">
                <li>
                  <span>1</span>
                  <div>
                    <strong>Guardas el texto</strong>
                    <p>La receta queda como borrador privado para el equipo editor.</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <strong>Se revisa sin inventar</strong>
                    <p>
                      Una persona o un agente rellena los campos solo con lo que dice el
                      texto original.
                    </p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <strong>Se publica</strong>
                    <p>Cuando está completa, pasa a estar disponible para todo el equipo.</p>
                  </div>
                </li>
              </ol>
              <Link to="/agentes" className="text-link">
                Ver la guía para agentes →
              </Link>
            </section>
            <section className="tip-card">
              <Sparkles size={18} />
              <p>
                ¿Prefieres no revisar? También puedes rellenar la receta completa
                directamente en la otra pestaña.
              </p>
            </section>
          </aside>
        </div>
      ) : (
        <RecipeForm saving={saving} onSubmit={handleCompleteSubmit} />
      )}
    </div>
  );
}
