// Calendario dei controlli periodici (approvato da Francesco il 16 dicembre 2026)
// Peso: ogni venerdì dal 18 dic 2026, tranne il 15 gen 2027 (sci).
// Completo (girovita + 3 foto): 18 dic 2026, 22 gen 2027, poi ogni 28 giorni.
// Test di forza: insieme al completo dal 22 gen 2027 (il primo è nella scheda del 16 dic).
const INIZIO = "2026-12-18", SALTA = ["2027-01-15"], PRIMO_DOPO_SCI = "2027-01-22";
const g = (iso) => new Date(iso + "T12:00:00");
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const giorni = (a, b) => Math.round((g(b) - g(a)) / 86400000);

export function previsto(data) {
  const venerdi = g(data).getDay() === 5;
  const peso = venerdi && data >= INIZIO && !SALTA.includes(data);
  const completo = data === INIZIO || (data >= PRIMO_DOPO_SCI && giorni(PRIMO_DOPO_SCI, data) % 28 === 0);
  return { peso, girovita: completo, foto: completo, test: completo && data >= PRIMO_DOPO_SCI };
}

// Data dell'ultimo controllo previsto (<= oggi) per una voce
function ultimoPrevisto(voce, oggi) {
  for (let d = g(oggi), i = 0; i < 60; i++, d.setDate(d.getDate() - 1)) {
    const x = iso(d);
    if (x < INIZIO) return null;
    if (previsto(x)[voce]) return x;
  }
  return null;
}
export function prossimoPrevisto(voce, oggi) {
  for (let d = g(oggi), i = 0; i < 60; i++, d.setDate(d.getDate() + 1)) if (previsto(iso(d))[voce]) return iso(d);
  return null;
}

// Cosa manca: per ogni voce, l'ultimo controllo previsto non ancora fatto
// controlli: [{ data, peso_kg, girovita_cm, foto: [...], test }]
export function daFare(controlli, oggi) {
  const fatto = (voce, dal) => controlli.some((c) => c.data >= dal && c.data <= oggi && (
    voce === "peso" ? c.peso_kg != null : voce === "girovita" ? c.girovita_cm != null
      : voce === "foto" ? (c.foto || []).length > 0 : c.test && (c.test.piegamenti != null || c.test.wall_sit_s != null)));
  const r = {};
  for (const v of ["peso", "girovita", "foto", "test"]) {
    const d = ultimoPrevisto(v, oggi);
    if (d && !fatto(v, d)) r[v] = d;
  }
  return r;
}

export function testoPromemoria(mancanti, oggi) {
  const voci = Object.keys(mancanti);
  if (!voci.length) return null;
  const nomi = { peso: "peso", girovita: "girovita", foto: "foto", test: "test di forza" };
  const elenco = voci.map((v) => nomi[v]);
  const lista = elenco.length > 1 ? elenco.slice(0, -1).join(", ") + " e " + elenco.at(-1) : elenco[0];
  const tutteOggi = voci.every((v) => mancanti[v] === oggi);
  if (voci.length === 1 && voci[0] === "peso") return (tutteOggi ? "Oggi: pesata" : "Da fare: pesata") + " ›";
  return (tutteOggi ? "Oggi: " : "Da fare: ") + lista + " ›";
}

export function riepilogoControlli(controlli) {
  const pesi = controlli.filter((c) => c.peso_kg != null).sort((a, b) => a.data.localeCompare(b.data));
  const ultimi4 = pesi.slice(-4);
  const giro = controlli.filter((c) => c.girovita_cm != null).sort((a, b) => a.data.localeCompare(b.data)).at(-1) || null;
  const foto = controlli.filter((c) => (c.foto || []).length).sort((a, b) => a.data.localeCompare(b.data)).at(-1) || null;
  return { peso: pesi.at(-1) || null,
    media4: ultimi4.length ? +(ultimi4.reduce((a, c) => a + c.peso_kg, 0) / ultimi4.length).toFixed(1) : null, n_media: ultimi4.length,
    girovita: giro, foto: foto };
}

// Riduce una foto: lato lungo max 1000 px, JPEG. Restituisce base64 senza intestazione.
export async function riduciFoto(file, lato = 1000, qualita = 0.8) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, lato / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", qualita));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { base64: btoa(s), larghezza: c.width, altezza: c.height, byte: buf.length };
}
