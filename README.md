# Allenamento

App delle sedute di allenamento a corpo libero: elenco, scheda di ogni seduta, timer a intervalli.

- `index.html`, `app.js`, `viste.js`, `stile.css`: l'app (una pagina, nessuna installazione). Indirizzi: `#/` elenco, `#/seduta/ID` scheda, `#/timer/ID` timer.
- `sequenza.js`: costruisce le fasi di una seduta dal catalogo.
- `schede/codice/`: **catalogo unico** delle sedute (`genera.py`: esercizi, sedute, calendario) e codice dei PDF.
- `pdf/`: schede A4 da stampare, una per seduta, più `tutte_le_schede.pdf`.
- `sedute.json`: catalogo per l'app, generato da `schede/codice` con `strumenti/esporta.py`.

## Rigenerare dopo una modifica al catalogo

```
cd schede/codice
python3 genera.py /tmp/gen && python3 verifica.py /tmp/gen   # PDF + verifica
cp /tmp/gen/*.pdf ../../pdf/
cd ../.. && python3 strumenti/esporta.py schede/codice sedute.json
```
- `strumenti/verifica.mjs`: prova automatica (schermate e seduta accelerata x10).

Parametri per le prove: `?veloce=10` accelera il tempo, `?oggi=AAAA-MM-GG` simula un altro giorno.
