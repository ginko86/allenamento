// Verifica dei controlli periodici con un GitHub simulato.
// Uso: node verifica_controlli.mjs URL_BASE CARTELLA_SCHERMATE
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const file = { "README.md": { sha: "r", content: Buffer.from("x").toString("base64") } };
let n = 0;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { localStorage.setItem("diario.chiave", "github_pat_PROVA"); });
await ctx.route("https://api.github.com/**", async (route) => {
  const r = route.request(), u = new URL(r.url()), m = r.method();
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const p = u.pathname.replace("/repos/ginko86/allenamento-diario", "");
  if (p === "/git/trees/HEAD") return json(200, { tree: Object.entries(file).map(([path, f]) => ({ path, type: "blob", sha: f.sha })) });
  if (p.startsWith("/git/blobs/")) return json(200, { content: Object.values(file).find((x) => x.sha === p.split("/").pop()).content });
  if (p.startsWith("/contents/")) {
    const path = decodeURIComponent(p.slice(10));
    if (m === "GET") return file[path] ? json(200, { sha: file[path].sha, content: file[path].content }) : json(404, {});
    if (m === "PUT") { const body = JSON.parse(r.postData()); file[path] = { sha: "n" + ++n, content: body.content }; return json(201, { content: { sha: file[path].sha } }); }
  }
  return json(404, {});
});
// foto di prova 3000x4000 (come uno scatto del telefono)
const pg = await ctx.newPage();
const jpg = await pg.evaluate(async () => { const c = document.createElement("canvas"); c.width = 3000; c.height = 4000;
  const x = c.getContext("2d"); x.fillStyle = "#4a7"; x.fillRect(0, 0, 3000, 4000); x.fillStyle = "#fff"; x.font = "400px sans-serif"; x.fillText("PROVA", 600, 2000);
  return c.toDataURL("image/jpeg", 0.95).split(",")[1]; });
fs.writeFileSync("/tmp/foto_prova.jpg", Buffer.from(jpg, "base64"));
await pg.close();
const p = await ctx.newPage(); const err = [];
p.on("pageerror", (e) => err.push(String(e)));
const ris = { foto_originale_byte: fs.statSync("/tmp/foto_prova.jpg").size };
// venerdì 18 dicembre: promemoria completo nell'elenco
await p.goto(base + "?oggi=2026-12-18#/"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(500);
ris.avvisi_18 = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
await p.screenshot({ path: `${out}/1_elenco_promemoria.png` });
await p.click("text=Oggi: peso, girovita e foto"); await p.waitForSelector("#controllo.attiva");
ris.badge = await p.$$eval(".badge-prev", (x) => x.length);
await p.fill('[name="peso"]', "80,4".replace(",", ".")); await p.fill('[name="girovita"]', "91.5");
for (const l of ["fronte", "lato", "schiena"]) await p.setInputFiles(`[name="foto_${l}"]`, "/tmp/foto_prova.jpg");
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/2_controllo_compilato.png`, fullPage: true });
await p.click("text=Salva il controllo");
await p.waitForFunction(() => location.hash === "#/diario", null, { timeout: 15000 });
ris.foto_salvate = await p.evaluate(() => window.__fotoSalvate);
ris.file = Object.keys(file).sort();
ris.controllo = JSON.parse(Buffer.from(file["controlli/2026-12-18.json"].content, "base64"));
await p.waitForTimeout(400);
ris.riepilogo = await p.$$eval(".riepilogo", (r) => r[1].innerText.replace(/\n/g, " "));
ris.avvisi_diario = await p.$$eval("#diario .avviso", (a) => a.map((x) => x.textContent));
await p.screenshot({ path: `${out}/3_diario_controlli.png` });
// riapertura: anteprime caricate dal diario
await p.click(".voce.controllo"); await p.waitForTimeout(1200);
ris.anteprime_caricate = await p.$$eval("img.anteprima", (i) => i.filter((x) => x.src.startsWith("data:image/jpeg") && x.naturalWidth > 0).length);
// venerdì 25 dicembre: solo pesata
await p.goto(base + "?oggi=2026-12-25#/"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(300);
ris.avvisi_25 = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
await p.goto(base + "?oggi=2026-12-25#/controllo/2026-12-25"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(300);
await p.fill('[name="peso"]', "79.8"); await p.click("text=Salva il controllo");
await p.waitForFunction(() => location.hash === "#/diario", null, { timeout: 10000 }); await p.waitForTimeout(300);
ris.riepilogo_25 = await p.$$eval(".riepilogo", (r) => r[1].innerText.replace(/\n/g, " "));
ris.avvisi_25_dopo = await p.$$eval("#diario .avviso", (a) => a.map((x) => x.textContent));
await p.goto(base + "?oggi=2026-12-25#/"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(300);
ris.avvisi_elenco_25_dopo = await p.$$eval("#elenco .avviso", (a) => a.map((x) => x.textContent));
// venerdì 22 gennaio: completo con test
await p.goto(base + "?oggi=2027-01-22#/"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(300);
ris.avvisi_22gen = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
ris.errori = err;
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 1));
console.log(JSON.stringify(ris, null, 1));
await b.close();
