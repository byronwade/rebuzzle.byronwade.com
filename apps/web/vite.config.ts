import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import MagicString from "magic-string";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [
      {
        name: "storekit-request-initialization",
        enforce: "pre",
        transform(code, id) {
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
          return {code:output.toString(),map:output.generateMap({hires:true,source:id,includeContent:true})};
        },
      },
      {
        name: "mongodb-worker-optionals",
        enforce: "pre",
        transform(code, id) {
          if (!/[/\\]mongodb[/\\]lib[/\\]deps\.js$/.test(id)) return;
          // Keep the driver's own missing-dependency handling. These native features
          // are unused by our SCRAM/TLS connection with zlib compression.
          const output = new MagicString(code);
          const expression = /require\(['"](@mongodb-js\/zstd|snappy|kerberos|mongodb-client-encryption)['"]\)/g;
          for (const match of code.matchAll(expression)) {
            output.overwrite(match.index!, match.index! + match[0].length,
              `(() => { throw new Error(${JSON.stringify(`MongoDB optional native feature unavailable in Workers: ${match[1]}`)}); })()`);
          }
          return { code: output.toString(), map: output.generateMap({hires:true,source:id,includeContent:true}) };
        },
      },
      cloudflare({ viteEnvironment: { name: "ssr" } }),
      tailwindcss(),
      tanstackStart(),
      react(),
    ],
    resolve: { alias: { "@/server/images": fileURLToPath(new URL("./src/server/images.worker.ts", import.meta.url)), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    define: { __REBUZZLE_PUBLIC_APP_URL__: JSON.stringify(env.NEXT_PUBLIC_APP_URL || env.VITE_APP_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL || "https://rebuzzle.byronwade.com") },
    build: { target: "es2022", emptyOutDir: true },
  };
});
