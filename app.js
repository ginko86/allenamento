import { costruisciSequenza, durataTotale, eventiAudio, riepilogoParti, fmtDurata, giriFatti } from "./sequenza.js";
import { vistaElenco, vistaScheda, vistaDopo, leggiFormDopo, oggiIso, vistaDiario, vistaParere, seduteSenzaParere, vistaControllo, daFare, testoPromemoria } from "./viste.js";
import { riduciFoto } from "./controlli.js";
import { validaStima, nuovoId, totaliPasto, totaliBevanda, BEVANDE, percorsoPasto, percorsoFoto, percorsoBevande, fileBevande, aggiornaPorzioni, anteprime, salvaAnteprima } from "./cibo.js";
import { vistaPasti, vistaNuovoPasto, vistaPasto, vistaBevanda, tipoPerOra, MSG_STIMA } from "./vistecibo.js";
import { DATI_PROVA } from "./cibo_prova.js";
import { impostazioni, provaConnessione, caricaDiario, salva, inviaCoda, giorniAllaScadenza, scriviFile, scriviFoto, leggiFoto, mettiInCoda, inviaCodaFile, fileInCoda } from "./diario.js";

const parametri = new URLSearchParams(location.search);
const VELOCE = Number(parametri.get("veloce")) || 1; // solo per le prove: accelera il tempo
const $ = (id) => document.getElementById(id);

// Registro dei suoni emessi, per la verifica automatica
const registro = [];
window.__registro = registro;

let catalogo, seduta, fasi, esercizi;
let idx = 0, trascorso = 0, ultimoTick = 0, inPausa = false, attivo = false;
let emessi = new Set(), inizioReale = 0, timer = null, wakeLock = null;

// ---------------- Audio ----------------
let ctx = null;
function sbloccaAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Chiede al browser di mescolare i suoni con la musica (dove supportato)
    try { if ("audioSession" in navigator) navigator.audioSession.type = "ambient"; } catch (e) {}
  }
  if (ctx.state === "suspended") ctx.resume();
}
// Timbro "tagliente": onda quadra a volume pieno, si distingue meglio dalla musica
function tono(freq, durata, ritardo = 0, volume = 0.45) {
  if (!ctx) return;
  const t = ctx.currentTime + ritardo;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "square"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.005);
  g.gain.setValueAtTime(volume, t + durata * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + durata);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + durata + 0.02);
}
// [frequenza, durata, ritardo] di ogni suono
const TONI = {
  conta: [[1000, 0.14, 0]],
  via: [[700, 0.18, 0], [1050, 0.4, 0.2]],
  stop: [[1050, 0.18, 0], [700, 0.4, 0.2]],
  fine: [[700, 0.18, 0], [930, 0.18, 0.2], [1400, 0.55, 0.4]],
  lato: [[1400, 0.1, 0], [1400, 0.1, 0.15]],
};
const SUONI = Object.fromEntries(Object.entries(TONI).map(([k, toni]) =>
  [k, () => toni.forEach(([f, d, r]) => tono(f, d, r))]));

// Modalità sperimentale "Abbassa la musica": gli stessi suoni come brevi file
// audio (WAV creati qui), riprodotti con <audio>. Ipotesi da verificare sul
// telefono: Android potrebbe abbassare la musica come per una notifica.
// Ogni clip dura almeno CODA s: dopo il bip continua una coda quasi
// silenziosa, così Android tiene bassa la musica mentre la voce dice il numero.
const CODA = 0.9;
function creaWav(toni) {
  const sr = 22050, fine = Math.max(CODA, Math.max(...toni.map(([, d, r]) => d + r)) + 0.05);
  const n = Math.ceil(sr * fine), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const scrivi = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  scrivi(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); scrivi(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); scrivi(36, "data"); v.setUint32(40, n * 2, true);
  const campioni = new Float32Array(n);
  for (const [f, d, r] of toni) {
    const a = Math.floor(r * sr), b = Math.min(n, Math.floor((r + d) * sr));
    for (let i = a; i < b; i++) {
      const t = (i - a) / sr, env = Math.min(1, t / 0.005, (d - t) / (d * 0.4));
      campioni[i] += (Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1) * 0.45 * env;
    }
  }
  // coda appena udibile (circa -60 dB), non zero assoluto
  for (let i = 0; i < n; i++) campioni[i] += 0.001 * Math.sin(2 * Math.PI * 200 * i / sr);
  campioni.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
let clip = null;
function suonaClip(tipo) {
  if (!clip) clip = Object.fromEntries(Object.entries(TONI).map(([k, t]) => [k, creaWav(t)]));
  const a = new Audio(clip[tipo]);
  a.play().catch((e) => registro.push({ errore: String(e) }));
  a.addEventListener("loadedmetadata", () => { (window.__durateClip ||= {})[tipo] = +a.duration.toFixed(2); }, { once: true });
}
const NUMERI = ["", "uno", "due", "tre", "quattro", "cinque"];
const PAROLE = { via: "via", stop: "pausa", fine: "fine", lato: "cambia lato" };

let voceItaliana = null;
function cercaVoce() {
  if (!("speechSynthesis" in window)) return;
  const v = speechSynthesis.getVoices();
  voceItaliana = v.find((x) => x.lang && x.lang.toLowerCase().startsWith("it")) || null;
  aggiornaStato();
}
function parla(testo) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(testo);
  u.lang = "it-IT"; u.rate = 1.15;
  if (voceItaliana) u.voice = voceItaliana;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
function suona(ev) {
  registro.push({ fase: idx, tipo: ev.tipo, n: ev.n ?? null,
    t: Math.round(tempoTotalePassato()), atteso: ev.t });
  if ($("opt-bip").checked) {
    if ($("opt-abbassa").checked) suonaClip(ev.tipo); else SUONI[ev.tipo]();
  }
  if ($("opt-voce").checked) parla(ev.tipo === "conta" ? NUMERI[ev.n] : PAROLE[ev.tipo]);
}

// ---------------- Schermo acceso ----------------
async function chiediWakeLock() {
  if (!("wakeLock" in navigator)) return false;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    return true;
  } catch (e) { return false; }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && attivo) chiediWakeLock();
});

// ---------------- Stato delle funzioni ----------------
let statoWake = null;
function aggiornaStato() {
  const righe = [];
  const wl = "wakeLock" in navigator;
  righe.push([statoWake === false ? "no" : wl ? (statoWake ? "ok" : "forse") : "no",
    wl ? (statoWake === false ? "Schermo sempre acceso: rifiutato dal browser"
      : statoWake ? "Schermo sempre acceso: attivo" : "Schermo sempre acceso: si attiva con Inizia")
      : "Schermo sempre acceso: non supportato, alza il timeout dello schermo"]);
  righe.push(["speechSynthesis" in window ? (voceItaliana ? "ok" : "forse") : "no",
    !("speechSynthesis" in window) ? "Voce: non supportata, restano i bip"
      : voceItaliana ? `Voce italiana: ${voceItaliana.name}` : "Voce italiana: non trovata (ancora)"]);
  righe.push(["audioSession" in navigator ? "ok" : "forse",
    "audioSession" in navigator ? "Mescolare con la musica: supportato"
      : "Mescolare con la musica: non supportato, verifica con Prova audio"]);
  $("stato").innerHTML = righe.map(([c, t]) => `<li class="${c}">${t}</li>`).join("");
}

// ---------------- Tempo ----------------
function tempoTotalePassato() {
  let s = 0;
  for (let i = 0; i < idx; i++) s += fasi[i].durata;
  return s + trascorso / 1000;
}
function vaiAFase(i) {
  idx = i; trascorso = 0; emessi = new Set();
  if (idx >= fasi.length) return termina(true);
  disegna();
}
function tick() {
  const ora = performance.now();
  const dt = (ora - ultimoTick) * VELOCE;
  ultimoTick = ora;
  if (!attivo || inPausa) return;
  trascorso += dt;
  // suoni della fase corrente (salta quelli in ritardo di oltre 1,5 s, es. dopo il secondo piano)
  let f = fasi[idx];
  while (f) {
    const sec = trascorso / 1000;
    for (const ev of eventiAudio(fasi, idx)) {
      const chiave = ev.tipo + ev.t;
      if (!emessi.has(chiave) && sec >= ev.t) {
        emessi.add(chiave);
        if (sec - ev.t < 1.5) suona(ev);
      }
    }
    if (sec >= f.durata) {
      const resto = trascorso - f.durata * 1000;
      vaiAFase(idx + 1);
      if (idx >= fasi.length) return;
      trascorso = resto; f = fasi[idx];
    } else break;
  }
  disegnaTempo();
}

// ---------------- Disegno ----------------
const ETICHETTE = { lavoro: "Lavoro", pausa: "Pausa", transizione: "Preparati",
  prep: "Preparati", defaticamento: "Defaticamento" };
function disegna() {
  const f = fasi[idx];
  const e = f.ex ? esercizi[f.ex] : null;
  const sez = $("allenamento");
  sez.className = "schermata attiva " + f.tipo;
  $("a-parte").textContent = f.parte;
  $("a-posizione").textContent = f.posizione || "";
  $("a-etichetta").textContent = ETICHETTE[f.tipo];
  $("a-prossimo").classList.toggle("visibile", !!f.prossimo);
  $("a-nome").textContent = f.titolo || (e ? e.nome : "");
  $("a-nota").textContent = f.nota || "";
  $("a-disegno").innerHTML = e ? e.disegno : "";
  $("a-lato").classList.remove("visibile");
  disegnaTempo();
}
function disegnaTempo() {
  const f = fasi[idx];
  const resto = Math.max(0, Math.ceil(f.durata - trascorso / 1000));
  const s = $("a-secondi");
  s.textContent = resto >= 60 ? `${Math.floor(resto / 60)}:${String(resto % 60).padStart(2, "0")}` : resto;
  s.classList.toggle("ultimi", resto <= 5);
  const sec = trascorso / 1000;
  $("a-lato").classList.toggle("visibile", !!f.cambio_lato && sec >= f.durata / 2 && sec < f.durata / 2 + 4);
  const tot = durataTotale(fasi), fatto = tempoTotalePassato();
  $("a-barra").style.width = `${(100 * fatto / tot).toFixed(2)}%`;
  const r = Math.max(0, Math.round(tot - fatto));
  $("a-resto").textContent = `Mancano ${Math.floor(r / 60)}′${String(r % 60).padStart(2, "0")}″ alla fine`;
}
function mostra(id) {
  document.querySelectorAll(".schermata").forEach((x) => x.classList.remove("attiva"));
  $(id).classList.add("attiva");
}

// ---------------- Comandi ----------------
async function inizia() {
  sbloccaAudio();
  statoWake = await chiediWakeLock();
  aggiornaStato();
  attivo = true; inPausa = false; inizioReale = Date.now();
  $("btn-pausa").textContent = "Pausa";
  mostra("allenamento");
  vaiAFase(0);
  ultimoTick = performance.now();
  clearInterval(timer);
  timer = setInterval(tick, 100);
}
let ultimaSessione = null; // dati del timer per la schermata "dopo la seduta"
function termina(completata) {
  attivo = false; clearInterval(timer);
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  $("conferma").classList.remove("visibile");
  const { giri, tabata } = giriFatti(fasi, completata ? fasi.length : idx);
  const fine = new Date(inizioReale + (Date.now() - inizioReale) * VELOCE);
  ultimaSessione = { seduta: seduta.id, stato: completata ? "completata" : "interrotta",
    inizio: new Date(inizioReale), fine, data: oggiIso(), giri, tabata };
  location.hash = `#/dopo/${seduta.id}`;
  if (location.hash === `#/dopo/${seduta.id}`) instrada();
}
$("btn-inizia").onclick = inizia;
$("btn-pausa").onclick = () => {
  inPausa = !inPausa;
  $("btn-pausa").textContent = inPausa ? "Riprendi" : "Pausa";
  if (inPausa && "speechSynthesis" in window) speechSynthesis.cancel();
  ultimoTick = performance.now();
};
$("btn-avanti").onclick = () => vaiAFase(idx + 1);
$("btn-indietro").onclick = () => vaiAFase(trascorso > 3000 || idx === 0 ? idx : idx - 1);
$("btn-termina").onclick = () => $("conferma").classList.add("visibile");
$("btn-no").onclick = () => $("conferma").classList.remove("visibile");
$("btn-si").onclick = () => termina(false);
$("btn-prova").onclick = () => {
  sbloccaAudio();
  for (let n = 5; n >= 1; n--) setTimeout(() => suona({ tipo: "conta", n, t: -n }), (5 - n) * 1000);
  setTimeout(() => suona({ tipo: "via", t: 0 }), 5000);
};

// ---------------- Navigazione ----------------
let diario = { fatte: {}, pareri: [], richieste: [], coach: { automatico: false }, controlli: [] };
let fatte = {}; // sedute salvate nel diario
const CLAUDE = "https://claude.ai/code/project/chan_01DnZ2zZDrYf32zy12crTwhV";
function preparaTimer(id) {
  seduta = catalogo.sedute.find((s) => s.id === id);
  if (!seduta) { location.hash = "#/"; return; }
  fasi = costruisciSequenza(seduta);
  window.__fasi = fasi;
  $("i-indietro").href = `#/seduta/${id}`;
  $("i-data").textContent = seduta.data;
  $("i-titolo").textContent = seduta.titolo;
  $("i-durata").textContent = `Durata: ${fmtDurata(durataTotale(fasi))} · ${seduta.giri} giri`;
  $("i-parti").innerHTML = riepilogoParti(fasi).map((p) => `<li>${p.nome} · ${fmtDurata(p.s)}</li>`).join("");
  const audio = JSON.parse(localStorage.getItem("audio") || '{"bip":true,"voce":true,"abbassa":false}');
  $("opt-bip").checked = audio.bip; $("opt-voce").checked = audio.voce; $("opt-abbassa").checked = audio.abbassa;
  aggiornaStato();
  mostra("inizio");
}
function instrada() {
  const [, vista, id, extra] = (location.hash || "#/").split("/");
  if (attivo) {
    // durante l'allenamento il tasto indietro non chiude il timer: chiede conferma
    if (vista !== "timer" || id !== seduta.id) {
      history.replaceState(null, "", `#/timer/${seduta.id}`);
      $("conferma").classList.add("visibile");
    }
    return;
  }
  if (vista === "dopo") {
    const t = ultimaSessione?.seduta === id ? ultimaSessione : null;
    $("d-contenuto").innerHTML = vistaDopo(catalogo, id, fatte[id], t);
    collegaFormDopo();
    mostra("dopo"); window.scrollTo(0, 0);
    return;
  }
  if (vista === "impostazioni") { mostraImpostazioni(); return; }
  if (vista === "pasti" || vista === "pasto" || vista === "bevanda") { instradaCibo(vista, id, extra); return; }
  if (vista === "diario") {
    $("di-contenuto").innerHTML = vistaDiario(catalogo, diario, oggiIso());
    collegaDiario();
    mostra("diario"); return;
  }
  if (vista === "controllo") {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(id || "") ? id : oggiIso();
    $("c-contenuto").innerHTML = vistaControllo(data, diario.controlli.find((c) => c.data === data), oggiIso());
    collegaControllo();
    mostra("controllo"); window.scrollTo(0, 0); return;
  }
  if (vista === "parere") {
    $("pa-contenuto").innerHTML = vistaParere(diario, decodeURIComponent(id || ""));
    mostra("parere"); window.scrollTo(0, 0); return;
  }
  if (vista === "seduta") {
    $("s-contenuto").innerHTML = vistaScheda(catalogo, id, fatte);
    mostra("scheda"); window.scrollTo(0, 0);
  } else if (vista === "timer") {
    preparaTimer(id);
  } else {
    const v = vistaElenco(catalogo, fatte, avvisi());
    $("e-oggi").innerHTML = v.card; $("e-lista").innerHTML = v.html;
    mostra("elenco");
  }
}

// ---------------- Diario ----------------
function avvisi() {
  const a = [];
  if (!impostazioni.chiave) a.push({ testo: "Collega il diario per salvare le sedute fatte ›", link: "#/impostazioni" });
  const g = giorniAllaScadenza(oggiIso());
  if (g !== null && g <= 30) a.push({ testo: g < 0 ? "La chiave del diario è scaduta: rinnovala ›" : `La chiave del diario scade tra ${g} giorni: rinnovala ›`, link: "#/impostazioni" });
  const prom = testoPromemoria(daFare(diario.controlli, oggiIso()), oggiIso());
  if (prom) a.push({ testo: prom, link: `#/controllo/${oggiIso()}` });
  const daInviare = Object.values(fatte).filter((x) => x.da_inviare).length + fileInCoda();
  if (daInviare) a.push({ testo: `${daInviare} ${daInviare === 1 ? "voce" : "voci"} da inviare al diario: riprovo appena c'è connessione ›`, link: "#/impostazioni" });
  return a;
}
async function aggiornaDiario() {
  diario = await caricaDiario(); fatte = diario.fatte;
  window.__fatte = fatte; window.__diario = diario;
  ciboDalDiario();
  if (!attivo && (["", "#", "#/", "#/diario", "#/pasti"].includes(location.hash) || location.hash.startsWith("#/seduta/") || location.hash.startsWith("#/parere/") || location.hash.startsWith("#/pasti/"))) instrada();
}
function collegaFormDopo() {
  const form = $("f-dopo");
  const dett = () => {
    $("dolori-dett").classList.toggle("nascosto", form.dolori.value !== "si");
    $("avviso-dolore").classList.toggle("nascosto", !form.d_acuto.checked);
  };
  form.addEventListener("change", dett);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const dati = leggiFormDopo(form);
    const esito = $("esito");
    esito.className = "esito"; esito.textContent = "Salvo...";
    form.querySelector('button[type="submit"]').disabled = true;
    const r = await salva(dati);
    ultimaSessione = null;
    diario = await caricaDiario(); fatte = diario.fatte; window.__fatte = fatte; window.__ultimoSalvataggio = { dati, r };
    if (r.in_coda) {
      esito.className = "esito no";
      esito.textContent = `Salvata sul telefono, non ancora nel diario. ${r.errore || ""}`;
    } else {
      esito.className = "esito ok"; esito.textContent = "Salvata nel diario ✓";
    }
    setTimeout(() => { location.hash = `#/seduta/${dati.seduta}`; }, 1200);
  });
}
async function impostaCoach(acceso, esito) {
  esito.className = "esito"; esito.textContent = "Salvo...";
  try {
    await scriviFile("impostazioni/coach.json", { automatico: acceso, aggiornato: new Date().toISOString() },
      `Parere automatico ${acceso ? "acceso" : "spento"}`);
    diario.coach = { automatico: acceso };
    esito.className = "esito ok"; esito.textContent = acceso ? "Acceso: alle 22:40 guardo il diario." : "Spento.";
    return true;
  } catch (e) {
    esito.className = "esito no"; esito.textContent = impostazioni.chiave ? "Non salvato: serve la connessione." : "Prima collega il diario nelle impostazioni.";
    return false;
  }
}
function collegaDiario() {
  const sw = $("coach-auto");
  sw.onchange = async () => {
    const ok = await impostaCoach(sw.checked, $("parere-esito"));
    if (!ok) sw.checked = !sw.checked;
    sw.nextElementSibling.textContent = `Parere automatico la sera (22:40): ${sw.checked ? "acceso" : "spento"}`;
  };
  $("btn-parere").onclick = async () => {
    const esito = $("parere-esito"), d = new Date();
    const hhmm = `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
    const nome = `${oggiIso()}-${hhmm}`;
    const richiesta = { creata: `${oggiIso()}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}`, stato: "in attesa",
      sedute: seduteSenzaParere(fatte, diario.pareri) };
    esito.className = "esito"; esito.textContent = "Salvo la richiesta...";
    try {
      await scriviFile(`richieste/${nome}.json`, richiesta, "Richiesta di parere al coach");
    } catch (e) {
      esito.className = "esito no"; esito.textContent = impostazioni.chiave ? "Richiesta non salvata: serve la connessione." : "Prima collega il diario nelle impostazioni.";
      return;
    }
    const msg = "Coach: controlla il diario e dammi il tuo parere";
    let copiato = false;
    try { await navigator.clipboard.writeText(msg); copiato = true; } catch (e) {}
    window.__richiesta = { nome, richiesta, copiato };
    diario = await caricaDiario({ rete: false }); fatte = diario.fatte;
    $("di-contenuto").innerHTML = vistaDiario(catalogo, diario, oggiIso());
    collegaDiario();
    const e2 = $("parere-esito");
    e2.className = "esito ok";
    e2.innerHTML = (copiato ? "Richiesta salvata e messaggio copiato. " : `Richiesta salvata. Copia questo messaggio: «${msg}». `)
      + `<a class="bottone secondario" href="${CLAUDE}" target="_blank" rel="noopener">Apri Claude e incolla ›</a>`;
  };
}
function collegaControllo() {
  const form = $("f-controllo");
  // anteprime delle foto già salvate (caricate dal diario solo quando servono)
  form.querySelectorAll("img.anteprima[data-path]").forEach((img) => {
    if (img.dataset.path && impostazioni.chiave) leggiFoto(img.dataset.path).then((u) => { img.src = u; }).catch(() => {});
  });
  form.querySelectorAll('input[type="file"]').forEach((inp) => {
    inp.onchange = () => {
      const img = inp.parentElement.querySelector("img");
      if (inp.files[0]) { img.src = URL.createObjectURL(inp.files[0]); img.classList.remove("nascosto"); }
    };
  });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const esito = $("c-esito"), f = new FormData(form);
    const n = (k) => (f.get(k) === "" || f.get(k) == null ? null : Number(String(f.get(k)).replace(",", ".")));
    const data = f.get("data");
    if (!impostazioni.chiave) { esito.className = "esito no"; esito.textContent = "Prima collega il diario nelle impostazioni."; return; }
    const vecchio = diario.controlli.find((c) => c.data === data) || {};
    const foto = [...(vecchio.foto || [])];
    const bottone = form.querySelector('button[type="submit"]'); bottone.disabled = true;
    try {
      for (const lato of ["fronte", "lato", "schiena"]) {
        const file = f.get(`foto_${lato}`);
        if (!file || !file.size) continue;
        esito.className = "esito"; esito.textContent = `Riduco e salvo la foto ${lato}...`;
        const r = await riduciFoto(file);
        const path = `foto/${data}-${lato}.jpg`;
        await scriviFoto(path, r.base64, `Foto ${lato} ${data}`);
        if (!foto.includes(path)) foto.push(path);
        (window.__fotoSalvate ||= []).push({ path, larghezza: r.larghezza, altezza: r.altezza, byte: r.byte });
      }
      const test = (n("t_pieg") != null || n("t_wall") != null) ? { piegamenti: n("t_pieg"), variante: f.get("t_var") || "", wall_sit_s: n("t_wall") } : null;
      const dati = { versione: 1, data, peso_kg: n("peso"), girovita_cm: n("girovita"), foto, test, note: f.get("note") || "", salvato_il: new Date().toISOString() };
      esito.textContent = "Salvo il controllo...";
      await scriviFile(`controlli/${data}.json`, dati, `Controllo ${data}`);
      window.__ultimoControllo = dati;
      diario = await caricaDiario({ rete: false }); fatte = diario.fatte;
      esito.className = "esito ok"; esito.textContent = "Salvato nel diario ✓";
      setTimeout(() => { location.hash = "#/diario"; }, 1000);
    } catch (e) {
      esito.className = "esito no"; esito.textContent = "Non salvato: serve la connessione. Riprova.";
      bottone.disabled = false;
    }
  };
}
function mostraImpostazioni() {
  const f = $("f-imp");
  f.chiave.value = impostazioni.chiave; f.repo.value = impostazioni.repo; f.scadenza.value = impostazioni.scadenza;
  const audio = JSON.parse(localStorage.getItem("audio") || '{"bip":true,"voce":true,"abbassa":false}');
  f.coach_auto.checked = !!diario.coach.automatico;
  f.a_bip.checked = audio.bip; f.a_voce.checked = audio.voce; f.a_abbassa.checked = audio.abbassa;
  mostra("impostazioni"); window.scrollTo(0, 0);
}
$("mostra-chiave").onchange = (e) => { $("f-imp").chiave.type = e.target.checked ? "text" : "password"; };
$("f-imp").addEventListener("change", (e) => {
  const f = $("f-imp");
  if (e.target.name === "coach_auto") impostaCoach(e.target.checked, $("coach-esito")).then((ok) => { if (!ok) e.target.checked = !e.target.checked; });
  if (e.target.name?.startsWith("a_")) localStorage.setItem("audio", JSON.stringify({ bip: f.a_bip.checked, voce: f.a_voce.checked, abbassa: f.a_abbassa.checked }));
});
$("f-imp").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target, esito = $("imp-esito");
  impostazioni.chiave = f.chiave.value; impostazioni.repo = f.repo.value || impostazioni.repo; impostazioni.scadenza = f.scadenza.value;
  esito.className = "esito"; esito.textContent = "Provo la connessione...";
  const r = await provaConnessione();
  let testo = r.messaggio;
  if (r.ok) {
    const c = await inviaCoda();
    if (c.inviate) testo += ` Inviate ${c.inviate} schede in attesa.`;
    await aggiornaDiario();
    testo += ` Nel diario: ${Object.values(fatte).filter((x) => !x.da_inviare).length} sedute.`;
  }
  esito.className = "esito " + (r.ok ? "ok" : "no"); esito.textContent = testo;
});
window.addEventListener("online", async () => { await inviaCoda(); aggiornaDiario(); });


// ---------------- Pasti, bevande, acqua ----------------
const PROVA_CIBO = parametri.get("prova") === "cibo"; // solo per le prove: dati finti, niente diario
let cibo = { pasti: {}, bevande: {}, acqua: {}, abituali: [], porzioni: { voci: {} } };
window.__cibo = () => cibo;
const ciboDalDiario = () => { if (!PROVA_CIBO) cibo = diario.cibo; };
const adesso = () => new Date().toISOString();
// Ogni salvataggio va in coda e parte subito verso il diario privato; senza rete riparte da solo
function invia() {
  if (PROVA_CIBO) return;
  inviaCodaFile().then((r) => { window.__ultimoInvioCibo = r; return aggiornaDiario(); });
}
const senzaLocali = ({ anteprima, da_inviare, ...resto }) => resto;
function salvaPasto(p, foto) {
  cibo.pasti[p.id] = p;
  if (PROVA_CIBO) return;
  if (foto) mettiInCoda({ path: percorsoFoto(p), foto: true, base64: foto, messaggio: `Foto pasto ${p.id}`, salvato: adesso() });
  mettiInCoda({ path: percorsoPasto(p), dati: senzaLocali(p), messaggio: `Pasto ${p.id} (${p.stato})`, salvato: adesso() });
  invia();
}
function salvaBevande(data) {
  if (PROVA_CIBO) return;
  mettiInCoda({ path: percorsoBevande(data), dati: fileBevande(cibo, data), messaggio: `Bevande e acqua ${data}`, salvato: adesso() });
  invia();
}
function salvaQuaderno(quale) {
  if (PROVA_CIBO) return;
  if (quale === "abituali") mettiInCoda({ path: "quaderno/abituali.json", dati: { versione: 1, piatti: cibo.abituali, aggiornato: adesso() }, messaggio: "Piatti abituali", salvato: adesso() });
  else mettiInCoda({ path: "quaderno/porzioni.json", dati: cibo.porzioni, messaggio: "Quaderno delle porzioni", salvato: adesso() });
  invia();
}
const oraAdesso = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const numero = (v) => (v === "" || v == null ? null : Number(String(v).replace(",", ".")));
function instradaCibo(vista, id, extra) {
  const c = $("ci-contenuto");
  if (vista === "pasti") {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(id || "") ? id : oggiIso();
    const sed = catalogo.sedute.find((s) => s.data_iso === data);
    const ante = anteprime();
    const conAnte = { ...cibo, pasti: Object.fromEntries(Object.entries(cibo.pasti).map(([k, p]) => [k, ante[k] && !p.anteprima ? { ...p, anteprima: ante[k] } : p])) };
    c.innerHTML = vistaPasti(conAnte, data, sed);
    collegaPasti(data);
  } else if (vista === "pasto" && id === "nuovo") {
    c.innerHTML = vistaNuovoPasto(extra === "testo" ? "testo" : "foto", oggiIso(), oraAdesso(), cibo.abituali);
    collegaNuovoPasto();
  } else if (vista === "pasto") {
    const p = cibo.pasti[decodeURIComponent(id || "")];
    if (!p) { location.hash = "#/pasti"; return; }
    if (!p.anteprima && anteprime()[p.id]) p.anteprima = anteprime()[p.id];
    c.innerHTML = vistaPasto(p);
    if (p.stato !== "da stimare" && !validaStima(p).length) collegaRisultato(p);
    if (!p.anteprima && p.foto && impostazioni.chiave && !PROVA_CIBO) leggiFoto(p.foto).then((u) => {
      p.anteprima = u; const img = document.createElement("img"); img.className = "foto-pasto"; img.src = u;
      c.querySelector("h1 + p")?.after(img);
    }).catch(() => {});
  } else {
    const data = /^\d{4}-\d{2}-\d{2}$/.test(id || "") ? id : oggiIso();
    c.innerHTML = vistaBevanda(data, oraAdesso());
    collegaBevanda();
  }
  mostra("cibo"); window.scrollTo(0, 0);
}
function collegaPasti(data) {
  const bs = $("btn-stima");
  if (bs) bs.onclick = async () => {
    const esito = $("stima-esito"), d = new Date();
    const hhmm = `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
    const pasti = Object.values(cibo.pasti).filter((p) => p.stato === "da stimare" && !p.da_inviare).map((p) => p.id).sort();
    const richiesta = { versione: 1, creata: `${oggiIso()}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}`, stato: "in attesa", pasti };
    esito.className = "esito"; esito.textContent = "Salvo la richiesta...";
    try {
      await scriviFile(`richieste_stima/${oggiIso()}-${hhmm}.json`, richiesta, "Richiesta di stima dei pasti");
    } catch (e) {
      esito.className = "esito no"; esito.textContent = impostazioni.chiave ? "Richiesta non salvata: serve la connessione." : "Prima collega il diario nelle impostazioni.";
      return;
    }
    let copiato = false;
    try { await navigator.clipboard.writeText(MSG_STIMA); copiato = true; } catch (e) {}
    window.__richiestaStima = { richiesta, copiato };
    diario = await caricaDiario({ rete: false }); fatte = diario.fatte; ciboDalDiario();
    instradaCibo("pasti", data);
  };
  document.querySelectorAll("[data-acqua]").forEach((b) => b.onclick = () => {
    const ml = Math.max(0, (cibo.acqua[data]?.ml || 0) + Number(b.dataset.acqua));
    cibo.acqua[data] = { ml }; salvaBevande(data);
    instradaCibo("pasti", data);
  });
  document.querySelectorAll("[data-togli-bevanda]").forEach((b) => b.onclick = () => {
    delete cibo.bevande[b.dataset.togliBevanda]; salvaBevande(data); instradaCibo("pasti", data);
  });
}
function collegaNuovoPasto() {
  const f = $("f-pasto");
  const dett = () => $("olio-dett").classList.toggle("nascosto", f.olio.value !== "si");
  let tipoScelto = false; // finché non scegli tu, il tipo di pasto segue l'ora
  f.addEventListener("change", (e) => {
    dett();
    if (e.target.name === "tipo") tipoScelto = true;
    if (e.target.name === "ora" && !tipoScelto) f.querySelector(`[name="tipo"][value="${tipoPerOra(e.target.value)}"]`).checked = true;
    if (e.target.name === "olio_misura") f.olio_g.value = e.target.dataset.g;
    if (e.target.name === "foto" && e.target.files[0]) {
      const img = $("foto-anteprima"); img.src = URL.createObjectURL(e.target.files[0]); img.classList.remove("nascosto");
    }
  });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const d = new FormData(f), data = d.get("data"), ora = d.get("ora") || oraAdesso();
    const id = nuovoId(data, ora, cibo.pasti);
    const ab = d.get("abituale");
    let pasto, foto = null;
    if (ab != null) {
      const a = cibo.abituali[Number(ab)];
      pasto = { ...structuredClone(a), id, data, ora, tipo: d.get("tipo"), stato: "controllato", abituale: true, salvato_il: new Date().toISOString() };
    } else {
      const olio = d.get("olio");
      pasto = { versione: 1, id, data, ora, tipo: d.get("tipo"), testo: d.get("testo") || "", stato: "da stimare",
        olio: { presente: olio, ...(olio === "si" ? { misura: d.get("olio_misura"), grammi: numero(d.get("olio_g")) } : {}) },
        foto: null, salvato_il: new Date().toISOString() };
      const file = d.get("foto");
      if (file && file.size) {
        $("p-esito").textContent = "Riduco la foto...";
        const grande = await riduciFoto(file, 1092);
        const piccola = await riduciFoto(file, 320, 0.7);
        pasto.foto = percorsoFoto(pasto);
        pasto.anteprima = "data:image/jpeg;base64," + piccola.base64;
        salvaAnteprima(id, pasto.anteprima);
        foto = grande.base64;
        window.__fotoPasto = { larghezza: grande.larghezza, altezza: grande.altezza, byte: grande.byte };
      } else if (!pasto.testo) {
        $("p-esito").className = "esito no"; $("p-esito").textContent = "Serve una foto o una riga su cosa c'è."; return;
      }
    }
    salvaPasto(pasto, foto);
    location.hash = `#/pasti/${data}`;
  };
}
function collegaRisultato(p) {
  const f = $("f-risultato");
  const corr = (p.correzioni ||= {});
  const ridisegna = () => { $("ci-contenuto").innerHTML = vistaPasto(p); collegaRisultato(p); };
  f.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "olio") { p.olio = { ...p.olio, presente: t.value, grammi: p.olio?.grammi ?? 10 }; ridisegna(); return; }
    if (t.name === "olio_g") { p.olio.grammi = numero(t.value); ridisegna(); return; }
    if (t.dataset.alt) {
      const ing = p.stima.ingredienti.find((i) => i.id === t.dataset.alt), max = ing.max_scelte || 1;
      let sc = [...f.querySelectorAll(`[data-alt="${ing.id}"]:checked`)].map((x) => Number(x.value));
      if (sc.length > max) { t.checked = false; sc = sc.filter((x) => x !== Number(t.value)); }
      (corr[ing.id] ||= {}).scelte = sc; ridisegna(); return;
    }
    if (t.dataset.grammi) {
      const v = numero(t.value); const c = (corr[t.dataset.grammi] ||= {});
      if (v == null) delete c.grammi; else c.grammi = v;
      ridisegna(); return;
    }
  });
  f.querySelectorAll("[data-togli]").forEach((b) => b.onclick = () => { const c = (corr[b.dataset.togli] ||= {}); c.tolto = !c.tolto; ridisegna(); });
  $("btn-abituale").onclick = () => {
    const nome = prompt("Nome del piatto abituale", p.titolo || p.testo || "");
    if (!nome) return;
    const { id, data, ora, stato, anteprima, foto, salvato_il, ...resto } = structuredClone(p);
    const { correzioni, ...base } = resto;
    cibo.abituali.push({ ...base, correzioni, titolo: nome, olio: p.olio }); salvaQuaderno("abituali");
    $("r-esito").className = "esito ok"; $("r-esito").textContent = `Salvato tra i piatti abituali: ${nome}`;
  };
  f.onsubmit = (ev) => {
    ev.preventDefault();
    p.stato = "controllato"; p.controllato_il = new Date().toISOString(); p.totali = totaliPasto(p);
    salvaPasto(p);
    cibo.porzioni = aggiornaPorzioni(cibo.porzioni, p); salvaQuaderno("porzioni");
    location.hash = `#/pasti/${p.data}`;
  };
}
function collegaBevanda() {
  const f = $("f-bevanda"); let q = 1;
  const voce = () => BEVANDE.find((b) => b.voce === f.voce.value);
  const imposta = () => {
    const b = voce(); f.ml.value = b.ml;
    f.gradazione.value = b.gradazione ?? ""; $("b-grad-l").classList.toggle("nascosto", b.gradazione == null);
    $("b-nota").textContent = b.nota || ""; calcola();
  };
  const attuale = () => {
    const b = voce();
    return { voce: b.voce, nome: b.nome, ml: numero(f.ml.value) ?? b.ml,
      gradazione: b.gradazione == null ? null : (numero(f.gradazione.value) ?? b.gradazione), quantita: q };
  };
  const calcola = () => {
    $("b-q").textContent = q;
    const x = totaliBevanda(attuale());
    $("b-calcolo").innerHTML = `<b>${x.kcal} kcal</b> · alcol ${String(x.alcol_g).replace(".", ",")} g · ${String(x.unita).replace(".", ",")} unità`;
  };
  f.querySelectorAll("[data-q]").forEach((b) => b.onclick = () => { q = Math.max(1, q + Number(b.dataset.q)); calcola(); });
  f.addEventListener("change", (e) => { if (e.target.name === "voce") imposta(); else calcola(); });
  f.addEventListener("input", calcola);
  imposta();
  f.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(f), data = d.get("data"), ora = d.get("ora") || oraAdesso();
    const id = "b-" + nuovoId(data, ora, Object.fromEntries(Object.keys(cibo.bevande).map((k) => [k.slice(2), 1])));
    const b = attuale();
    if (b.gradazione == null) delete b.gradazione;
    cibo.bevande[id] = { versione: 1, id, data, ora, occasione: d.get("occasione"), ...b, ...totaliBevanda(attuale()), salvato_il: adesso() };
    salvaBevande(data);
    location.hash = `#/pasti/${data}`;
  };
}

// ---------------- Avvio ----------------
async function avvia() {
  catalogo = await (await fetch("sedute.json")).json();
  esercizi = catalogo.esercizi;
  const vecchio = parametri.get("seduta"); // indirizzo della versione di prova
  if (vecchio && !location.hash) location.hash = `#/timer/${vecchio}`;
  if ("speechSynthesis" in window) {
    cercaVoce();
    speechSynthesis.addEventListener?.("voiceschanged", cercaVoce);
  }
  window.addEventListener("hashchange", instrada);
  if (PROVA_CIBO) cibo = structuredClone(DATI_PROVA);
  diario = await caricaDiario({ rete: false }); fatte = diario.fatte; window.__diario = diario; // prima la copia locale, poi GitHub
  ciboDalDiario();
  window.__fatte = fatte;
  instrada();
  window.__pronto = true;
  inviaCoda().then(aggiornaDiario);
}
avvia();
