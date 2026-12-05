import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated code
    "src/generated/**",
    "src/connectors/holidaytaxis/schema.d.ts",
  ]),
  // Code outside src/app/ must not import from src/app/ (CLAUDE.md, docs/03-architecture.md).
  {
    files: ["src/modules/**", "src/connectors/**", "src/lib/**", "src/components/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/app", "@/app/*", "**/app/*"], message: "Do not import from src/app/." }] },
      ],
    },
  },
]);

export default eslintConfig;
