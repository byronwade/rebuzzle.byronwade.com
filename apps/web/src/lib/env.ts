/**
 * Environment Variable Validation
 *
 * Type-safe environment variable access with validation
 */

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

interface EnvConfig {
  // Application
  NEXT_PUBLIC_APP_URL: string;
  NODE_ENV: "development" | "production" | "test";

  // Database (Vercel MongoDB marketplace sets REBUZZLE_MONGODB_URI)
  REBUZZLE_MONGODB_URI?: string;
  MONGODB_URI?: string;
  DATABASE_URL?: string;
  MONGODB_DB?: string;

  // AI — Cloudflare Workers AI is the default. Leftover Vercel/provider keys
  // are ignored; the `AI` binding is checked at runtime, not via process.env.
  AI_PROVIDER: "workers-ai" | "cloudflare" | "google" | "groq" | "xai" | "openai" | "gateway";
  AI_GATEWAY_API_KEY?: string;
  GOOGLE_AI_API_KEY?: string;
  GROQ_API_KEY?: string;
  XAI_API_KEY?: string;
  OPENAI_API_KEY?: string;

  // Email
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  FROM_EMAIL?: string;

  // Security
  AUTH_SECRET?: string;
  CRON_SECRET?: string;
  VERCEL_CRON_SECRET?: string;
  VERCEL_OIDC_TOKEN?: string;

  // GitHub blog pull requests
  GITHUB_BLOG_TOKEN?: string;
  GITHUB_BLOG_APP_ID?: string;
  GITHUB_BLOG_APP_INSTALLATION_ID?: string;
  GITHUB_BLOG_APP_PRIVATE_KEY?: string;
  GITHUB_BLOG_REPOSITORY?: string;
  GITHUB_BLOG_BASE_BRANCH?: string;
  GITHUB_BLOG_PR_DRAFT?: string;
}

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Get database URL.
 * Prefers Vercel marketplace `REBUZZLE_MONGODB_URI`, then `MONGODB_URI`, then `DATABASE_URL`.
 */
export function getDatabaseUrl(): string {
  const configured = [
    process.env.REBUZZLE_MONGODB_URI,
    process.env.MONGODB_URI,
    process.env.DATABASE_URL,
  ].filter((value): value is string => Boolean(value?.trim()));
  if (!configured.length) {
    throw new Error(
      "Database URL not found. Please set REBUZZLE_MONGODB_URI, MONGODB_URI, or DATABASE_URL."
    );
  }
  const mongoUrl = configured.find((value) => /^mongodb(?:\+srv)?:\/\//i.test(value.trim()));
  if (!mongoUrl) {
    throw new Error(
      "Database URL is configured but invalid. Expected a mongodb:// or mongodb+srv:// URI."
    );
  }
  return mongoUrl.trim();
}

/**
 * Select the MongoDB database. An explicit MONGODB_DB takes precedence so a
 * preview deployment can safely use a separate database with the same URI.
 */
export function getMongoDatabaseName(connectionString?: string): string {
  const configuredName = process.env.MONGODB_DB?.trim();
  if (configuredName) return configuredName;

  const databaseFromUri = connectionString?.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)/i)?.[1];
  if (databaseFromUri) return decodeURIComponent(databaseFromUri);

  return "rebuzzle";
}

/**
 * Get application URL (required in production)
 */
export function getAppUrl(): string {
  const environment = typeof process === "undefined" ? {} : process.env;
  const url =
    environment.NEXT_PUBLIC_APP_URL ||
    environment.VITE_APP_URL ||
    (typeof __REBUZZLE_PUBLIC_APP_URL__ === "undefined" ? undefined : __REBUZZLE_PUBLIC_APP_URL__);
  if (!url) {
    if (isProduction()) {
      throw new Error(
        "NEXT_PUBLIC_APP_URL is required in production. Please set it in your environment variables."
      );
    }
    return "http://localhost:3000";
  }

  // Ensure URL has a protocol (default to https in production)
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    // In production, default to https; in development, default to http
    return isProduction() ? `https://${url}` : `http://${url}`;
  }

  return url;
}

/**
 * Validate all environment variables
 */
export function validateEnv(): ValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  // Required in all environments
  try {
    getDatabaseUrl();
  } catch (_error) {
    issues.push("Database URL (REBUZZLE_MONGODB_URI, MONGODB_URI, or DATABASE_URL) is required");
  }

  // Required in production
  if (isProduction()) {
    if (!(process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL)) {
      issues.push("NEXT_PUBLIC_APP_URL is required in production");
    }

    // Validate URL format
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL;
    if (appUrl && !appUrl.startsWith("https://")) {
      warnings.push("NEXT_PUBLIC_APP_URL should use HTTPS in production");
    }
  }

  // AI Configuration: Workers AI uses the `AI` binding, not API keys.
  // Leftover AI_PROVIDER=gateway (or google/groq/xai/openai) must not fail boot.
  const aiProvider = (process.env.AI_PROVIDER || "workers-ai").trim().toLowerCase();
  if (aiProvider === "gateway") {
    warnings.push(
      "AI_PROVIDER=gateway is ignored; Rebuzzle uses Cloudflare Workers AI via the AI binding"
    );
  } else if (aiProvider !== "workers-ai" && aiProvider !== "cloudflare" && aiProvider !== "") {
    warnings.push(
      `AI_PROVIDER=${aiProvider} is unused; Rebuzzle uses Cloudflare Workers AI via the AI binding`
    );
  }

  // Email configuration (optional but recommended)
  if (!process.env.RESEND_API_KEY) {
    warnings.push("RESEND_API_KEY not set - email notifications will not work");
  } else if (!(process.env.RESEND_FROM_EMAIL || process.env.FROM_EMAIL)) {
    warnings.push("RESEND_FROM_EMAIL or FROM_EMAIL not set - email sending may fail");
  }

  // Auth security (required in all environments)
  if (!process.env.AUTH_SECRET) {
    issues.push(
      "AUTH_SECRET is required for JWT token signing. " +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
  }

  // Cron security (required in production)
  if (isProduction() && !(process.env.CRON_SECRET || process.env.VERCEL_CRON_SECRET)) {
    issues.push("CRON_SECRET or VERCEL_CRON_SECRET is required in production");
  }

  const hasGitHubToken = Boolean(process.env.GITHUB_BLOG_TOKEN?.trim());
  const hasGitHubApp = Boolean(
    process.env.GITHUB_BLOG_APP_ID?.trim() &&
      process.env.GITHUB_BLOG_APP_INSTALLATION_ID?.trim() &&
      process.env.GITHUB_BLOG_APP_PRIVATE_KEY?.trim()
  );
  if (!(hasGitHubToken || hasGitHubApp)) {
    warnings.push(
      "GitHub blog PR authentication is not configured - Eve cannot open blog pull requests"
    );
  }

  return {
    valid: issues.length === 0,
    errors: issues,
    warnings,
  };
}

/**
 * Validate and throw if invalid (use at startup)
 */
export function validateEnvOrThrow(): void {
  const result = validateEnv();

  if (result.warnings.length > 0) {
    // Single line keeps Worker log noise down (cold starts re-run this often).
    console.warn(
      `[Env Validation] Warnings (${result.warnings.length}): ${result.warnings.join("; ")}`
    );
  }

  if (!result.valid) {
    console.error("[Env Validation] Errors:");
    const envIssues = result.errors;
    for (const issue of envIssues) {
      console.error(`  - ${issue}`);
    }
    throw new Error("Environment validation failed. Please check your environment variables.");
  }
}
