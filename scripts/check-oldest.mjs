#!/usr/bin/env node
/**
 * Looks through the built site for the two things that broke it on iPhones
 * that stop at iOS 15 (6s, 7, the first SE), after every build:
 *
 *  - a regular expression lookbehind, a syntax error in Safari before 16.4
 *    that takes the whole file it is in with it;
 *  - a media query written as a range, `(width<=759px)`, which those phones
 *    skip, leaving them with the desktop layout.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const assets = path.resolve("dist/assets");
const found = [];
for (const name of readdirSync(assets, { recursive: true }).map(String)) {
  const text = () => readFileSync(path.join(assets, name), "utf8");
  if (name.endsWith(".js")) {
    const at = text().search(/\(\?<[=!]/);
    if (at >= 0) found.push(`${name}: regex lookbehind`);
  }
  if (name.endsWith(".css")) {
    const range = text().match(/@media[^{]*\([^)]*(?:width|height)\s*[<>]/);
    if (range) found.push(`${name}: range media query ${range[0].slice(0, 60)}`);
  }
}
if (found.length) {
  console.error(`Breaks on iOS 15:\n${found.join("\n")}`);
  process.exit(1);
}
console.log("Oldest browsers: no lookbehind, no range media queries.");
