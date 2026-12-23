import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The page is served from :3000 and the API listens on :5000, which the browser would
// treat as two different origins and block. Rather than configure CORS, the dev server
// forwards anything starting with /api to Flask, so the browser only ever sees one
// origin and the session cookie just works.
//
// "backend" is the docker-compose service name. Running the dev server outside Docker?
// Set VITE_API_PROXY_TARGET=http://localhost:5001 in your shell.
const apiTarget = process.env.VITE_API_PROXY_TARGET || "http://backend:5000";

// The React Compiler keeps each component's memo cache in an array named `$`.
const isCacheSlot = (node) =>
  node.type === "MemberExpression" && node.object.type === "Identifier" && node.object.name === "$";

// A cache check compares slots, like `$[0] !== a`, sometimes several joined with ||.
const isCacheCheck = (node) =>
  node.type === "LogicalExpression"
    ? isCacheCheck(node.left) && isCacheCheck(node.right)
    : node.type === "BinaryExpression" && isCacheSlot(node.left);

// Skips the compiler's cache checks, reads and writes, so coverage counts only the code it caches.
function isCompilerCache(node, type) {
  if (type === "branch") return isCacheCheck(node.type === "IfStatement" ? node.test : node);
  if (type !== "statement" || node.type !== "ExpressionStatement") return false;
  const { expression } = node;
  return expression.type === "AssignmentExpression" && (isCacheSlot(expression.left) || isCacheSlot(expression.right));
}

export default defineConfig({
  // React Compiler memoizes components and hooks at build time
  plugins: [react({ babel: { plugins: ["babel-plugin-react-compiler"] } })],
  server: {
    host: true,
    port: 3000,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true
      },
      // The MCP server's OAuth endpoints and discovery files, which the SDK serves at the root.
      // Vite tests the URL with its query string and each path has to end at "?" or the end.
      "^/((authorize|token|register|revoke)(\\?|$)|\\.well-known/oauth-)": {
        target: apiTarget,
        changeOrigin: true
      }
    },
    watch: {
      // Bind-mounted files on macOS and Windows don't emit change events the way
      // native ones do; without polling, saving a file doesn't reload the page.
      usePolling: true
    }
  },
  test: {
    setupFiles: ["tests/setup.ts"],
    // Read only when coverage is on, which CI turns on with --coverage.enabled; the v8
    // provider is the @vitest/coverage-v8 devDependency. See the "Unit tests with
    // coverage" step in .github/workflows/ci.yml.
    coverage: {
      provider: "v8",
      include: ["src/**"],
      reporter: ["text", "json-summary"],
      ignoreNode: isCompilerCache,
      thresholds: {
        // Same floor as the backend's --cov-fail-under=90.
        lines: 90,
        statements: 90
      }
    }
  }
});
