import { defineConfig } from "oxlint";

export const oxlintBase = defineConfig({
  categories: {
    correctness: "error",
    perf: "error",
    style: "off",
    suspicious: "warn",
    pedantic: "off",
    restriction: "off",
  },
  env: {
    browser: true,
    node: true,
    svelte: true,
    vitest: true,
  },
  ignorePatterns: [
    "**/node_modules",
    "**/.claude",
    ".svelte-kit",
    "build",
    "**/.DS_Store",
    "**/.env",
    "**/.env.*",
    "!**/.env.example",
    "!**/.env.test",
    "**/*.db",
    "src/lib/components/ui/**",
  ],
  options: {
    typeAware: true,
    typeCheck: true,
  },
  plugins: ["eslint", "typescript", "oxc", "vitest", "unicorn"],
  rules: {
    "no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
      },
    ],
    "no-unused-expressions": "error",
    "typescript/no-explicit-any": "error",
    // These only flag deliberate patterns here: sequential awaits, spreads over small lists,
    // includes() on tiny arrays.
    "no-await-in-loop": "off",
    "oxc/no-map-spread": "off",
    "unicorn/prefer-set-has": "off",
    // These only flag deliberate patterns here: sort() on fresh arrays, exhaustive switches, local
    // test helpers, app.d.ts's `export {}`, Drizzle's `{}` generics, and superforms' shadowed
    // `form`.
    "unicorn/no-array-sort": "off",
    "typescript/consistent-return": "off",
    "unicorn/consistent-function-scoping": "off",
    "unicorn/require-module-specifiers": "off",
    "no-underscore-dangle": "off",
    "typescript/no-generated-empty-object-type": "off",
    "typescript/no-unnecessary-type-conversion": "off",
    "no-shadow": ["warn", { allow: ["form"] }],
  },
  overrides: [
    {
      files: ["**/*.test.ts", "**/*.spec.ts", "**/tests/**"],
      rules: {
        "typescript/no-unsafe-type-assertion": "off",
        "unicorn/no-array-fill-with-reference-type": "off",
      },
    },
  ],
});
