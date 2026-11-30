export type Role = "editor" | "viewer";
export type RecipeStatus = "borrador" | "publicada";
export type Difficulty = "fácil" | "media" | "difícil";
export type RecipeSort = "recientes" | "rapidas" | "ligeras" | "titulo" | "aleatoria";

export interface User {
  id: number;
  username: string;
  role: Role;
  created_at: string;
}

export interface Ingredient {
  name: string;
  quantity?: string | null;
  unit?: string | null;
  note?: string | null;
}

export interface Step {
  text: string;
  duration_minutes?: number | null;
  important?: boolean;
}

export interface Nutrition {
  calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  fiber_g?: number | null;
}

export interface RecipeSummary {
  id: number;
  title: string;
  status: RecipeStatus;
  description: string | null;
  cuisine: string | null;
  photo_url: string | null;
  total_minutes: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  servings: number | null;
  difficulty: Difficulty | null;
  tags: string[];
  calories: number | null;
  ingredient_names: string[];
  ingredients_count: number;
  steps_count: number;
  is_favorite: boolean;
  creator: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface Recipe extends RecipeSummary {
  raw_text: string | null;
  tools: string[];
  ingredients: Ingredient[];
  steps: Step[];
  important_notes: string[];
  nutrition: Nutrition | null;
  source: string | null;
}

export interface RecipeList {
  items: RecipeSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface RecipeInput {
  title?: string | null;
  status?: RecipeStatus;
  raw_text?: string | null;
  description?: string | null;
  cuisine?: string | null;
  servings?: number | null;
  prep_minutes?: number | null;
  cook_minutes?: number | null;
  total_minutes?: number | null;
  difficulty?: Difficulty | null;
  photo_url?: string | null;
  source?: string | null;
  tools?: string[];
  tags?: string[];
  ingredients?: Ingredient[];
  steps?: Step[];
  important_notes?: string[];
  nutrition?: Nutrition | null;
}

export interface RecipeQuery {
  q?: string;
  status?: RecipeStatus | "all";
  ingredients?: string[];
  tags?: string[];
  cuisine?: string;
  max_minutes?: number;
  max_calories?: number;
  favorites?: boolean;
  sort?: RecipeSort;
  limit?: number;
  offset?: number;
}

export interface IngredientCount {
  name: string;
  count: number;
}

export interface Facet {
  name: string;
  count: number;
}

export interface Facets {
  cuisines: Facet[];
  tags: Facet[];
}

export interface Stats {
  published: number;
  drafts: number;
  favorites: number;
  ingredients: number;
}

export interface ApiKey {
  id: number;
  label: string;
  kind: string;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
}

export interface ApiKeyCreated extends ApiKey {
  token: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}
