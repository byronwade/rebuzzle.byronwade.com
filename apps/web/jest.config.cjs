/** @type {import('jest').Config} */
const config = {
  transform: {
    "^.+\\.[tj]sx?$": ["ts-jest", {tsconfig: {module:"CommonJS",moduleResolution:"Node",verbatimModuleSyntax:false,isolatedModules:true},diagnostics:false}],
    "^.+\\.md$": "<rootDir>/src/test/raw-transformer.cjs",
  },
  transformIgnorePatterns: ["node_modules/(?!(?:\\.pnpm/(?:fast-png|iobuffer|jose)@|(?:fast-png|iobuffer|jose)/))"],
  resolver: "<rootDir>/src/test/resolver.cjs",
  testEnvironment: "node",
  setupFiles: ["<rootDir>/src/test/no-network.cjs"],
  roots: ["<rootDir>/src"],
  testPathIgnorePatterns: ["/node_modules/", "/src/routes/"],
  testMatch: ["**/__tests__/**/*.test.ts", "**/?(*.)+(spec|test).ts"],
  moduleNameMapper: {
    "^cloudflare:workers$": "<rootDir>/src/test/cloudflare-workers-mock.ts",
    "^@/server/images$": "<rootDir>/src/server/images.worker.ts",
    "^@cf-wasm/resvg/workerd$": "@cf-wasm/resvg/node",
    "^@/lib/blog/bundled-posts$": "<rootDir>/src/test/bundled-posts.cjs",
    "\\.ttf\\?inline$": "<rootDir>/src/test/font.cjs",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^server-only$": "<rootDir>/src/test/server-only.ts",
  },
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/__tests__/**",
    "!src/**/*.test.{ts,tsx}",
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50,
    },
  },
};

module.exports = config;
