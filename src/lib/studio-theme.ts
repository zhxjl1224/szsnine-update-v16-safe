export type StudioTheme = "default" | "dark" | "light";
export const THEME_KEY = "szsnine.studio.theme";
export function parseTheme(value: string | null): StudioTheme {
  return value === "dark" || value === "light" ? value : "default";
}
export function nextTheme(theme: StudioTheme): StudioTheme {
  return theme === "default" ? "dark" : theme === "dark" ? "light" : "default";
}