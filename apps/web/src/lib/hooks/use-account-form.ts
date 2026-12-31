"use client";

import { useCallback, useState } from "react";
import { useIsClient } from "@/lib/hooks/use-is-client";

/** Keep inputs editable while scripts load. Only enable submit once React handles it. */
export function useAccountForm<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial);
  const ready = useIsClient();
  const formRef = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    // Adopt typing and autofill that happened before any onChange handlers existed.
    // Don't write back to the DOM here, which can move the cursor or selection.
    const fields = new FormData(form);
    setValues((current) => {
      let next = current;
      for (const name of Object.keys(current)) {
        const value = fields.get(name);
        if (typeof value === "string" && value !== current[name]) {
          next = { ...next, [name]: value };
        }
      }
      return next;
    });
  }, []);
  return { values, setValues, formRef, ready };
}
