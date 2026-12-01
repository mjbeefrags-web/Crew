/**
 * typescript-eslint (8.x) supports the TypeScript *JavaScript* API up to 6.x.
 * This app typechecks with TypeScript 7 (the native port), which ships no JS
 * API, so `eslint` would exit immediately with "does not support TS 7.0".
 *
 * The TypeScript 7 release notes recommend running the two side by side: keep
 * `typescript` 7 for `tsc` and load a TypeScript 6 copy for tooling that needs
 * the JS API. That copy is installed as the `typescript6` npm alias; this
 * preload (`node --require`) maps `require('typescript')` to it for ESLint
 * only. The typecheck script is untouched.
 */
const Module = require("module");
const path = require("path");

const resolve = Module._resolveFilename;

let ts6Root = null;
try {
  const packagePath = require.resolve("typescript6/package.json");
  const manifest = require(packagePath);
  ts6Root = path.dirname(packagePath);
  ts6 = path.join(ts6Root, manifest.main || "lib/typescript.js");
} catch {
  ts6 = null;
  ts6Root = null;
}

if (ts6 && ts6Root) {
  Module._resolveFilename = function (request, ...rest) {
    if (request === "typescript") return ts6;
    // typescript-eslint also loads subpaths such as
    // `typescript/lib/tsserverlibrary`; the TypeScript 7 package blocks them.
    if (request.startsWith("typescript/")) {
      // Resolve with the original resolver so extension resolution still works
      // (`typescript/lib/tsserverlibrary` -> `.../tsserverlibrary.js`).
      return resolve.call(
        this,
        path.join(ts6Root, request.slice("typescript/".length)),
        ...rest,
      );
    }
    return resolve.call(this, request, ...rest);
  };
}
