// Verifica della tappa 3: "Chiedi la stima adesso", stima scritta secondo FORMATO_STIMA.md, stima non leggibile.
// Uso: node verifica_cibo_stima.mjs URL_BASE CARTELLA_SCHERMATE
import { createRequire } from "module";
import fs from "fs";
import { execFileSync } from "child_process";
const { chromium } = createRequire(process.cwd() + "/")("playwright");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const D = "2026-12-18", DIR = `cibo/2026/${D}`;
const ATTESI = {
  bottone: "Chiedi la stima adesso (2 pasti)",
  richiesta: { stato: "in attesa", pasti: [`${D}-1300`, `${D}-1700`] },
  appunti: "Coach: stima i pasti in attesa nel diario",
  in_attesa_visibile: true,
  dopo_stima: { "2026-12-18-1300": "da controllare", "2026-12-18-1700": "da controllare" },
  kcal_yogurt: 250, // yogurt greco 150 g × 100 kcal/100 + noci 20 g × 500 kcal/100 = 150 + 100
  rotta_non_blocca: true,
  valida: { codice_buono: 0, codice_rotto: 1 },
};

const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
const file = {
  [`${DIR}/1300.json`]: { sha: "a1", content: enc({ versione: 1, id: `${D}-1300`, data: D, ora: "13:00", tipo: "pranzo", stato: "da stimare", testo: "insalata di riso", olio: { presente: "no" }, foto: null }) },
  [`${DIR}/1700.json`]: { sha: "a2", content: enc({ versione: 1, id: `${D}-1700`, data: D, ora: "17:00", tipo: "spuntino", stato: "da stimare", testo: "yogurt greco e noci", olio: { presente: "no" }, foto: null }) },
};
let sha = 0;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["clipboard-read", "clipboard-write"] });
await ctx.addInitScript(() => { localStorage.setItem("diario.chiave", "github_pat_PROVA"); });
await ctx.route("https://claude.ai/**", (r) => r.abort());
await ctx.route("https://api.github.com/**", async (route) => {
  const r = route.request(), u = new URL(r.url()), m = r.method();
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const p = u.pathname.replace("/repos/ginko86/allenamento-diario", "");
  if (p === "/git/trees/HEAD") return json(200, { tree: Object.entries(file).map(([path, f]) => ({ path, type: "blob", sha: f.sha })) });
  if (p.startsWith("/git/blobs/")) return json(200, { content: Object.values(file).find((x) => x.sha === p.split("/").pop()).content });
  if (p.startsWith("/contents/")) {
    const path = decodeURIComponent(p.slice(10));
    if (m === "GET") return file[path] ? json(200, { sha: file[path].sha, content: file[path].content }) : json(404, {});
    if (m === "PUT") { const body = JSON.parse(r.postData()); if (file[path] && body.sha !== file[path].sha) return json(409, {});
      file[path] = { sha: "s" + ++sha, content: body.content }; return json(201, { content: { sha: file[path].sha } }); }
  }
  return json(404, {});
});
const leggi = (p) => JSON.parse(Buffer.from(file[p].content, "base64").toString());
const p = await ctx.newPage(); const errori = [];
p.on("pageerror", (e) => errori.push(String(e)));
let giro = 0;
const apri = async (h) => { await p.goto(`${base}?oggi=${D}&r=${++giro}${h}`); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(900); };
const ott = {};

// 1. due pasti da stimare: bottone, richiesta salvata, messaggio copiato
await apri("#/pasti");
ott.bottone = (await p.textContent("#btn-stima"))?.trim();
await p.click("#btn-stima"); await p.waitForSelector("#stima-attesa");
const nomeRich = Object.keys(file).find((k) => k.startsWith("richieste_stima/"));
const rich = leggi(nomeRich);
ott.richiesta = { stato: rich.stato, pasti: rich.pasti };
ott.appunti = await p.evaluate(() => navigator.clipboard.readText());
ott.in_attesa_visibile = await p.isVisible("#stima-attesa");
await p.screenshot({ path: `${out}/1_stima_richiesta.png`, fullPage: true });

// 2. il coach scrive le stime secondo FORMATO_STIMA.md e segna la richiesta evasa
const conStima = (nome, titolo, ingredienti) => { const x = leggi(nome); return { ...x, stato: "da controllare", titolo, stima: { stimato_il: `${D}T22:40:00`, ingredienti } }; };
const riso = conStima(`${DIR}/1300.json`, "Insalata di riso", [
  { id: "i1", nome: "Riso (cotto)", grammi: 200, sicurezza: "media", per100: { kcal: 130, p: 2.5, c: 28, g: 0.3 } },
  { id: "i2", nome: "Condimento per riso", grammi: 60, sicurezza: "bassa", domanda: "Condimento: quale?",
    alternative: [{ nome: "Condiriso sott'olio", per100: { kcal: 150, p: 2, c: 5, g: 13 } }, { nome: "Verdure al naturale", per100: { kcal: 30, p: 1.5, c: 5, g: 0.3 } }] }]);
const yogurt = conStima(`${DIR}/1700.json`, "Yogurt greco e noci", [
  { id: "i1", nome: "Yogurt greco", grammi: 150, sicurezza: "alta", per100: { kcal: 100, p: 9, c: 4, g: 5 } },
  { id: "i2", nome: "Noci", grammi: 20, sicurezza: "media", per100: { kcal: 500, p: 15, c: 10, g: 45 } }]);
const dir = "/tmp/diario_prova"; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(`${dir}/${DIR}`, { recursive: true });
fs.writeFileSync(`${dir}/${DIR}/1300.json`, JSON.stringify(riso)); fs.writeFileSync(`${dir}/${DIR}/1700.json`, JSON.stringify(yogurt));
const valida = (d) => { try { execFileSync("node", [new URL("./valida_stime.mjs", import.meta.url).pathname, d], { stdio: "pipe" }); return 0; } catch (e) { ott.valida_uscita = String(e.stdout); return e.status; } };
const buono = valida(dir);
file[`${DIR}/1300.json`] = { sha: "c1", content: enc(riso) };
file[`${DIR}/1700.json`] = { sha: "c2", content: enc(yogurt) };
file[nomeRich] = { sha: "c3", content: enc({ ...rich, stato: "evasa", evasa_il: `${D}T22:41:00` }) };
await apri("#/pasti");
ott.dopo_stima = await p.evaluate(() => Object.fromEntries(Object.values(window.__cibo().pasti).map((x) => [x.id, x.stato])));
ott.kcal_yogurt = await p.evaluate(async () => (await import("./cibo.js")).totaliPasto(window.__cibo().pasti["2026-12-18-1700"]).kcal);
ott.niente_bottone_ne_attesa = !(await p.$("#btn-stima")) && !(await p.$("#stima-attesa"));
await p.screenshot({ path: `${out}/2_stime_arrivate.png`, fullPage: true });

// 3. una stima scritta male non blocca l'app
const rotta = { ...yogurt, stima: { ingredienti: [{ id: "i1", nome: "Yogurt", grammi: "tanto", sicurezza: "boh" }] } };
fs.writeFileSync(`${dir}/${DIR}/1700.json`, JSON.stringify(rotta));
const rottoCodice = valida(dir);
file[`${DIR}/1700.json`] = { sha: "c4", content: enc(rotta) };
await apri("#/pasti");
const etich = await p.textContent('[data-id="2026-12-18-1700"] .stato-pasto em');
await p.click('[data-id="2026-12-18-1700"]'); await p.waitForTimeout(300);
const testo = await p.textContent("#ci-contenuto");
ott.rotta_non_blocca = etich.includes("stima non leggibile") && testo.includes("non è leggibile") && errori.length === 0;
await p.screenshot({ path: `${out}/3_stima_non_leggibile.png`, fullPage: true });
ott.valida = { codice_buono: buono, codice_rotto: rottoCodice };
await b.close();

const eq = (a, o) => JSON.stringify(a) === JSON.stringify(o);
const controlli = {
  bottone_con_conteggio: ATTESI.bottone === ott.bottone,
  richiesta_nel_diario: eq(ATTESI.richiesta, ott.richiesta),
  messaggio_copiato: ATTESI.appunti === ott.appunti,
  attesa_mostrata: ott.in_attesa_visibile === true,
  stime_lette: eq(ATTESI.dopo_stima, ott.dopo_stima),
  calcolo_yogurt: ATTESI.kcal_yogurt === ott.kcal_yogurt,
  richiesta_evasa_niente_attesa: ott.niente_bottone_ne_attesa === true,
  stima_rotta_non_blocca: ott.rotta_non_blocca === true,
  validatore: eq(ATTESI.valida, ott.valida),
  nessun_errore_js: errori.length === 0,
};
const ris = { attesi: ATTESI, ottenuti: ott, controlli, errori, tutto_ok: Object.values(controlli).every(Boolean) };
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 2));
console.log(JSON.stringify(controlli, null, 2), "\nTUTTO OK:", ris.tutto_ok);
