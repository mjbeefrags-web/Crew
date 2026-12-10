#!/usr/bin/env node
/**
 * CREW design-system lint for the storefront stylesheets (no dependencies).
 *
 *   node scripts/check-css.mjs            # every src/crew/**.css except admin
 *   node scripts/check-css.mjs a.css b.css
 *
 * Rules, all from docs/brand-guidelines.md ("Design tokens"):
 *  1. Colour literals (#hex, rgb()/rgba()/hsl() with numbers) only in custom
 *     property definitions, or inside an illustration section:
 *       /* css-lint: illustration *\/ ... /* css-lint: end *\/
 *     Brand colours with alpha use the channel tokens:
 *       rgb(var(--rgb-star) / 0.18)
 *  2. font-size only from the scale: var(--fs-*) or var(--t-*), or relative
 *     (em, %, inherit).
 *  3. z-index only from the scale (var(--z-*)) or local stacking -2..5.
 *  4. Media query widths only at the breakpoints 420, 560, 760, 900, 1024
 *     (written as min-width: N or max-width: N-1).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const BREAKPOINTS = new Set([420, 560, 760, 900, 1024].flatMap((n) => [n, n - 1]));

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "admin" ? [] : walk(full);
    return name.endsWith(".css") ? [full] : [];
  });
}

const files = process.argv.slice(2).length
  ? process.argv.slice(2).map((file) => path.resolve(file))
  : walk(path.join(ROOT, "src", "crew"));

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(\s*[\d.]/i;
const problems = [];

for (const file of files) {
  const css = readFileSync(file, "utf8");
  const lines = css.split("\n");
  let illustration = false;
  let inComment = false;
  lines.forEach((raw, index) => {
    const at = `${path.relative(ROOT, file)}:${index + 1}`;
    if (raw.includes("css-lint: illustration")) illustration = true;
    if (raw.includes("css-lint: end")) illustration = false;
    // Strip comments (single- and multi-line) before checking.
    let line = "";
    for (let i = 0; i < raw.length; i += 1) {
      if (!inComment && raw.startsWith("/*", i)) { inComment = true; i += 1; continue; }
      if (inComment && raw.startsWith("*/", i)) { inComment = false; i += 1; continue; }
      if (!inComment) line += raw[i];
    }
    const media = line.match(/@media[^{]*/);
    if (media) {
      for (const [, width] of media[0].matchAll(/(?:min|max)-width:\s*(\d+)px/g))
        if (!BREAKPOINTS.has(Number(width)))
          problems.push(`${at}  breakpoint ${width}px is not on the scale (420/560/760/900/1024)`);
      return;
    }
    const decl = line.match(/^\s*(-?-?[\w-]+)\s*:\s*(.+?);?\s*$/);
    if (!decl) {
      // Continuation lines of multi-line values (gradients, shadows).
      if (!illustration && COLOUR.test(line) && !/^\s*--/.test(line) && !line.includes("{") && !isInsideRoot(lines, index))
        problems.push(`${at}  raw colour; use a token or mark an illustration section`);
      return;
    }
    const [, prop, value] = decl;
    if (prop.startsWith("--")) return; // custom property definitions may hold literals
    if (!illustration && COLOUR.test(value) && !isInsideRoot(lines, index))
      problems.push(`${at}  raw colour in ${prop}; use a token or mark an illustration section`);
    if (prop === "font-size" && !/var\(--(fs|t)-|^inherit|\d(em|%)/.test(value))
      problems.push(`${at}  font-size ${value} is not on the type scale`);
    if (prop === "z-index") {
      const n = Number(value.replace("!important", "").trim());
      if (!value.includes("var(--z-") && !(Number.isInteger(n) && n >= -2 && n <= 5))
        problems.push(`${at}  z-index ${value} is not on the scale`);
    }
  });
}

/** Whether a line sits inside the :root block (tokens may be literal). */
function isInsideRoot(lines, index) {
  for (let i = index; i >= 0; i -= 1) {
    if (/^\}/.test(lines[i]) && i !== index) return false;
    if (/^:root\b/.test(lines[i])) return true;
  }
  return false;
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} design-system problem(s). See docs/brand-guidelines.md, "Design tokens".`);
  process.exit(1);
}
console.log(`CSS design-system check: ${files.length} file(s) clean.`);
