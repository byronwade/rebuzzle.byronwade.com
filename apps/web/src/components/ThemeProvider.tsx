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
export const THEME_BOOTSTRAP = `try{var t=localStorage.getItem('theme')||'system';document.documentElement.classList.toggle('dark',t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme:dark)').matches))}catch{}`;
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<Theme>("system");
  const [system, updateSystem] = useState("light");
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      updateSystem(query.matches ? "dark" : "light");
      const stored = localStorage.getItem("theme");
      updateTheme(stored === "light" || stored === "dark" ? stored : "system");
    };
    sync();
    query.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      query.removeEventListener("change", sync);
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
    localStorage.setItem("theme", selected);
    updateTheme(selected);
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
