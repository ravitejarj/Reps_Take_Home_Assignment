export type IconKey = "pill" | "moon" | "server" | "brain" | "atom";

export interface CompanyTheme { short: string; tagline: string; icon: IconKey; products: string[] }

// Per-company identity. Colors live in globals.css (data-company selectors) so one design system serves every company.
export const THEMES: Record<string, CompanyTheme> = {
  "comp-veldra-001":   { short: "Veldra",   tagline: "Antibiotics and muscle relief",  icon: "pill",   products: ["Amproxin", "Zaloric"] },
  "comp-aetheris-002": { short: "Aetheris", tagline: "Sleep science and calm",         icon: "moon",   products: ["Somnirel", "Nuvia"] },
  "comp-kyberon-003":  { short: "Kyberon",  tagline: "Power and traffic for data centers", icon: "server", products: ["GridMaster", "K-Stream"] },
  "comp-sentivue-004": { short: "Sentivue", tagline: "Insight engines for AI",         icon: "brain",  products: ["Lumina", "Sentilink"] },
  "comp-hexaloom-005": { short: "Hexaloom", tagline: "Carbon nanomaterials",           icon: "atom",   products: ["Hexenon-X", "Hexenon-M", "Hexenon-S"] },
};

export const themeOf = (id?: string): CompanyTheme =>
  (id && THEMES[id]) || { short: "Reps", tagline: "", icon: "atom", products: [] };

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

// Stable, colorful avatar per person (hash of the name picks the hue).
export function avatarGradient(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, hsl(${h} 70% 42%), hsl(${(h + 45) % 360} 78% 52%))`;
}
