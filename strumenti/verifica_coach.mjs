// Verifica della schermata Diario e del parere del coach con un GitHub simulato.
// Uso: node verifica_coach.mjs URL_BASE CARTELLA_SCHERMATE
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const enc = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64");
const seduta = (id, data_vera, stato, fatica, dolori) => ({ versione: 1, seduta: id, data_prevista: id.slice(0, 10), data_vera, stato,
  inizio: "18:00", fine: "18:30", giri: {}, tabata: true, fatica, dolori: dolori || { presenti: false }, troppo_facili: [], troppo_difficili: [], note: "" });
const file = {
  "README.md": { sha: "r", content: enc("x") },
  "2026/2026-12-16_A.json": { sha: "a1", content: enc(seduta("2026-12-16_A", "2026-12-16", "completata", 7)) },
  "2026/2026-12-18_B.json": { sha: "a2", content: enc(seduta("2026-12-18_B", "2026-12-19", "completata", 8,
    { presenti: true, dove: "ginocchio destro", intensita: 3, quando: "dopo", acuto_articolare: false })) },
  "2026/2026-12-21_A.json": { sha: "a3", content: enc(seduta("2026-12-21_A", "2026-12-21", "interrotta", 6)) },
  "pareri/2026-12-17.md": { sha: "p1", content: enc(`---\ndata: 2026-12-17\nsedute: [2026-12-16_A]\n---\n# Parere del coach\n\nPrima seduta completata con **fatica 7**: è il valore giusto.\n\n## Cosa va bene\n- 2 giri su 2\n- Test: 12 piegamenti\n\n## Proposte\n1. Tieni la versione facile\n`) },
};
let n = 0;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
await ctx.addInitScript(() => { localStorage.setItem("diario.chiave", "github_pat_PROVA"); });
await ctx.route("https://api.github.com/**", async (route) => {
  const r = route.request(), u = new URL(r.url()), m = r.method();
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const p = u.pathname.replace("/repos/ginko86/allenamento-diario", "");
  if (p === "/git/trees/HEAD") return json(200, { tree: Object.entries(file).map(([path, f]) => ({ path, type: "blob", sha: f.sha })) });
  if (p.startsWith("/git/blobs/")) return json(200, { content: Object.values(file).find((x) => x.sha === p.split("/").pop()).content });
  if (p.startsWith("/contents/")) {
    const path = decodeURIComponent(p.slice(10));
    if (m === "GET") return file[path] ? json(200, { sha: file[path].sha }) : json(404, {});
    if (m === "PUT") { const body = JSON.parse(r.postData()); file[path] = { sha: "n" + ++n, content: body.content }; return json(201, { content: { sha: file[path].sha } }); }
  }
  return json(404, {});
});
const p = await ctx.newPage(); const err = [];
p.on("pageerror", (e) => err.push(String(e)));
const ris = {};
await p.goto(base + "?oggi=2026-12-21#/diario"); await p.waitForFunction(() => window.__pronto);
await p.waitForFunction(() => window.__diario && window.__diario.pareri.length === 1);
await p.waitForTimeout(300);
ris.riepilogo = await p.$$eval(".riepilogo div", (d) => d.map((x) => x.innerText.replace(/\n/g, " ")));
ris.fila = await p.$$eval(".fila > *", (v) => v.map((x) => x.dataset.tipo + ":" + (x.dataset.id || x.querySelector(".d").textContent)));
ris.pulsante = await p.textContent("#btn-parere");
await p.screenshot({ path: `${out}/1_diario.png` });
await p.screenshot({ path: `${out}/1_diario_intero.png`, fullPage: true });
await p.click(".voce.parere"); await p.waitForTimeout(300);
ris.parere_html = await p.$eval(".parere-testo", (a) => ({ h2: a.querySelectorAll("h2").length, h3: a.querySelectorAll("h3").length, li: a.querySelectorAll("li").length, b: a.querySelector("b")?.textContent }));
await p.screenshot({ path: `${out}/2_parere.png` });
await p.goto(base + "?oggi=2026-12-21#/diario"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(300);
await p.click("#btn-parere");
await p.waitForSelector("#parere-esito.ok");
ris.richiesta = await p.evaluate(() => window.__richiesta);
ris.appunti = await p.evaluate(() => navigator.clipboard.readText());
ris.file_richiesta = Object.keys(file).filter((k) => k.startsWith("richieste/")).map((k) => JSON.parse(Buffer.from(file[k].content, "base64")));
ris.fila_dopo = await p.$$eval(".fila > *", (v) => v.map((x) => x.dataset.tipo));
ris.esito = await p.textContent("#parere-esito");
ris.link_claude = await p.getAttribute("#parere-esito a", "href");
await p.screenshot({ path: `${out}/3_richiesta.png` });
await p.click(".interruttore-coach span"); await p.waitForTimeout(800);
ris.coach_file = file["impostazioni/coach.json"] ? JSON.parse(Buffer.from(file["impostazioni/coach.json"].content, "base64")) : null;
ris.coach_testo = await p.textContent(".interruttore-coach span");
await p.goto(base + "?oggi=2026-12-21#/impostazioni"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(1000);
ris.coach_in_impostazioni = await p.isChecked('[name="coach_auto"]');
ris.errori = err;
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 1));
console.log(JSON.stringify(ris, null, 1));
await b.close();
