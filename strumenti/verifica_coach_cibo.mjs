// Verifica della tappa 4: il riassunto per il coach dà il tono giusto in tre settimane finte.
// Uso: node strumenti/verifica_coach_cibo.mjs CARTELLA_ESITO
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
const qui = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });

// Settimana 21-27 dicembre 2026 (27 = domenica). Obiettivi finti: 2400 kcal, 128 g proteine.
const GIORNI = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
const ATTESI = { in_linea: "motivazionale", sgarro_e_rientro: "amichevole", sgarro_ripetuto: "critico", pochi_dati: "dati insufficienti" };

function diario(nome, giornate) {
  const dir = `/tmp/diari_coach/${nome}`; fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(`${dir}/impostazioni`, { recursive: true });
  fs.writeFileSync(`${dir}/impostazioni/obiettivi.json`, JSON.stringify({ kcal: 2400, proteine_g: 128 }));
  for (const [data, g] of Object.entries(giornate)) {
    const d = `${dir}/cibo/2026/${data}`; fs.mkdirSync(d, { recursive: true });
    if (g.kcal) fs.writeFileSync(`${d}/1300.json`, JSON.stringify({ versione: 1, id: `${data}-1300`, data, ora: "13:00", tipo: "pranzo", stato: "controllato", olio: { presente: "no" },
      stima: { ingredienti: [{ id: "i1", nome: "Pasti del giorno", grammi: 1000, sicurezza: "alta", per100: { kcal: g.kcal / 10, p: g.p / 10, c: 30, g: 8 } }] } }));
    const voci = [...Array(g.negroni || 0)].map((_, i) => ({ id: `b-${data}-19${i}0`, data, ora: `19:${i}0`, voce: "negroni", nome: "Negroni", ml: 90, quantita: 1, occasione: "fuori" }));
    fs.writeFileSync(`${d}/bevande.json`, JSON.stringify({ versione: 1, data, voci, acqua_ml: g.acqua ?? 1800 }));
  }
  return dir;
}
const settimana = (f) => Object.fromEntries(GIORNI.map((d, i) => [d, f(d, i)]));
const casi = {
  // tutto in linea; domenica 2 negroni e 3000 kcal: giorno libero, non conta
  in_linea: diario("in_linea", settimana((d, i) => i === 6 ? { kcal: 3000, p: 120, negroni: 2 } : { kcal: 2400, p: 130 })),
  // aperitivo mercoledì 23 (3 negroni, 3300 kcal), poi di nuovo in linea
  sgarro_e_rientro: diario("sgarro_e_rientro", settimana((d, i) => i === 2 ? { kcal: 3300, p: 120, negroni: 3 } : { kcal: 2400, p: 130 })),
  // 22, 23, 24 oltre +25% e alcol oltre 2 unità in 3 giorni
  sgarro_ripetuto: diario("sgarro_ripetuto", settimana((d, i) => [1, 2, 3].includes(i) ? { kcal: 3200, p: 110, negroni: 2 } : { kcal: 2450, p: 125 })),
  // solo 2 giorni registrati
  pochi_dati: diario("pochi_dati", { "2026-12-26": { kcal: 2400, p: 130 }, "2026-12-27": { kcal: 2300, p: 120 } }),
};
const ris = { attesi: ATTESI, ottenuti: {}, testo: {} };
for (const [nome, dir] of Object.entries(casi)) {
  const j = JSON.parse(execFileSync("node", [path.join(qui, "riassunto_cibo.mjs"), dir, "2026-12-27", "--json"]));
  ris.ottenuti[nome] = j.tono;
  ris.testo[nome] = execFileSync("node", [path.join(qui, "riassunto_cibo.mjs"), dir, "2026-12-27"]).toString();
  if (nome === "sgarro_ripetuto") ris.sere_prima_di_A_B = j.alcol_7.sere_prima_di_A_B;
}
ris.controlli = Object.fromEntries(Object.keys(ATTESI).map((k) => [k, ATTESI[k] === ris.ottenuti[k]?.tono]));
ris.tutto_ok = Object.values(ris.controlli).every(Boolean);
fs.writeFileSync(path.join(out, "esito.json"), JSON.stringify(ris, null, 2));
for (const [k, t] of Object.entries(ris.testo)) console.log(`===== ${k}\n${t}`);
console.log(JSON.stringify(ris.controlli, null, 2), "\nTUTTO OK:", ris.tutto_ok);
