"use client";

import { type ComponentType, useEffect, useState } from "react";
import { toast } from "@/hooks/use-toast";
import type { CommandPaletteProps } from "./command-palette-client";

/**
 * App-level command palette (Cmd/Ctrl+K). Its code loads the first time it is
 * asked for: most visits are on phones, which have no shortcut to open it.
 */
export function AppCommandMenu() {
  const [open, setOpen] = useState(false);
  const [Palette, setPalette] = useState<ComponentType<CommandPaletteProps> | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setOpen((open) => !open);
      import("./command-palette-client").then(
        (module) => setPalette(() => module.default),
        () => {
          setOpen(false);
          toast({ title: "The command menu didn’t open. Check your connection and try again." });
        }
      );
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return Palette ? <Palette onOpenChange={setOpen} open={open} /> : null;
}
