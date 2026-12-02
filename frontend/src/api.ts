import type {
  ApiKey,
  ApiKeyCreated,
  Difficulty,
  Facets,
  IngredientCount,
  LoginResponse,
  Recipe,
  RecipeInput,
  RecipeList,
  RecipeQuery,
  Role,
  Stats,
  User,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") || "/api";
const TOKEN_KEY = "recetaria.token";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // El navegador puede bloquear localStorage; la sesión vivirá solo en memoria.
  }
}

interface RequestOptions {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: HeadersInit;
}

function errorMessage(payload: unknown, status: number): string {
  if (typeof payload === "string" && payload.trim()) return payload;
  if (payload && typeof payload === "object") {
    const detail = (payload as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === "object" && "msg" in item) {
            return String((item as { msg: unknown }).msg);
          }
          return "";
        })
        .filter(Boolean);
      if (messages.length) return messages.join(". ");
    }
  }
  if (status === 401) return "Tu sesión ha caducado. Vuelve a iniciar sesión.";
  if (status === 403) return "No tienes permisos para hacer esta acción.";
  if (status === 404) return "No hemos encontrado lo que buscas.";
  return `Algo ha ido mal (error ${status}). Inténtalo de nuevo.`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.json !== undefined) headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    });
  } catch {
    throw new ApiError(
      "No se pudo conectar con el servidor. Comprueba que el servicio esté en marcha.",
      0,
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && path !== "/auth/login") {
      window.dispatchEvent(new Event("recetaria:unauthorized"));
    }
    throw new ApiError(errorMessage(payload, response.status), response.status, payload);
  }

  if (response.status === 204 || !text) return undefined as T;
  return payload as T;
}

export function buildRecipeQuery(params: RecipeQuery): string {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.status) search.set("status", params.status);
  for (const ingredient of params.ingredients ?? []) {
    if (ingredient.trim()) search.append("ingredients", ingredient.trim());
  }
  for (const tag of params.tags ?? []) {
    if (tag.trim()) search.append("tags", tag.trim());
  }
  if (params.cuisine) search.set("cuisine", params.cuisine);
  if (params.max_minutes != null) search.set("max_minutes", String(params.max_minutes));
  if (params.max_calories != null) search.set("max_calories", String(params.max_calories));
  if (params.favorites) search.set("favorites", "true");
  if (params.sort) search.set("sort", params.sort);
  if (params.limit != null) search.set("limit", String(params.limit));
  if (params.offset != null) search.set("offset", String(params.offset));
  const query = search.toString();
  return query ? `?${query}` : "";
}

export const api = {
  login(username: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>("/auth/login", {
      method: "POST",
      json: { username, password },
    });
  },

  me(): Promise<User> {
    return request<User>("/auth/me");
  },

  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>("/auth/logout", { method: "POST" });
  },

  listRecipes(params: RecipeQuery = {}): Promise<RecipeList> {
    return request<RecipeList>(`/recipes${buildRecipeQuery(params)}`);
  },

  getRecipe(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}`);
  },

  randomRecipe(params: RecipeQuery = {}): Promise<Recipe> {
    return request<Recipe>(`/recipes/random${buildRecipeQuery(params)}`);
  },

  createRecipe(payload: RecipeInput): Promise<Recipe> {
    return request<Recipe>("/recipes", { method: "POST", json: payload });
  },

  updateRecipe(id: number | string, payload: RecipeInput): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}`, { method: "PUT", json: payload });
  },

  publishRecipe(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}/publish`, { method: "POST" });
  },

  unpublishRecipe(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}/unpublish`, { method: "POST" });
  },

  deleteRecipe(id: number | string): Promise<void> {
    return request<void>(`/recipes/${id}`, { method: "DELETE" });
  },

  uploadRecipePhoto(id: number | string, file: File): Promise<Recipe> {
    const form = new FormData();
    form.append("file", file);
    return request<Recipe>(`/recipes/${id}/photo`, { method: "POST", body: form });
  },

  deleteRecipePhoto(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}/photo`, { method: "DELETE" });
  },

  addFavorite(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}/favorite`, { method: "POST" });
  },

  removeFavorite(id: number | string): Promise<Recipe> {
    return request<Recipe>(`/recipes/${id}/favorite`, { method: "DELETE" });
  },

  listIngredients(q = ""): Promise<IngredientCount[]> {
    const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}&limit=120` : "?limit=120";
    return request<IngredientCount[]>(`/ingredients${query}`);
  },

  getFacets(): Promise<Facets> {
    return request<Facets>("/facets");
  },

  getStats(): Promise<Stats> {
    return request<Stats>("/stats");
  },

  listUsers(): Promise<User[]> {
    return request<User[]>("/users");
  },

  createUser(payload: { username: string; password: string; role: Role }): Promise<User> {
    return request<User>("/users", { method: "POST", json: payload });
  },

  updateUser(
    id: number,
    payload: { username?: string; password?: string; role?: Role },
  ): Promise<User> {
    return request<User>(`/users/${id}`, { method: "PATCH", json: payload });
  },

  deleteUser(id: number): Promise<void> {
    return request<void>(`/users/${id}`, { method: "DELETE" });
  },

  listApiKeys(): Promise<ApiKey[]> {
    return request<ApiKey[]>("/auth/keys");
  },

  createApiKey(label: string): Promise<ApiKeyCreated> {
    return request<ApiKeyCreated>("/auth/keys", { method: "POST", json: { label } });
  },

  deleteApiKey(id: number): Promise<void> {
    return request<void>(`/auth/keys/${id}`, { method: "DELETE" });
  },
};

export const difficultyOptions: Difficulty[] = ["fácil", "media", "difícil"];
