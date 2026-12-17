// Pasti, bevande e acqua: calcoli e dati (progetto approvato il 17 dicembre 2026, v3).
// Tutti i conti si fanno sul telefono: nessuna API, nessun credito.

// ---------------- Bevande ----------------
export const DENSITA_ALCOL = 0.789;   // g/ml
export const KCAL_ALCOL = 7;          // kcal per grammo di alcol
export const UNITA_G = 12;            // 1 unità alcolica = 12 g (ISS)

// Menu rapido: misura (ml), gradazione (% vol), kcal per porzione (stime arrotondate del progetto)
export const BEVANDE = [
  { voce: "birra_piccola", nome: "Birra piccola", ml: 200, gradazione: 5, kcal: 85 },
  { voce: "birra_media", nome: "Birra media", ml: 400, gradazione: 5, kcal: 170 },
  { voce: "vino", nome: "Bicchiere di vino", ml: 125, gradazione: 12, kcal: 100 },
  { voce: "spritz", nome: "Spritz", ml: 150, alcol_g: 13, kcal: 170, nota: "90 ml prosecco + 60 ml aperitivo + soda" },
  { voce: "negroni", nome: "Negroni", ml: 90, alcol_g: 19.2, kcal: 200, nota: "30 gin + 30 vermouth + 30 bitter" },
  { voce: "gin_tonic", nome: "Gin tonic", ml: 190, alcol_g: 12.6, kcal: 140, nota: "40 ml gin + 150 ml tonica" },
  { voce: "superalcolico", nome: "Superalcolico liscio", ml: 40, gradazione: 40, kcal: 90 },
  { voce: "amaro", nome: "Amaro", ml: 40, gradazione: 30, kcal: 110 },
  { voce: "bibita", nome: "Bibita zuccherata", ml: 330, gradazione: 0, kcal: 140 },
  { voce: "succo", nome: "Succo di frutta", ml: 200, gradazione: 0, kcal: 90 },
];
export const ACQUA = { bicchiere: 200, bottiglietta: 500 };

const arr = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;

// Grammi di alcol di UNA porzione: ml × gradazione × densità, oppure valore fisso dei cocktail
export function alcolPorzione(b) {
  if (b.gradazione != null) return b.ml * (b.gradazione / 100) * DENSITA_ALCOL;
  const base = BEVANDE.find((x) => x.voce === b.voce);
  // cocktail: se la misura cambia, l'alcol cambia in proporzione
  return base?.alcol_g != null ? base.alcol_g * (b.ml / base.ml) : (b.alcol_g || 0);
}
// kcal di UNA porzione: proporzionali alla misura rispetto al menu; per la gradazione
// modificata si aggiunge/toglie la differenza di alcol a 7 kcal/g
export function kcalPorzione(b) {
  const base = BEVANDE.find((x) => x.voce === b.voce);
  if (!base) return b.kcal || 0;
  let k = base.kcal * (b.ml / base.ml);
  if (b.gradazione != null && base.gradazione != null && b.gradazione !== base.gradazione)
    k += (b.ml * ((b.gradazione - base.gradazione) / 100) * DENSITA_ALCOL) * KCAL_ALCOL;
  return k;
}
export function totaliBevanda(b) {
  const q = b.quantita || 1, g = alcolPorzione(b) * q;
  return { alcol_g: arr(g), unita: arr(g / UNITA_G), kcal: Math.round(kcalPorzione(b) * q) };
}

// ---------------- Pasti ----------------
// Olio d'oliva: valori per 100 g (CREA: 899 kcal, lipidi 99,9 g)
export const OLIO = { kcal: 899, p: 0, c: 0, g: 99.9 };
export const MISURE_OLIO = [["filo", 3], ["cucchiaino", 5], ["cucchiaio", 10], ["abbondante", 20]];
export const TIPI_PASTO = ["colazione", "pranzo", "cena", "spuntino"];

// Valori per 100 g di un ingrediente, tenendo conto delle alternative scelte
// (con più scelte, es. "4 formaggi", la media delle scelte)
export function per100(ing, corr = {}) {
  if (!ing.alternative?.length) return corr.per100 || ing.per100;
  const scelte = (corr.scelte?.length ? corr.scelte : [0]).map((i) => ing.alternative[i]).filter(Boolean);
  const m = (k) => scelte.reduce((a, s) => a + s.per100[k], 0) / scelte.length;
  return { kcal: m("kcal"), p: m("p"), c: m("c"), g: m("g") };
}
export function nomeIngrediente(ing, corr = {}) {
  if (!ing.alternative?.length) return ing.nome;
  const scelte = corr.scelte?.length ? corr.scelte : null;
  if (!scelte) return ing.nome;
  return scelte.map((i) => ing.alternative[i]?.nome).join(", ");
}
export const grammi = (ing, corr = {}) => corr.grammi ?? ing.grammi;

// Totali di un pasto: ingredienti (grammi tuoi se ci sono, altrimenti la stima) + olio
export function totaliPasto(pasto) {
  const t = { kcal: 0, p: 0, c: 0, g: 0 };
  const corr = pasto.correzioni || {};
  for (const ing of pasto.stima?.ingredienti || []) {
    if (corr[ing.id]?.tolto) continue;
    const v = per100(ing, corr[ing.id]), gr = grammi(ing, corr[ing.id]);
    for (const k of Object.keys(t)) t[k] += v[k] * gr / 100;
  }
  for (const ing of pasto.aggiunti || []) for (const k of Object.keys(t)) t[k] += ing.per100[k] * ing.grammi / 100;
  if (pasto.olio?.presente === "si" && pasto.olio.grammi) for (const k of Object.keys(t)) t[k] += OLIO[k] * pasto.olio.grammi / 100;
  return { kcal: Math.round(t.kcal), p: arr(t.p), c: arr(t.c), g: arr(t.g) };
}
// Domande aperte: ingredienti con alternative non ancora scelte
export const domandeAperte = (pasto) => (pasto.stima?.ingredienti || [])
  .filter((i) => i.alternative?.length && !(pasto.correzioni?.[i.id]?.scelte?.length));

// Totali del giorno: solo i pasti già stimati; le bevande sempre (valori fissi)
export function totaliGiorno(dati, data) {
  const pasti = Object.values(dati.pasti).filter((p) => p.data === data);
  const bev = Object.values(dati.bevande).filter((b) => b.data === data);
  const t = { kcal: 0, p: 0, c: 0, g: 0, alcol_g: 0, unita: 0, kcal_bevande: 0, da_stimare: 0 };
  for (const p of pasti) {
    if (p.stato === "da stimare") { t.da_stimare++; continue; }
    const x = totaliPasto(p);
    t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.g += x.g;
  }
  for (const b of bev) {
    const x = totaliBevanda(b);
    t.kcal += x.kcal; t.kcal_bevande += x.kcal; t.alcol_g += x.alcol_g;
  }
  t.unita = arr(t.alcol_g / UNITA_G); t.alcol_g = arr(t.alcol_g);
  t.p = arr(t.p); t.c = arr(t.c); t.g = arr(t.g);
  t.acqua_ml = dati.acqua[data]?.ml || 0;
  return t;
}

// ---------------- Archivio locale (tappa 1; dalla tappa 2 anche nel diario su GitHub) ----------------
const CHIAVE = "cibo.dati";
export function caricaCibo() {
  try { const d = JSON.parse(localStorage.getItem(CHIAVE)); if (d) return { pasti: {}, bevande: {}, acqua: {}, abituali: [], ...d }; } catch {}
  return { pasti: {}, bevande: {}, acqua: {}, abituali: [] };
}
export const salvaCibo = (d) => localStorage.setItem(CHIAVE, JSON.stringify(d));
export function nuovoId(data, ora, esistenti) {
  let id = `${data}-${ora.replace(":", "")}`, n = 2;
  while (esistenti[id]) id = `${data}-${ora.replace(":", "")}-${n++}`;
  return id;
}
