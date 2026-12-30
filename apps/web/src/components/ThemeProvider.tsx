import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark" | "system";
type ThemeState = {
  theme: string | undefined;
  resolvedTheme: string | undefined;
  setTheme: (theme: string) => void;
  themes: string[];
};
const Context = createContext<ThemeState>({
  theme: undefined,
  resolvedTheme: undefined,
  setTheme: () => {},
  themes: ["light", "dark", "system"],
});
export const THEME_BOOTSTRAP = `(function(){var t;try{t=localStorage.getItem('theme')}catch{}document.documentElement.classList.toggle('dark',t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches))})();`;
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<Theme>("system");
  const [system, updateSystem] = useState("light");
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => updateSystem(query.matches ? "dark" : "light");
    const sync = (event?: StorageEvent) => {
      if (event?.key && event.key !== "theme") return;
      try {
        const stored = localStorage.getItem("theme");
        updateTheme(stored === "light" || stored === "dark" ? stored : "system");
      } catch {
        // Keep the current tab's selection when site storage is unavailable.
      }
    };
    followSystem();
    sync();
    query.addEventListener("change", followSystem);
    window.addEventListener("storage", sync);
    return () => {
      query.removeEventListener("change", followSystem);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const resolvedTheme = theme === "system" ? system : theme;
  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);
  const setTheme = (value: string) => {
    const selected = value === "light" || value === "dark" ? value : "system";
    updateTheme(selected);
    try {
      localStorage.setItem("theme", selected);
    } catch {
      // A theme can apply to this tab even if it cannot be remembered.
    }
  };
  return (
    <Context.Provider
      value={{ theme, resolvedTheme, setTheme, themes: ["light", "dark", "system"] }}
    >
      {children}
    </Context.Provider>
  );
}
export function useTheme() {
  return useContext(Context);
}
