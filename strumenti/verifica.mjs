// Verifica del timer: sequenza contro la scheda, prova accelerata, schermate.
// Uso: node verifica.mjs URL_BASE CARTELLA_SCHERMATE   (serve playwright e google-chrome)
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base, out, misura = "393x873", accelerata = "si"] = process.argv.slice(2);
const [W, H] = misura.split("x").map(Number);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errori = [];
const controlli = [];

// 1) Schermate a velocità normale
const p = await ctx.newPage();
p.on("pageerror", (e) => errori.push(String(e)));
p.on("console", (m) => m.type() === "error" && errori.push(m.text()));
await p.goto(base + "#/timer/2026-12-16_A");
await p.waitForFunction(() => window.__pronto);
await p.screenshot({ path: `${out}/1_inizio.png`, fullPage: true });
await p.click("#btn-inizia");
const fasi = await p.evaluate(() => window.__fasi);
const vai = async (i) => { while ((await p.evaluate(() => document.querySelector("#a-posizione").textContent + "|" + document.querySelector("#a-parte").textContent)) && (await p.evaluate(() => 0)) === 0) break; };
// salta con Avanti fino alla fase i
let cur = 0;
async function finoA(i, nome) {
  while (cur < i) { await p.click("#btn-avanti"); cur++; }
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${out}/${nome}.png` });
  const fuori = await p.evaluate((H) => ["#btn-indietro", "#btn-pausa", "#btn-avanti", "#btn-termina", "#a-secondi"]
    .filter((sel) => document.querySelector(sel).getBoundingClientRect().bottom > H), H);
  controlli.push({ nome, fuori_schermo: fuori });
}
const iLav = fasi.findIndex((f) => f.tipo === "lavoro" && f.parte.startsWith("Blocco 1"));
await finoA(iLav, "2_lavoro_blocco1");
await finoA(iLav + 1, "3_pausa_prossimo");
const iGiri = fasi.findIndex((f) => f.tipo === "pausa" && (f.posizione || "").startsWith("pausa tra"));
await finoA(iGiri, "4_pausa_tra_giri");
const iTab = fasi.findIndex((f) => f.parte === "Tabata" && f.tipo === "lavoro");
await finoA(iTab, "5_tabata");
await p.click("#btn-termina"); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/6_conferma_termina.png` });
await p.click("#btn-si"); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/7_dopo_interrotta.png` });

if (accelerata !== "si") { console.log(JSON.stringify({ controlli, errori })); await browser.close(); process.exit(0); }
// 2) Prova accelerata x10 della seduta intera
const q = await ctx.newPage();
q.on("pageerror", (e) => errori.push(String(e)));
await q.goto(base + "?veloce=10#/timer/2026-12-16_A");
await q.waitForFunction(() => window.__pronto);
if (accelerata === "si" && process.env.ABBASSA) await q.check("#opt-abbassa");
await q.click("#btn-inizia");
const inizio = Date.now();
await q.waitForSelector("#dopo.attiva", { timeout: 400000 });
const reale = (Date.now() - inizio) / 1000;
const registro = await q.evaluate(() => window.__registro);
const fineTxt = await q.textContent("#d-contenuto h1");
fs.writeFileSync(`${out}/registro_suoni.json`, JSON.stringify(registro, null, 0));
console.log(JSON.stringify({ controlli, fasi: fasi.length, suoni: registro.length, secondi_reali: reale, fine: fineTxt, errori }));
await browser.close();
