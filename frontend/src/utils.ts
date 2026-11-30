export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function formatMinutes(value: number | null | undefined): string {
  if (value == null) return "—";
  if (value < 60) return `${value} min`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = date.getTime() - Date.now();
  const diffMinutes = Math.round(diffMs / 60_000);
  const formatter = new Intl.RelativeTimeFormat("es-ES", { numeric: "auto" });
  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, "minute");
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return formatter.format(diffHours, "hour");
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) return formatter.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return formatter.format(diffMonths, "month");
  return formatter.format(Math.round(diffMonths / 12), "year");
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

export function displayTitle(
  title: string | null | undefined,
  status: "borrador" | "publicada" = "publicada",
): string {
  if (title?.trim()) return title;
  return status === "borrador" ? "Borrador sin título" : "Receta sin título";
}

export function splitCommaList(value: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(",")) {
    const item = part.trim();
    if (!item) continue;
    const key = item.toLocaleLowerCase("es");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function initials(name: string): string {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function recipeEmoji(title: string, cuisine?: string | null): string {
  const haystack = `${title} ${cuisine ?? ""}`.toLocaleLowerCase("es");
  const matches: Array<[string[], string]> = [
    [["gazpacho", "sandía", "sandia"], "🍉"],
    [["sopa", "miso", "caldo"], "🍜"],
    [["crema", "calabaza", "puré", "pure"], "🎃"],
    [["ensalada", "lenteja", "aguacate"], "🥗"],
    [["tortilla", "huevo"], "🍳"],
    [["tostada", "pan", "ricotta"], "🍞"],
    [["curry", "garbanzo"], "🍛"],
    [["salteado", "brócoli", "brocoli", "ternera", "wok"], "🥦"],
    [["tallarín", "tallarin", "pasta", "fideos"], "🍝"],
    [["arroz", "risotto"], "🍚"],
    [["pollo"], "🍗"],
    [["pescado", "salmón", "salmon", "atún", "atun"], "🐟"],
    [["pizza"], "🍕"],
    [["postre", "tarta", "dulce"], "🍰"],
    [["japonesa", "sushi"], "🍣"],
    [["india"], "🍛"],
    [["italiana"], "🍝"],
    [["tailandesa", "thai", "asiática", "asiatica"], "🥢"],
    [["mediterránea", "mediterranea"], "🫒"],
    [["española", "espanola"], "🥘"],
  ];
  for (const [keywords, emoji] of matches) {
    if (keywords.some((keyword) => haystack.includes(keyword))) return emoji;
  }
  return "🌿";
}

export async function copyText(value: string): Promise<void> {
  await navigator.clipboard.writeText(value);
}
