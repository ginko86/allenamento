// Verifica: i campi foto (controllo e pasto) non forzano la fotocamera.
import { createRequire } from "module";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => localStorage.setItem("diario.chiave", "github_pat_PROVA"));
await ctx.route("https://api.github.com/**", (r) => r.fulfill({ status: 404, body: "{}" }));
const p = await ctx.newPage(); const errori = []; p.on("pageerror", (e) => errori.push(String(e)));
const esito = {};
for (const [nome, url, sel] of [["controllo", "?oggi=2026-12-18#/controllo/2026-12-18", "#f-controllo"], ["pasto_foto", "?prova=cibo&oggi=2026-12-18#/pasto/nuovo/foto", "#f-pasto"]]) {
  await p.goto(base + url); await p.waitForSelector(sel, { timeout: 15000 });
  esito[nome] = await p.$$eval('input[type="file"]', (l) => l.map((i) => ({ name: i.name, accept: i.accept, capture: i.getAttribute("capture") })));
  await p.locator('input[type="file"]').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${out}/${nome}.png` });
}
const tutti = Object.values(esito).flat();
console.log(JSON.stringify({ esito, campi: tutti.length, nessun_capture: tutti.every((i) => i.capture === null), accept_immagini: tutti.every((i) => i.accept === "image/*"), errori }, null, 1));
await b.close();
