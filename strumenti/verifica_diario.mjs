// Verifica del diario con un GitHub simulato (nessuna chiave vera).
// Uso: node verifica_diario.mjs URL_BASE CARTELLA_SCHERMATE
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const file = {}; let sha = 0, offline = false, chiamate = [];
await ctx.route("https://api.github.com/**", async (route) => {
  const r = route.request(), u = new URL(r.url()), m = r.method();
  chiamate.push(`${m} ${u.pathname}`);
  if (offline) return route.abort("internetdisconnected");
  const auth = r.headers()["authorization"];
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  if (auth !== "Bearer github_pat_PROVA") return json(401, { message: "Bad credentials" });
  const p = u.pathname.replace("/repos/ginko86/allenamento-diario", "");
  if (p === "") return json(200, { full_name: "ginko86/allenamento-diario", private: true, permissions: { push: true } });
  if (p === "/git/trees/HEAD") return json(200, { tree: Object.entries(file).map(([path, f]) => ({ path, type: "blob", sha: f.sha })) });
  if (p.startsWith("/git/blobs/")) { const f = Object.values(file).find((x) => x.sha === p.split("/").pop()); return json(200, { content: f.content }); }
  if (p.startsWith("/contents/")) {
    const path = decodeURIComponent(p.slice(10));
    if (m === "GET") return file[path] ? json(200, { sha: file[path].sha }) : json(404, { message: "Not Found" });
    if (m === "PUT") { const body = JSON.parse(r.postData()); if (file[path] && body.sha !== file[path].sha) return json(409, {});
      file[path] = { sha: "s" + ++sha, content: body.content, messaggio: body.message }; return json(201, { content: { sha: file[path].sha } }); }
  }
  return json(404, {});
});
const p = await ctx.newPage(); const err = [];
p.on("pageerror", (e) => err.push(String(e)));
const B = base + "?oggi=2026-12-21&veloce=10";
const ris = {};
// 1. senza chiave: avviso nell'elenco
await p.goto(B + "#/"); await p.waitForFunction(() => window.__pronto);
ris.avviso_senza_chiave = await p.textContent(".avviso");
await p.screenshot({ path: `${out}/1_elenco_senza_chiave.png` });
// 2. chiave sbagliata, poi giusta
await p.goto(B + "#/impostazioni"); await p.waitForTimeout(300);
await p.fill('[name="chiave"]', "sbagliata"); await p.click("text=Salva e prova la connessione");
await p.waitForFunction(() => !document.querySelector("#imp-esito").textContent.startsWith("Provo"));
ris.chiave_sbagliata = await p.textContent("#imp-esito");
await p.fill('[name="chiave"]', "github_pat_PROVA"); await p.fill('[name="scadenza"]', "2027-12-16");
await p.click("text=Salva e prova la connessione");
await p.waitForFunction(() => document.querySelector("#imp-esito").className.includes("ok"));
ris.chiave_giusta = await p.textContent("#imp-esito");
await p.screenshot({ path: `${out}/2_impostazioni.png`, fullPage: true });
// 3. timer della A del 16 dic interrotto dopo il blocco 1 -> scheda "dopo"
await p.goto(B + "#/timer/2026-12-16_A"); await p.waitForTimeout(300);
await p.click("#btn-inizia");
const fasi = await p.evaluate(() => window.__fasi);
const iB2 = fasi.findIndex((f) => f.parte.startsWith("Prepara il Blocco 2"));
for (let i = 0; i < iB2; i++) await p.click("#btn-avanti");
await p.click("#btn-termina"); await p.click("#btn-si"); await p.waitForSelector("#dopo.attiva");
ris.giri_precompilati = await p.$$eval('input[name="giri"]', (x) => x.map((i) => i.dataset.blocco + "=" + i.value));
ris.tabata_precompilata = await p.isChecked('input[name="tabata"]');
await p.screenshot({ path: `${out}/3_dopo_interrotta.png` });
await p.click('label.num:has-text("7")');
await p.click('label.chip:has-text("Sì")'); await p.fill('[name="d_dove"]', "ginocchio destro"); await p.fill('[name="d_int"]', "3");
await p.click("text=Dolore acuto o a un'articolazione");
ris.avviso_dolore_visibile = await p.isVisible("#avviso-dolore");
await p.click('.es-riga:has-text("Piegamento inclinato") >> text=facile');
await p.fill('[name="t_pieg"]', "12"); await p.fill('[name="t_var"]', "mani sul tavolo"); await p.fill('[name="t_wall"]', "55");
await p.fill('[name="note"]', "Prova della verifica");
await p.screenshot({ path: `${out}/4_dopo_compilata.png`, fullPage: true });
await p.click("text=Salva nel diario");
await p.waitForFunction(() => location.hash.startsWith("#/seduta/"), null, { timeout: 5000 });
ris.salvato = await p.evaluate(() => window.__ultimoSalvataggio.r);
ris.file_nel_diario = Object.keys(file);
ris.contenuto = JSON.parse(Buffer.from(file["2026/2026-12-16_A.json"].content, "base64").toString());
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/5_scheda_con_note.png` });
// 4. senza rete: salva una seduta segnata a mano -> in coda, poi torna la rete
offline = true;
await p.goto(B + "#/dopo/2026-12-18_B"); await p.waitForTimeout(300);
await p.fill('[name="data_vera"]', "2026-12-19");
await p.click('label.num:has-text("6")'); await p.click("text=Salva nel diario");
await p.waitForFunction(() => location.hash.startsWith("#/seduta/"), null, { timeout: 5000 });
ris.offline = await p.evaluate(() => window.__ultimoSalvataggio.r);
await p.goto(B + "#/"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(500);
ris.avvisi_offline = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
ris.stati_offline = await p.$$eval(".riga", (r) => r.slice(0, 3).map((x) => x.dataset.id + ":" + x.dataset.stato + ":" + x.querySelector(".d").textContent));
await p.screenshot({ path: `${out}/6_elenco_da_inviare.png` });
offline = false;
await p.evaluate(() => window.dispatchEvent(new Event("online"))); await p.waitForTimeout(1500);
ris.dopo_rete_file = Object.keys(file);
ris.avvisi_dopo_rete = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
ris.stati_dopo_rete = await p.$$eval(".riga", (r) => r.slice(0, 3).map((x) => x.dataset.id + ":" + x.dataset.stato + ":" + x.querySelector(".d").textContent));
await p.screenshot({ path: `${out}/7_elenco_dopo_rete.png` });
// 5. modifica di una scheda già salvata (aggiorna lo stesso file)
await p.goto(B + "#/dopo/2026-12-16_A"); await p.waitForTimeout(300);
ris.modifica_precompilata = { fatica: await p.$eval('input[name="fatica"]:checked', (x) => x.value), note: await p.inputValue('[name="note"]') };
await p.fill('[name="note"]', "Note modificate"); await p.click("text=Salva nel diario");
await p.waitForFunction(() => location.hash.startsWith("#/seduta/"), null, { timeout: 5000 });
ris.modifica = { file: Object.keys(file).length, note: JSON.parse(Buffer.from(file["2026/2026-12-16_A.json"].content, "base64").toString()).note };
// 6. avviso scadenza
await p.evaluate(() => localStorage.setItem("diario.scadenza", "2027-01-10"));
await p.goto(B + "#/"); await p.waitForFunction(() => window.__pronto);
ris.avviso_scadenza = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
ris.chiave_mai_nel_catalogo = !fs.readFileSync("sedute.json", "utf8").includes("github_pat");
ris.errori = err;
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 1));
console.log(JSON.stringify(ris, null, 1));
await b.close();
