import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import MagicString from "magic-string";
import { defineConfig, loadEnv } from "vite";

const npmPunycode = createRequire(import.meta.url)
  .resolve("punycode/")
  .replaceAll("\\", "/");

// Apply the same boundaries in dev dependency optimization and production builds.
const workerCompatibilityPlugins = [
  {
    name: "storekit-request-initialization",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!/[/\\]jsrsasign[/\\]lib[/\\]jsrsasign\.js$/.test(id)) return;
      // Apple's verifier imports this CommonJS dependency before it needs it.
      // Keep its code and entropy source intact, but initialize it on first
      // property access inside verification, when Workers permits randomness.
      const output = new MagicString(code);
      output.prepend(`let __rebuzzleJsrsasignValue;
function __rebuzzleLoadJsrsasign() {
  if (__rebuzzleJsrsasignValue) return __rebuzzleJsrsasignValue;
  const innerModule = { exports: {} };
  (function(module, exports) {\n`);
      output.append(`\n}).call(innerModule.exports, innerModule, innerModule.exports);
  return __rebuzzleJsrsasignValue = innerModule.exports;
}
module.exports = new Proxy({}, {
  get(_target, key) {
    if (key === "__esModule") return false;
    return __rebuzzleLoadJsrsasign()[key];
  }
});\n`);
      return {
        code: output.toString(),
        map: output.generateMap({ hires: true, source: id, includeContent: true }),
      };
    },
  },
  {
    name: "mongodb-worker-optionals",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!/[/\\]mongodb[/\\]lib[/\\]/.test(id)) return;
      // Keep the driver's own missing-dependency handling. These native features
      // are unused by our SCRAM/TLS connection with zlib compression.
      const output = new MagicString(code);
      const expression =
        /require\(['"](@mongodb-js\/zstd|snappy|kerberos|mongodb-client-encryption)['"]\)/g;
      for (const match of code.matchAll(expression)) {
        output.overwrite(
          match.index!,
          match.index! + match[0].length,
          `(() => { throw new Error(${JSON.stringify(`MongoDB optional native feature unavailable in Workers: ${match[1]}`)}); })()`
        );
      }
      return {
        code: output.toString(),
        map: output.generateMap({ hires: true, source: id, includeContent: true }),
      };
    },
  },
  {
    name: "mongodb-idna-package",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!/[/\\]tr46[/\\]index\.js$/.test(id)) return;
      // This trailing-slash import names npm punycode, not the deprecated builtin.
      // Resolve it before the dev optimizer excludes Node builtin package names.
      const output = new MagicString(code);
      for (const match of code.matchAll(/require\(['"]punycode\/['"]\)/g)) {
        output.overwrite(
          match.index!,
          match.index! + match[0].length,
          `require(${JSON.stringify(npmPunycode)})`
        );
      }
      return {
        code: output.toString(),
        map: output.generateMap({ hires: true, source: id, includeContent: true }),
      };
    },
  },
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [
      ...workerCompatibilityPlugins,
      cloudflare({
        viteEnvironment: { name: "ssr" },
        // Local Playwright E2E has no CLOUDFLARE_API_TOKEN and mocks API routes.
        // Disable remote proxy sessions (e.g. Workers AI) only in E2E mode.
        ...(process.env.REBUZZLE_E2E === "true" ? { remoteBindings: false } : {}),
      }),
      tailwindcss(),
      tanstackStart(),
      react(),
    ],
    environments: {
      client: {
        optimizeDeps: { rolldownOptions: { plugins: workerCompatibilityPlugins } },
        // Small, stateless icon chunks cost more requests than their contents.
        // Keep every shared component, store and provider a single instance.
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                inlineChunks: {
                  maxSize: 2300,
                  maxDuplicatedSize: 9500,
                  exclude: (id) => !id.replaceAll("\\", "/").includes("/lucide-react/"),
                },
              },
            },
          },
        },
      },
      ssr: { optimizeDeps: { rolldownOptions: { plugins: workerCompatibilityPlugins } } },
    },
    resolve: {
      alias: {
        "@/server/images": fileURLToPath(new URL("./src/server/images.worker.ts", import.meta.url)),
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    define: {
      ...(mode === "production"
        ? {
            "console.log": "(() => {})",
            "console.info": "(() => {})",
            "console.debug": "(() => {})",
          }
        : {}),
      __REBUZZLE_PUBLIC_APP_URL__: JSON.stringify(
        env.NEXT_PUBLIC_APP_URL ||
          env.VITE_APP_URL ||
          process.env.NEXT_PUBLIC_APP_URL ||
          process.env.VITE_APP_URL ||
          "https://rebuzzle.byronwade.com"
      ),
    },
    build: { target: "es2022", emptyOutDir: true },
  };
});
