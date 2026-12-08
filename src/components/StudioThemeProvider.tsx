import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { parseTheme, THEME_KEY, type StudioTheme } from "@/lib/studio-theme";

const ThemeContext = createContext<{ theme: StudioTheme; setTheme: (theme: StudioTheme) => void }>({ theme: "default", setTheme: () => {} });
export function StudioThemeProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<StudioTheme>("default");
  useEffect(() => {
    try { const saved = parseTheme(localStorage.getItem(THEME_KEY)); updateTheme(saved); document.documentElement.dataset["studioTheme"] = saved; } catch { /* default when storage is unavailable */ }
    const sync = (event: StorageEvent) => {
      if (event.key !== THEME_KEY) return;
      const saved = parseTheme(event.newValue);
      updateTheme(saved); document.documentElement.dataset["studioTheme"] = saved;
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const setTheme = (value: StudioTheme) => {
    updateTheme(value);
    document.documentElement.dataset["studioTheme"] = value;
    try { localStorage.setItem(THEME_KEY, value); } catch { /* session fallback */ }
  };
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}
export const useStudioTheme = () => useContext(ThemeContext);