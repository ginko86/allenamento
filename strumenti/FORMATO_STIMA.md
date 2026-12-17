# Come il coach scrive la stima di un pasto

Vale per il parere della sera e per la richiesta "Coach: stima i pasti in attesa nel diario".
Il diario è il repository privato `allenamento-diario`.

## Cosa leggere

- `cibo/AAAA/AAAA-MM-GG/hhmm.json` con `"stato": "da stimare"`, e la foto accanto `hhmm.jpg` (se `foto` non è null).
- Le risposte già date da Francesco: `olio` (sì/no/non so e grammi) e `testo` (cosa c'è, se l'ha scritto). Il testo vale più della foto.
- `quaderno/porzioni.json`, campo `riassunto`: porzione abituale e scarto medio delle stime passate, per nome di ingrediente. Usarlo per correggere le grammature (es. se la pasta è stata sovrastimata del 33%, stimare più basso).
- `richieste_stima/*.json` con `"stato": "in attesa"`: elenco dei pasti richiesti.

## Cosa scrivere nel file del pasto

Si modifica lo stesso file: `stato` diventa `"da controllare"` e si aggiunge `stima`. Tutto il resto resta com'è.

```json
"stato": "da controllare",
"titolo": "Pizza gorgonzola e salame",
"stima": {
  "stimato_il": "2026-12-18T22:40:00",
  "nota": "facoltativa, una riga",
  "ingredienti": [
    { "id": "i1", "nome": "Impasto (cotto)", "grammi": 250, "sicurezza": "media",
      "per100": { "kcal": 270, "p": 8, "c": 52, "g": 3 } },
    { "id": "i2", "nome": "Formaggio blu", "grammi": 40, "sicurezza": "bassa",
      "domanda": "Formaggio a macchie: quale?",
      "alternative": [
        { "nome": "Gorgonzola", "per100": { "kcal": 324, "p": 19, "c": 1, "g": 27 } },
        { "nome": "Taleggio", "per100": { "kcal": 315, "p": 19, "c": 0, "g": 26 } } ] },
    { "id": "i3", "nome": "Formaggi misti", "grammi": 140, "sicurezza": "bassa", "max_scelte": 4,
      "domanda": "4 formaggi: quali?", "alternative": [ "... almeno 2 voci ..." ] }
  ]
}
```

Regole:
- `id` unico nel pasto (`i1`, `i2`, ...); `grammi` numero; `sicurezza` alta | media | bassa.
- Valori `per100` per 100 g di prodotto così come è nel piatto (pasta: dire nel nome se da crudo o da cotto). Preferire valori CREA (alimentinutrizione.it) e dirlo nella nota se usati.
- **Non** contare l'olio aggiunto tra gli ingredienti: l'app lo aggiunge da `olio`. Se `olio.presente` è "non so" e nella foto si vede olio, scriverlo nella nota.
- Ingrediente incerto: `alternative` (almeno 2) con `domanda`; la prima alternativa è la più probabile e vale finché Francesco non sceglie. Per scelte multiple `max_scelte`.
- Non toccare `correzioni`, `olio`, `testo`, `foto`.
- Poi: richiesta in `richieste_stima/` con `"stato": "evasa"`, `"evasa_il"`.

## Controllo prima di salvare

```
node strumenti/valida_stime.mjs CARTELLA_DEL_DIARIO
```

Elenca i pasti da stimare e controlla ogni stima con le stesse regole dell'app (`validaStima` in `cibo.js`). Se segnala problemi, correggere prima del push: l'app mostrerebbe "stima non leggibile".
