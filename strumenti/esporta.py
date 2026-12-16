"""Esporta il catalogo delle sedute in sedute.json per il timer.

Legge (senza modificarlo) il codice che genera le schede PDF, così nomi,
tempi e disegni sono identici a quelli stampati.

Uso: python3 esporta.py CARTELLA_CODICE_SCHEDE FILE_USCITA_JSON
"""
import json
import sys
from pathlib import Path

cartella = Path(sys.argv[1]).resolve()
uscita = Path(sys.argv[2])
sys.path.insert(0, str(cartella))
import genera as G  # noqa: E402

# Riscaldamento: nome della scheda -> chiave dell'esercizio con il disegno
RISC_CHIAVI = {"Gatto-cammello": "gatto_cammello",
               "Affondo con rotazione": "affondo_rotazione",
               "Ponte glutei": "ponte_terra",
               "Squat lento": "squat_lento"}

usati = set()


def secondi(t):
    return int(t.split()[0])


sedute = []
for sid, s in G.SEDUTE.items():
    d = dict(id=sid, data_iso=sid[:10], tipo=s["tipo"], titolo=s["titolo"],
             data=s["data"], settimana=s["settimana"], giri=s["giri"],
             nota=s["nota_settimana"], test=bool(s.get("test")))
    if s["tipo"] in ("A", "B"):
        d["riscaldamento"] = []
        for nome, testo in G.RISCALDAMENTO:
            k = RISC_CHIAVI.get(nome)
            if k:
                usati.add(k)
            d["riscaldamento"].append(dict(nome=nome, nota=testo, ex=k, lavoro=40,
                                           cambio_lato="cambia lato a metà" in testo))
        d["blocchi"] = []
        for b in s["blocchi"]:
            st = []
            for k, lavoro, nota in b["stazioni"]:
                usati.add(k)
                st.append(dict(ex=k, lavoro=secondi(lavoro), nota=nota,
                               pausa=30 if "30 s di pausa" in nota else 20,
                               cambio_lato="per lato" in nota))
            d["blocchi"].append(dict(nome=b["nome"], pausa_giri=b["pausa_giri"],
                                     stazioni=st))
        d["tabata"] = []
        for k, round_ in s["tabata"]:
            usati.add(k)
            d["tabata"].append(dict(ex=k, round=round_))
    else:
        d["stazioni"] = []
        for k in s["stazioni"]:
            usati.add(k)
            d["stazioni"].append(dict(ex=k, lavoro=40, pausa=20))
    sedute.append(d)

esercizi = {}
for k in sorted(usati):
    e = G.EX[k]
    esercizi[k] = {c: e[c] for c in ("nome", "come", "errori", "facile", "difficile") if c in e}
    esercizi[k]["disegno"] = e["draw"]()

uscita.write_text(json.dumps(dict(versione=1, sedute=sedute, esercizi=esercizi),
                             ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{len(sedute)} sedute, {len(esercizi)} esercizi -> {uscita}")
