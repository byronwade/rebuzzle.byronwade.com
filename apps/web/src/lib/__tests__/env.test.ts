/**
 * Environment Variable Validation Tests
 *
 * Basic tests for environment variable validation
 * Run with: npm test
 */

import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import { getAppUrl, getDatabaseUrl, getMongoDatabaseName, validateEnv } from "../env";

describe("Environment Validation", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("getDatabaseUrl", () => {
    it("should prefer REBUZZLE_MONGODB_URI", () => {
      process.env.REBUZZLE_MONGODB_URI = "mongodb://localhost:27017/rebuzzle";
      process.env.MONGODB_URI = "mongodb://localhost:27017/test";
      expect(getDatabaseUrl()).toBe("mongodb://localhost:27017/rebuzzle");
    });

    it("should return MONGODB_URI if set", () => {
      process.env.REBUZZLE_MONGODB_URI = undefined;
      process.env.MONGODB_URI = "mongodb://localhost:27017/test";
      expect(getDatabaseUrl()).toBe("mongodb://localhost:27017/test");
    });

    it("should skip a non-URI marketplace placeholder when MONGODB_URI is valid", () => {
      process.env.REBUZZLE_MONGODB_URI = "production";
      process.env.MONGODB_URI = "mongodb+srv://example.invalid/rebuzzle";
      expect(getDatabaseUrl()).toBe("mongodb+srv://example.invalid/rebuzzle");
    });

    it("should return DATABASE_URL if MONGODB_URI not set", () => {
      process.env.REBUZZLE_MONGODB_URI = undefined;
      process.env.MONGODB_URI = undefined;
      process.env.DATABASE_URL = "mongodb://localhost:27017/test2";
      expect(getDatabaseUrl()).toBe("mongodb://localhost:27017/test2");
    });

    it("should throw if none are set", () => {
      process.env.REBUZZLE_MONGODB_URI = undefined;
      process.env.MONGODB_URI = undefined;
      process.env.DATABASE_URL = undefined;
      expect(() => getDatabaseUrl()).toThrow();
    });

    it("should reject configured values that are not MongoDB URIs", () => {
      process.env.REBUZZLE_MONGODB_URI = "production";
      process.env.MONGODB_URI = undefined;
      process.env.DATABASE_URL = "postgresql://localhost/rebuzzle";
      expect(() => getDatabaseUrl()).toThrow("configured but invalid");
    });
  });

  describe("getMongoDatabaseName", () => {
    it("should prefer MONGODB_DB over the database path in the URI", () => {
      process.env.MONGODB_DB = "rebuzzle_testflight";

      expect(getMongoDatabaseName("mongodb+srv://example.invalid/rebuzzle?retryWrites=true")).toBe(
        "rebuzzle_testflight"
      );
    });

    it("should preserve the URI database path when MONGODB_DB is unset", () => {
      process.env.MONGODB_DB = undefined;

      expect(getMongoDatabaseName("mongodb://localhost:27017/uri_database?retryWrites=true")).toBe(
        "uri_database"
      );
    });

    it("should use the default name when the URI has no database path", () => {
      process.env.MONGODB_DB = undefined;

      expect(getMongoDatabaseName("mongodb+srv://example.invalid/?retryWrites=true")).toBe(
        "rebuzzle"
      );
    });
  });

  describe("getAppUrl", () => {
    it("should return NEXT_PUBLIC_APP_URL if set", () => {
      process.env.NEXT_PUBLIC_APP_URL = "https://example.com";
      expect(getAppUrl()).toBe("https://example.com");
    });

    it("should return localhost in development if not set", () => {
      process.env.NEXT_PUBLIC_APP_URL = undefined;
      process.env.NODE_ENV = "development";
      expect(getAppUrl()).toBe("http://localhost:3000");
    });

    it("should throw in production if not set", () => {
      process.env.NEXT_PUBLIC_APP_URL = undefined;
      process.env.NODE_ENV = "production";
      expect(() => getAppUrl()).toThrow();
    });
  });

  describe("validateEnv", () => {
    it("should pass with valid configuration", () => {
      process.env.MONGODB_URI = "mongodb://localhost:27017/test";
      process.env.NEXT_PUBLIC_APP_URL = "https://example.com";
      process.env.AUTH_SECRET = "test-auth-secret";
      process.env.NODE_ENV = "production";
      process.env.CRON_SECRET = "test-secret";

      const result = validateEnv();
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("does not require Vercel AI Gateway keys even if AI_PROVIDER leftover is gateway", () => {
      process.env.MONGODB_URI = "mongodb://localhost:27017/test";
      process.env.NEXT_PUBLIC_APP_URL = "https://example.com";
      process.env.AUTH_SECRET = "test-auth-secret";
      process.env.NODE_ENV = "production";
      process.env.CRON_SECRET = "test-secret";
      process.env.AI_PROVIDER = "gateway";
      process.env.AI_GATEWAY_API_KEY = undefined;
      process.env.VERCEL_OIDC_TOKEN = undefined;

      const result = validateEnv();
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings.some((w) => w.includes("AI_PROVIDER=gateway is ignored"))).toBe(true);
    });

    it("should fail without database URL", () => {
      process.env.REBUZZLE_MONGODB_URI = undefined;
      process.env.MONGODB_URI = undefined;
      process.env.DATABASE_URL = undefined;
      process.env.NEXT_PUBLIC_APP_URL = "https://example.com";

      const result = validateEnv();
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("should warn about missing email configuration", () => {
      process.env.MONGODB_URI = "mongodb://localhost:27017/test";
      process.env.NEXT_PUBLIC_APP_URL = "https://example.com";
      process.env.RESEND_API_KEY = undefined;

      const result = validateEnv();
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings.some((w) => w.includes("RESEND"))).toBe(true);
    });
  });
});
