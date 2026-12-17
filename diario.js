// Diario privato su GitHub: una scheda "dopo la seduta" per file.
// La chiave resta solo nel browser del telefono (localStorage).

const K = { chiave: "diario.chiave", repo: "diario.repo", scadenza: "diario.scadenza",
  cache: "diario.cache", coda: "diario.coda", codaFile: "diario.coda_file" };
const API = "https://api.github.com";
const leggi = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const scrivi = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const impostazioni = {
  get chiave() { return localStorage.getItem(K.chiave) || ""; },
  set chiave(v) { v ? localStorage.setItem(K.chiave, v.trim()) : localStorage.removeItem(K.chiave); },
  get repo() { return localStorage.getItem(K.repo) || "ginko86/allenamento-diario"; },
  set repo(v) { localStorage.setItem(K.repo, v.trim()); },
  get scadenza() { return localStorage.getItem(K.scadenza) || ""; },
  set scadenza(v) { v ? localStorage.setItem(K.scadenza, v) : localStorage.removeItem(K.scadenza); },
};

export function percorso(id) { return `${id.slice(0, 4)}/${id}.json`; }

async function chiama(metodo, url, corpo) {
  const r = await fetch(API + url, {
    method: metodo,
    headers: { Authorization: `Bearer ${impostazioni.chiave}`, Accept: "application/vnd.github+json",
      ...(corpo ? { "Content-Type": "application/json" } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  if (!r.ok) {
    const e = new Error(`GitHub ${r.status}`); e.stato = r.status;
    try { e.dettaglio = (await r.json()).message; } catch {}
    throw e;
  }
  return r.status === 204 ? null : r.json();
}

const b64 = (testo) => btoa(String.fromCharCode(...new TextEncoder().encode(testo)));
const da64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\n/g, "")), (c) => c.charCodeAt(0)));

export async function provaConnessione() {
  if (!impostazioni.chiave) return { ok: false, messaggio: "Manca la chiave." };
  try {
    const r = await chiama("GET", `/repos/${impostazioni.repo}`);
    if (!r.private) return { ok: false, messaggio: "Attenzione: il repository non è privato." };
    if (r.permissions && !r.permissions.push) return { ok: false, messaggio: "La chiave può leggere ma non scrivere: serve Contents in lettura e scrittura." };
    return { ok: true, messaggio: `Collegato a ${r.full_name} (privato).` };
  } catch (e) {
    if (e.stato === 401) return { ok: false, messaggio: "Chiave non valida o scaduta." };
    if (e.stato === 404) return { ok: false, messaggio: "Repository non trovato: la chiave non lo vede, o il nome è sbagliato." };
    return { ok: false, messaggio: `Connessione non riuscita (${e.stato || e.message}).` };
  }
}

// File del diario che l'app legge
const TIPI = [
  [/^\d{4}\/.+\.json$/, "seduta"], [/^pareri\/.+\.md$/, "parere"],
  [/^richieste\/.+\.json$/, "richiesta"], [/^impostazioni\/coach\.json$/, "coach"],
  [/^controlli\/\d{4}-\d{2}-\d{2}\.json$/, "controllo"],
  [/^cibo\/\d{4}\/\d{4}-\d{2}-\d{2}\/bevande\.json$/, "bevande"],
  [/^cibo\/\d{4}\/\d{4}-\d{2}-\d{2}\/\d{4}(-\d+)?\.json$/, "pasto"],
  [/^richieste_stima\/.+\.json$/, "richiesta_stima"], [/^quaderno\/abituali\.json$/, "abituali"], [/^quaderno\/porzioni\.json$/, "porzioni"],
];
const tipo = (p) => TIPI.find(([r]) => r.test(p))?.[1];

// Scarica il diario. Usa la cache: riscarica solo i file cambiati.
export async function caricaDiario({ rete = true } = {}) {
  const cache = leggi(K.cache, {});
  if (!impostazioni.chiave || !rete) return contenuti(cache);
  try {
    const albero = await chiama("GET", `/repos/${impostazioni.repo}/git/trees/HEAD?recursive=1`);
    const file = albero.tree.filter((x) => x.type === "blob" && tipo(x.path));
    const nuova = {};
    for (const f of file) {
      if (cache[f.path]?.sha === f.sha) { nuova[f.path] = cache[f.path]; continue; }
      const blob = await chiama("GET", `/repos/${impostazioni.repo}/git/blobs/${f.sha}`);
      const testo = da64(blob.content);
      nuova[f.path] = { sha: f.sha, dati: f.path.endsWith(".json") ? JSON.parse(testo) : testo };
    }
    scrivi(K.cache, nuova);
    return contenuti(nuova);
  } catch (e) {
    return contenuti(cache); // senza rete: ultima copia nota
  }
}
// Intestazione "--- chiave: valore ---" in cima ai pareri
export function leggiParere(path, testo) {
  const m = testo.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  if (m) m[1].split("\n").forEach((r) => { const i = r.indexOf(":"); if (i > 0) meta[r.slice(0, i).trim()] = r.slice(i + 1).trim(); });
  const corpo = m ? testo.slice(m[0].length) : testo;
  const sedute = (meta.sedute || "").replace(/[\[\]]/g, "").split(",").map((x) => x.trim()).filter(Boolean);
  const primaRiga = corpo.split("\n").find((r) => r.trim() && !r.startsWith("#"))?.replace(/[*_#>-]/g, "").trim() || "";
  return { path, nome: path.split("/").pop().replace(/\.md$/, ""), data: meta.data || path.match(/\d{4}-\d{2}-\d{2}/)?.[0] || "", sedute, corpo, primaRiga };
}
function contenuti(cache) {
  const fatte = {}, pareri = [], richieste = [], controlli = [];
  const cibo = { pasti: {}, bevande: {}, acqua: {}, abituali: [], porzioni: { voci: {} }, richieste: [] };
  let coach = { automatico: false };
  // i file in attesa di invio (pasti, bevande, quaderno) valgono più della copia scaricata
  const tutti = { ...cache };
  for (const x of leggi(K.codaFile, [])) if (!x.foto) tutti[x.path] = { dati: x.dati, da_inviare: true };
  for (const [p, { dati, da_inviare }] of Object.entries(tutti)) {
    const t = tipo(p);
    if (t === "pasto") cibo.pasti[dati.id] = { ...dati, ...(da_inviare ? { da_inviare } : {}) };
    else if (t === "bevande") {
      for (const b of dati.voci || []) cibo.bevande[b.id] = b;
      if (dati.acqua_ml != null) cibo.acqua[dati.data] = { ml: dati.acqua_ml };
    } else if (t === "abituali") cibo.abituali = dati.piatti || [];
    else if (t === "porzioni") cibo.porzioni = dati;
    else if (t === "richiesta_stima") cibo.richieste.push({ path: p, ...dati });
  }
  for (const [p, { dati }] of Object.entries(cache)) {
    const t = tipo(p);
    if (t === "seduta") fatte[dati.seduta] = dati;
    else if (t === "parere") pareri.push(leggiParere(p, dati));
    else if (t === "richiesta") richieste.push({ path: p, ...dati });
    else if (t === "coach") coach = dati;
    else if (t === "controllo") controlli.push(dati);
  }
  for (const d of leggi(K.coda, [])) fatte[d.seduta] = { ...d, da_inviare: true };
  controlli.sort((a, b) => b.data.localeCompare(a.data));
  return { fatte, pareri, richieste, coach, controlli, cibo };
}

// Scrive subito un file (richiesta di parere, interruttore): serve la rete.
// Foto: file binario (base64 già pronto). Non va nella cache locale.
export async function scriviFoto(path, base64, messaggio) {
  let sha;
  try { sha = (await chiama("GET", `/repos/${impostazioni.repo}/contents/${path}`)).sha; } catch (e) { if (e.stato !== 404) throw e; }
  await chiama("PUT", `/repos/${impostazioni.repo}/contents/${path}`, { message: messaggio, content: base64, ...(sha ? { sha } : {}) });
}
// Legge una foto dal diario e la restituisce come indirizzo "data:" da mostrare
export async function leggiFoto(path) {
  const r = await chiama("GET", `/repos/${impostazioni.repo}/contents/${path}`);
  let b = r.content;
  if (!b && r.git_url) b = (await chiama("GET", `/repos/${impostazioni.repo}/git/blobs/${r.sha}`)).content; // foto oltre 1 MB
  return "data:image/jpeg;base64," + b.replace(/\n/g, "");
}
export async function scriviFile(path, dati, messaggio) {
  const cache = leggi(K.cache, {});
  let sha = cache[path]?.sha;
  if (!sha) { try { sha = (await chiama("GET", `/repos/${impostazioni.repo}/contents/${path}`)).sha; } catch (e) { if (e.stato !== 404) throw e; } }
  const r = await chiama("PUT", `/repos/${impostazioni.repo}/contents/${path}`, {
    message: messaggio, content: b64(JSON.stringify(dati, null, 2) + "\n"), ...(sha ? { sha } : {}) });
  cache[path] = { sha: r.content.sha, dati };
  scrivi(K.cache, cache);
}

// Salva una scheda. Se non c'è rete la mette in coda e riprova dopo.
export async function salva(dati) {
  const coda = leggi(K.coda, []).filter((x) => x.seduta !== dati.seduta);
  coda.push(dati); scrivi(K.coda, coda);
  const r = await inviaCodaSedute();
  inviaCodaFile(); // pasti e bevande in attesa, senza aspettare
  return r;
}
// Coda generica di file (pasti, bevande, quaderno, foto dei piatti): l'ultimo salvataggio di un percorso vince
export function mettiInCoda(voce) {
  const coda = leggi(K.codaFile, []).filter((x) => x.path !== voce.path);
  coda.push(voce); scrivi(K.codaFile, coda);
}
export const fileInCoda = () => leggi(K.codaFile, []).length;
// Un invio alla volta: le chiamate si mettono in fila (due invii insieme darebbero conflitti 409)
let catena = Promise.resolve();
export function inviaCodaFile() {
  const r = catena.then(inviaCodaFileOra, inviaCodaFileOra);
  catena = r.catch(() => {});
  return r;
}
async function inviaCodaFileOra() {
  let coda = leggi(K.codaFile, []);
  if (!coda.length) return { inviate: 0, in_coda: 0 };
  if (!impostazioni.chiave) return { inviate: 0, in_coda: coda.length, errore: "Manca la chiave del diario." };
  let inviate = 0, errore = null;
  for (const v of [...coda]) {
    let tentativi = 2, ok = false;
    while (tentativi-- && !ok) {
      try {
        if (v.foto) await scriviFoto(v.path, v.base64, v.messaggio);
        else await scriviFile(v.path, v.dati, v.messaggio);
        ok = true;
      } catch (e) {
        errore = e.stato === 401 ? "Chiave non valida o scaduta." : e.stato ? `GitHub ha risposto ${e.stato}.` : "Nessuna connessione: riprovo appena torna internet.";
        // file cambiato altrove (es. stima del coach): rileggo lo sha e riprovo una volta
        if (e.stato === 409 || e.stato === 422) { const c = leggi(K.cache, {}); delete c[v.path]; scrivi(K.cache, c); } else tentativi = 0;
      }
    }
    if (!ok) break;
    errore = null;
    coda = leggi(K.codaFile, []).filter((x) => !(x.path === v.path && x.salvato === v.salvato));
    scrivi(K.codaFile, coda); inviate++;
  }
  return { inviate, in_coda: leggi(K.codaFile, []).length, errore };
}
export async function inviaCoda() {
  const f = await inviaCodaFile();
  const s = await inviaCodaSedute();
  return { inviate: f.inviate + s.inviate, in_coda: f.in_coda + s.in_coda, errore: s.errore || f.errore };
}
async function inviaCodaSedute() {
  let coda = leggi(K.coda, []);
  if (!coda.length) return { inviate: 0, in_coda: 0 };
  if (!impostazioni.chiave) return { inviate: 0, in_coda: coda.length, errore: "Manca la chiave del diario." };
  const cache = leggi(K.cache, {});
  let inviate = 0, errore = null;
  for (const dati of [...coda]) {
    const p = percorso(dati.seduta);
    try {
      let sha = cache[p]?.sha;
      if (!sha) { try { sha = (await chiama("GET", `/repos/${impostazioni.repo}/contents/${p}`)).sha; } catch (e) { if (e.stato !== 404) throw e; } }
      const r = await chiama("PUT", `/repos/${impostazioni.repo}/contents/${p}`, {
        message: `Seduta ${dati.seduta} (${dati.stato})`,
        content: b64(JSON.stringify(dati, null, 2) + "\n"), ...(sha ? { sha } : {}) });
      cache[p] = { sha: r.content.sha, dati };
      coda = coda.filter((x) => x !== dati); inviate++;
    } catch (e) {
      errore = e.stato === 401 ? "Chiave non valida o scaduta." : e.stato ? `GitHub ha risposto ${e.stato}.` : "Nessuna connessione: riprovo appena torna internet.";
      if (e.stato === 409 || e.stato === 422) delete cache[p]; // file cambiato altrove: riprova leggendo lo sha
      break;
    }
  }
  scrivi(K.cache, cache); scrivi(K.coda, coda);
  return { inviate, in_coda: coda.length, errore };
}

export function giorniAllaScadenza(oggi) {
  if (!impostazioni.scadenza) return null;
  return Math.round((new Date(impostazioni.scadenza + "T12:00:00") - new Date(oggi + "T12:00:00")) / 86400000);
}
