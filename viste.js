// Elenco delle sedute e scheda della seduta
import { costruisciSequenza, durataTotale, riepilogoParti, fmtDurata, statoSeduta } from "./sequenza.js";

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

export function vistaElenco(catalogo, fatte = {}) {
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
    const quando = f && f.data_vera && f.data_vera !== s.data_iso ? ` · fatta ${dataBreve(f.data_vera)}` : "";
    html += `<a class="riga ${st}" href="#/seduta/${s.id}" data-id="${s.id}" data-stato="${st}">
      <span class="lettera">${s.tipo}</span>
      <span class="testo"><span class="d">${dataBreve(s.data_iso)}${quando}</span><span class="t">${esc(s.titolo.split(" · ")[1] || s.titolo)}</span></span>
      <span class="min">${durata(s)}</span></a>`;
  }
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
    <p class="nota-sett">${esc(s.nota)}</p>
    <div class="flusso">${parti}</div>
    ${corpo}
    <p class="fermati"><b>Fermati subito</b> se senti un dolore acuto o localizzato a ginocchio, schiena o spalla, un formicolio, un capogiro o un dolore al petto. Se il disturbo dura oltre pochi giorni, parlane con un medico.</p>
    <div class="azioni">
      <a class="bottone primario" href="#/timer/${s.id}">Avvia timer</a>
      <div class="riga2">
        <a class="bottone secondario" href="pdf/${s.id}.pdf" download>Scarica PDF</a>
        <a class="bottone secondario disattivo" title="Arriva con il diario">Segna come fatta</a>
      </div>
    </div>`;
}
