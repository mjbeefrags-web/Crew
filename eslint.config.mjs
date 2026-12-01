import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  js.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, ecmaFeatures: { jsx: true } },
      globals: globals.browser,
    },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      // TypeScript already resolves globals and types; `no-undef` only produces
      // false positives here (the React namespace, Buffer in SSR).
      "no-undef": "off",
      // The core rule cannot see TypeScript type references; use the TS-aware one.
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { varsIgnorePattern: "^_", argsIgnorePattern: "^_" },
      ],
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    },
  },
];
