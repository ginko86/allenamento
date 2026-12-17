// Verifica della tappa 1 (pasti, bevande, acqua) con dati finti, senza rete.
// Uso: node verifica_cibo.mjs URL_BASE CARTELLA_SCHERMATE
// I numeri ATTESI sono scritti a mano qui sotto prima di eseguire la prova (calcoli nel progetto).
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url.startsWith("file:") ? process.cwd() + "/" : "/");
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright")); }
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const ATTESI = {
  giorno_iniziale: { kcal: 2889, p: "112,2", c: "298,6", g: "96,3", acqua: "1,2", note: "di cui 370 kcal da bevande · alcol 35 g (2,9 unità) · 1 pasto ancora da stimare" },
  pizza_iniziale: { kcal: "1275", p: "55,7", c: "133,6", g: "56,5" },
  pizza_corretta: { kcal: "1190", p: "53,3", c: "117,6", g: "55,2" },  // taleggio, salame piccante, impasto 220 g
  cena_4formaggi: { kcal: "1134", p: "53,3", c: "130,9", g: "43" },      // mozzarella, gorgonzola, fontina, parmigiano
  vino_x2: "200 kcal · alcol 23,7 g · 2 unità",
  birra_8: "236 kcal · alcol 25,2 g · 2,1 unità",
  giorno_finale: { kcal: 3109, acqua: "1,4", note: "di cui 570 kcal da bevande · alcol 58,7 g (4,9 unità) · 2 pasti ancora da stimare" },
  foto: { larghezza: 819, altezza: 1092 },
};

const b = await chromium.launch();
const ris = { attesi: ATTESI, ottenuti: {}, errori: [] };
const ott = ris.ottenuti;
const totali = (p) => p.evaluate(() => ({ kcal: +document.getElementById("t-kcal").textContent, p: document.getElementById("t-p").textContent,
  c: document.getElementById("t-c").textContent, g: document.getElementById("t-g").textContent,
  acqua: document.getElementById("acqua-litri").textContent, note: document.getElementById("t-note").textContent }));
const totPasto = (p) => p.evaluate(() => Object.fromEntries(["kcal", "p", "c", "g"].map((k) => [k, document.getElementById("r-" + k).textContent])));

for (const larg of [360, 396]) {
  const ctx = await b.newContext({ viewport: { width: larg, height: larg === 360 ? 640 : 763 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route("https://api.github.com/**", (r) => r.abort()); // nessuna rete verso GitHub in questa prova
  const p = await ctx.newPage();
  p.on("pageerror", (e) => ris.errori.push(`${larg}: ${e}`));
  p.on("dialog", (d) => d.accept("Pizza della pizzeria"));
  await p.goto(base + "?prova=cibo&oggi=2026-12-18#/"); await p.waitForFunction(() => window.__pronto);
  await p.screenshot({ path: `${out}/${larg}_0_elenco.png` });
  await p.click('a[aria-label="Pasti"]'); await p.waitForSelector("#cibo.attiva");
  if (larg === 396) ott.giorno_iniziale = await totali(p);
  await p.screenshot({ path: `${out}/${larg}_1_pasti.png`, fullPage: true });
  if (larg === 360) { await ctx.close(); continue; }

  // Pizza: totali iniziali, scelte e correzione dei grammi
  await p.click(`[data-id="2026-12-18-1305"]`); await p.waitForSelector("#f-risultato");
  ott.pizza_iniziale = await totPasto(p);
  ott.conferma_disabilitata_prima = await p.$eval('#f-risultato button[type="submit"]', (x) => x.disabled);
  await p.screenshot({ path: `${out}/${larg}_2_pizza_domande.png`, fullPage: true });
  await p.click('[data-domanda="i3"] label:nth-child(2)');
  await p.click('[data-domanda="i4"] label:nth-child(1)');
  await p.fill('[data-grammi="i1"]', "220"); await p.press('[data-grammi="i1"]', "Tab");
  await p.waitForTimeout(200);
  ott.pizza_corretta = await totPasto(p);
  ott.conferma_disabilitata_dopo = await p.$eval('#f-risultato button[type="submit"]', (x) => x.disabled);
  await p.screenshot({ path: `${out}/${larg}_3_pizza_corretta.png`, fullPage: true });
  await p.click("#btn-abituale"); await p.waitForTimeout(100);
  ott.abituali = await p.evaluate(() => window.__cibo().abituali.map((a) => a.titolo));
  await p.click('#f-risultato button[type="submit"]'); await p.waitForFunction(() => location.hash.startsWith("#/pasti/"));
  ott.stato_pizza = await p.evaluate(() => window.__cibo().pasti["2026-12-18-1305"].stato);

  // Cena 4 formaggi: quattro scelte, la quinta rifiutata
  await p.click(`[data-id="2026-12-18-2030"]`); await p.waitForSelector("#f-risultato");
  for (const k of [1, 2, 3, 4, 5]) { await p.click(`[data-domanda="i2"] label:nth-child(${k})`); await p.waitForTimeout(80); }
  ott.scelte_formaggi = await p.evaluate(() => window.__cibo().pasti["2026-12-18-2030"].correzioni.i2.scelte);
  ott.cena_4formaggi = await totPasto(p);
  await p.screenshot({ path: `${out}/${larg}_4_cena_4formaggi.png`, fullPage: true });
  await p.click('#f-risultato button[type="submit"]'); await p.waitForFunction(() => location.hash.startsWith("#/pasti/"));

  // Bevande: birra all'8% (solo calcolo), poi 2 bicchieri di vino salvati
  await p.click('a[href="#/bevanda/2026-12-18"]'); await p.waitForSelector("#f-bevanda");
  await p.fill('[name="gradazione"]', "8"); await p.waitForTimeout(100);
  ott.birra_8 = await p.$eval("#b-calcolo", (x) => x.textContent);
  await p.click('#f-bevanda label:has-text("Bicchiere di vino")'); await p.click('[data-q="1"]'); await p.waitForTimeout(100);
  ott.vino_x2 = await p.$eval("#b-calcolo", (x) => x.textContent);
  await p.fill('[name="ora"]', "20:30");
  await p.screenshot({ path: `${out}/${larg}_5_bevanda.png`, fullPage: true });
  await p.click('#f-bevanda button[type="submit"]'); await p.waitForSelector("#cibo.attiva #t-kcal");

  // Acqua: + un bicchiere
  await p.click('[data-acqua="200"]'); await p.waitForTimeout(100);

  // Nuovo pasto con foto 3000x4000 e olio
  const jpg = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 3000; c.height = 4000;
    const x = c.getContext("2d"); x.fillStyle = "#c2410c"; x.fillRect(0, 0, 3000, 4000); x.fillStyle = "#fff"; x.font = "400px sans-serif"; x.fillText("PIATTO", 500, 2000);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1]; });
  fs.writeFileSync("/tmp/piatto_prova.jpg", Buffer.from(jpg, "base64"));
  await p.click('a[href="#/pasto/nuovo/foto"]'); await p.waitForSelector("#f-pasto");
  await p.setInputFiles('[name="foto"]', "/tmp/piatto_prova.jpg");
  await p.click('#f-pasto label:has-text("sì")'); await p.click('#f-pasto label:has-text("cucchiaio")');
  await p.fill('[name="testo"]', "pasta al pomodoro 100 g da crudo"); await p.fill('#f-pasto [name="ora"]', "21:15");
  await p.screenshot({ path: `${out}/${larg}_6_nuovo_pasto.png`, fullPage: true });
  await p.click('#f-pasto button[type="submit"]'); await p.waitForFunction(() => location.hash.startsWith("#/pasti/"));
  ott.foto = await p.evaluate(() => window.__fotoPasto);
  ott.nuovo_pasto = await p.evaluate(() => { const x = window.__cibo().pasti["2026-12-18-2115"]; return { stato: x.stato, tipo: x.tipo, olio: x.olio, foto: x.foto, testo: x.testo }; });
  ott.giorno_finale = await totali(p);
  await p.screenshot({ path: `${out}/${larg}_7_pasti_fine.png`, fullPage: true });
  await p.click(`[data-id="2026-12-18-2115"]`); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/${larg}_8_da_stimare.png`, fullPage: true });

  // Le schermate esistenti si aprono ancora
  for (const h of ["#/", "#/seduta/2026-12-18_B", "#/timer/2026-12-18_B", "#/diario", "#/impostazioni"]) {
    await p.goto(base + "?oggi=2026-12-18" + h); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(150);
    (ott.schermate_esistenti ||= {})[h] = await p.evaluate(() => document.querySelector(".schermata.attiva")?.id);
  }
  await ctx.close();
}
await b.close();

const confronta = (a, o) => JSON.stringify(a) === JSON.stringify(o);
const g = (o) => o && { kcal: o.kcal, p: o.p, c: o.c, g: o.g, acqua: o.acqua, note: o.note };
ris.controlli = {
  giorno_iniziale: confronta(ATTESI.giorno_iniziale, g(ott.giorno_iniziale)),
  pizza_iniziale: confronta(ATTESI.pizza_iniziale, ott.pizza_iniziale),
  conferma_bloccata_finché_non_scegli: ott.conferma_disabilitata_prima === true && ott.conferma_disabilitata_dopo === false,
  pizza_corretta: confronta(ATTESI.pizza_corretta, ott.pizza_corretta),
  quinto_formaggio_rifiutato: confronta([0, 1, 2, 3], ott.scelte_formaggi),
  cena_4formaggi: confronta(ATTESI.cena_4formaggi, ott.cena_4formaggi),
  birra_8: ATTESI.birra_8 === ott.birra_8, vino_x2: ATTESI.vino_x2 === ott.vino_x2,
  giorno_finale: confronta({ kcal: ATTESI.giorno_finale.kcal, acqua: ATTESI.giorno_finale.acqua, note: ATTESI.giorno_finale.note },
    { kcal: ott.giorno_finale?.kcal, acqua: ott.giorno_finale?.acqua, note: ott.giorno_finale?.note }),
  foto_ridotta: confronta(ATTESI.foto, ott.foto && { larghezza: ott.foto.larghezza, altezza: ott.foto.altezza }),
  nuovo_pasto_da_stimare: ott.nuovo_pasto?.stato === "da stimare" && ott.nuovo_pasto?.olio?.grammi === 10,
  tipo_segue_ora_21_15_cena: ott.nuovo_pasto?.tipo === "cena",
  schermate_esistenti: confronta({ "#/": "elenco", "#/seduta/2026-12-18_B": "scheda", "#/timer/2026-12-18_B": "inizio", "#/diario": "diario", "#/impostazioni": "impostazioni" }, ott.schermate_esistenti),
  nessun_errore_js: ris.errori.length === 0,
};
ris.tutto_ok = Object.values(ris.controlli).every(Boolean);
fs.writeFileSync(`${out}/esito.json`, JSON.stringify(ris, null, 2));
console.log(JSON.stringify(ris.controlli, null, 2), "\nTUTTO OK:", ris.tutto_ok);
