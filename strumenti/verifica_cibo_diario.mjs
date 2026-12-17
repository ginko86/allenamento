// Verifica della tappa 2: pasti, bevande, acqua e quaderno nel diario privato (GitHub simulato).
// Uso: node verifica_cibo_diario.mjs URL_BASE CARTELLA_SCHERMATE
// I valori ATTESI sono scritti prima di eseguire la prova.
import { createRequire } from "module";
import fs from "fs";
const { chromium } = createRequire(process.cwd() + "/")("playwright");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const D = "2026-12-18", DIR = `cibo/2026/${D}`;
const ATTESI = {
  file_dopo_foto: [`${DIR}/2115.jpg`, `${DIR}/2115.json`],
  pasto_da_stimare: { stato: "da stimare", olio: { presente: "si", misura: "cucchiaio", grammi: 10 }, testo: "pasta al pomodoro 100 g da crudo", senza_anteprima: true },
  foto_lato_lungo: 1092,
  bevande: { voci: 1, voce: "birra_media", acqua_ml: 400, totali: { kcal: 170, alcol_g: 15.8, unita: 1.3 } },
  dopo_stima_stato: "da controllare",
  confermato: { stato: "controllato", totali: { kcal: 438, p: 12.6, c: 70.8, g: 11.6 } }, // pasta 90 g (317,7) + salsa 150 g (30) + olio 10 g (89,9)
  porzioni: { pasta: { volte: 1, porzione_abituale_g: 90, scarto_medio_pct: 33 }, olio: { volte: 1, porzione_abituale_g: 10, scarto_medio_pct: null } },
  abituali: ["Pasta al pomodoro"],
  offline: { avviso: "1 voce da inviare al diario: riprovo appena c'è connessione ›", inviata_dopo: true, acqua_ml: 600 },
  da_abituale: { stato: "controllato", kcal: 438 },
};

const file = { "README.md": { sha: "r", content: Buffer.from("x").toString("base64") } };
let sha = 0, rete = true;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 396, height: 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { localStorage.setItem("diario.chiave", "github_pat_PROVA"); });
await ctx.route("https://api.github.com/**", async (route) => {
  if (!rete) return route.abort("internetdisconnected");
  const r = route.request(), u = new URL(r.url()), m = r.method();
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const p = u.pathname.replace("/repos/ginko86/allenamento-diario", "");
  if (p === "") return json(200, { full_name: "ginko86/allenamento-diario", private: true, permissions: { push: true } });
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
const leggiJson = (path) => JSON.parse(Buffer.from(file[path].content, "base64").toString());
const attendi = async (cond, ms = 8000) => { const t = Date.now(); while (!cond() && Date.now() - t < ms) await new Promise((r) => setTimeout(r, 100)); return cond(); };

const p = await ctx.newPage(); const errori = [];
p.on("pageerror", (e) => errori.push(String(e)));
p.on("dialog", (d) => d.accept("Pasta al pomodoro"));
const ott = {};
const B = base + `?oggi=${D}`;
let giro = 0; // cambia l'indirizzo a ogni apertura, così la pagina si ricarica davvero
const apri = async (h) => { await p.goto(`${B}&r=${++giro}${h}`); await p.waitForFunction(() => window.__pronto); };
await apri("#/pasti");

// 1. pasto con foto e olio -> foto e file nel diario, stato "da stimare"
const jpg = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 4000; c.height = 3000;
  const x = c.getContext("2d"); x.fillStyle = "#b91c1c"; x.fillRect(0, 0, 4000, 3000); return c.toDataURL("image/jpeg", 0.9).split(",")[1]; });
fs.writeFileSync("/tmp/piatto_orizz.jpg", Buffer.from(jpg, "base64"));
await p.click('a[href="#/pasto/nuovo/foto"]'); await p.waitForSelector("#f-pasto");
await p.setInputFiles('[name="foto"]', "/tmp/piatto_orizz.jpg");
await p.click('#f-pasto label:has-text("sì")'); await p.click('#f-pasto label:has-text("cucchiaio")');
await p.fill('[name="testo"]', "pasta al pomodoro 100 g da crudo"); await p.fill('#f-pasto [name="ora"]', "21:15");
await p.click('#f-pasto button[type="submit"]');
await attendi(() => file[`${DIR}/2115.json`] && file[`${DIR}/2115.jpg`]);
ott.file_dopo_foto = Object.keys(file).filter((k) => k.startsWith("cibo/")).sort();
const pj = leggiJson(`${DIR}/2115.json`);
ott.pasto_da_stimare = { stato: pj.stato, olio: pj.olio, testo: pj.testo, senza_anteprima: !("anteprima" in pj) };
ott.foto_lato_lungo = await p.evaluate(() => Math.max(window.__fotoPasto.larghezza, window.__fotoPasto.altezza));
ott.foto_byte = Buffer.from(file[`${DIR}/2115.jpg`].content, "base64").length;

// 2. bevanda + 2 bicchieri d'acqua -> bevande.json del giorno
await p.click('a[href="#/bevanda/2026-12-18"]'); await p.waitForSelector("#f-bevanda");
await p.fill('#f-bevanda [name="ora"]', "21:15"); await p.click('#f-bevanda button[type="submit"]');
await p.waitForSelector("#cibo.attiva #t-kcal");
await p.click('[data-acqua="200"]'); await p.waitForTimeout(300); await p.click('[data-acqua="200"]');
await attendi(() => file[`${DIR}/bevande.json`] && leggiJson(`${DIR}/bevande.json`).acqua_ml === 400);
const bj = leggiJson(`${DIR}/bevande.json`);
ott.bevande = { voci: bj.voci.length, voce: bj.voci[0]?.voce, acqua_ml: bj.acqua_ml, totali: bj.totali };
await p.screenshot({ path: `${out}/1_pasti_salvati.png`, fullPage: true });

// 3. la sera il coach scrive la stima nel file (simulato), l'app la legge
const stima = { ...pj, stato: "da controllare", stima: { stimato_il: `${D}T22:40:00`, ingredienti: [
  { id: "i1", nome: "Pasta (peso da crudo)", grammi: 120, per100: { kcal: 353, p: 12, c: 72, g: 1.5 }, sicurezza: "media" },
  { id: "i2", nome: "Salsa di pomodoro", grammi: 150, per100: { kcal: 20, p: 1.2, c: 4, g: 0.2 }, sicurezza: "alta",
    alternative: [{ nome: "Salsa di pomodoro", per100: { kcal: 20, p: 1.2, c: 4, g: 0.2 } }, { nome: "Sugo pronto all'arrabbiata", per100: { kcal: 60, p: 1.5, c: 7, g: 3 } }], domanda: "Sugo: quale?" }] } };
file[`${DIR}/2115.json`] = { sha: "coach1", content: Buffer.from(JSON.stringify(stima)).toString("base64") };
await apri("#/pasti"); await p.waitForTimeout(1200);
ott.dopo_stima_stato = await p.evaluate(() => window.__cibo().pasti["2026-12-18-2115"]?.stato);
await p.click('[data-id="2026-12-18-2115"]'); await p.waitForSelector("#f-risultato");
await p.click('[data-domanda="i2"] label:nth-child(1)');
await p.fill('[data-grammi="i1"]', "90"); await p.press('[data-grammi="i1"]', "Tab"); await p.waitForTimeout(150);
await p.screenshot({ path: `${out}/2_stima_da_controllare.png`, fullPage: true });
await p.click("#btn-abituale"); await p.waitForTimeout(200);
await p.click('#f-risultato button[type="submit"]');
await attendi(() => leggiJson(`${DIR}/2115.json`).stato === "controllato" && file["quaderno/porzioni.json"] && file["quaderno/abituali.json"]);
const cj = leggiJson(`${DIR}/2115.json`);
ott.confermato = { stato: cj.stato, totali: cj.totali };
ott.stima_originale_conservata = cj.stima.ingredienti[0].grammi === 120 && cj.correzioni.i1.grammi === 90;
const por = leggiJson("quaderno/porzioni.json").riassunto;
ott.porzioni = { pasta: por["pasta"], olio: por["olio"] };
ott.abituali = leggiJson("quaderno/abituali.json").piatti.map((x) => x.titolo);

// 4. senza rete: un bicchiere d'acqua resta in coda, poi parte
rete = false;
await apri("#/pasti"); await p.waitForTimeout(300);
await p.click('[data-acqua="200"]'); await p.waitForTimeout(800);
await apri("#/"); await p.waitForTimeout(500);
const avvisi = await p.$$eval(".avviso", (a) => a.map((x) => x.textContent));
await p.screenshot({ path: `${out}/3_senza_rete.png` });
rete = true;
await p.evaluate(() => window.dispatchEvent(new Event("online")));
await attendi(() => leggiJson(`${DIR}/bevande.json`).acqua_ml === 600);
ott.offline = { avviso: avvisi.find((x) => x.includes("da inviare")), inviata_dopo: leggiJson(`${DIR}/bevande.json`).acqua_ml === 600, acqua_ml: leggiJson(`${DIR}/bevande.json`).acqua_ml };

// 5. pasto da piatto abituale: subito controllato
await apri("#/pasto/nuovo/testo"); await p.waitForSelector("#f-pasto");
await p.click('#f-pasto label:has-text("Pasta al pomodoro")'); await p.fill('#f-pasto [name="ora"]', "13:00");
await p.screenshot({ path: `${out}/4_abituale.png`, fullPage: true });
await p.click('#f-pasto button[type="submit"]');
await attendi(() => file[`${DIR}/1300.json`]);
const aj = leggiJson(`${DIR}/1300.json`);
ott.da_abituale = { stato: aj.stato, kcal: await p.evaluate(async () => (await import("./cibo.js")).totaliPasto(window.__cibo().pasti["2026-12-18-1300"]).kcal) };
await apri("#/pasti"); await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/5_pasti_fine.png`, fullPage: true });
ott.file_finali = Object.keys(file).sort();
await b.close();

const eq = (a, o) => JSON.stringify(a) === JSON.stringify(o);
const controlli = {
  foto_e_pasto_nel_diario: eq(ATTESI.file_dopo_foto, ott.file_dopo_foto),
  pasto_da_stimare: eq(ATTESI.pasto_da_stimare, ott.pasto_da_stimare),
  foto_1092: ATTESI.foto_lato_lungo === ott.foto_lato_lungo,
  bevande_e_acqua: eq(ATTESI.bevande, ott.bevande),
  stima_della_sera_letta: ATTESI.dopo_stima_stato === ott.dopo_stima_stato,
  confermato: eq(ATTESI.confermato, ott.confermato),
  stima_originale_conservata: ott.stima_originale_conservata === true,
  quaderno_porzioni: eq(ATTESI.porzioni, ott.porzioni),
  piatti_abituali: eq(ATTESI.abituali, ott.abituali),
  senza_rete_e_poi_inviato: eq(ATTESI.offline, ott.offline),
  da_abituale: eq(ATTESI.da_abituale, ott.da_abituale),
  nessun_errore_js: errori.length === 0,
};
const ris = { attesi: ATTESI, ottenuti: ott, controlli, errori, tutto_ok: Object.values(controlli).every(Boolean) };
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 2));
console.log(JSON.stringify(controlli, null, 2), "\nTUTTO OK:", ris.tutto_ok);
