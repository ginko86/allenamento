// Dati FINTI per le prove delle schermate (si caricano solo con ?prova=cibo).
// I valori per 100 g sono indicativi: servono a controllare i conti, non sono stime vere.
const ING = {
  latte: { kcal: 46, p: 3.5, c: 5, g: 1.6 }, fette: { kcal: 410, p: 11, c: 80, g: 6 },
  impasto: { kcal: 270, p: 8, c: 52, g: 3 }, pomodoro: { kcal: 20, p: 1, c: 3.5, g: 0.2 },
  mozzarella: { kcal: 253, p: 18.7, c: 0.7, g: 19.5 }, gorgonzola: { kcal: 324, p: 19, c: 1, g: 27 },
  taleggio: { kcal: 315, p: 19, c: 0, g: 26 }, fontina: { kcal: 343, p: 24.5, c: 0.8, g: 27 },
  parmigiano: { kcal: 392, p: 33, c: 0, g: 28 }, emmental: { kcal: 380, p: 28.5, c: 0, g: 29.7 },
  salame: { kcal: 400, p: 22, c: 1, g: 34 }, spianata: { kcal: 380, p: 24, c: 1, g: 31 }, salsiccia: { kcal: 300, p: 16, c: 1, g: 26 },
};
const D = "2026-12-18";
export const DATI_PROVA = {
  pasti: {
    [`${D}-0730`]: { versione: 1, id: `${D}-0730`, data: D, ora: "07:30", tipo: "colazione", stato: "controllato", titolo: "Colazione solita",
      olio: { presente: "no" }, abituale: true,
      stima: { ingredienti: [
        { id: "i1", nome: "Latte parzialmente scremato", grammi: 200, per100: ING.latte, sicurezza: "alta" },
        { id: "i2", nome: "Fette biscottate", grammi: 30, per100: ING.fette, sicurezza: "alta" }] } },
    [`${D}-1305`]: { versione: 1, id: `${D}-1305`, data: D, ora: "13:05", tipo: "pranzo", stato: "da controllare",
      titolo: "Pizza", testo: "pizza della pizzeria sotto casa", olio: { presente: "si", misura: "cucchiaino", grammi: 5 },
      stima: { stimato_il: "2026-12-18T22:40:00", nota: "Bordo alto: impasto stimato da cotto.", ingredienti: [
        { id: "i1", nome: "Impasto (cotto)", grammi: 250, per100: ING.impasto, sicurezza: "media" },
        { id: "i2", nome: "Mozzarella", grammi: 100, per100: ING.mozzarella, sicurezza: "alta" },
        { id: "i3", nome: "Formaggio blu", grammi: 40, sicurezza: "bassa", domanda: "Formaggio a macchie: quale?",
          alternative: [{ nome: "Gorgonzola", per100: ING.gorgonzola }, { nome: "Taleggio", per100: ING.taleggio }] },
        { id: "i4", nome: "Salume rosso", grammi: 40, sicurezza: "bassa", domanda: "Salume rosso: quale?",
          alternative: [{ nome: "Salame piccante", per100: ING.salame }, { nome: "Spianata", per100: ING.spianata }, { nome: "Salsiccia", per100: ING.salsiccia }] },
        { id: "i5", nome: "Pomodoro", grammi: 60, per100: ING.pomodoro, sicurezza: "alta" }] } },
    [`${D}-1700`]: { versione: 1, id: `${D}-1700`, data: D, ora: "17:00", tipo: "spuntino", stato: "da stimare",
      testo: "yogurt greco e noci", olio: { presente: "no" } },
    [`${D}-2030`]: { versione: 1, id: `${D}-2030`, data: D, ora: "20:30", tipo: "cena", stato: "da controllare",
      titolo: "Pizza 4 formaggi", olio: { presente: "no" },
      stima: { stimato_il: "2026-12-18T22:40:00", ingredienti: [
        { id: "i1", nome: "Impasto (cotto)", grammi: 250, per100: ING.impasto, sicurezza: "media" },
        { id: "i2", nome: "Formaggi misti", grammi: 140, sicurezza: "bassa", max_scelte: 4, domanda: "4 formaggi: quali?",
          alternative: ["mozzarella", "gorgonzola", "fontina", "parmigiano", "emmental"].map((k) => ({ nome: k[0].toUpperCase() + k.slice(1), per100: ING[k] })) }] } },
  },
  bevande: {
    [`b-${D}-1305`]: { versione: 1, id: `b-${D}-1305`, data: D, ora: "13:05", occasione: "tavola", voce: "birra_media", nome: "Birra media", ml: 400, gradazione: 5, quantita: 1 },
    [`b-${D}-1900`]: { versione: 1, id: `b-${D}-1900`, data: D, ora: "19:00", occasione: "fuori", voce: "negroni", nome: "Negroni", ml: 90, quantita: 1 },
  },
  acqua: { [D]: { ml: 1200 } },
  abituali: [],
  porzioni: { voci: {} },
};
