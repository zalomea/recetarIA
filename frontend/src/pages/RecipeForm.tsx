import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChefHat,
  Clock,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api, difficultyOptions } from "../api";
import { Modal } from "../components/Modal";
import { useToast } from "../toast";
import type { Difficulty, Recipe, RecipeInput } from "../types";
import { splitCommaList } from "../utils";

interface IngredientRow {
  key: string;
  name: string;
  quantity: string;
  unit: string;
  note: string;
}

interface StepRow {
  key: string;
  text: string;
  duration: string;
  important: boolean;
}

interface NutritionForm {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
}

interface FormState {
  title: string;
  description: string;
  cuisine: string;
  servings: string;
  prep: string;
  cook: string;
  total: string;
  difficulty: Difficulty | "";
  tags: string;
  tools: string;
  source: string;
  ingredients: IngredientRow[];
  steps: StepRow[];
  notes: string;
  nutrition: NutritionForm;
  rawText: string;
}

interface RecipeFormProps {
  recipe?: Recipe;
  saving: boolean;
  onSubmit: (
    payload: RecipeInput,
    action: "save" | "publish",
    pendingPhoto: File | null,
  ) => Promise<void>;
  onPhotoUpdated?: (recipe: Recipe) => void;
}

let rowCounter = 0;
function nextKey(): string {
  rowCounter += 1;
  return `row-${rowCounter}`;
}

function blankIngredient(): IngredientRow {
  return { key: nextKey(), name: "", quantity: "", unit: "", note: "" };
}

function blankStep(): StepRow {
  return { key: nextKey(), text: "", duration: "", important: false };
}

function ingredientRows(recipe?: Recipe): IngredientRow[] {
  const rows =
    recipe?.ingredients.map((ingredient) => ({
      key: nextKey(),
      name: ingredient.name,
      quantity: ingredient.quantity ?? "",
      unit: ingredient.unit ?? "",
      note: ingredient.note ?? "",
    })) ?? [];
  return rows.length > 0 ? rows : [blankIngredient()];
}

function stepRows(recipe?: Recipe): StepRow[] {
  const rows =
    recipe?.steps.map((step) => ({
      key: nextKey(),
      text: step.text,
      duration: step.duration_minutes != null ? String(step.duration_minutes) : "",
      important: Boolean(step.important),
    })) ?? [];
  return rows.length > 0 ? rows : [blankStep()];
}

function autoTotal(recipe?: Recipe): number | null {
  if (!recipe) return null;
  if (recipe.prep_minutes != null || recipe.cook_minutes != null) {
    return (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0);
  }
  const durations = recipe.steps
    .map((step) => step.duration_minutes)
    .filter((value): value is number => value != null);
  return durations.length > 0 ? durations.reduce((sum, value) => sum + value, 0) : null;
}

function initialState(recipe?: Recipe): FormState {
  return {
    title: recipe?.title ?? "",
    description: recipe?.description ?? "",
    cuisine: recipe?.cuisine ?? "",
    servings: recipe?.servings != null ? String(recipe.servings) : "",
    prep: recipe?.prep_minutes != null ? String(recipe.prep_minutes) : "",
    cook: recipe?.cook_minutes != null ? String(recipe.cook_minutes) : "",
    total:
      recipe?.total_minutes != null && recipe.total_minutes !== autoTotal(recipe)
        ? String(recipe.total_minutes)
        : "",
    difficulty: recipe?.difficulty ?? "",
    tags: (recipe?.tags ?? []).join(", "),
    tools: (recipe?.tools ?? []).join(", "),
    source: recipe?.source ?? "",
    ingredients: ingredientRows(recipe),
    steps: stepRows(recipe),
    notes: (recipe?.important_notes ?? []).join("\n"),
    nutrition: {
      calories: recipe?.nutrition?.calories != null ? String(recipe.nutrition.calories) : "",
      protein: recipe?.nutrition?.protein_g != null ? String(recipe.nutrition.protein_g) : "",
      carbs: recipe?.nutrition?.carbs_g != null ? String(recipe.nutrition.carbs_g) : "",
      fat: recipe?.nutrition?.fat_g != null ? String(recipe.nutrition.fat_g) : "",
      fiber: recipe?.nutrition?.fiber_g != null ? String(recipe.nutrition.fiber_g) : "",
    },
    rawText: recipe?.raw_text ?? "",
  };
}

function numberOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function intOrNull(value: string): number | null {
  const parsed = numberOrNull(value);
  return parsed == null ? null : Math.round(parsed);
}

export function RecipeForm({ recipe, saving, onSubmit, onPhotoUpdated }: RecipeFormProps) {
  const [form, setForm] = useState<FormState>(() => initialState(recipe));
  const [formError, setFormError] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(recipe?.photo_url ?? null);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (!photoPreview) return;
    return () => URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const isDraft = !recipe || recipe.status === "borrador";
  const isEditingDraft = recipe?.status === "borrador" && Boolean(recipe.raw_text);
  const photoSource = pendingPhoto ? photoPreview : photoUrl;
  const prep = intOrNull(form.prep);
  const cook = intOrNull(form.cook);
  const stepDurations = form.steps
    .map((row) => intOrNull(row.duration))
    .filter((value): value is number => value != null);
  const stepsTotal =
    stepDurations.length > 0 ? stepDurations.reduce((sum, value) => sum + value, 0) : null;
  const computedTotal = prep != null || cook != null ? (prep ?? 0) + (cook ?? 0) : stepsTotal;

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateNutrition(field: keyof NutritionForm, value: string) {
    setForm((current) => ({
      ...current,
      nutrition: { ...current.nutrition, [field]: value },
    }));
  }

  function updateIngredient(index: number, field: keyof IngredientRow, value: string) {
    setForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    }));
  }

  function addIngredient() {
    setForm((current) => ({
      ...current,
      ingredients: [...current.ingredients, blankIngredient()],
    }));
  }

  function removeIngredient(index: number) {
    setForm((current) => {
      const next = current.ingredients.filter((_, rowIndex) => rowIndex !== index);
      return { ...current, ingredients: next.length ? next : [blankIngredient()] };
    });
  }

  function updateStep(index: number, field: keyof StepRow, value: string | boolean) {
    setForm((current) => ({
      ...current,
      steps: current.steps.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    }));
  }

  function addStep() {
    setForm((current) => ({ ...current, steps: [...current.steps, blankStep()] }));
  }

  function removeStep(index: number) {
    setForm((current) => {
      const next = current.steps.filter((_, rowIndex) => rowIndex !== index);
      return { ...current, steps: next.length ? next : [blankStep()] };
    });
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    setForm((current) => {
      if (target < 0 || target >= current.steps.length) return current;
      const steps = [...current.steps];
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...current, steps };
    });
  }

  function buildPayload(): RecipeInput {
    const nutrition: NutritionForm = form.nutrition;
    const hasNutrition = Object.values(nutrition).some((value) => value.trim() !== "");
    return {
      title: form.title.trim() || null,
      description: form.description.trim() || null,
      cuisine: form.cuisine.trim() || null,
      servings: intOrNull(form.servings),
      prep_minutes: intOrNull(form.prep),
      cook_minutes: intOrNull(form.cook),
      total_minutes: intOrNull(form.total),
      difficulty: form.difficulty || null,
      source: form.source.trim() || null,
      tags: splitCommaList(form.tags),
      tools: splitCommaList(form.tools),
      ingredients: form.ingredients
        .filter((row) => row.name.trim())
        .map((row) => ({
          name: row.name.trim(),
          quantity: row.quantity.trim() || null,
          unit: row.unit.trim() || null,
          note: row.note.trim() || null,
        })),
      steps: form.steps
        .filter((row) => row.text.trim())
        .map((row) => ({
          text: row.text.trim(),
          duration_minutes: intOrNull(row.duration),
          important: row.important,
        })),
      important_notes: form.notes
        .split("\n")
        .map((note) => note.trim())
        .filter(Boolean),
      nutrition: hasNutrition
        ? {
            calories: intOrNull(nutrition.calories),
            protein_g: numberOrNull(nutrition.protein),
            carbs_g: numberOrNull(nutrition.carbs),
            fat_g: numberOrNull(nutrition.fat),
            fiber_g: numberOrNull(nutrition.fiber),
          }
        : null,
      raw_text: form.rawText.trim() || null,
    };
  }

  async function handleSubmit(action: "save" | "publish") {
    setFormError("");
    const payload = buildPayload();

    if (
      !payload.title &&
      !payload.raw_text &&
      !payload.ingredients?.length &&
      !payload.steps?.length
    ) {
      setFormError("Añade un título o el texto de la receta antes de guardar.");
      return;
    }

    if (action === "publish") {
      const missing: string[] = [];
      if (!payload.title) missing.push("el título");
      if (!payload.ingredients?.length) missing.push("al menos un ingrediente");
      if (!payload.steps?.length) missing.push("al menos un paso");
      if (missing.length > 0) {
        setFormError(
          `Para publicar falta ${missing.join(", ")}. Puedes guardarla como borrador mientras tanto.`,
        );
        return;
      }
    }

    try {
      await onSubmit(payload, action, pendingPhoto);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "No se pudieron guardar los cambios.",
      );
    }
  }

  async function handlePhotoSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("La imagen no puede superar los 8 MB.");
      return;
    }

    if (recipe) {
      setPhotoBusy(true);
      try {
        const updated = await api.uploadRecipePhoto(recipe.id, file);
        setPhotoUrl(updated.photo_url);
        onPhotoUpdated?.(updated);
        toast.success("Foto actualizada.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo subir la foto.");
      } finally {
        setPhotoBusy(false);
      }
      return;
    }

    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPendingPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handleRemovePhoto() {
    if (recipe && photoUrl) {
      setPhotoBusy(true);
      try {
        const updated = await api.deleteRecipePhoto(recipe.id);
        setPhotoUrl(null);
        onPhotoUpdated?.(updated);
        toast.success("Foto eliminada.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo quitar la foto.");
      } finally {
        setPhotoBusy(false);
      }
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPendingPhoto(null);
    setPhotoPreview(null);
  }

  return (
    <form
      className="recipe-form"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit(isDraft ? "publish" : "save");
      }}
    >
      {isEditingDraft && recipe?.raw_text && (
        <div className="form-reference">
          <span className="form-reference-icon">
            <FileText size={20} />
          </span>
          <div>
            <strong>Texto original del borrador</strong>
            <p>
              Estructura solo lo que aparece en el texto. Si un dato no está, déjalo vacío:
              no inventes ingredientes, cantidades ni pasos.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setRawOpen(true)}
          >
            Leer texto
          </button>
        </div>
      )}

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">01</span>
          <div>
            <h2>Lo esencial</h2>
            <p>El nombre, el contexto y los tiempos de la receta.</p>
          </div>
        </div>

        <div className="field-grid">
          <label className="field field-wide">
            <span>Título</span>
            <input
              type="text"
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              placeholder="Ej. Tallarines tailandeses con zanahoria"
              maxLength={200}
            />
          </label>

          <label className="field field-wide">
            <span>Descripción breve</span>
            <textarea
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              placeholder="Una frase que dé ganas de cocinarla…"
              rows={3}
              maxLength={4000}
            />
          </label>

          <label className="field">
            <span>Cocina o estilo</span>
            <input
              type="text"
              value={form.cuisine}
              onChange={(event) => updateField("cuisine", event.target.value)}
              placeholder="Tailandesa, mediterránea…"
              maxLength={80}
            />
          </label>

          <label className="field">
            <span>Raciones</span>
            <input
              type="number"
              min={1}
              max={100}
              value={form.servings}
              onChange={(event) => updateField("servings", event.target.value)}
              placeholder="2"
            />
          </label>

          <label className="field">
            <span>Dificultad</span>
            <select
              value={form.difficulty}
              onChange={(event) =>
                updateField("difficulty", event.target.value as Difficulty | "")
              }
            >
              <option value="">Sin definir</option>
              {difficultyOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Preparación (min)</span>
            <input
              type="number"
              min={0}
              value={form.prep}
              onChange={(event) => updateField("prep", event.target.value)}
              placeholder="10"
            />
          </label>

          <label className="field">
            <span>Cocción (min)</span>
            <input
              type="number"
              min={0}
              value={form.cook}
              onChange={(event) => updateField("cook", event.target.value)}
              placeholder="20"
            />
          </label>

          <label className="field">
            <span>Tiempo total (min)</span>
            <input
              type="number"
              min={0}
              value={form.total}
              onChange={(event) => updateField("total", event.target.value)}
              placeholder={computedTotal != null ? String(computedTotal) : "Automático"}
            />
            <small>
              Si lo dejas vacío, se usa preparación + cocción o, si no hay tiempos, la suma de
              los pasos.
            </small>
          </label>

          <label className="field">
            <span>Etiquetas</span>
            <input
              type="text"
              value={form.tags}
              onChange={(event) => updateField("tags", event.target.value)}
              placeholder="rápida, vegetariana, entre semana"
            />
            <small>Sepáralas con comas.</small>
          </label>

          <label className="field field-wide">
            <span>Herramientas</span>
            <input
              type="text"
              value={form.tools}
              onChange={(event) => updateField("tools", event.target.value)}
              placeholder="Wok, rallador, cuchillo de chef"
            />
            <small>Sepáralas con comas.</small>
          </label>

          <label className="field field-wide">
            <span>Fuente o procedencia</span>
            <input
              type="text"
              value={form.source}
              onChange={(event) => updateField("source", event.target.value)}
              placeholder="Receta familiar, libro, enlace…"
              maxLength={500}
            />
          </label>
        </div>

        <div className="photo-field">
          <div className="photo-preview">
            {photoSource ? (
              <img src={photoSource} alt="Foto de la receta" />
            ) : (
              <div className="photo-placeholder">
                <ChefHat size={32} />
                <span>Una foto ayuda a elegir</span>
              </div>
            )}
          </div>
          <div className="photo-actions">
            <strong>Foto de la receta</strong>
            <p>Opcional. JPG, PNG, WEBP o GIF de hasta 8 MB.</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="visually-hidden"
              onChange={(event) => void handlePhotoSelected(event)}
            />
            <div className="photo-buttons">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoBusy}
              >
                {photoBusy ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <Upload size={16} />
                )}
                {photoSource ? "Cambiar foto" : "Subir foto"}
              </button>
              {photoSource && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm danger-text"
                  onClick={() => void handleRemovePhoto()}
                  disabled={photoBusy}
                >
                  <X size={16} />
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">02</span>
          <div>
            <h2>Ingredientes</h2>
            <p>Cantidades tal y como aparecen en la receta original.</p>
          </div>
        </div>

        <div className="ingredient-editor">
          {form.ingredients.map((row, index) => (
            <div className="ingredient-row" key={row.key}>
              <input
                type="text"
                className="ingredient-name-input"
                value={row.name}
                onChange={(event) => updateIngredient(index, "name", event.target.value)}
                placeholder="Ingrediente"
                aria-label={`Ingrediente ${index + 1}`}
                maxLength={200}
              />
              <input
                type="text"
                value={row.quantity}
                onChange={(event) => updateIngredient(index, "quantity", event.target.value)}
                placeholder="Cantidad"
                aria-label={`Cantidad del ingrediente ${index + 1}`}
                maxLength={80}
              />
              <input
                type="text"
                value={row.unit}
                onChange={(event) => updateIngredient(index, "unit", event.target.value)}
                placeholder="Unidad"
                aria-label={`Unidad del ingrediente ${index + 1}`}
                maxLength={80}
              />
              <input
                type="text"
                value={row.note}
                onChange={(event) => updateIngredient(index, "note", event.target.value)}
                placeholder="Nota (opcional)"
                aria-label={`Nota del ingrediente ${index + 1}`}
                maxLength={240}
              />
              <button
                type="button"
                className="icon-button"
                onClick={() => removeIngredient(index)}
                aria-label={`Eliminar ingrediente ${index + 1}`}
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
          <button type="button" className="add-row-button" onClick={addIngredient}>
            <Plus size={17} />
            Añadir ingrediente
          </button>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">03</span>
          <div>
            <h2>Paso a paso</h2>
            <p>Marca los pasos que no conviene saltarse.</p>
          </div>
        </div>

        <div className="step-editor">
          {form.steps.map((row, index) => (
            <div className="step-editor-row" key={row.key}>
              <span className="step-editor-number">{index + 1}</span>
              <div className="step-editor-main">
                <textarea
                  value={row.text}
                  onChange={(event) => updateStep(index, "text", event.target.value)}
                  placeholder="Describe este paso…"
                  rows={2}
                  aria-label={`Paso ${index + 1}`}
                  maxLength={4000}
                />
                <div className="step-editor-meta">
                  <label className="mini-field">
                    <Clock size={14} />
                    <input
                      type="number"
                      min={0}
                      value={row.duration}
                      onChange={(event) => updateStep(index, "duration", event.target.value)}
                      placeholder="Min"
                      aria-label={`Duración del paso ${index + 1}`}
                    />
                  </label>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={row.important}
                      onChange={(event) => updateStep(index, "important", event.target.checked)}
                    />
                    <span>Paso importante</span>
                  </label>
                  <div className="step-row-actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => moveStep(index, -1)}
                      disabled={index === 0}
                      aria-label="Mover paso arriba"
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => moveStep(index, 1)}
                      disabled={index === form.steps.length - 1}
                      aria-label="Mover paso abajo"
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => removeStep(index)}
                      aria-label={`Eliminar paso ${index + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="add-row-button" onClick={addStep}>
            <Plus size={17} />
            Añadir paso
          </button>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">04</span>
          <div>
            <h2>Consejos importantes</h2>
            <p>Aquellos avisos que marcan la diferencia. Uno por línea.</p>
          </div>
        </div>
        <label className="field">
          <span>Consejos y avisos</span>
          <textarea
            value={form.notes}
            onChange={(event) => updateField("notes", event.target.value)}
            placeholder={"No hiervas el miso: pierde aroma.\nUsa tomates de temporada."}
            rows={4}
          />
        </label>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">05</span>
          <div>
            <h2>Valor nutricional</h2>
            <p>Opcional. Introduce los valores por ración si los conoces.</p>
          </div>
        </div>
        <div className="nutrition-editor">
          <label className="field">
            <span>Calorías (kcal)</span>
            <input
              type="number"
              min={0}
              value={form.nutrition.calories}
              onChange={(event) => updateNutrition("calories", event.target.value)}
              placeholder="420"
            />
          </label>
          <label className="field">
            <span>Proteínas (g)</span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={form.nutrition.protein}
              onChange={(event) => updateNutrition("protein", event.target.value)}
              placeholder="18"
            />
          </label>
          <label className="field">
            <span>Carbohidratos (g)</span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={form.nutrition.carbs}
              onChange={(event) => updateNutrition("carbs", event.target.value)}
              placeholder="50"
            />
          </label>
          <label className="field">
            <span>Grasas (g)</span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={form.nutrition.fat}
              onChange={(event) => updateNutrition("fat", event.target.value)}
              placeholder="15"
            />
          </label>
          <label className="field">
            <span>Fibra (g)</span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={form.nutrition.fiber}
              onChange={(event) => updateNutrition("fiber", event.target.value)}
              placeholder="6"
            />
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-number">06</span>
          <div>
            <h2>Texto original</h2>
            <p>
              Conserva el texto del que salió la receta. Es la referencia para no inventar
              nada al estructurarla.
            </p>
          </div>
        </div>
        <label className="field">
          <span>Texto original (opcional)</span>
          <textarea
            value={form.rawText}
            onChange={(event) => updateField("rawText", event.target.value)}
            placeholder="Pega aquí el texto original de la receta, si existe…"
            rows={6}
            maxLength={60000}
          />
        </label>
      </section>

      <div className="form-actions-bar">
        <div className="form-actions-inner">
          <div className="form-actions-copy">
            {formError ? (
              <p className="form-error form-error-inline">{formError}</p>
            ) : (
              <p>
                <Sparkles size={15} />
                {isDraft
                  ? "Puedes guardar el borrador y publicarlo cuando esté completo."
                  : "Los cambios se verán en el recetario al guardar."}
              </p>
            )}
          </div>
          <div className="form-action-buttons">
            {isDraft && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void handleSubmit("save")}
                disabled={saving}
              >
                Guardar borrador
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving
                ? "Guardando…"
                : isDraft
                  ? "Publicar receta"
                  : "Guardar cambios"}
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={rawOpen}
        onClose={() => setRawOpen(false)}
        title="Texto original del borrador"
        eyebrow="Sin modificar"
        size="lg"
      >
        <pre className="raw-text">{recipe?.raw_text}</pre>
      </Modal>
    </form>
  );
}
