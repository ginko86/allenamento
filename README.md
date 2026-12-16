# Allenamento

Timer a intervalli per le sedute di allenamento a corpo libero. Versione di prova: seduta A del 16 dicembre 2026.

- `index.html`, `app.js`, `stile.css`: l'app (una pagina, nessuna installazione).
- `sequenza.js`: costruisce le fasi di una seduta dal catalogo.
- `sedute.json`: catalogo delle sedute ed esercizi, generato con `strumenti/esporta.py` dal codice delle schede PDF.
- `strumenti/verifica.mjs`: prova automatica (schermate e seduta accelerata x10).

Parametri per le prove: `?veloce=10` accelera il tempo, `?seduta=ID` sceglie un'altra seduta.
