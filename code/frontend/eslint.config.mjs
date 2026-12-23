// ESLint 9 flat config. Named .mjs because package.json has no "type": "module".
//
// TypeScript files get the type-aware rules, which read the types of each file through the
// nearest tsconfig.json, so `npx eslint .` needs `npm ci` first, the same as in CI.

import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import sonarjs from "eslint-plugin-sonarjs";
import testingLibrary from "eslint-plugin-testing-library";
import globals from "globals";
import tseslint from "typescript-eslint";

const TS_FILES = ["**/*.{ts,tsx}"];
const APP_FILES = ["src/**/*.{ts,tsx}", "worker/**/*.ts"];
const TEST_FILES = ["tests/**/*.{ts,tsx}"];

const onlyTs = (configs) => configs.map((config) => ({ ...config, files: TS_FILES }));

export default [
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },

  js.configs.recommended,

  // Rules that read types: promises nobody awaits, `any` leaking through, conditions that are
  // always true, and the consistent forms of common expressions
  ...onlyTs(tseslint.configs.strictTypeChecked),
  ...onlyTs(tseslint.configs.stylisticTypeChecked),

  {
    files: TS_FILES,
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      eqeqeq: ["error", "always", { null: "ignore" }],
      // Crashes on TypeScript 6 syntax trees in typescript-eslint 8.76
      "@typescript-eslint/unified-signatures": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // A switch over a union handles every member, so adding one breaks the lint until each
      // switch decides what to do with it
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      // React calls event handlers without awaiting them, so an async onClick is fine
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      // An empty string falls back on purpose, as with a blank display name
      "@typescript-eslint/prefer-nullish-coalescing": ["error", { ignorePrimitives: { string: true } }],
    },
  },

  {
    files: APP_FILES,
    plugins: { sonarjs },
    rules: {
      "sonarjs/cognitive-complexity": ["error", 15],
      // console.error is how failures are reported, and console.log is debris
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },

  {
    ...jsxA11y.flatConfigs.recommended,
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { ...jsxA11y.flatConfigs.recommended.languageOptions, globals: globals.browser },
    plugins: {
      ...jsxA11y.flatConfigs.recommended.plugins,
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      // Focus moves on purpose to a new form's first field and to the suggested rating
      "jsx-a11y/no-autofocus": "off",
      // The React Compiler's checks, plus the rules of hooks and their dependency lists
      ...reactHooks.configs.recommended.rules,
      "react-hooks/exhaustive-deps": "error",
      // Fast Refresh stops working for a module that exports a component plus something else
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },

  {
    // request<T>() names the JSON it expects back, which the backend's schemas define
    files: ["src/api/**/*.ts"],
    rules: { "@typescript-eslint/no-unnecessary-type-parameters": "off" },
  },

  {
    // The Cloudflare Worker runs with service-worker globals such as fetch and Response
    files: ["worker/**/*.ts"],
    languageOptions: { globals: globals.serviceworker },
  },

  {
    // Vitest runs in Node, with component tests in a simulated browser
    files: TEST_FILES,
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      // vi.fn() mocks are untyped, and a test asserting a value exists may then use it
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      // expect(api.method) passes a mock method without calling it
      "@typescript-eslint/unbound-method": "off",
      // Fakes stand in for async APIs without awaiting, and stubs are empty on purpose
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-empty-function": "off",
      "vitest/expect-expect": ["error", { assertFunctionNames: ["expect", "assert*", "assert.*"] }],
    },
  },

  {
    files: ["tests/**/*.tsx"],
    ...testingLibrary.configs["flat/react"],
    rules: {
      ...testingLibrary.configs["flat/react"].rules,
      // Focus and layout checks read DOM nodes directly
      "testing-library/no-node-access": "off",
    },
  },

  {
    // Config files run in Node
    files: ["*.config.{js,mjs}"],
    languageOptions: { globals: globals.node },
  },
];
