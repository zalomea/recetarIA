import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dices,
  FileText,
  Flame,
  Leaf,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { EmptyState } from "../components/EmptyState";
import { CardGridSkeleton } from "../components/Loading";
import { RecipeCard } from "../components/RecipeCard";
import type {
  Facets,
  IngredientCount,
  RecipeList,
  RecipeQuery,
  RecipeSort,
  Stats,
} from "../types";
import { pluralize } from "../utils";

const PAGE_SIZE = 24;
const SORTS: RecipeSort[] = ["recientes", "rapidas", "ligeras", "titulo", "aleatoria"];

const sortLabels: Record<RecipeSort, string> = {
  recientes: "Más recientes",
  rapidas: "Más rápidas",
  ligeras: "Menos calorías",
  titulo: "A – Z",
  aleatoria: "Sorpréndeme",
};

const timeOptions = [
  ["10", "≤ 10 min"],
  ["20", "≤ 20 min"],
  ["30", "≤ 30 min"],
  ["45", "≤ 45 min"],
  ["60", "≤ 1 hora"],
  ["90", "≤ 1,5 horas"],
];

const calorieOptions = [
  ["100", "≤ 100 kcal"],
  ["200", "≤ 200 kcal"],
  ["300", "≤ 300 kcal"],
  ["500", "≤ 500 kcal"],
  ["700", "≤ 700 kcal"],
];

export function RecipesPage() {
  const { isEditor } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const selectedIngredients = useMemo(
    () => searchParams.getAll("ingrediente"),
    [searchParams],
  );
  const selectedIngredientsKey = selectedIngredients.join("\u0001");
  const timeValue = searchParams.get("tiempo") ?? "";
  const kcalValue = searchParams.get("kcal") ?? "";
  const cuisineValue = searchParams.get("cocina") ?? "";
  const rawSort = searchParams.get("orden") as RecipeSort | null;
  const sortValue: RecipeSort = rawSort && SORTS.includes(rawSort) ? rawSort : "recientes";
  const page = Math.max(0, Number(searchParams.get("pagina") ?? "0") || 0);

  const [searchInput, setSearchInput] = useState(q);
  const [data, setData] = useState<RecipeList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [popularIngredients, setPopularIngredients] = useState<IngredientCount[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [showIngredients, setShowIngredients] = useState(true);
  const [ingredientFilter, setIngredientFilter] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === q) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set("q", trimmed);
      else next.delete("q");
      next.delete("pagina");
      setSearchParams(next, { replace: true });
    }, 420);
    return () => window.clearTimeout(timer);
  }, [searchInput, q, searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.getFacets(), api.listIngredients(), api.getStats()]).then(
      ([facetsResult, ingredientsResult, statsResult]) => {
        if (!active) return;
        if (facetsResult.status === "fulfilled") setFacets(facetsResult.value);
        if (ingredientsResult.status === "fulfilled") {
          setPopularIngredients(ingredientsResult.value);
        }
        if (statsResult.status === "fulfilled") setStats(statsResult.value);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const query = useMemo<RecipeQuery>(
    () => ({
      q: q || undefined,
      ingredients: selectedIngredients.length ? selectedIngredients : undefined,
      max_minutes: timeValue ? Number(timeValue) : undefined,
      max_calories: kcalValue ? Number(kcalValue) : undefined,
      cuisine: cuisineValue || undefined,
      sort: sortValue,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }),
    // selectedIngredientsKey resume el array para no recrear la consulta en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, selectedIngredientsKey, timeValue, kcalValue, cuisineValue, sortValue, page],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .listRecipes(query)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudo cargar el recetario.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, refreshKey]);

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("pagina");
    setSearchParams(next, { replace: true });
  };

  const toggleIngredient = (name: string) => {
    const next = new URLSearchParams(searchParams);
    const current = next.getAll("ingrediente");
    next.delete("ingrediente");
    const updated = current.includes(name)
      ? current.filter((item) => item !== name)
      : [...current, name];
    updated.forEach((item) => next.append("ingrediente", item));
    next.delete("pagina");
    setSearchParams(next, { replace: true });
  };

  const clearIngredients = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("ingrediente");
    next.delete("pagina");
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    if (sortValue !== "recientes") next.set("orden", sortValue);
    setSearchParams(next, { replace: true });
    setSearchInput("");
  };

  const goToPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 0) next.set("pagina", String(nextPage));
    else next.delete("pagina");
    setSearchParams(next, { replace: true });
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    const trimmed = searchInput.trim();
    if (trimmed) next.set("q", trimmed);
    else next.delete("q");
    next.delete("pagina");
    setSearchParams(next, { replace: true });
  };

  const activeFilterCount =
    (q ? 1 : 0) +
    selectedIngredients.length +
    (timeValue ? 1 : 0) +
    (kcalValue ? 1 : 0) +
    (cuisineValue ? 1 : 0);

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = activeFilterCount > 0;

  const cuisineOptions = facets?.cuisines ?? [];
  const cuisineIsKnown = cuisineOptions.some((facet) => facet.name === cuisineValue);
  const filteredIngredients = popularIngredients.filter((item) =>
    item.name.toLocaleLowerCase("es").includes(ingredientFilter.trim().toLocaleLowerCase("es")),
  );

  const resultTitle = q
    ? `Resultados para «${q}»`
    : selectedIngredients.length
      ? "Con lo que tienes en casa"
      : "Todas las recetas";

  return (
    <div className="page-container home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="eyebrow">
            <Sparkles size={15} />
            Recetario compartido
          </span>
          <h1>
            ¿Qué cocinamos <em>hoy</em>?
          </h1>
          <p className="hero-subtitle">
            Encuentra una receta por lo que te apetece, por lo que tienes en la nevera o
            deja que el azar decida. Todo el equipo comparte el mismo recetario.
          </p>

          <form className="hero-search" onSubmit={handleSearchSubmit} role="search">
            <Search size={21} className="hero-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Busca «thai con zanahoria», «sopa», «curry»…"
              aria-label="Buscar recetas por contenido"
            />
            {searchInput && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchInput("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={17} />
              </button>
            )}
            <button type="submit" className="btn btn-primary hero-search-button">
              Buscar
            </button>
          </form>

          <div className="hero-cta-row">
            <Link to="/aleatoria" className="btn btn-secondary">
              <Dices size={18} />
              Sorpréndeme
            </Link>
            {isEditor && (
              <Link to="/recetas/nueva" className="btn btn-ghost">
                <Plus size={18} />
                Añadir una receta
              </Link>
            )}
          </div>

          {stats && (
            <p className="hero-stats">
              <strong>{stats.published}</strong>{" "}
              {pluralize(stats.published, "receta publicada", "recetas publicadas")} ·{" "}
              <strong>{stats.ingredients}</strong> ingredientes
              {isEditor && stats.drafts > 0 && (
                <>
                  {" "}
                  · <Link to="/pendientes">{stats.drafts} {pluralize(stats.drafts, "pendiente", "pendientes")}</Link>
                </>
              )}
            </p>
          )}
        </div>

        <div className="hero-art" aria-hidden="true">
          <span className="hero-orbit orbit-one" />
          <span className="hero-orbit orbit-two" />
          <div className="hero-plate">
            <span className="hero-plate-emoji">🍲</span>
            <span className="hero-plate-leaf">🌿</span>
          </div>
          <span className="hero-chip hero-chip-a">🥕 con zanahoria</span>
          <span className="hero-chip hero-chip-b">⏱ 20 min</span>
          <span className="hero-chip hero-chip-c">🌶️ estilo thai</span>
          <span className="hero-spark hero-spark-a">✦</span>
          <span className="hero-spark hero-spark-b">✦</span>
        </div>
      </section>

      {isEditor && stats && stats.drafts > 0 && (
        <Link to="/pendientes" className="pending-strip">
          <span className="pending-strip-icon">
            <FileText size={20} />
          </span>
          <span>
            <strong>
              {stats.drafts} {pluralize(stats.drafts, "borrador espera", "borradores esperan")}{" "}
              revisión
            </strong>
            <small>Estructura el texto original sin inventar ingredientes ni pasos.</small>
          </span>
          <ArrowRight size={19} className="pending-strip-arrow" />
        </Link>
      )}

      <section className="discovery-panel" aria-label="Filtros de recetas">
        <div className="filter-row">
          <button
            type="button"
            className={showIngredients ? "filter-chip is-active" : "filter-chip"}
            onClick={() => setShowIngredients((open) => !open)}
            aria-expanded={showIngredients}
          >
            <Leaf size={16} />
            Ingredientes
            {selectedIngredients.length > 0 && (
              <span className="filter-count">{selectedIngredients.length}</span>
            )}
          </button>

          <label className="inline-select">
            <Clock size={15} />
            <select
              value={timeValue}
              onChange={(event) => updateParam("tiempo", event.target.value || null)}
              aria-label="Tiempo máximo"
            >
              <option value="">Cualquier tiempo</option>
              {timeOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-select">
            <Flame size={15} />
            <select
              value={kcalValue}
              onChange={(event) => updateParam("kcal", event.target.value || null)}
              aria-label="Calorías máximas por ración"
            >
              <option value="">Cualquier caloría</option>
              {calorieOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-select">
            <ChefHat size={15} />
            <select
              value={cuisineValue}
              onChange={(event) => updateParam("cocina", event.target.value || null)}
              aria-label="Cocina"
            >
              <option value="">Todas las cocinas</option>
              {cuisineValue && !cuisineIsKnown && (
                <option value={cuisineValue}>{cuisineValue}</option>
              )}
              {cuisineOptions.map((facet) => (
                <option key={facet.name} value={facet.name}>
                  {facet.name} ({facet.count})
                </option>
              ))}
            </select>
          </label>

          <label className="inline-select sort-select">
            <SlidersHorizontal size={15} />
            <select
              value={sortValue}
              onChange={(event) => updateParam("orden", event.target.value)}
              aria-label="Ordenar recetas"
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {sortLabels[sort]}
                </option>
              ))}
            </select>
          </label>

          {hasFilters && (
            <button type="button" className="text-button clear-filters" onClick={clearFilters}>
              Limpiar filtros
            </button>
          )}
        </div>

        {selectedIngredients.length > 0 && (
          <div className="selected-ingredients">
            <span className="selected-label">Buscando con:</span>
            {selectedIngredients.map((ingredient) => (
              <button
                key={ingredient}
                type="button"
                className="chip chip-selected"
                onClick={() => toggleIngredient(ingredient)}
              >
                {ingredient}
                <X size={13} />
              </button>
            ))}
            <button type="button" className="text-button" onClick={clearIngredients}>
              Quitar todos
            </button>
          </div>
        )}

        {showIngredients && (
          <div className="ingredient-picker">
            <div className="ingredient-picker-head">
              <div>
                <h2>¿Qué tienes en la nevera?</h2>
                <p>
                  Elige ingredientes y verás recetas que los usan todos. Cuantos más
                  añadas, más afinada será la búsqueda.
                </p>
              </div>
              <div className="ingredient-search">
                <Search size={16} />
                <input
                  type="search"
                  value={ingredientFilter}
                  onChange={(event) => setIngredientFilter(event.target.value)}
                  placeholder="Filtrar ingredientes…"
                  aria-label="Filtrar lista de ingredientes"
                />
              </div>
            </div>

            <div className="chip-cloud">
              {filteredIngredients.slice(0, 60).map((ingredient) => {
                const selected = selectedIngredients.includes(ingredient.name);
                return (
                  <button
                    key={ingredient.name}
                    type="button"
                    className={selected ? "chip chip-selected" : "chip"}
                    onClick={() => toggleIngredient(ingredient.name)}
                    aria-pressed={selected}
                  >
                    {ingredient.name}
                    <span className="chip-count">{ingredient.count}</span>
                  </button>
                );
              })}
              {filteredIngredients.length === 0 && (
                <p className="muted-small">
                  No hay ingredientes que coincidan. Prueba con otra palabra.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="results-heading" ref={resultsRef}>
        <div>
          <span className="eyebrow">Para cocinar</span>
          <h2>{resultTitle}</h2>
          <p>
            {loading
              ? "Buscando recetas…"
              : `${total} ${pluralize(total, "receta encontrada", "recetas encontradas")}`}
            {hasFilters && !loading ? " con los filtros actuales" : ""}.
          </p>
        </div>
      </div>

      {error ? (
        <div className="error-panel">
          <h3>No hemos podido cargar las recetas</h3>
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
        <CardGridSkeleton count={6} />
      ) : data && data.items.length > 0 ? (
        <>
          <div className="recipe-grid">
            {data.items.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav className="pagination" aria-label="Paginación de recetas">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => goToPage(page - 1)}
                disabled={page === 0}
              >
                <ChevronLeft size={17} />
                Anterior
              </button>
              <span>
                Página {page + 1} de {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => goToPage(page + 1)}
                disabled={page + 1 >= totalPages}
              >
                Siguiente
                <ChevronRight size={17} />
              </button>
            </nav>
          )}
        </>
      ) : (
        <EmptyState
          icon={<Search size={30} />}
          title={hasFilters ? "No hay recetas con esos filtros" : "El recetario está esperando su primera receta"}
          message={
            hasFilters
              ? "Prueba a quitar algún ingrediente o ampliar el tiempo o las calorías."
              : isEditor
                ? "Crea un borrador con el texto de una receta o añade una receta completa."
                : "Todavía no se ha publicado ninguna receta. Vuelve un poco más tarde."
          }
          action={
            hasFilters ? (
              <button type="button" className="btn btn-primary" onClick={clearFilters}>
                Limpiar filtros
              </button>
            ) : isEditor ? (
              <Link to="/recetas/nueva" className="btn btn-primary">
                <Plus size={18} />
                Crear la primera receta
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
