"""Verifica delle schede generate.

Per ogni seduta controlla:
1. numero di pagine del PDF (A e B: 2, M: 1) e formato A4;
2. con Chrome, lo spazio tra l'ultimo contenuto di ogni pagina e il piè di
   pagina (deve essere almeno 3 mm) e che nessun riquadro esca dal foglio;
3. i tempi stampati, ricalcolati da zero a partire dai dati della seduta.
Uso: python3 verifica.py CARTELLA
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import genera

JS = """
const r=[...document.querySelectorAll('.page')].map(p=>{
 const pr=p.getBoundingClientRect(); const f=p.querySelector('footer').getBoundingClientRect();
 let last=0, overflow=0;
 p.querySelectorAll('*').forEach(el=>{ if(el.closest('footer')) return;
   const b=el.getBoundingClientRect(); if(b.height===0) return;
   last=Math.max(last,b.bottom); if(b.right>pr.right+0.5) overflow++; });
 return {spazio_mm:+((f.top-last)*25.4/96).toFixed(1), fuori:overflow}});
document.title=JSON.stringify(r);"""


def misura(html_path):
    h = html_path.read_text().replace("</body>", f"<script>{JS}</script></body>")
    tmp = html_path.with_suffix(".misura.html")
    tmp.write_text(h)
    dom = subprocess.run(["google-chrome", "--headless", "--disable-gpu", "--no-sandbox",
                          "--dump-dom", tmp.resolve().as_uri()],
                         capture_output=True, text=True).stdout
    tmp.unlink()
    return json.loads(re.search(r"<title>(.*?)</title>", dom).group(1).replace("&quot;", '"'))


def pdfinfo(p):
    o = subprocess.run(["pdfinfo", str(p)], capture_output=True, text=True).stdout
    pages = int(re.search(r"Pages:\s+(\d+)", o).group(1))
    size = re.search(r"Page size:\s+([\d.]+ x [\d.]+)", o).group(1)
    return pages, size


def minuti_attesi(s):
    if s["tipo"] == "M":
        return 6 * s["giri"]
    tot = 5 * 60 + 4 * 60 + 210
    for b in s["blocchi"]:
        giro = 0
        for _, lavoro, nota in b["stazioni"]:
            w = int(lavoro.split()[0])
            giro += w + (30 if "30 s di pausa" in nota else 20)
        tot += giro * s["giri"] + b["pausa_giri"] * (s["giri"] - 1)
    return round(tot / 60)


def main(cartella):
    cartella = Path(cartella)
    errori = 0
    print(f"{'seduta':<14}{'pag':>4} {'formato':<17}{'spazio fondo (mm)':<20}{'fuori':>6}{'min':>5}  esito")
    for sid, s in genera.SEDUTE.items():
        pages, size = pdfinfo(cartella / f"{sid}.pdf")
        m = misura(cartella / f"{sid}.html")
        attese = 1 if s["tipo"] == "M" else 2
        testo = subprocess.run(["pdftotext", str(cartella / f"{sid}.pdf"), "-"],
                               capture_output=True, text=True).stdout
        mins = minuti_attesi(s)
        ok_min = (f"{mins} min" in testo)
        ok = (pages == attese and size == "594.96 x 841.92" and all(x["spazio_mm"] >= 3 for x in m)
              and all(x["fuori"] == 0 for x in m) and ok_min)
        errori += not ok
        spazi = " / ".join(str(x["spazio_mm"]) for x in m)
        print(f"{sid:<14}{pages:>4} {size:<17}{spazi:<20}{sum(x['fuori'] for x in m):>6}{mins:>5}  {'OK' if ok else 'ERRORE'}")
    # pagina iniziale
    pages, size = pdfinfo(cartella / "00_programma.pdf")
    m = misura(cartella / "00_programma.html")
    html_i = (cartella / "00_programma.html").read_text()
    celle = re.findall(r"<span class='gd'>(\d+) (dic|gen)</span><b>([ABM])</b><span class='gi'>(\d) giri", html_i)
    cal = {(f"{2026 if me == 'dic' else 2027}-{12 if me == 'dic' else 1:02d}-{int(g):02d}", t, int(n))
           for g, me, t, n in celle}
    attese = {(sid[:10], s["tipo"], s["giri"]) for sid, s in genera.SEDUTE.items()}
    ok = (pages == 1 and size == "594.96 x 841.92" and m[0]["spazio_mm"] >= 3
          and m[0]["fuori"] == 0 and cal == attese)
    errori += not ok
    print(f"{'00_programma':<14}{pages:>4} {size:<17}{m[0]['spazio_mm']:<20}{m[0]['fuori']:>6}{'':>5}  "
          f"{'OK' if ok else 'ERRORE'}  (calendario: {len(cal)} sedute, coincidono con i dati: {cal == attese})")
    p, size = pdfinfo(cartella / "tutte_le_schede.pdf")
    print(f"PDF unico: {p} pagine ({size}); attese 30 (programma + bianca, 10 x 2, 4 M + 4 bianche)")
    errori += p != 30
    print("ESITO:", "tutto OK" if errori == 0 else f"{errori} problemi")


if __name__ == "__main__":
    main(sys.argv[1])
