# Allenamento

Timer a intervalli per le sedute di allenamento a corpo libero. Versione di prova: seduta A del 16 dicembre 2026.

- `index.html`, `app.js`, `stile.css`: l'app (una pagina, nessuna installazione).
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

Parametri per le prove: `?veloce=10` accelera il tempo, `?seduta=ID` sceglie un'altra seduta.
