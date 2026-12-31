"use client";

import { lazy, Suspense } from "react";
import { useToast } from "@/hooks/use-toast";

const ToastStack = lazy(() => import("./toast-stack"));

export function Toaster() {
  const { toasts } = useToast();
  if (!toasts.length) return null;
  return (
    <Suspense
      fallback={
        <div role="status" className="sr-only">
          {toasts[0]?.title}
        </div>
      }
    >
      <ToastStack toasts={toasts} />
    </Suspense>
  );
}
