// Controlla le stime dei pasti nel diario prima del push (stesse regole dell'app).
// Uso: node strumenti/valida_stime.mjs CARTELLA_DEL_DIARIO
// Esce con codice 1 se una stima non è leggibile.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// cibo.js usa localStorage solo nelle funzioni delle anteprime: qui non servono
const { validaStima } = await import(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "cibo.js"));
const radice = process.argv[2];
if (!radice) { console.error("Uso: node valida_stime.mjs CARTELLA_DEL_DIARIO"); process.exit(2); }
const cibo = path.join(radice, "cibo");
const file = [];
const giro = (d) => { if (!fs.existsSync(d)) return; for (const x of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, x.name); if (x.isDirectory()) giro(p); else if (/^\d{4}(-\d+)?\.json$/.test(x.name)) file.push(p); } };
giro(cibo);
let rotti = 0;
const daStimare = [];
for (const f of file.sort()) {
  let pasto;
  try { pasto = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { console.log(`✗ ${path.relative(radice, f)}: JSON non valido (${e.message})`); rotti++; continue; }
  if (pasto.stato === "da stimare") { daStimare.push(`${path.relative(radice, f)}${pasto.foto ? " + foto" : ""}${pasto.testo ? ` · «${pasto.testo}»` : ""}`); continue; }
  const e = validaStima(pasto);
  if (e.length) { rotti++; console.log(`✗ ${path.relative(radice, f)}:\n   - ${e.join("\n   - ")}`); }
  else console.log(`✓ ${path.relative(radice, f)} (${pasto.stato})`);
}
console.log(`\nDa stimare: ${daStimare.length}`); daStimare.forEach((x) => console.log("  · " + x));
console.log(rotti ? `\n${rotti} file con problemi.` : "\nTutte le stime sono leggibili.");
process.exit(rotti ? 1 : 0);
