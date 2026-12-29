"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { AppFailed } from "@/components/page-failed";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Custom fallback component */
  fallback?: React.ComponentType<{ error: Error; resetError: () => void }>;
  /** Callback when error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  /** Keys that trigger reset when changed */
  resetKeys?: unknown[];
  /** Variant for different contexts */
  variant?: "full" | "inline" | "minimal";
}

/**
 * Error Boundary Component
 *
 * Catches JavaScript errors in child component tree and displays
 * a fallback UI instead of crashing the entire app.
 *
 * @example
 * ```tsx
 * // Full page error boundary
 * <ErrorBoundary>
 *   <App />
 * </ErrorBoundary>
 *
 * // Inline error boundary for a section
 * <ErrorBoundary variant="inline">
 *   <WidgetThatMightFail />
 * </ErrorBoundary>
 *
 * // With custom fallback
 * <ErrorBoundary fallback={CustomErrorComponent}>
 *   <MyComponent />
 * </ErrorBoundary>
 * ```
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ errorInfo });

    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo);

    // Log error for debugging
    console.error("[ErrorBoundary] Caught error:", error);
    if (process.env.NODE_ENV === "development") {
      console.error("[ErrorBoundary] Component stack:", errorInfo.componentStack);
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps, prevState: ErrorBoundaryState): void {
    // Reset when resetKeys change, unless the error arrived in that same update.
    if (
      this.state.hasError &&
      prevState.hasError &&
      this.props.resetKeys &&
      prevProps.resetKeys &&
      !areArraysEqual(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.resetError();
    }
  }

  resetError = (): void => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      // Custom fallback component
      if (this.props.fallback) {
        const FallbackComponent = this.props.fallback;
        return <FallbackComponent error={this.state.error} resetError={this.resetError} />;
      }

      // Use variant-specific fallback
      const variant = this.props.variant || "full";

      if (variant === "minimal") {
        return <MinimalErrorFallback error={this.state.error} resetError={this.resetError} />;
      }

      if (variant === "inline") {
        return <InlineErrorFallback error={this.state.error} resetError={this.resetError} />;
      }

      return <AppFailed error={this.state.error} reset={this.resetError} />;
    }

    return this.props.children;
  }
}

/** Props for error fallback components */
interface ErrorFallbackProps {
  error: Error;
  resetError: () => void;
}

/**
 * Inline error fallback for smaller sections
 */
function InlineErrorFallback({ error, resetError }: ErrorFallbackProps) {
  const isDev = process.env.NODE_ENV === "development";

  return (
    <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4" role="alert">
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-destructive/10"
        >
          <AlertTriangle className="h-4 w-4 text-destructive" />
        </div>
        <div className="flex-1 space-y-2">
          <p className="font-medium text-sm text-foreground">Failed to load this section</p>
          <p className="text-muted-foreground text-xs">
            {isDev ? error.message : "An unexpected error occurred."}
          </p>
          <Button onClick={resetError} size="sm" variant="outline">
            <RefreshCw data-icon="inline-start" className="mr-1 h-3 w-3" />
            Retry
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Minimal error fallback for tight spaces
 */
function MinimalErrorFallback({ resetError }: ErrorFallbackProps) {
  return (
    <div className="flex items-center gap-2 text-destructive text-sm">
      <AlertTriangle className="h-4 w-4" />
      <span>Error loading content</span>
      <button className="underline hover:no-underline" onClick={resetError} type="button">
        Retry
      </button>
    </div>
  );
}

/**
 * Helper to compare arrays for resetKeys
 */
function areArraysEqual(a: unknown[], b: unknown[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, index) => Object.is(item, b[index]));
}
