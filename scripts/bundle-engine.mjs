// Copies the shared scoring code (src/lib) into the Edge Function folder with Deno-style imports.
// Run before deploying supabase/functions/score-tick. The copies are generated; edit src/lib instead.
import { readFileSync, writeFileSync } from "node:fs";
const files = ["engine", "points", "powers", "rules"];
for (const f of files) {
  const src = readFileSync(`src/lib/${f}.ts`, "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"');
  writeFileSync(`supabase/functions/score-tick/${f}.ts`, `// GENERATED from src/lib/${f}.ts by scripts/bundle-engine.mjs. Do not edit.\n${src}`);
}
console.log("bundled", files.join(", "));
