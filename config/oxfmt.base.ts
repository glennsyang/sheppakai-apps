import { defineConfig } from "oxfmt";

// Each app spreads this into its own config, so ignore patterns resolve against the app directory.
export const oxfmtBase = defineConfig({
  arrowParens: "always",
  ignorePatterns: [
    ".claude",
    ".fallow",
    ".svelte-kit",
    ".wrangler",
    "build",
    "coverage",
    "data",
    "node_modules",
    "/static",
    "/drizzle",
    "src/lib/components/ui/",
    "/AGENTS.md",
    "*.toml",
  ],
  insertFinalNewline: true,
  printWidth: 100,
  proseWrap: "always",
  semi: true,
  singleQuote: true,
  sortImports: true,
  sortTailwindcss: true,
  svelte: true,
  tabWidth: 2,
  trailingComma: "none",
  useTabs: true,
});
