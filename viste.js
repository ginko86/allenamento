import { previsto, daFare, testoPromemoria, riepilogoControlli } from "./controlli.js";
// Elenco delle sedute e scheda della seduta
import { costruisciSequenza, durataTotale, riepilogoParti, fmtDurata, statoSeduta, eserciziSeduta } from "./sequenza.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
export function dataBreve(iso) {
  const d = new Date(iso + "T12:00:00");
  return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`;
}
export function oggiIso() {
  const forzata = new URLSearchParams(location.search).get("oggi"); // solo per le prove
  if (forzata) return forzata;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const durata = (s) => fmtDurata(durataTotale(costruisciSequenza(s)));

export function vistaElenco(catalogo, fatte = {}, avvisi = []) {
  const oggi = oggiIso();
  const sedute = [...catalogo.sedute].sort((a, b) => a.data_iso.localeCompare(b.data_iso));
  const diOggi = sedute.find((s) => s.data_iso === oggi);
  const prossima = diOggi || sedute.find((s) => s.data_iso > oggi);
  let card = `<div class="oggi-card"><div class="etich">Nessuna seduta in programma</div></div>`;
  if (prossima) {
    const fatta = fatte[prossima.id];
    card = `<div class="oggi-card">
      <div class="etich">${diOggi ? "Oggi" : "Oggi riposo · prossima " + dataBreve(prossima.data_iso)}${fatta ? " · fatta ✓" : ""}</div>
      <h2>${esc(prossima.titolo)}</h2>
      <div>${durata(prossima)} · settimana ${prossima.settimana}</div>
      <a class="bottone primario" href="#/timer/${prossima.id}">Avvia</a>
      <a class="bottone secondario" href="#/seduta/${prossima.id}">Vedi la scheda</a>
    </div>`;
  }
  let html = "", sett = null;
  for (const s of sedute) {
    if (s.settimana !== sett) { sett = s.settimana; html += `<div class="settimana">Settimana ${sett}</div>`; }
    const st = statoSeduta(s, oggi, fatte);
    const f = fatte[s.id];
    const quando = (f && f.data_vera && f.data_vera !== s.data_iso ? ` · fatta ${dataBreve(f.data_vera)}` : "")
      + (f?.stato === "interrotta" ? " · interrotta" : "") + (f?.da_inviare ? " · da inviare" : "");
    html += `<a class="riga ${st}" href="#/seduta/${s.id}" data-id="${s.id}" data-stato="${st}">
      <span class="lettera">${s.tipo}</span>
      <span class="testo"><span class="d">${dataBreve(s.data_iso)}${quando}</span><span class="t">${esc(s.titolo.split(" · ")[1] || s.titolo)}</span></span>
      <span class="min">${durata(s)}</span></a>`;
  }
  card = avvisi.map((a) => `<a class="avviso" href="${a.link}">${a.testo}</a>`).join("") + card;
  return { card, html };
}

function carta(es, k, tempo, nota) {
  const e = es[k];
  const extra = [["Errori frequenti", e.errori], ["Più facile", e.facile], ["Più difficile", e.difficile]]
    .filter(([, v]) => v).map(([t, v]) => `<dt>${t}</dt><dd>${esc(v)}</dd>`).join("");
  return `<div class="carta">
    <div class="pic">${e.disegno}</div>
    <div class="n">${esc(e.nome)}</div>
    <div class="tm">${tempo}${nota ? " · " + esc(nota) : ""}</div>
    <div class="come">${e.come}</div>
    ${extra ? `<details><summary>Errori e varianti</summary><dl>${extra}</dl></details>` : ""}
  </div>`;
}

export function vistaScheda(catalogo, id, fatte = {}) {
  const s = catalogo.sedute.find((x) => x.id === id);
  if (!s) return `<p>Seduta non trovata.</p>`;
  const es = catalogo.esercizi;
  const fasi = costruisciSequenza(s);
  const parti = riepilogoParti(fasi).map((p) => `<span>${esc(p.nome.split(" · ")[0])} ${fmtDurata(p.s)}</span>`).join("");
  let corpo = "";
  if (s.tipo === "M") {
    corpo = `<section class="blocco"><h2>Stazioni</h2><p class="sotto">${s.giri} giri · 40 s lavoro, 20 s pausa, in quest'ordine</p>
      ${s.stazioni.map((x) => carta(es, x.ex, "40 s", "lento, controllato")).join("")}</section>`;
  } else {
    corpo += `<section class="blocco"><h2>Riscaldamento</h2><p class="sotto">5 movimenti da 40 s, 20 s di pausa</p>
      <ol class="risc">${s.riscaldamento.map((r) => `<li><b>${esc(r.nome)}</b>${r.nota ? ": " + esc(r.nota) : ""}</li>`).join("")}</ol></section>`;
    s.blocchi.forEach((b, bi) => {
      corpo += `<section class="blocco"><h2>${esc(b.nome)}</h2>
        <p class="sotto">${s.giri} giri · ${b.pausa_giri} s di pausa tra un giro e l'altro</p>
        ${b.stazioni.map((x) => carta(es, x.ex, `${x.lavoro} s lavoro, ${x.pausa} s pausa`, x.nota)).join("")}</section>`;
    });
    corpo += `<section class="blocco"><h2>Finisher Tabata</h2><p class="sotto">8 round: 20 s lavoro, 10 s pausa, alternando · qualità prima della velocità</p>
      ${s.tabata.map((t) => carta(es, t.ex, "20 s", t.round)).join("")}</section>
      <section class="blocco"><h2>Defaticamento</h2><p class="sotto">3′30″ · respirazione lenta e allungamento di quadricipiti, glutei e petto</p></section>`;
  }
  const fatta = fatte[s.id];
  return `
    <div class="data">${esc(s.data)}${fatta ? " · fatta ✓" : ""}</div>
    <h1>${esc(s.titolo)}</h1>
    <div class="sett">Settimana ${s.settimana} di 4 · ${s.giri} giri · ${fmtDurata(durataTotale(fasi))}</div>
    ${riassuntoNote(fatta)}
    <p class="nota-sett">${esc(s.nota)}</p>
    <div class="flusso">${parti}</div>
    ${corpo}
    <p class="fermati"><b>Fermati subito</b> se senti un dolore acuto o localizzato a ginocchio, schiena o spalla, un formicolio, un capogiro o un dolore al petto. Se il disturbo dura oltre pochi giorni, parlane con un medico.</p>
    <div class="azioni">
      <a class="bottone primario" href="#/timer/${s.id}">Avvia timer</a>
      <div class="riga2">
        <a class="bottone secondario" href="pdf/${s.id}.pdf" download>Scarica PDF</a>
        <a class="bottone secondario" href="#/dopo/${s.id}">${fatta ? "Modifica le note" : "Segna come fatta"}</a>
      </div>
    </div>`;
}

// ---------------- Dopo la seduta ----------------
const ora = (d) => d ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "";

// base: scheda già salvata, oppure dati del timer ({ inizio, fine, stato, giri, tabata })
export function vistaDopo(catalogo, id, salvata, timer) {
  const s = catalogo.sedute.find((x) => x.id === id);
  if (!s) return `<p>Seduta non trovata.</p>`;
  const es = catalogo.esercizi;
  const d = salvata || {};
  const stato = timer?.stato || d.stato || "segnata";
  const giri = timer?.giri || d.giri || Object.fromEntries((s.tipo === "M" ? ["Mobilità"] : s.blocchi.map((b) => b.nome)).map((n) => [n, s.giri]));
  const tabata = timer ? timer.tabata : (d.tabata ?? (s.tipo === "M" ? null : true));
  const titolo = { completata: "Seduta completata", interrotta: "Seduta interrotta", segnata: "Segna come fatta" }[stato];
  const fatica = Array.from({ length: 10 }, (_, i) => i + 1).map((n) =>
    `<label class="num"><input type="radio" name="fatica" value="${n}" ${d.fatica === n ? "checked" : ""}><span>${n}</span></label>`).join("");
  const dol = d.dolori || {};
  const righeEs = eserciziSeduta(s).map((k) => {
    const n = es[k].nome;
    const f = (d.troppo_facili || []).includes(n), df = (d.troppo_difficili || []).includes(n);
    return `<div class="es-riga"><span>${esc(n)}</span>
      <label class="chip"><input type="checkbox" name="facile" value="${esc(n)}" ${f ? "checked" : ""}><span>facile</span></label>
      <label class="chip"><input type="checkbox" name="difficile" value="${esc(n)}" ${df ? "checked" : ""}><span>difficile</span></label></div>`;
  }).join("");
  const t = d.test || {};
  const test = s.test ? `<fieldset><legend>Test facoltativi</legend>
      <label>Piegamenti massimi con tecnica pulita <input type="number" inputmode="numeric" name="t_pieg" min="0" value="${t.piegamenti ?? ""}"></label>
      <label>Variante dei piegamenti <input type="text" name="t_var" value="${esc(t.variante ?? "")}" placeholder="es. mani sul tavolo"></label>
      <label>Wall sit, secondi massimi <input type="number" inputmode="numeric" name="t_wall" min="0" value="${t.wall_sit_s ?? ""}"></label>
    </fieldset>` : "";
  return `
  <a class="indietro" href="#/seduta/${id}">‹ Scheda</a>
  <h1>${titolo}</h1>
  <div class="data">${esc(s.titolo)} · prevista ${dataBreve(s.data_iso)}</div>
  <form id="f-dopo" data-id="${id}" data-stato="${stato}" data-prevista="${s.data_iso}">
    <fieldset><legend>Quando</legend>
      <label>Data <input type="date" name="data_vera" value="${d.data_vera || timer?.data || oggiIso()}" required></label>
      <div class="due"><label>Inizio <input type="time" name="inizio" value="${timer ? ora(timer.inizio) : d.inizio || ""}"></label>
      <label>Fine <input type="time" name="fine" value="${timer ? ora(timer.fine) : d.fine || ""}"></label></div>
    </fieldset>
    <fieldset><legend>Giri fatti</legend>
      ${Object.entries(giri).map(([n, v]) => `<label class="riga-giri"><span>${esc(n)}</span> <input type="number" inputmode="numeric" name="giri" data-blocco="${esc(n)}" min="0" max="${s.giri}" value="${v}"> di ${s.giri}</label>`).join("")}
      ${tabata === null ? "" : `<label class="chip largo"><input type="checkbox" name="tabata" ${tabata ? "checked" : ""}><span>Tabata fatta</span></label>`}
    </fieldset>
    <fieldset><legend>Fatica (1-10)</legend><div class="fatica">${fatica}</div></fieldset>
    <fieldset><legend>Dolori muscolari o articolari</legend>
      <div class="due"><label class="chip largo"><input type="radio" name="dolori" value="no" ${dol.presenti ? "" : "checked"}><span>No</span></label>
      <label class="chip largo"><input type="radio" name="dolori" value="si" ${dol.presenti ? "checked" : ""}><span>Sì</span></label></div>
      <div id="dolori-dett" class="${dol.presenti ? "" : "nascosto"}">
        <label>Dove <input type="text" name="d_dove" value="${esc(dol.dove || "")}" placeholder="es. ginocchio destro"></label>
        <label>Quanto forte (1-10) <input type="number" inputmode="numeric" name="d_int" min="1" max="10" value="${dol.intensita ?? ""}"></label>
        <label>Quando <select name="d_quando">${["durante", "dopo", "durante e dopo"].map((q) => `<option ${dol.quando === q ? "selected" : ""}>${q}</option>`).join("")}</select></label>
        <label class="chip largo"><input type="checkbox" name="d_acuto" ${dol.acuto_articolare ? "checked" : ""}><span>Dolore acuto o a un'articolazione</span></label>
        <p id="avviso-dolore" class="fermati ${dol.acuto_articolare ? "" : "nascosto"}"><b>Fermati</b> con l'esercizio che lo provoca. Non è una diagnosi: se il disturbo dura oltre pochi giorni, parlane con un medico.</p>
      </div>
    </fieldset>
    <fieldset><legend>Esercizi troppo facili o troppo difficili</legend>${righeEs}
      <label>Altro <input type="text" name="es_note" value="${esc(d.esercizi_note || "")}"></label></fieldset>
    ${test}
    <fieldset><legend>Note</legend><textarea name="note" rows="4">${esc(d.note || "")}</textarea></fieldset>
    <div class="azioni"><button class="primario" type="submit">Salva nel diario</button><p id="esito" class="esito"></p></div>
  </form>`;
}

export function leggiFormDopo(form) {
  const f = new FormData(form), v = (n) => f.get(n);
  const num = (n) => (v(n) === "" || v(n) == null ? null : Number(v(n)));
  const giri = {};
  form.querySelectorAll('input[name="giri"]').forEach((i) => { giri[i.dataset.blocco] = Number(i.value || 0); });
  const presenti = v("dolori") === "si";
  const dati = {
    versione: 1, seduta: form.dataset.id, data_prevista: form.dataset.prevista, data_vera: v("data_vera"),
    stato: form.dataset.stato, inizio: v("inizio") || null, fine: v("fine") || null, giri,
    tabata: form.querySelector('input[name="tabata"]') ? !!v("tabata") : null,
    fatica: num("fatica"),
    dolori: presenti ? { presenti, dove: v("d_dove"), intensita: num("d_int"), quando: v("d_quando"), acuto_articolare: !!v("d_acuto") } : { presenti: false },
    troppo_facili: f.getAll("facile"), troppo_difficili: f.getAll("difficile"), esercizi_note: v("es_note") || "",
    test: form.querySelector('[name="t_pieg"]') ? { piegamenti: num("t_pieg"), variante: v("t_var") || "", wall_sit_s: num("t_wall") } : null,
    note: v("note") || "", salvata_il: new Date().toISOString(),
  };
  return dati;
}

export function riassuntoNote(d) {
  if (!d) return "";
  const r = [];
  r.push(`<b>${d.stato === "interrotta" ? "Interrotta" : "Fatta"}</b> ${dataBreve(d.data_vera)}${d.inizio ? ` · ${d.inizio}${d.fine ? "–" + d.fine : ""}` : ""}${d.da_inviare ? " · <i>da inviare</i>" : ""}`);
  r.push(`Giri: ${Object.entries(d.giri || {}).map(([n, g]) => `${esc(n.split(" · ")[0])} ${g}`).join(", ")}${d.tabata === null || d.tabata === undefined ? "" : d.tabata ? " · Tabata sì" : " · Tabata no"}`);
  if (d.fatica) r.push(`Fatica ${d.fatica}/10`);
  r.push(d.dolori?.presenti ? `Dolori: ${esc(d.dolori.dove)} ${d.dolori.intensita ?? ""}/10, ${esc(d.dolori.quando)}${d.dolori.acuto_articolare ? " (acuto/articolare)" : ""}` : "Dolori: nessuno");
  if (d.troppo_facili?.length) r.push(`Troppo facili: ${esc(d.troppo_facili.join(", "))}`);
  if (d.troppo_difficili?.length) r.push(`Troppo difficili: ${esc(d.troppo_difficili.join(", "))}`);
  if (d.test && (d.test.piegamenti != null || d.test.wall_sit_s != null)) r.push(`Test: piegamenti ${d.test.piegamenti ?? "—"} ${esc(d.test.variante)}, wall sit ${d.test.wall_sit_s ?? "—"} s`);
  if (d.note) r.push(`Note: ${esc(d.note)}`);
  return `<div class="mie-note"><h2>Le tue note</h2>${r.map((x) => `<p>${x}</p>`).join("")}</div>`;
}

// ---------------- Diario e pareri ----------------
const giorni = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);

export function riepilogoDiario(catalogo, fatte, oggi) {
  const previste = catalogo.sedute.filter((s) => s.data_iso <= oggi);
  const voci = Object.values(fatte).sort((a, b) => (a.data_vera || "").localeCompare(b.data_vera || ""));
  const fatteFinora = previste.filter((s) => fatte[s.id]).length;
  const conFatica = voci.filter((v) => v.fatica).slice(-5);
  const media = conFatica.length ? +(conFatica.reduce((a, v) => a + v.fatica, 0) / conFatica.length).toFixed(1) : null;
  const dolori = voci.filter((v) => v.dolori?.presenti);
  const ultima = voci.length ? voci[voci.length - 1].data_vera : null;
  return { fatte: fatteFinora, previste: previste.length, fatica_media: media, n_fatica: conFatica.length,
    dolori: dolori.length, ultimo_dolore: dolori[dolori.length - 1] || null,
    giorni_ultima: ultima ? giorni(ultima, oggi) : null };
}

// Sedute non ancora coperte da un parere
export function seduteSenzaParere(fatte, pareri) {
  const coperte = new Set(pareri.flatMap((p) => p.sedute));
  return Object.values(fatte).filter((v) => !v.da_inviare && !coperte.has(v.seduta)).map((v) => v.seduta).sort();
}

export function vistaDiario(catalogo, diario, oggi) {
  const { fatte, pareri, richieste, coach } = diario;
  const r = riepilogoDiario(catalogo, fatte, oggi);
  const titolo = (id) => catalogo.sedute.find((s) => s.id === id);
  const voci = [];
  for (const v of Object.values(fatte)) {
    const s = titolo(v.seduta);
    voci.push({ data: v.data_vera, ord: 1, html: `<a class="voce seduta" href="#/seduta/${v.seduta}" data-tipo="seduta" data-id="${v.seduta}">
      <span class="lettera">${s?.tipo || "?"}</span>
      <span class="testo"><span class="d">${dataBreve(v.data_vera)}${v.data_vera !== v.data_prevista ? ` (prevista ${dataBreve(v.data_prevista)})` : ""}${v.da_inviare ? " · da inviare" : ""}</span>
      <span class="t">${esc(s ? s.titolo.split(" · ")[1] : v.seduta)}</span>
      <span class="d">${v.stato === "interrotta" ? "interrotta" : v.stato === "segnata" ? "segnata a mano" : "completata"}${v.fatica ? ` · fatica ${v.fatica}/10` : ""}${v.dolori?.presenti ? ` · <b class="warn">⚠ dolore ${esc(v.dolori.dove)}</b>` : ""}</span></span></a>` });
  }
  for (const p of pareri) voci.push({ data: p.data, ord: 2, html: `<a class="voce parere" href="#/parere/${encodeURIComponent(p.nome)}" data-tipo="parere">
      <span class="lettera">🧑‍🏫</span><span class="testo"><span class="d">Parere del coach · ${dataBreve(p.data)}</span>
      <span class="t2">${esc(p.primaRiga)}</span></span></a>` });
  for (const q of richieste.filter((x) => x.stato !== "evasa")) voci.push({ data: q.creata.slice(0, 10), ord: 3, html: `<div class="voce attesa" data-tipo="richiesta">
      <span class="lettera">⏳</span><span class="testo"><span class="d">Parere richiesto ${dataBreve(q.creata.slice(0, 10))}</span>
      <span class="t2">In attesa · ${q.sedute.length} ${q.sedute.length === 1 ? "seduta" : "sedute"}</span></span></div>` });
  const ctrl = blocchiControlliDiario(diario.controlli || [], oggi);
  voci.push(...ctrl.voci);
  voci.sort((a, b) => b.data.localeCompare(a.data) || b.ord - a.ord);
  const nuove = seduteSenzaParere(fatte, pareri);
  const inAttesa = richieste.some((x) => x.stato !== "evasa");
  return `
  <a class="indietro" href="#/">‹ Elenco</a>
  <h1>Diario</h1>
  <div class="riepilogo">
    <div><b>${r.fatte} su ${r.previste}</b><span>sedute fatte finora</span></div>
    <div><b>${r.fatica_media ?? "—"}</b><span>fatica media${r.n_fatica ? ` (ultime ${r.n_fatica})` : ""}</span></div>
    <div><b>${r.dolori}</b><span>dolori segnalati${r.ultimo_dolore ? `<br>ultimo: ${esc(r.ultimo_dolore.dolori.dove)}, ${dataBreve(r.ultimo_dolore.data_vera)}` : ""}</span></div>
    <div><b>${r.giorni_ultima ?? "—"}</b><span>giorni dall'ultima</span></div>
  </div>
  <h2 class="sez">Controlli</h2>
  ${ctrl.riep}
  <h2 class="sez">Coach</h2>
  <label class="chip largo interruttore-coach"><input type="checkbox" id="coach-auto" ${coach.automatico ? "checked" : ""}><span>Parere automatico la sera (22:40): ${coach.automatico ? "acceso" : "spento"}</span></label>
  <div class="fila">${voci.map((v) => v.html).join("") || `<p class="mini">Ancora nessuna seduta nel diario.</p>`}</div>
  <div class="azioni">
    <button id="btn-parere" class="primario" ${nuove.length && !inAttesa ? "" : "disabled"}>Chiedi il parere del coach${nuove.length ? ` (${nuove.length})` : ""}</button>
    <p id="parere-esito" class="esito">${inAttesa ? `Richiesta già inviata: incolla in Claude «Coach: controlla il diario e dammi il tuo parere». <a class="bottone secondario" href="https://claude.ai/code/project/chan_01DnZ2zZDrYf32zy12crTwhV" target="_blank" rel="noopener">Apri Claude ›</a>` : nuove.length ? "" : "Nessuna seduta nuova da guardare."}</p>
  </div>`;
}

// Markdown semplice: titoli, elenchi, grassetto, corsivo, link
function md(testo) {
  const inl = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\W)_(.+?)_(?=\W|$)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let lista = null;
  const chiudi = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const r of testo.split("\n")) {
    let m;
    if ((m = r.match(/^(#{1,3})\s+(.*)/))) { chiudi(); out.push(`<h${m[1].length + 1}>${inl(m[2])}</h${m[1].length + 1}>`); }
    else if ((m = r.match(/^\s*[-*]\s+(.*)/))) { if (lista !== "ul") { chiudi(); out.push("<ul>"); lista = "ul"; } out.push(`<li>${inl(m[1])}</li>`); }
    else if ((m = r.match(/^\s*\d+\.\s+(.*)/))) { if (lista !== "ol") { chiudi(); out.push("<ol>"); lista = "ol"; } out.push(`<li>${inl(m[1])}</li>`); }
    else if (!r.trim()) chiudi();
    else { chiudi(); out.push(`<p>${inl(r)}</p>`); }
  }
  chiudi();
  return out.join("");
}

export function vistaParere(diario, nome) {
  const p = diario.pareri.find((x) => x.nome === nome);
  if (!p) return `<a class="indietro" href="#/diario">‹ Diario</a><p>Parere non trovato.</p>`;
  return `<a class="indietro" href="#/diario">‹ Diario</a>
    <div class="data">Parere del coach · ${dataBreve(p.data)}${p.sedute.length ? ` · ${p.sedute.length} ${p.sedute.length === 1 ? "seduta" : "sedute"}` : ""}</div>
    <article class="parere-testo">${md(p.corpo)}</article>`;
}

// ---------------- Controlli periodici ----------------
export { daFare, testoPromemoria };
const num1 = (x) => (x == null ? "—" : String(x).replace(".", ","));

export function vistaControllo(data, esistente, oggi) {
  const c = esistente || {};
  const p = previsto(data);
  const badge = (v) => (p[v] ? ` <span class="badge-prev">previsto oggi</span>` : "");
  const t = c.test || {};
  const lati = ["fronte", "lato", "schiena"];
  const foto = lati.map((l) => {
    const path = (c.foto || []).find((f) => f.endsWith(`-${l}.jpg`));
    return `<label class="foto-campo"><span>${l[0].toUpperCase() + l.slice(1)}</span>
      <img class="anteprima ${path ? "" : "nascosto"}" data-path="${path || ""}" alt="">
      <input type="file" accept="image/*" capture="environment" name="foto_${l}">
      <small>${path ? "già salvata: scegline un'altra per sostituirla" : "scatta o scegli dalla galleria"}</small></label>`;
  }).join("");
  return `
  <a class="indietro" href="#/diario">‹ Diario</a>
  <h1>Controllo</h1>
  <form id="f-controllo">
    <fieldset><legend>Data</legend><input type="date" name="data" value="${data}" max="${oggi}" required></fieldset>
    <fieldset><legend>Peso${badge("peso")}</legend>
      <p class="mini">Appena alzato, dopo il bagno, prima di colazione, stessa bilancia.</p>
      <label>Chili <input type="number" inputmode="decimal" step="0.1" min="30" max="200" name="peso" value="${c.peso_kg ?? ""}"></label></fieldset>
    <fieldset><legend>Girovita${badge("girovita")}</legend>
      <p class="mini">Metro all'altezza dell'ombelico, a fine espirazione, senza stringere.</p>
      <label>Centimetri <input type="number" inputmode="decimal" step="0.5" min="40" max="200" name="girovita" value="${c.girovita_cm ?? ""}"></label></fieldset>
    <fieldset><legend>Foto${badge("foto")}</legend>
      <p class="mini">Stessa stanza, luce, distanza e ora ogni volta. L'app le riduce prima di salvarle nel diario privato.</p>
      <div class="foto-griglia">${foto}</div></fieldset>
    <fieldset><legend>Test di forza${badge("test")}</legend>
      <label>Piegamenti massimi con tecnica pulita <input type="number" inputmode="numeric" name="t_pieg" min="0" value="${t.piegamenti ?? ""}"></label>
      <label>Variante dei piegamenti <input type="text" name="t_var" value="${esc(t.variante ?? "")}" placeholder="es. mani sul tavolo"></label>
      <label>Wall sit, secondi massimi <input type="number" inputmode="numeric" name="t_wall" min="0" value="${t.wall_sit_s ?? ""}"></label></fieldset>
    <fieldset><legend>Note</legend><textarea name="note" rows="2">${esc(c.note || "")}</textarea></fieldset>
    <div class="azioni"><button class="primario" type="submit">Salva il controllo</button><p id="c-esito" class="esito"></p></div>
  </form>`;
}

export function blocchiControlliDiario(controlli, oggi) {
  const r = riepilogoControlli(controlli);
  const prom = testoPromemoria(daFare(controlli, oggi), oggi);
  const riep = `<div class="riepilogo">
    <div><b>${r.peso ? num1(r.peso.peso_kg) + " kg" : "—"}</b><span>ultimo peso${r.peso ? ` · ${dataBreve(r.peso.data)}` : ""}</span></div>
    <div><b>${r.media4 != null ? num1(r.media4) + " kg" : "—"}</b><span>${r.n_media > 1 ? `media ultime ${r.n_media} pesate` : r.n_media === 1 ? "media (1 pesata finora)" : "media delle ultime 4 pesate"}</span></div>
    <div><b>${r.girovita ? num1(r.girovita.girovita_cm) + " cm" : "—"}</b><span>girovita${r.girovita ? ` · ${dataBreve(r.girovita.data)}` : ""}</span></div>
    <div><b>${r.foto ? dataBreve(r.foto.data) : "—"}</b><span>ultime foto</span></div>
  </div>
  ${prom ? `<a class="avviso" href="#/controllo/${oggi}">${prom}</a>` : ""}
  <a class="bottone secondario" href="#/controllo/${oggi}">+ Nuovo controllo</a>`;
  const voci = controlli.map((c) => ({ data: c.data, ord: 0, html: `<a class="voce controllo" href="#/controllo/${c.data}" data-tipo="controllo">
    <span class="lettera">⚖</span><span class="testo"><span class="d">Controllo · ${dataBreve(c.data)}</span>
    <span class="t2">${[c.peso_kg != null ? `${num1(c.peso_kg)} kg` : "", c.girovita_cm != null ? `girovita ${num1(c.girovita_cm)} cm` : "",
      (c.foto || []).length ? `${c.foto.length} foto` : "", c.test ? "test" : ""].filter(Boolean).join(" · ")}</span></span></a>` }));
  return { riep, voci };
}
