// Riassunto di pasti, bevande e acqua per il parere del coach, con il TONO calcolato dalle regole approvate.
// Uso: node strumenti/riassunto_cibo.mjs CARTELLA_DEL_DIARIO AAAA-MM-GG [--json]
// La data è "oggi" per il parere; guarda gli ultimi 7 giorni (oggi compreso).
//
// Regole del tono (progetto_cibo.md, approvate da Francesco il 17 dicembre 2026):
// - in linea: almeno 5 giorni su 7 "in linea" e nessuno sgarro vero   -> motivazionale
// - sgarro e rientro: uno o due sgarri veri (oltre +25% kcal o più di 2 unità), poi di nuovo in linea -> amichevole
//   (piccoli scostamenti, tra +15% e +25% o proteine 70-90%, non sono sgarri)
// - sgarro ripetuto o grosso: 3+ giorni di fila oltre +25% delle calorie, o proteine sotto il 70%
//   dell'obiettivo in media sulla settimana, o più di 2 unità di alcol in 3+ giorni                 -> critico
// - domenica: giorno libero, non conta come sgarro (salvo oltre +50% delle calorie o più di 4 unità)
// Giorno "in linea": calorie entro ±15% (se c'è l'obiettivo), proteine almeno al 90% (se c'è),
// alcol al massimo 2 unità. Le calorie servono di riferimento solo quando c'è l'obiettivo.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const qui = path.dirname(fileURLToPath(import.meta.url));
const { totaliPasto, totaliBevanda, validaStima, UNITA_G } = await import(path.join(qui, "..", "cibo.js"));
const catalogo = JSON.parse(fs.readFileSync(path.join(qui, "..", "sedute.json"), "utf8"));

const [radice, oggi, opz] = process.argv.slice(2);
if (!radice || !/^\d{4}-\d{2}-\d{2}$/.test(oggi || "")) { console.error("Uso: node riassunto_cibo.mjs CARTELLA_DEL_DIARIO AAAA-MM-GG [--json]"); process.exit(2); }
const leggi = (p) => { try { return JSON.parse(fs.readFileSync(path.join(radice, p), "utf8")); } catch { return null; } };
const giorno = (iso, d) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const arr = (x) => Math.round(x * 10) / 10;

const obiettivi = leggi("impostazioni/obiettivi.json") || {}; // { kcal?, proteine_g?, acqua_ml_allenamento?, acqua_ml_altri? }
const fatte = {};
for (const anno of fs.readdirSync(radice).filter((x) => /^\d{4}$/.test(x)))
  for (const f of fs.readdirSync(path.join(radice, anno))) { const s = leggi(`${anno}/${f}`); if (s?.data_vera) (fatte[s.data_vera] ||= []).push(s); }

function giornata(data) {
  const dir = `cibo/${data.slice(0, 4)}/${data}`;
  const t = { data, kcal: 0, p: 0, c: 0, g: 0, alcol_g: 0, unita: 0, kcal_bevande: 0, acqua_ml: 0, pasti: 0, da_stimare: 0, da_controllare: 0 };
  if (fs.existsSync(path.join(radice, dir))) {
    for (const f of fs.readdirSync(path.join(radice, dir))) {
      if (/^\d{4}(-\d+)?\.json$/.test(f)) {
        const p = leggi(`${dir}/${f}`); t.pasti++;
        if (p.stato === "da stimare" || validaStima(p).length) { t.da_stimare++; continue; }
        if (p.stato === "da controllare") t.da_controllare++;
        const x = totaliPasto(p); t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.g += x.g;
      }
    }
    const b = leggi(`${dir}/bevande.json`);
    for (const v of b?.voci || []) { const x = totaliBevanda(v); t.kcal += x.kcal; t.kcal_bevande += x.kcal; t.alcol_g += x.alcol_g; }
    t.acqua_ml = b?.acqua_ml || 0;
  }
  t.p = arr(t.p); t.c = arr(t.c); t.g = arr(t.g); t.alcol_g = arr(t.alcol_g); t.unita = arr(t.alcol_g / UNITA_G);
  const prevista = catalogo.sedute.find((s) => s.data_iso === data);
  t.seduta_prevista = prevista?.tipo || null;
  t.sedute_fatte = (fatte[data] || []).map((s) => `${s.seduta} (${s.stato}${s.fatica ? `, fatica ${s.fatica}` : ""})`);
  t.domenica = new Date(data + "T12:00:00").getDay() === 0;
  t.con_dati = t.pasti > 0 && t.da_stimare === 0;
  const dom = catalogo.sedute.find((s) => s.data_iso === giorno(data, 1));
  t.domani = dom?.tipo || null;
  // giudizio del giorno
  const fuori = [];
  if (obiettivi.kcal && t.con_dati) { const s = t.kcal / obiettivi.kcal - 1; if (Math.abs(s) > 0.15) fuori.push(`calorie ${s > 0 ? "+" : ""}${Math.round(s * 100)}%`); t.scarto_kcal = s; }
  if (obiettivi.proteine_g && t.con_dati && t.p < 0.9 * obiettivi.proteine_g) fuori.push(`proteine ${Math.round(t.p / obiettivi.proteine_g * 100)}%`);
  if (t.unita > 2) fuori.push(`alcol ${t.unita} unità`);
  const graveDomenica = t.domenica && ((t.scarto_kcal ?? 0) > 0.5 || t.unita > 4);
  t.fuori = fuori; t.in_linea = t.domenica ? !graveDomenica : fuori.length === 0;
  if (t.domenica) t.nota = graveDomenica ? "domenica oltre i limiti" : "domenica, giorno libero";
  if (t.domani && ["A", "B"].includes(t.domani) && t.unita >= 1) t.alcol_prima_di = t.domani;
  return t;
}

const giorni = [...Array(7)].map((_, i) => giornata(giorno(oggi, i - 6)));
const conDati = giorni.filter((g) => g.con_dati || g.unita > 0);
const media = (k, xs) => xs.length ? arr(xs.reduce((a, g) => a + g[k], 0) / xs.length) : null;
const pieni = giorni.filter((g) => g.con_dati);
const ris = {
  oggi, obiettivi, giorni,
  medie_7: { kcal: media("kcal", pieni), p: media("p", pieni), c: media("c", pieni), g: media("g", pieni), acqua_ml: media("acqua_ml", giorni.filter((g) => g.acqua_ml)), giorni_con_dati: pieni.length },
  medie_3: { kcal: media("kcal", pieni.filter((g) => g.data > giorno(oggi, -3))), p: media("p", pieni.filter((g) => g.data > giorno(oggi, -3))) },
  alcol_7: { unita: arr(giorni.reduce((a, g) => a + g.unita, 0)), giorni_oltre_2: giorni.filter((g) => g.unita > 2 && !g.domenica).length,
    sere_prima_di_A_B: giorni.filter((g) => g.alcol_prima_di).map((g) => `${g.data} (${g.unita} u, poi ${g.alcol_prima_di})`) },
  da_stimare: giorni.reduce((a, g) => a + g.da_stimare, 0),
};
// tono
const fuoriNonDom = giorni.filter((g) => !g.in_linea && g.con_dati || (!g.in_linea && g.unita > 2));
let filaKcal = 0, maxFila = 0;
for (const g of giorni) { if (!g.domenica && (g.scarto_kcal ?? 0) > 0.25) maxFila = Math.max(maxFila, ++filaKcal); else if (!g.domenica) filaKcal = 0; }
const motivi = [];
if (maxFila >= 3) motivi.push(`${maxFila} giorni di fila oltre +25% delle calorie`);
if (obiettivi.proteine_g && ris.medie_7.p != null && ris.medie_7.p < 0.7 * obiettivi.proteine_g) motivi.push(`proteine medie ${ris.medie_7.p} g, sotto il 70% dell'obiettivo (${obiettivi.proteine_g} g)`);
if (ris.alcol_7.giorni_oltre_2 >= 3) motivi.push(`più di 2 unità di alcol in ${ris.alcol_7.giorni_oltre_2} giorni`);
const ultimi2 = giorni.slice(-2).every((g) => g.in_linea);
const inLinea = giorni.filter((g) => (g.con_dati || g.unita > 0) && g.in_linea).length;
if (conDati.length < 3) ris.tono = { tono: "dati insufficienti", come: "incoraggiante e pratico: chiedi di registrare pasti e acqua", motivi: [`solo ${conDati.length} giorni con dati`] };
else if (motivi.length) ris.tono = { tono: "critico", come: "diretto, con i numeri e una sola correzione concreta per i prossimi giorni", motivi };
else {
  const sgarri = giorni.filter((g) => !g.domenica && ((g.scarto_kcal ?? 0) > 0.25 || g.unita > 2));
  const elenco = (xs) => xs.map((g) => `${g.data}: ${g.fuori.join(", ")}`);
  if (sgarri.length) ris.tono = ultimi2
    ? { tono: "amichevole", come: "nota lo sgarro senza prediche e guarda avanti", motivi: elenco(sgarri), rientrato: true }
    : { tono: "amichevole", come: "sgarro recente: un consiglio pratico per i prossimi giorni, senza prediche", motivi: elenco(sgarri), rientrato: false };
  else if (inLinea >= 5 || fuoriNonDom.length === 0) ris.tono = { tono: "motivazionale", come: "cosa va bene, con i numeri", motivi: [`${inLinea} giorni in linea su ${conDati.length} con dati`, ...elenco(fuoriNonDom).map((x) => "piccolo scostamento " + x)] };
  else ris.tono = { tono: "amichevole", come: "più giorni un po' fuori: un consiglio pratico", motivi: elenco(fuoriNonDom) };
}
if (opz === "--json") { console.log(JSON.stringify(ris, null, 2)); process.exit(0); }
const n = (x) => x == null ? "—" : String(x).replace(".", ",");
console.log(`Riassunto cibo e bevande · ultimi 7 giorni fino a ${oggi}`);
console.log(`Obiettivi: ${obiettivi.kcal ? obiettivi.kcal + " kcal" : "kcal non ancora fissate"} · ${obiettivi.proteine_g ? obiettivi.proteine_g + " g proteine" : "proteine non ancora fissate"}`);
for (const g of giorni) console.log(`${g.data}${g.domenica ? " (dom)" : ""} · prevista ${g.seduta_prevista || "riposo"}${g.sedute_fatte.length ? " · fatta " + g.sedute_fatte.join(", ") : ""} · ${g.con_dati ? `${g.kcal} kcal, P ${n(g.p)} C ${n(g.c)} G ${n(g.g)}` : g.pasti ? `${g.da_stimare} pasti da stimare` : "nessun pasto"} · alcol ${n(g.unita)} u · acqua ${n(g.acqua_ml / 1000)} L${g.fuori.length ? " · FUORI: " + g.fuori.join(", ") : ""}${g.nota ? " · " + g.nota : ""}`);
console.log(`Medie 7 gg (${ris.medie_7.giorni_con_dati} giorni completi): ${n(ris.medie_7.kcal)} kcal, P ${n(ris.medie_7.p)} g · acqua ${n(ris.medie_7.acqua_ml && ris.medie_7.acqua_ml / 1000)} L`);
console.log(`Alcol 7 gg: ${n(ris.alcol_7.unita)} unità; sere prima di A/B con alcol: ${ris.alcol_7.sere_prima_di_A_B.join("; ") || "nessuna"}`);
console.log(`TONO: ${ris.tono.tono} (${ris.tono.come}) · ${ris.tono.motivi.join("; ")}`);
