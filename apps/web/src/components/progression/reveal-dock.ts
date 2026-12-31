import { createContext } from "react";

/**
 * The pinned bar under a finished puzzle. Something new to open waits there, in reach on every
 * screen height and never over the answer.
 */
export const RevealDock = createContext<HTMLElement | null>(null);
