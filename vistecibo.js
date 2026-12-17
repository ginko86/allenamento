// Schermate dei pasti, delle bevande e dell'acqua
import { BEVANDE, ACQUA, MISURE_OLIO, TIPI_PASTO, totaliPasto, totaliGiorno, totaliBevanda,
  per100, nomeIngrediente, grammi, domandeAperte, validaStima } from "./cibo.js";
import { dataBreve } from "./viste.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (x) => String(x).replace(".", ",");
const STATI = { "da stimare": "grigio", "da controllare": "arancio", "controllato": "verde" };

export const CLAUDE = "https://claude.ai/code/project/chan_01DnZ2zZDrYf32zy12crTwhV";
export const MSG_STIMA = "Coach: stima i pasti in attesa nel diario";
export function vistaPasti(dati, data, seduta) {
  const t = totaliGiorno(dati, data);
  const pasti = Object.values(dati.pasti).filter((p) => p.data === data).sort((a, b) => a.ora.localeCompare(b.ora));
  const bev = Object.values(dati.bevande).filter((b) => b.data === data).sort((a, b) => a.ora.localeCompare(b.ora));
  const litri = num((t.acqua_ml / 1000).toFixed(2).replace(/0$/, ""));
  return `<a class="indietro" href="#/">‹ Elenco</a>
  <h1>Pasti · ${dataBreve(data)}</h1>
  <p class="mini">${seduta ? `Seduta di oggi: <b>${esc(seduta.tipo)}</b> · ${esc(seduta.titolo.split(" · ")[1] || seduta.titolo)}` : "Oggi riposo"}</p>

  <div class="riepilogo cibo-tot">
    <div><b id="t-kcal">${t.kcal}</b><span>kcal</span></div>
    <div><b id="t-p">${num(t.p)}</b><span>proteine g</span></div>
    <div><b id="t-c">${num(t.c)}</b><span>carboidr. g</span></div>
    <div><b id="t-g">${num(t.g)}</b><span>grassi g</span></div>
  </div>
  <p class="mini" id="t-note">${t.kcal_bevande ? `di cui ${t.kcal_bevande} kcal da bevande · ` : ""}alcol ${num(t.alcol_g)} g (${num(t.unita)} unità)${t.da_stimare ? ` · <b>${t.da_stimare} ${t.da_stimare === 1 ? "pasto" : "pasti"} ancora da stimare</b>` : ""}</p>
  <p class="mini">Obiettivi del giorno: li propongo dopo il primo peso.</p>

  <div class="acqua">
    <div class="acqua-tot">💧 <b id="acqua-litri">${litri}</b> L d'acqua</div>
    <div class="acqua-btn">
      <button type="button" data-acqua="${ACQUA.bicchiere}">+ bicchiere</button>
      <button type="button" data-acqua="${ACQUA.bottiglietta}">+ bottiglietta</button>
      <button type="button" data-acqua="-${ACQUA.bicchiere}" aria-label="Togli un bicchiere">−</button>
    </div>
  </div>

  <div class="cibo-azioni">
    <a class="bottone primario" href="#/pasto/nuovo/foto">📷 Foto del piatto</a>
    <a class="bottone secondario" href="#/pasto/nuovo/testo">✍ Senza foto</a>
    <a class="bottone secondario" href="#/bevanda/${data}">🍺 Bevanda</a>
  </div>

  ${(() => {
    const attesa = (dati.richieste || []).filter((r) => r.stato !== "evasa");
    const daStimare = Object.values(dati.pasti).filter((p) => p.stato === "da stimare" && !p.da_inviare).length;
    if (attesa.length) return `<div class="riquadro" id="stima-attesa">Stima richiesta ${esc(attesa.at(-1).creata.slice(11, 16))}, in attesa: incolla in Claude «${MSG_STIMA}». <a class="bottone secondario" href="${CLAUDE}" target="_blank" rel="noopener">Apri Claude ›</a></div>`;
    if (daStimare) return `<button type="button" class="secondario" id="btn-stima">Chiedi la stima adesso (${daStimare} ${daStimare === 1 ? "pasto" : "pasti"})</button><p id="stima-esito" class="esito"></p>`;
    return "";
  })()}
  <h2 class="sez">Pasti</h2>
  ${pasti.length ? pasti.map((p) => {
    const rotta = p.stato !== "da stimare" && validaStima(p).length > 0;
    const x = p.stato === "da stimare" || rotta ? null : totaliPasto(p);
    return `<a class="voce pasto ${STATI[p.stato]}" href="#/pasto/${p.id}" data-id="${p.id}">
      <span class="miniatura">${p.anteprima ? `<img src="${p.anteprima}" alt="">` : "🍽"}</span>
      <span class="testo"><span class="d">${esc(p.ora)} · ${esc(p.tipo)}</span>
        <span class="t">${esc(p.titolo || p.testo || "Pasto")}</span></span>
      <span class="stato-pasto">${x ? `${x.kcal} kcal` : ""}<em>${rotta ? "stima non leggibile" : p.stato}${p.da_inviare ? " · da inviare" : ""}</em></span></a>`;
  }).join("") : `<p class="mini">Nessun pasto registrato.</p>`}

  <h2 class="sez">Bevande</h2>
  ${bev.length ? bev.map((b) => {
    const x = totaliBevanda(b);
    const icona = b.gradazione === 0 ? "🥤" : b.voce?.startsWith("birra") ? "🍺" : b.voce === "vino" ? "🍷" : "🍸";
    return `<div class="voce bevanda" data-id="${b.id}">
      <span class="miniatura">${icona}</span>
      <span class="testo"><span class="d">${esc(b.ora)} · ${b.occasione === "tavola" ? "a tavola" : "fuori pasto"}</span>
        <span class="t">${b.quantita} × ${esc(b.nome)}</span>
        <span class="t2">${b.ml} ml${b.gradazione != null ? ` · ${num(b.gradazione)}%` : ""} · <b>${x.kcal} kcal</b>${x.alcol_g ? ` · ${num(x.alcol_g)} g alcol (${num(x.unita)} u)` : ""}</span></span>
      <button type="button" class="togli" data-togli-bevanda="${b.id}" aria-label="Togli">✕</button></div>`;
  }).join("") : `<p class="mini">Nessuna bevanda registrata.</p>`}
  <p class="legenda"><span class="pallino futura"></span> da stimare <span class="pallino saltata"></span> da controllare <span class="pallino fatta"></span> controllato</p>`;
}

export const tipoPerOra = (ora) => ora < "10:30" ? "colazione" : ora < "15:30" ? "pranzo" : ora < "18:30" ? "spuntino" : "cena";
export function vistaNuovoPasto(modo, data, ora, abituali = []) {
  const tipoDefault = tipoPerOra(ora);
  return `<a class="indietro" href="#/pasti/${data}">‹ Pasti</a>
  <h1>${modo === "foto" ? "Foto del piatto" : "Pasto senza foto"}</h1>
  <form id="f-pasto" class="form-dopo">
    ${modo === "foto" ? `<fieldset><legend>Foto</legend>
      <label class="foto-scelta"><input type="file" name="foto" accept="image/*" capture="environment">
        <img id="foto-anteprima" class="anteprima nascosto" alt=""><span>Scatta o scegli la foto</span></label></fieldset>` : ""}
    ${modo === "testo" && abituali.length ? `<fieldset><legend>Piatti abituali</legend>
      ${abituali.map((a, i) => `<label class="chip largo"><input type="radio" name="abituale" value="${i}"><span>${esc(a.titolo)} · ${totaliPasto(a).kcal} kcal</span></label>`).join("")}
      <p class="mini">Un piatto abituale è subito "controllato".</p></fieldset>` : ""}
    <fieldset><legend>Olio aggiunto</legend>
      <div class="scelte">${["si", "no", "non so"].map((v) => `<label class="chip"><input type="radio" name="olio" value="${v}"${v === "non so" ? " checked" : ""}><span>${v === "si" ? "sì" : v}</span></label>`).join("")}</div>
      <div id="olio-dett" class="nascosto">
        <div class="scelte">${MISURE_OLIO.map(([n, g]) => `<label class="chip"><input type="radio" name="olio_misura" value="${n}" data-g="${g}"${n === "cucchiaio" ? " checked" : ""}><span>${n}</span></label>`).join("")}</div>
        <label>Grammi di olio <input type="number" name="olio_g" inputmode="decimal" value="10" min="0" step="1"></label>
      </div>
    </fieldset>
    <fieldset><legend>Cosa c'è, se lo sai</legend>
      <label><input type="text" name="testo" placeholder="es. pizza gorgonzola e salame piccante"></label>
      <p class="mini">Con ingredienti e quantità la stima è molto più precisa (errore medio circa 14% invece di 30%).</p>
    </fieldset>
    <fieldset><legend>Quando</legend>
      <div class="scelte">${TIPI_PASTO.map((t) => `<label class="chip"><input type="radio" name="tipo" value="${t}"${t === tipoDefault ? " checked" : ""}><span>${t}</span></label>`).join("")}</div>
      <label>Ora <input type="time" name="ora" value="${ora}"></label>
      <input type="hidden" name="data" value="${data}">
    </fieldset>
    <button type="submit" class="primario">Salva</button>
    <p id="p-esito" class="esito"></p>
  </form>`;
}

function rigaIngrediente(ing, corr = {}) {
  const v = per100(ing, corr), gr = grammi(ing, corr);
  return `<tr data-ing="${ing.id}" class="${corr.tolto ? "tolto" : ""}">
    <td class="nome">${esc(nomeIngrediente(ing, corr))}<span class="sic ${ing.sicurezza}">${ing.sicurezza}</span></td>
    <td class="gr"><span class="stima">${ing.grammi}</span><input type="number" inputmode="decimal" min="0" step="1" data-grammi="${ing.id}" value="${corr.grammi ?? ""}" placeholder="${ing.grammi}"></td>
    <td>${Math.round(v.kcal * gr / 100)}</td><td>${num(Math.round(v.p * gr / 10) / 10)}</td>
    <td>${num(Math.round(v.c * gr / 10) / 10)}</td><td>${num(Math.round(v.g * gr / 10) / 10)}</td>
    <td><button type="button" class="togli" data-togli="${ing.id}" aria-label="${corr.tolto ? "Rimetti" : "Togli"}">${corr.tolto ? "↺" : "✕"}</button></td></tr>`;
}

export function vistaPasto(pasto) {
  const indietro = `<a class="indietro" href="#/pasti/${pasto.data}">‹ Pasti</a>`;
  const testa = `${indietro}<h1>${esc(pasto.titolo || pasto.testo || "Pasto")}</h1>
    <p class="mini">${dataBreve(pasto.data)} · ${esc(pasto.ora)} · ${esc(pasto.tipo)} · <b class="st-${STATI[pasto.stato]}">${pasto.stato}</b></p>
    ${pasto.anteprima ? `<img class="foto-pasto" src="${pasto.anteprima}" alt="">` : ""}`;
  if (pasto.stato === "da stimare") {
    return `${testa}<div class="riquadro">La stima arriva con il parere della sera (22:40), oppure subito con "Chiedi la stima adesso" (tappa 3).</div>
      <p class="mini">Olio: ${pasto.olio?.presente === "si" ? `sì, ${pasto.olio.misura} (${pasto.olio.grammi} g)` : esc(pasto.olio?.presente || "non so")}${pasto.testo ? ` · Hai scritto: «${esc(pasto.testo)}»` : ""}</p>`;
  }
  const problemi = validaStima(pasto);
  if (problemi.length) return `${testa}<div class="riquadro">La stima di questo pasto non è leggibile: chiedimela di nuovo in chat.</div><p class="mini">${problemi.map(esc).join("<br>")}</p>`;
  const corr = pasto.correzioni || {};
  const domande = domandeAperte(pasto);
  const ingr = pasto.stima.ingredienti;
  const t = totaliPasto(pasto);
  const domandeHtml = ingr.filter((i) => i.alternative?.length).map((i) => {
    const max = i.max_scelte || 1, scelte = corr[i.id]?.scelte || [];
    return `<div class="domanda${scelte.length ? "" : " aperta"}" data-domanda="${i.id}">
      <p>${esc(i.domanda || `${i.nome}: quale?`)}${max > 1 ? ` <span class="mini">(fino a ${max})</span>` : ""}</p>
      <div class="scelte">${i.alternative.map((a, k) => `<label class="chip"><input type="${max > 1 ? "checkbox" : "radio"}" name="alt_${i.id}" value="${k}" data-alt="${i.id}"${scelte.includes(k) ? " checked" : ""}><span>${esc(a.nome)}</span></label>`).join("")}</div></div>`;
  }).join("");
  return `${testa}
  <form id="f-risultato">
    <fieldset><legend>Olio aggiunto</legend>
      <div class="scelte">${["si", "no", "non so"].map((v) => `<label class="chip"><input type="radio" name="olio" value="${v}"${(pasto.olio?.presente || "non so") === v ? " checked" : ""}><span>${v === "si" ? "sì" : v}</span></label>`).join("")}</div>
      <label class="${pasto.olio?.presente === "si" ? "" : "nascosto"}" id="olio-g-r">Grammi di olio <input type="number" name="olio_g" inputmode="decimal" min="0" step="1" value="${pasto.olio?.grammi ?? 10}"></label>
    </fieldset>
    ${domandeHtml ? `<fieldset><legend>Ingredienti incerti ${domande.length ? `· ${domande.length} da scegliere` : "· scelti ✓"}</legend>${domandeHtml}</fieldset>` : ""}
    <div class="tabella-ing"><table>
      <thead><tr><th>Ingrediente</th><th>g (stima / tuoi)</th><th>kcal</th><th>P</th><th>C</th><th>G</th><th></th></tr></thead>
      <tbody>${ingr.map((i) => rigaIngrediente(i, corr[i.id])).join("")}</tbody>
      <tfoot><tr><th>Totale${pasto.olio?.presente === "si" ? " (con olio)" : ""}</th><th></th><th id="r-kcal">${t.kcal}</th><th id="r-p">${num(t.p)}</th><th id="r-c">${num(t.c)}</th><th id="r-g">${num(t.g)}</th><th></th></tr></tfoot>
    </table></div>
    <p class="mini">Scrivi i grammi che conosci nella colonna "tuoi": i totali si ricalcolano subito, sul telefono. P proteine, C carboidrati, G grassi (grammi).</p>
    ${pasto.stima.nota ? `<p class="mini">Nota della stima: ${esc(pasto.stima.nota)}</p>` : ""}
    <button type="submit" class="primario"${domande.length ? " disabled" : ""}>${pasto.stato === "controllato" ? "Salva le modifiche" : "Conferma"}</button>
    ${domande.length ? `<p class="mini">Prima scegli gli ingredienti incerti.</p>` : ""}
    <button type="button" class="secondario" id="btn-abituale">Salva come piatto abituale</button>
    <p id="r-esito" class="esito"></p>
  </form>`;
}

export function vistaBevanda(data, ora) {
  return `<a class="indietro" href="#/pasti/${data}">‹ Pasti</a>
  <h1>Bevanda</h1>
  <form id="f-bevanda" class="form-dopo">
    <fieldset><legend>Cosa</legend>
      <div class="scelte bevande">${BEVANDE.map((b, i) => `<label class="chip"><input type="radio" name="voce" value="${b.voce}"${i === 1 ? " checked" : ""}><span>${esc(b.nome)}</span></label>`).join("")}</div>
      <p id="b-nota" class="mini"></p>
    </fieldset>
    <fieldset><legend>Quanto</legend>
      <div class="quantita"><button type="button" data-q="-1">−</button><b id="b-q">1</b><button type="button" data-q="1">+</button></div>
      <label>Misura (ml) <input type="number" name="ml" inputmode="decimal" min="0" step="1"></label>
      <label id="b-grad-l">Gradazione (% vol) <input type="number" name="gradazione" inputmode="decimal" min="0" step="0.1"></label>
    </fieldset>
    <fieldset><legend>Quando</legend>
      <div class="scelte"><label class="chip"><input type="radio" name="occasione" value="tavola" checked><span>a tavola</span></label>
        <label class="chip"><input type="radio" name="occasione" value="fuori"><span>aperitivo / fuori pasto</span></label></div>
      <label>Ora <input type="time" name="ora" value="${ora}"></label>
      <input type="hidden" name="data" value="${data}">
    </fieldset>
    <div class="riquadro" id="b-calcolo"></div>
    <button type="submit" class="primario">Aggiungi</button>
  </form>`;
}
