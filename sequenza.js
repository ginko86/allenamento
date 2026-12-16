// Costruisce l'elenco delle fasi di una seduta a partire dal catalogo.
// Funzione pura: la usa l'app e la usano i test (node).

export const PREPARATI = 10;     // secondi prima del primo esercizio
export const TRANSIZIONE = 60;   // secondi tra una parte e l'altra
export const DEFATICAMENTO = 210; // 3'30"
export const TABATA = { round: 8, lavoro: 20, pausa: 10 };

// tipo: prep | lavoro | pausa | transizione | defaticamento
function fase(tipo, durata, campi) {
  return { tipo, durata, ...campi };
}

export function costruisciSequenza(seduta) {
  if (seduta.tipo === "M") return sequenzaM(seduta);
  const f = [];
  const risc = seduta.riscaldamento;
  const b1 = seduta.blocchi[0].stazioni[0];

  f.push(fase("prep", PREPARATI, { parte: "Preparati", titolo: risc[0].nome,
    ex: risc[0].ex, nota: risc[0].nota, prossimo: true }));

  // Riscaldamento: 5 movimenti da 40 s, 20 s di pausa tra uno e l'altro
  risc.forEach((r, i) => {
    f.push(fase("lavoro", r.lavoro, { parte: "Riscaldamento",
      posizione: `${i + 1} di ${risc.length}`, titolo: r.nome, ex: r.ex,
      nota: r.nota, cambio_lato: r.cambio_lato }));
    if (i < risc.length - 1) {
      const n = risc[i + 1];
      f.push(fase("pausa", 20, { parte: "Riscaldamento", posizione: "pausa",
        titolo: n.nome, ex: n.ex, nota: n.nota, prossimo: true }));
    }
  });

  seduta.blocchi.forEach((b, bi) => {
    const primo = b.stazioni[0];
    f.push(fase("transizione", TRANSIZIONE, { parte: `Prepara il ${b.nome.split(" · ")[0]}`,
      titolo: null, ex: primo.ex, nota: primo.nota, prossimo: true, blocco: b.nome }));
    for (let g = 1; g <= seduta.giri; g++) {
      b.stazioni.forEach((s, si) => {
        const ultimaStazione = si === b.stazioni.length - 1;
        f.push(fase("lavoro", s.lavoro, { parte: b.nome,
          posizione: `giro ${g} di ${seduta.giri} · stazione ${si + 1} di ${b.stazioni.length}`,
          ex: s.ex, nota: s.nota, cambio_lato: s.cambio_lato, blocco: b.nome, fine_giro: ultimaStazione }));
        if (!ultimaStazione) {
          const n = b.stazioni[si + 1];
          f.push(fase("pausa", s.pausa, { parte: b.nome, posizione: `giro ${g} · pausa`,
            ex: n.ex, nota: n.nota, prossimo: true }));
        } else if (g < seduta.giri) {
          // una sola pausa tra i giri (90 s / 60 s), al posto di quella della stazione
          f.push(fase("pausa", b.pausa_giri, { parte: b.nome,
            posizione: `pausa tra i giri · poi giro ${g + 1}`,
            ex: primo.ex, nota: primo.nota, prossimo: true }));
        }
      });
    }
  });

  // Tabata: 8 round 20/10, esercizi alternati (dispari il primo, pari il secondo)
  const tab = seduta.tabata;
  f.push(fase("transizione", TRANSIZIONE, { parte: "Prepara la Tabata",
    ex: tab[0].ex, nota: "round 1, 3, 5, 7", prossimo: true }));
  for (let r = 1; r <= TABATA.round; r++) {
    const t = tab[(r - 1) % tab.length];
    f.push(fase("lavoro", TABATA.lavoro, { parte: "Tabata",
      posizione: `round ${r} di ${TABATA.round}`, ex: t.ex,
      nota: "qualità prima della velocità", tabata_fine: r === TABATA.round }));
    if (r < TABATA.round) {
      const n = tab[r % tab.length];
      f.push(fase("pausa", TABATA.pausa, { parte: "Tabata",
        posizione: `pausa · poi round ${r + 1}`, ex: n.ex, nota: "", prossimo: true }));
    }
  }

  f.push(fase("defaticamento", DEFATICAMENTO, { parte: "Defaticamento",
    titolo: "Defaticamento",
    nota: "Respirazione lenta e allungamento di quadricipiti, glutei e petto." }));
  return f;
}

function sequenzaM(seduta) {
  const f = [];
  const st = seduta.stazioni;
  f.push(fase("prep", PREPARATI, { parte: "Preparati", ex: st[0].ex, nota: "", prossimo: true }));
  for (let g = 1; g <= seduta.giri; g++) {
    st.forEach((s, si) => {
      f.push(fase("lavoro", s.lavoro, { parte: "Mobilità",
        posizione: `giro ${g} di ${seduta.giri} · stazione ${si + 1} di ${st.length}`,
        ex: s.ex, nota: "lento, controllato", blocco: "Mobilità", fine_giro: si === st.length - 1 }));
      const ultima = g === seduta.giri && si === st.length - 1;
      if (!ultima) {
        const n = st[(si + 1) % st.length];
        f.push(fase("pausa", s.pausa, { parte: "Mobilità", posizione: "pausa",
          ex: n.ex, nota: "", prossimo: true }));
      }
    });
  }
  return f;
}

export function durataTotale(fasi) {
  return fasi.reduce((a, x) => a + x.durata, 0);
}

// Suoni attesi di una fase, in secondi dall'inizio della fase.
// Ultimi 5 secondi: conteggio 5..1; a fine fase: segnale del cambio.
export function eventiAudio(fasi, i) {
  const x = fasi[i];
  const ev = [];
  for (let n = 5; n >= 1; n--) {
    if (x.durata - n >= 0) ev.push({ t: x.durata - n, tipo: "conta", n });
  }
  if (x.cambio_lato) ev.push({ t: Math.floor(x.durata / 2), tipo: "lato" });
  const succ = fasi[i + 1];
  ev.push({ t: x.durata, tipo: !succ ? "fine" : succ.tipo === "lavoro" || succ.tipo === "defaticamento" ? "via" : "stop" });
  return ev.sort((a, b) => a.t - b.t);
}

// Parti della seduta con la loro durata (le transizioni "Prepara..." non contano)
export function riepilogoParti(fasi) {
  const parti = [];
  for (const f of fasi) {
    if (f.parte.startsWith("Prepara")) continue;
    if (parti[parti.length - 1]?.nome !== f.parte) parti.push({ nome: f.parte, s: 0 });
    parti[parti.length - 1].s += f.durata;
  }
  return parti;
}

export function fmtDurata(s) {
  return `${Math.floor(s / 60)}′${s % 60 ? String(s % 60).padStart(2, "0") + "″" : ""}`;
}

// Stato di una seduta per i colori dell'elenco.
// fatte: { id: { data_vera } } dal diario
export function statoSeduta(seduta, oggiIso, fatte = {}) {
  if (fatte[seduta.id]) return "fatta";
  if (seduta.data_iso === oggiIso) return "oggi";
  return seduta.data_iso < oggiIso ? "saltata" : "futura";
}

// Giri completati per blocco e Tabata, dato l'indice della prima fase NON fatta
export function giriFatti(fasi, raggiunta) {
  const giri = {};
  let tabata = null;
  fasi.forEach((f, i) => {
    if (f.blocco) { giri[f.blocco] ??= 0; if (f.fine_giro && i < raggiunta) giri[f.blocco]++; }
    if (f.tabata_fine) tabata = i < raggiunta;
  });
  return { giri, tabata };
}

// Esercizi di una seduta (chiavi uniche, in ordine)
export function eserciziSeduta(seduta) {
  const k = seduta.tipo === "M" ? seduta.stazioni.map((x) => x.ex)
    : [...seduta.blocchi.flatMap((b) => b.stazioni.map((x) => x.ex)), ...seduta.tabata.map((t) => t.ex)];
  return [...new Set(k)];
}
