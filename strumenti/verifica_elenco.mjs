import { createRequire } from "module";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const out = "/tmp/v3"; require("fs").mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ris = {};
for (const [W, H] of [[396, 763], [360, 640]]) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const err = [];
  p.on("pageerror", e => err.push(String(e)));
  const base = "http://127.0.0.1:8124/?oggi=2026-12-21";
  await p.goto(base + "#/"); await p.waitForFunction(() => window.__pronto);
  await p.screenshot({ path: `${out}/${W}_1_elenco.png` });
  await p.screenshot({ path: `${out}/${W}_1_elenco_intero.png`, fullPage: true });
  const stati = await p.$$eval(".riga", (r) => r.map((x) => x.dataset.id + ":" + x.dataset.stato));
  await p.click('.riga[data-id="2026-12-21_A"]'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${W}_2_scheda.png` });
  await p.click("text=Errori e varianti >> nth=0"); await p.waitForTimeout(200);
  const azioniVisibili = await p.$eval(".azioni", (a) => a.getBoundingClientRect().bottom <= innerHeight + 1);
  await p.click("text=Avvia timer"); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${W}_3_inizio.png` });
  // tutte le 14 sedute avviabili: apri il timer, avvia, controlla prima fase, termina
  const avviate = [];
  for (const id of stati.map((x) => x.split(":")[0])) {
    await p.goto(base + "#/timer/" + id); await p.waitForFunction(() => window.__pronto);
    await p.click("#btn-inizia"); await p.waitForTimeout(400);
    const ok = await p.evaluate(() => document.querySelector("#allenamento").classList.contains("attiva") && window.__fasi.length > 0);
    // il tasto indietro non deve chiudere il timer
    await p.goBack().catch(() => {}); await p.waitForTimeout(300);
    const conferma = await p.evaluate(() => document.querySelector("#conferma").classList.contains("visibile") && document.querySelector("#allenamento").classList.contains("attiva"));
    await p.click("#btn-si"); await p.waitForTimeout(200);
    avviate.push(id + (ok && conferma ? " ok" : " ERRORE"));
  }
  ris[`${W}x${H}`] = { stati, azioniVisibili, avviate, err };
}
console.log(JSON.stringify(ris, null, 1));
await b.close();
