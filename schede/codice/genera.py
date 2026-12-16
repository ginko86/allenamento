"""Genera le schede A4 (HTML -> PDF con Chrome headless).

Uso: python3 genera.py CARTELLA_USCITA [id_seduta ...]
Senza id genera tutte le 14 sedute dal 16 dicembre all'8 gennaio e il PDF
unico (con una pagina bianca dopo ogni seduta M, così il fronte-retro resta
allineato).
"""
import html
import subprocess
import sys
from pathlib import Path

import disegni as D
import disegni_bm as DB

# --- Testi degli esercizi (dalla scheda esercizi del 15 dic 2026) ----------
EX = {
    "squat_lento": dict(
        nome="Squat lento", draw=D.squat,
        come="Piedi larghi come le spalle, punte poco aperte. Porta il bacino "
             "indietro come per sederti e scendi in 3 s fino a cosce quasi "
             "parallele. Fermo 1 s, su in 1 s. Braccia tese avanti.",
        errori="Ginocchia che cadono verso l'interno, talloni che si "
               "sollevano, schiena arrotondata in fondo, discesa troppo veloce.",
        facile="Siediti su una sedia e ti alzi.",
        difficile="Elastico sotto i piedi, tenuto alle spalle."),
    "affondo_indietro": dict(
        nome="Affondo indietro alternato", draw=D.affondo_indietro,
        come="Passo lungo indietro. Scendi finché il ginocchio dietro sfiora "
             "il pavimento, con le due gambe a circa 90°. Busto dritto. "
             "Risali spingendo sul piede davanti e alterna.",
        errori="Passo troppo corto, ginocchio davanti che crolla verso "
               "l'interno, busto inclinato avanti, rimbalzo sul ginocchio dietro.",
        facile="Mano appoggiata al muro e discesa più corta.",
        difficile="Pausa di 2 s in basso."),
    "wall_sit": dict(
        nome="Wall sit", draw=D.wall_sit,
        come="Schiena al muro, piedi avanti a larghezza anca. Scivola giù "
             "finché le ginocchia sono a 90°, sopra le caviglie. Braccia "
             "incrociate sul petto, respiro regolare.",
        errori="Mani appoggiate sulle cosce, ginocchia oltre le punte, fiato "
               "trattenuto, posizione troppo alta.",
        facile="Scendi solo fino a circa 120°.",
        difficile="45 s, poi elastico attorno alle ginocchia spinto in fuori."),
    "piegamento_inclinato": dict(
        nome="Piegamento inclinato", draw=D.piegamento_inclinato,
        come="Mani su un tavolo stabile, poco più larghe delle spalle. Corpo "
             "in linea, glutei e addome contratti. Gomiti a circa 45° dal "
             "busto, scendi in 2 s col petto verso il bordo e spingi.",
        errori="Bacino che cede o sale, testa che cade avanti, gomiti molto "
               "larghi (a T), mezze ripetizioni.",
        facile="Mani su un piano più alto, o ginocchia a terra.",
        difficile="Mani a terra, discesa in 4 s."),
    "rematore_trx": dict(
        nome="Rematore TRX", draw=D.rematore_trx,
        come="<b>Prima tira forte il TRX con tutto il peso per verificare "
             "l'ancoraggio.</b> Corpo inclinato indietro, in linea, talloni a "
             "terra. Tira le maniglie ai lati del petto, gomiti vicini, chiudi "
             "le scapole. Su in 1 s, giù in 2 s.",
        errori="Bacino che cede, spalle verso le orecchie, tirare solo con i "
               "bicipiti senza chiudere le scapole, slancio.",
        facile="Corpo più verticale, piedi più vicini all'ancoraggio.",
        difficile="Corpo più inclinato, piedi più lontani."),
    "plank": dict(
        nome="Plank su avambracci", draw=D.plank,
        come="Gomiti sotto le spalle, corpo in linea, glutei e addome "
             "contratti, sguardo tra le mani. Respira normalmente.",
        errori="Bacino troppo alto o troppo basso, lombare incavata, spalle "
               "che affondano, fiato trattenuto.",
        facile="Ginocchia a terra, o mani su un piano alto.",
        difficile="Avambracci sulla palla."),
    "dead_bug": dict(
        nome="Dead bug", draw=D.dead_bug,
        come="Supino, braccia verso il soffitto, anche e ginocchia a 90°. "
             "Schiaccia la schiena bassa sul tappetino. Allunga un braccio "
             "dietro la testa e la gamba opposta avanti. Torna e alterna, lento.",
        errori="Lombare che si inarca, movimento veloce, fiato trattenuto.",
        facile="Muovi solo le gambe.",
        difficile="Palla leggera tenuta tra mano e ginocchio."),
    "squat_veloce": dict(
        nome="Squat veloce, senza salto", draw=lambda: D.squat(True),
        come="Lo stesso squat, ma 1 s giù e 1 s su. Talloni a terra.",
        errori="Ginocchia verso l'interno, talloni sollevati.",
        facile="Non indicata nella scheda.",
        difficile="Non indicata nella scheda."),
    "mountain_climber": dict(
        nome="Mountain climber", draw=D.mountain_climber,
        come="Plank con le mani a terra. Porta alternate le ginocchia verso "
             "il petto, con il bacino basso.",
        errori="Bacino che sale, spalle che vanno indietro.",
        facile="Mani su un piano alto.",
        difficile="Non indicata nella scheda."),
}

RISCALDAMENTO = [
    ("Gatto-cammello", "a quattro zampe, arrotonda espirando e inarca inspirando"),
    ("Affondo con rotazione", "passo avanti, mano interna a terra, apri l'altro braccio al soffitto; cambia lato a metà"),
    ("Ponte glutei", "supino, spingi sui talloni e alza il bacino"),
    ("Squat lento", "scendi in 3 s come per sederti e risali"),
    ("Cerchi con le braccia", ""),
]

# --- Esercizi delle sedute B e M e varianti per settimana -----------------
EX.update({
    "wall_sit_45": dict(EX["wall_sit"], draw=lambda: D.wall_sit(45)),
    "squat_elastico": dict(
        nome="Squat lento con elastico", draw=DB.squat_elastico,
        come="Come lo squat lento, con l'elastico sotto i piedi tenuto alle "
             "spalle. Giù in 3 s, fermo 1 s, su in 1 s.",
        errori=EX["squat_lento"]["errori"],
        facile="Senza elastico, come nelle settimane 1-2.",
        difficile="Non indicata nella scheda."),
    "piegamento_basso": dict(
        nome="Piegamento, piano basso", draw=DB.piegamento_basso,
        come="Mani su un piano più basso del tavolo (sedia stabile contro il "
             "muro) o a terra. Corpo in linea, gomiti a circa 45° dal busto. "
             "Scendi in 2 s e spingi.",
        errori=EX["piegamento_inclinato"]["errori"],
        facile="Mani sul tavolo, come nella settimana 1, o ginocchia a terra.",
        difficile="Mani a terra, discesa in 4 s."),
    "stacco_una_gamba": dict(
        nome="Stacco su una gamba", draw=DB.stacco_una_gamba,
        come="Su una gamba, ginocchio poco piegato, una mano al muro. Inclina "
             "il busto avanti e porta la gamba libera indietro in linea, "
             "schiena piatta. Scendi finché tira dietro la coscia, risali "
             "spingendo il tallone.",
        errori="Schiena arrotondata, bacino che ruota verso l'alto, ginocchio "
               "piegato come in uno squat, gamba libera troppo alta.",
        facile="Punta del piede libero appoggiata a terra.",
        difficile="Senza appoggio alla mano."),
    "ponte_terra": dict(
        nome="Ponte glutei", draw=lambda: DB.ponte("terra"),
        come="Supino, ginocchia piegate, piedi a larghezza anca. Spingi sui "
             "talloni e alza il bacino fino alla linea spalle-ginocchia. "
             "Stringi i glutei 1 s, scendi in 2 s.",
        errori="Schiena troppo inarcata, spinta sulle punte, ginocchia che si "
               "aprono.",
        facile="È già la versione facile.",
        difficile="Una gamba sola."),
    "ponte_palla": dict(
        nome="Ponte glutei, talloni sulla palla", draw=lambda: DB.ponte("palla"),
        come="Supino, talloni sulla palla, ginocchia a 90°. Spingi sui talloni "
             "e alza il bacino in linea con spalle e ginocchia. Stringi 1 s, "
             "scendi in 2 s.",
        errori="Schiena troppo inarcata, spinta sulle punte, ginocchia che si "
               "aprono.",
        facile="Ponte a terra.",
        difficile="Una gamba sola."),
    "ponte_curl": dict(
        nome="Ponte con curl sulla palla", draw=lambda: DB.ponte("curl"),
        come="Dal ponte con i talloni sulla palla, fai rotolare la palla verso "
             "i glutei e poi riallungala, tenendo il bacino sempre alto.",
        errori="Schiena troppo inarcata, spinta sulle punte, ginocchia che si "
               "aprono, bacino che cede nel curl.",
        facile="Ponte a terra (o talloni sulla palla senza curl).",
        difficile="Una gamba sola."),
    "affondo_laterale": dict(
        nome="Affondo laterale", draw=DB.affondo_laterale,
        come="Piedi larghi, punte avanti. Sposta il peso su una gamba, porta "
             "il bacino indietro e piega quel ginocchio. L'altra gamba resta "
             "tesa, il tallone che lavora resta a terra. Spingi per tornare.",
        errori="Tallone che si stacca, busto che crolla in avanti, schiena "
               "arrotondata.",
        facile="Ampiezza ridotta con una mano al muro.",
        difficile="Pausa di 2 s in basso."),
    "pike_sedia": dict(
        nome="Pike push-up, mani in alto", draw=lambda: DB.pike("sedia"),
        come="Mani su una sedia o un tavolo stabile, piedi a terra, bacino "
             "alto a V rovesciata. Piega i gomiti portando la testa verso le "
             "mani e spingi per tornare.",
        errori="Gomiti troppo larghi, schiena arrotondata, bacino che scende "
               "invece di restare alto.",
        facile="Mani su un piano ancora più alto.",
        difficile="Mani a terra; poi piedi su una sedia."),
    "pike_terra": dict(
        nome="Pike push-up", draw=lambda: DB.pike("terra"),
        come="Mani e piedi a terra, bacino alto a V rovesciata, mani larghe "
             "come le spalle. Piega i gomiti portando la testa tra le mani e "
             "spingi per tornare.",
        errori="Gomiti troppo larghi, schiena arrotondata, bacino che scende "
               "invece di restare alto.",
        facile="Mani su un piano alto.",
        difficile="Piedi su una sedia."),
    "face_pull": dict(
        nome="Face pull con elastico", draw=DB.face_pull,
        come="Elastico ancorato all'altezza del viso, palmi uno di fronte "
             "all'altro. Tira verso il viso aprendo i gomiti ai lati, mani "
             "verso le orecchie, chiudi le scapole 1 s. Torna lento.",
        errori="Spalle alzate verso le orecchie, busto che si piega indietro, "
               "elastico troppo duro che costringe a compensare.",
        facile="Elastico più leggero.",
        difficile="Pausa di 3 s con le scapole chiuse."),
    "plank_laterale": dict(
        nome="Plank laterale", draw=DB.plank_laterale,
        come="Su un avambraccio, gomito sotto la spalla, piedi uno sull'altro "
             "o sfalsati. Alza il bacino in linea con spalle e caviglie.",
        errori="Bacino che cade, spalla che affonda, busto che ruota avanti o "
               "indietro.",
        facile="Ginocchia piegate a terra.",
        difficile="Gamba superiore alzata."),
    "pallof": dict(
        nome="Pallof press con elastico", draw=DB.pallof,
        come="Elastico ancorato di lato all'altezza del petto. In piedi di "
             "fianco, mani al petto: spingi le braccia avanti e resisti alla "
             "rotazione. Tieni 1 s e torna.",
        errori="Busto che ruota verso l'ancoraggio, fianchi che si spostano, "
               "elastico che trascina le braccia.",
        facile="Elastico più leggero.",
        difficile="Pausa di 3 s a braccia tese."),
    "pattinatore": dict(
        nome="Pattinatore, senza salto", draw=DB.pattinatore,
        come="Passo laterale lungo su una gamba, l'altra dietro, busto poco "
             "inclinato avanti. Tocca il piede con la mano opposta.",
        errori="Non indicati nella scheda.",
        facile="È già la versione facile.",
        difficile="Salto basso (dalla settimana 3)."),
    "pattinatore_salto": dict(
        nome="Pattinatore, salto basso", draw=lambda: DB.pattinatore(True),
        come="Salto basso di lato su una gamba, l'altra dietro, busto poco "
             "inclinato avanti, mano opposta verso il piede. Atterra morbido, "
             "prima la punta e poi il tallone.",
        errori="Non indicati nella scheda.",
        facile="Senza salto, come nelle settimane 1-2.",
        difficile="Non indicata nella scheda."),
    "plank_tocco_spalla": dict(
        nome="Plank con tocco spalla", draw=DB.plank_tocco_spalla,
        come="Plank alto con i piedi larghi. Tocca la spalla opposta con una "
             "mano senza muovere il bacino, poi alterna.",
        errori="Non indicati nella scheda (il punto chiave è il bacino fermo).",
        facile="Ginocchia a terra.",
        difficile="Non indicata nella scheda."),
    # seduta M
    "gatto_cammello": dict(
        nome="Gatto-cammello", draw=DB.gatto_cammello,
        come="A quattro zampe, arrotonda la schiena espirando e poi inarcala "
             "inspirando. Movimento lento."),
    "affondo_rotazione": dict(
        nome="Affondo con rotazione del busto", draw=DB.affondo_rotazione,
        come="Passo lungo avanti, mano interna a terra, ruota il busto aprendo "
             "il braccio verso il soffitto. Cambia lato a metà."),
    "squat_profondo": dict(
        nome="Squat profondo con pausa", draw=DB.squat_profondo,
        come="Piedi larghi, scendi in basso con la schiena dritta e resta 3 s, "
             "spingendo le ginocchia in fuori."),
    "bird_dog": dict(
        nome="Bird-dog", draw=DB.bird_dog,
        come="A quattro zampe, allunga un braccio e la gamba opposta in linea "
             "con la schiena. Tieni 1 s e alterna.",
        errori="Bacino che ruota."),
    "ponte_pausa": dict(
        nome="Ponte glutei con pausa", draw=lambda: DB.ponte("terra", True),
        come="Come il ponte glutei a terra, ma resta 3 s in alto stringendo i "
             "glutei, poi scendi in 2 s."),
})

# --- Note per settimana ----------------------------------------------------
NOTE = {
    1: "Settimana 1: impari i movimenti. Versioni facili, nessuna serie fino "
       "al cedimento, fatica circa 7 su 10. Se un esercizio è troppo duro usa "
       "la versione più facile (sul retro).",
    2: "Settimana 2: costruzione. 3 giri per blocco, ritmo 3-1-1. Fatica "
       "circa 7 su 10: ogni serie si ferma 2-3 ripetizioni prima del cedimento.",
    3: "Settimana 3: carico. Passa alla versione più difficile solo se chiudi "
       "tutte le serie con tecnica pulita e almeno 3 ripetizioni di riserva.",
    4: "Settimana 4: scarico prima dello sci. 2 giri, nessun esercizio nuovo, "
       "stessa fatica per giro. L'obiettivo è partire con le gambe fresche.",
}


def seduta_A(data, w, giri):
    pieg = "piegamento_inclinato" if w == 1 else "piegamento_basso"
    pieg_n = "mani sul tavolo, circa 8 ripetizioni" if w == 1 else "più basso del tavolo, o a terra"
    nota = NOTE[w]
    if w == 3:
        nota += " Novità: wall sit 45 s, squat con elastico."
    if w == 4:
        nota += " Wall sit di nuovo a 30 s."
    return dict(
        tipo="A", titolo="Seduta A · Quadricipiti e spinta", data=data,
        settimana=w, giri=giri, nota_settimana=nota, test=False,
        blocchi=[
            dict(nome="Blocco 1 · Gambe", pausa_giri=90, stazioni=[
                ("squat_lento" if w <= 2 else "squat_elastico", "40 s", "ritmo 3-1-1, circa 8 ripetizioni"),
                ("affondo_indietro", "40 s", "circa 10 ripetizioni totali"),
                ("wall_sit_45" if w == 3 else "wall_sit", "45 s" if w == 3 else "30 s", "poi 30 s di pausa"),
            ]),
            dict(nome="Blocco 2 · Parte alta e core", pausa_giri=60, stazioni=[
                (pieg, "40 s", pieg_n),
                ("rematore_trx", "40 s", "corpo in linea, gomiti vicini"),
                ("plank", "30 s", "poi 30 s di pausa"),
                ("dead_bug", "40 s", "lento, schiena bassa a terra"),
            ]),
        ],
        tabata=[("squat_veloce", "round 1, 3, 5, 7"),
                ("mountain_climber", "round 2, 4, 6, 8")],
    )


def seduta_B(data, w, giri, ultima=False):
    ponte = {1: "ponte_terra", 2: "ponte_palla"}.get(w, "ponte_curl")
    ponte_n = {1: "a terra", 2: "talloni sulla palla"}.get(w, "con curl sulla palla")
    pike = "pike_sedia" if w == 1 else "pike_terra"
    pike_n = ("mani su una sedia o un tavolo, 5-6 ripetizioni" if w == 1 else
              "mani a terra; se è troppo, ancora sulla sedia")
    nota = NOTE[w]
    if w == 2:
        nota += " Novità: ponte con i talloni sulla palla."
    if w == 3:
        nota += " Novità: ponte con curl, pattinatore con salto basso."
    if ultima:
        nota = ("Ultima seduta con le gambe prima dello sci. 2 giri, nessun "
                "esercizio nuovo, stessa fatica per giro. Poi solo la mobilità "
                "leggera dell'8 gennaio.")
    return dict(
        tipo="B", titolo="Seduta B · Glutei, femorali e trazione", data=data,
        settimana=w, giri=giri, nota_settimana=nota, test=False,
        blocchi=[
            dict(nome="Blocco 1 · Gambe", pausa_giri=90, stazioni=[
                ("stacco_una_gamba", "40 s", "20 s per lato, una mano al muro"),
                (ponte, "40 s", ponte_n),
                ("affondo_laterale", "40 s", "circa 10 ripetizioni totali, alterna"),
            ]),
            dict(nome="Blocco 2 · Parte alta e core", pausa_giri=60, stazioni=[
                (pike, "40 s", pike_n),
                ("face_pull", "40 s", "elastico leggero, ancoraggio controllato"),
                ("plank_laterale", "40 s", "20 s per lato"),
                ("pallof", "40 s", "20 s per lato, circa 5 ripetizioni lente"),
            ]),
        ],
        tabata=[("pattinatore" if w <= 2 else "pattinatore_salto", "round 1, 3, 5, 7"),
                ("plank_tocco_spalla", "round 2, 4, 6, 8")],
    )


def seduta_M(data, w, giri=3, nota=None):
    return dict(
        tipo="M", titolo="Seduta M · Mobilità e core leggero (opzionale)",
        data=data, settimana=w, giri=giri,
        nota_settimana=nota or ("Fatica bassa, circa 4 su 10. Falla solo se "
                                "non hai dolori muscolari forti: se sei stanco "
                                "la salti, il piano non cambia."),
        stazioni=["gatto_cammello", "affondo_rotazione", "squat_profondo",
                  "dead_bug", "bird_dog", "ponte_pausa"],
    )


SEDUTE = {
    "2026-12-16_A": seduta_A("Mercoledì 16 dicembre 2026", 1, 2),
    "2026-12-18_B": seduta_B("Venerdì 18 dicembre 2026", 1, 2),
    "2026-12-19_M": seduta_M("Sabato 19 dicembre 2026", 1),
    "2026-12-21_A": seduta_A("Lunedì 21 dicembre 2026", 2, 3),
    "2026-12-23_B": seduta_B("Mercoledì 23 dicembre 2026", 2, 3),
    "2026-12-26_A": seduta_A("Sabato 26 dicembre 2026", 2, 3),
    "2026-12-27_M": seduta_M("Domenica 27 dicembre 2026", 2),
    "2026-12-28_B": seduta_B("Lunedì 28 dicembre 2026", 3, 3),
    "2026-12-30_A": seduta_A("Mercoledì 30 dicembre 2026", 3, 3),
    "2027-01-02_B": seduta_B("Sabato 2 gennaio 2027", 3, 3),
    "2027-01-03_M": seduta_M("Domenica 3 gennaio 2027", 3),
    "2027-01-04_A": seduta_A("Lunedì 4 gennaio 2027", 4, 2),
    "2027-01-06_B": seduta_B("Mercoledì 6 gennaio 2027", 4, 2, ultima=True),
    "2027-01-08_M": seduta_M("Venerdì 8 gennaio 2027", 4, 2,
                             "Leggera, solo mobilità, niente forza. 2 giri. "
                             "Fatica bassa, circa 4 su 10. Domenica si parte."),
}
SEDUTE["2026-12-16_A"]["test"] = True


def durata_blocco(b, giri):
    """Secondi di un blocco: lavoro + pausa per stazione, pause tra giri."""
    per_giro = 0
    for _, lavoro, nota in b["stazioni"]:
        w = int(lavoro.split()[0])
        pausa = 30 if "30 s di pausa" in nota else 20
        per_giro += w + pausa
    return per_giro * giri + b["pausa_giri"] * (giri - 1)


def fmt_min(sec):
    m, s = divmod(sec, 60)
    return f"{m}′{s:02d}″" if s else f"{m}′"


def card(key, tempo, nota, badge, wide=False):
    e = EX[key]
    cls = "card wide" if wide else "card"
    return f"""<div class="{cls}">
  <div class="badge">{badge}</div>
  <div class="pic">{e['draw']()}</div>
  <div class="txt">
    <div class="nome">{html.escape(e['nome'])}</div>
    <div class="tempo"><b>{tempo}</b> · {html.escape(nota)}</div>
    <div class="come">{e['come']}</div>
  </div>
</div>"""


def fronte(sid, s):
    g = s["giri"]
    d1 = durata_blocco(s["blocchi"][0], g)
    d2 = durata_blocco(s["blocchi"][1], g)
    tot = 5 * 60 + d1 + d2 + 4 * 60
    parti = []
    for bi, b in enumerate(s["blocchi"], 1):
        cards = "".join(card(k, t, n, f"{bi}.{i}")
                        for i, (k, t, n) in enumerate(b["stazioni"], 1))
        n = len(b["stazioni"])
        parti.append(f"""<section>
  <h2>{b['nome']} <span>{g} giri · 40 s lavoro, 20 s pausa · {b['pausa_giri']} s tra un giro e l'altro · circa {fmt_min(durata_blocco(b, g))}</span></h2>
  <div class="grid g{n}">{cards}</div>
</section>""")
    tab = "".join(card(k, "20 s", n, f"T{i}", wide=True)
                  for i, (k, n) in enumerate(s["tabata"], 1))
    parti.append(f"""<section>
  <h2>Finisher Tabata <span>8 round: 20 s lavoro, 10 s pausa, alternando i due esercizi · 4′ · qualità prima della velocità</span></h2>
  <div class="grid g2">{tab}</div>
</section>""")
    return f"""<div class="page">
<header>
  <div>
    <div class="data">{s['data']}</div>
    <h1>{s['titolo']}</h1>
  </div>
  <div class="sett">Settimana {s['settimana']} di 4<br><b>{g} giri</b> per blocco</div>
</header>
<div class="flow">
  <div><b>Riscaldamento</b>5′</div><i>›</i>
  <div><b>Blocco 1</b>circa {fmt_min(d1)}</div><i>›</i>
  <div><b>Blocco 2</b>circa {fmt_min(d2)}</div><i>›</i>
  <div><b>Tabata</b>4′</div><i>›</i>
  <div><b>Defaticamento</b>3-4′</div>
  <div class="tot">Totale<br><b>circa {round((tot + 210) / 60)} min</b></div>
</div>
<p class="nota">{s['nota_settimana']}</p>
{''.join(parti)}
<footer>Disegni schematici: grigio = partenza, nero = arrivo, frecce = movimento. La tecnica la controlla chi ti segue dal vivo. · {sid} · fronte</footer>
</div>"""


def celle(n):
    """Una cella per giro: casella e numero del giro, in colonna."""
    return "".join(f"<td><span class='box'></span> giro {i}</td>" for i in range(1, n + 1))


def retro(sid, s):
    g = s["giri"]
    rows = []
    keys = [k for b in s["blocchi"] for k, _, _ in b["stazioni"]] + [k for k, _ in s["tabata"]]
    for k in keys:
        e = EX[k]
        rows.append(f"<tr><td class='n'>{html.escape(e['nome'])}</td>"
                    f"<td>{html.escape(e['errori'])}</td>"
                    f"<td>{html.escape(e['facile'])}</td>"
                    f"<td>{html.escape(e['difficile'])}</td></tr>")
    risc = "".join(f"<li><b>{n}</b>{(': ' + html.escape(t)) if t else ''}</li>"
                   for n, t in RISCALDAMENTO)
    fatica = "".join(f"<span class='num'>{i}</span>" for i in range(1, 11))
    test = ""
    if s.get("test"):
        test = """<div class="row"><b>Test facoltativi (da ripetere dopo lo sci)</b></div>
<div class="row">Piegamenti massimi con tecnica pulita: <span class="line s"></span> &nbsp; variante: <span class="line s"></span></div>
<div class="row">Wall sit, secondi massimi: <span class="line s"></span></div>"""
    return f"""<div class="page retro">
<header class="small">
  <h1>{s['titolo']} · {s['data']}</h1>
  <div class="sett">Settimana {s['settimana']} · {g} giri</div>
</header>
<h2>Errori frequenti e varianti</h2>
<table class="err">
<thead><tr><th>Esercizio</th><th>Errori frequenti</th><th>Più facile</th><th>Più difficile</th></tr></thead>
<tbody>{''.join(rows)}</tbody>
</table>
<div class="cols">
  <div>
    <h2>Riscaldamento · 5′</h2>
    <p class="mini">5 movimenti da 40 s, con 20 s di pausa.</p>
    <ol class="risc">{risc}</ol>
  </div>
  <div>
    <h2>Defaticamento · 3-4′</h2>
    <p class="mini">Respirazione lenta e allungamento di quadricipiti, glutei e petto.</p>
    <h2>Fatto?</h2>
    <table class="check">
      <tr><td>Riscaldamento</td><td><span class='box'></span></td><td></td></tr>
      <tr><td>Blocco 1</td>{celle(g)}</tr>
      <tr><td>Blocco 2</td>{celle(g)}</tr>
      <tr><td>Tabata</td><td><span class='box'></span></td><td></td></tr>
      <tr><td>Defaticamento</td><td><span class='box'></span></td><td></td></tr>
    </table>
  </div>
</div>
<div class="notes">
  <h2>Dopo la seduta</h2>
  <div class="row">Ora di inizio <span class="line s"></span> &nbsp; Ora di fine <span class="line s"></span> &nbsp; Giri fatti <span class="line xs"></span></div>
  <div class="row"><b>Fatica (1-10)</b> &nbsp; {fatica}</div>
  <div class="row"><b>Dolori muscolari o articolari</b> (dove, quanto forte da 1 a 10, durante o dopo)</div>
  <div class="line full"></div><div class="line full"></div>
  <div class="row"><b>Esercizi troppo facili o troppo difficili</b></div>
  <div class="line full"></div>
  {test}
  <div class="row"><b>Note</b></div>
  <div class="line full"></div><div class="line full"></div><div class="line full"></div>
</div>
<div class="stop"><b>Fermati subito</b> se senti un dolore acuto o localizzato a ginocchio, schiena o spalla, un formicolio, un capogiro o un dolore al petto. Se il disturbo dura oltre pochi giorni, parlane con un medico.</div>
<footer>Mandami una foto del riquadro «Dopo la seduta»: trascrivo i dati nel diario degli allenamenti. · {sid} · retro</footer>
</div>"""


def pagina_M(sid, s):
    g = s["giri"]
    cards = []
    for i, k in enumerate(s["stazioni"], 1):
        e = EX[k]
        nota = "lento, controllato"
        if e.get("errori") and k in ("bird_dog",):
            nota = "errore frequente: " + e["errori"].rstrip(".").lower()
        if k == "dead_bug":
            nota = "schiena bassa sempre a terra"
        cards.append(card(k, "40 s", nota, f"M.{i}"))
    fatica = "".join(f"<span class='num'>{i}</span>" for i in range(1, 11))
    return f"""<div class="page">
<header>
  <div>
    <div class="data">{s['data']}</div>
    <h1>{s['titolo']}</h1>
  </div>
  <div class="sett">Settimana {s['settimana']} di 4<br><b>{g} giri</b></div>
</header>
<div class="flow">
  <div><b>6 stazioni</b>40 s lavoro, 20 s pausa</div><i>›</i>
  <div><b>{g} giri</b>di fila, senza pausa lunga</div>
  <div class="tot">Totale<br><b>{6 * g} min</b></div>
</div>
<p class="nota">{s['nota_settimana']}</p>
<section>
  <h2>Stazioni <span>in quest'ordine, poi ricominci dal giro successivo</span></h2>
  <div class="grid g3">{''.join(cards)}</div>
</section>
<div class="notes m">
  <h2>Dopo la seduta</h2>
  <div class="row"><b>Fatto:</b> {''.join(f"<span class='box'></span> giro {i} &nbsp;" for i in range(1, g + 1))} &nbsp; Fatica (1-10) &nbsp; {fatica}</div>
  <div class="row"><b>Dolori muscolari o articolari</b> (dove, quanto forte da 1 a 10)</div>
  <div class="line full"></div>
  <div class="row"><b>Note</b></div>
  <div class="line full"></div><div class="line full"></div>
</div>
<div class="stop"><b>Fermati subito</b> se senti un dolore acuto o localizzato a ginocchio, schiena o spalla, un formicolio, un capogiro o un dolore al petto. Se il disturbo dura oltre pochi giorni, parlane con un medico.</div>
<footer>Disegni schematici: grigio = partenza, nero = arrivo. Mandami una foto del riquadro «Dopo la seduta». · {sid} · una facciata</footer>
</div>"""


# --- Pagina iniziale --------------------------------------------------------
import datetime as _dt

NOTE_GIORNI = {"2026-12-24": "Vigilia", "2026-12-25": "Natale", "2026-12-31": "S. Silvestro",
               "2027-01-01": "Capodanno", "2027-01-09": "Prepara i bagagli",
               "2027-01-10": "Partenza sci"}
GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"]
MESI = {12: "dic", 1: "gen"}


def calendario():
    """Griglia lun-dom dal 14 dicembre al 10 gennaio, costruita da SEDUTE."""
    per_data = {sid[:10]: s for sid, s in SEDUTE.items()}
    inizio = _dt.date(2026, 12, 14)
    righe = []
    for w in range(4):
        celle = [f"<th class='sw'>Sett. {w + 1}</th>"]
        for d in range(7):
            g = inizio + _dt.timedelta(days=7 * w + d)
            k = g.isoformat()
            num = f"<span class='gd'>{g.day} {MESI[g.month]}</span>"
            if k in per_data:
                s = per_data[k]
                extra = " opz." if s["tipo"] == "M" and k != "2027-01-08" else ""
                cls = "cal-" + s["tipo"].lower()
                body = (f"<b>{s['tipo']}</b><span class='gi'>{s['giri']} giri{extra}</span>"
                        f"<span class='box'></span>")
            elif g < _dt.date(2026, 12, 16):
                cls, body = "cal-pre", "<span class='gi'>&nbsp;</span>"
            elif k == "2027-01-10":
                cls, body = "cal-sci", "<b>SCI</b><span class='gi'>10-16 gen</span>"
            else:
                cls, body = "cal-r", "<span class='gi'>riposo</span>"
            nota = f"<span class='gn'>{NOTE_GIORNI[k]}</span>" if k in NOTE_GIORNI and k != "2027-01-10" else ""
            celle.append(f"<td class='{cls}'>{num}{body}{nota}</td>")
        righe.append("<tr>" + "".join(celle) + "</tr>")
    head = "<tr><th></th>" + "".join(f"<th>{g}</th>" for g in GIORNI) + "</tr>"
    return f"<table class='cal'>{head}{''.join(righe)}</table>"


def pagina_iniziale():
    return f"""<div class="page intro">
<header>
  <div>
    <div class="data">16 dicembre 2026 - 10 gennaio 2027</div>
    <h1>Programma a corpo libero · preparazione sci</h1>
  </div>
  <div class="sett">Obiettivo: settimana bianca<br><b>10-16 gennaio</b>, gambe forti e fresche</div>
</header>
<h2>Calendario <span>A e B = forza · M = mobilità (opzionale, si salta se sei stanco) · spunta la casella quando hai finito</span></h2>
{calendario()}
<div class="cols3">
  <div>
    <h2>Le sedute</h2>
    <p><b>A · Quadricipiti e spinta.</b> Squat, affondo indietro, wall sit; piegamento, rematore TRX, plank, dead bug.</p>
    <p><b>B · Glutei, femorali e trazione.</b> Stacco su una gamba, ponte, affondo laterale; pike push-up, face pull, plank laterale, Pallof press.</p>
    <p><b>M · Mobilità e core leggero.</b> 6 stazioni, fatica 4 su 10, circa 18 minuti (12 l'8 gennaio).</p>
  </div>
  <div>
    <h2>Come è fatta A o B <span>circa 40 min</span></h2>
    <table class="mini-t">
      <tr><td>Riscaldamento</td><td>5′ · 5 movimenti, 40 s + 20 s</td></tr>
      <tr><td>Blocco 1 · gambe</td><td>3 stazioni · 90 s tra i giri</td></tr>
      <tr><td>Blocco 2 · parte alta e core</td><td>4 stazioni · 60 s tra i giri</td></tr>
      <tr><td>Finisher Tabata</td><td>4′ · 8 round da 20 s + 10 s</td></tr>
      <tr><td>Defaticamento</td><td>3-4′ · respiro e allungamento</td></tr>
    </table>
    <p class="mini"><b>40/20:</b> 40 s di lavoro e 20 di pausa. <b>3-1-1:</b> giù in 3 s, fermo 1 s, su in 1 s. <b>Un lato solo:</b> 20 s per lato, cambio a metà.</p>
  </div>
  <div>
    <h2>Progressione</h2>
    <table class="mini-t">
      <tr><td><b>Sett. 1</b> · 2 giri</td><td>Versioni facili, impari i movimenti</td></tr>
      <tr><td><b>Sett. 2</b> · 3 giri</td><td>Ritmo 3-1-1, ponte con talloni sulla palla, piegamenti più bassi, pike a terra</td></tr>
      <tr><td><b>Sett. 3</b> · 3 giri</td><td>Wall sit 45 s, squat con elastico, ponte con curl, pattinatore con salto basso</td></tr>
      <tr><td><b>Sett. 4</b> · 2 giri</td><td>Scarico: nessuna novità, wall sit 30 s. Ultima forza il 6 gennaio</td></tr>
    </table>
  </div>
</div>
<div class="cols2">
  <div>
    <h2>Regole</h2>
    <ul class="regole">
      <li><b>Fatica circa 7 su 10:</b> ogni serie si ferma 2-3 ripetizioni prima del cedimento.</li>
      <li><b>Riposo:</b> almeno 48 ore tra due sedute di forza. Il muscolo si rinforza tra una seduta e l'altra.</li>
      <li><b>Indolenzimento</b> diffuso e simmetrico a cosce e glutei fino a 72 ore: è normale e migliora muovendosi.</li>
      <li><b>Giorno stanco</b> o notte dormita male: un giro in meno, senza spingere fino a 7 su 10.</li>
      <li><b>Versione più difficile</b> solo se chiudi tutte le serie con tecnica pulita e almeno 3 ripetizioni di riserva.</li>
      <li><b>TRX:</b> prima di appoggiarti tira forte con tutto il peso per verificare l'ancoraggio.</li>
      <li><b>Ultima settimana:</b> nessun esercizio nuovo, volume ridotto.</li>
      <li><b>Acqua e sonno:</b> bevi di più; il sonno decide quanto recuperi.</li>
    </ul>
    <div class="stop"><b>Fermati subito</b> se senti un dolore acuto o localizzato a ginocchio, schiena o spalla, un formicolio, un capogiro o un dolore al petto. Se il disturbo dura oltre pochi giorni, parlane con un medico.</div>
  </div>
  <div>
    <h2>Come usare le schede <span>indicazione</span></h2>
    <ol class="regole">
      <li>Stampa in fronte-retro, girando sul lato lungo. Le schede M sono su una facciata sola.</li>
      <li>La sera prima prepara la scheda e l'attrezzatura.</li>
      <li>Dopo la seduta compila il riquadro «Dopo la seduta»: fatica, dolori, note.</li>
      <li>Mandami una foto del riquadro: trascrivo i dati nel diario degli allenamenti.</li>
      <li>Archivia il foglio in un raccoglitore, in ordine di data.</li>
    </ol>
    <h2>Attrezzatura</h2>
    <div class="attr">
      <span><span class='box'></span>TRX</span><span><span class='box'></span>Elastici</span>
      <span><span class='box'></span>Palla grande</span><span><span class='box'></span>Tappetino</span>
      <span><span class='box'></span>Sedia stabile</span><span><span class='box'></span>Muro libero</span>
      <span><span class='box'></span>Tavolo stabile</span>
    </div>
  </div>
</div>
<footer>Fonti: scheda esercizi e briefing del 15 dicembre 2026. Le voci segnate "indicazione" sono suggerimenti aggiunti, non presi dalla scheda. · 00_programma</footer>
</div>"""


CSS = (Path(__file__).parent / "stile.css").read_text()


def pagina_html(sid):
    s = SEDUTE[sid]
    body = pagina_M(sid, s) if s["tipo"] == "M" else fronte(sid, s) + retro(sid, s)
    return (f"<!DOCTYPE html><html lang='it'><head><meta charset='utf-8'>"
            f"<title>{sid}</title><style>{CSS}</style></head><body>"
            f"{body}</body></html>")


def html_intro():
    return (f"<!DOCTYPE html><html lang='it'><head><meta charset='utf-8'>"
            f"<title>00_programma</title><style>{CSS}</style></head><body>"
            f"{pagina_iniziale()}</body></html>")


def to_pdf(html_path, pdf_path):
    subprocess.run(["google-chrome", "--headless", "--disable-gpu", "--no-sandbox",
                    "--no-pdf-header-footer", f"--print-to-pdf={pdf_path}",
                    html_path.resolve().as_uri()],
                   check=True, capture_output=True)


def pagina_bianca(out):
    h = out / "_bianca.html"
    h.write_text("<!DOCTYPE html><html><head><style>@page{size:A4;margin:0}"
                 "body{margin:0}</style></head><body><div style='height:296mm'>"
                 "</div></body></html>")
    to_pdf(h, out / "_bianca.pdf")
    h.unlink()
    return out / "_bianca.pdf"


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    ids = sys.argv[2:] or list(SEDUTE)
    pdfs = []
    for sid in ids:
        h = out / f"{sid}.html"
        h.write_text(pagina_html(sid), encoding="utf-8")
        to_pdf(h, out / f"{sid}.pdf")
        pdfs.append(out / f"{sid}.pdf")
        if SEDUTE[sid]["tipo"] == "M":
            pdfs.append("BIANCA")
        print("creato", out / f"{sid}.pdf")
    if not sys.argv[2:]:
        h = out / "00_programma.html"
        h.write_text(html_intro(), encoding="utf-8")
        to_pdf(h, out / "00_programma.pdf")
        print("creato", out / "00_programma.pdf")
        pdfs = [out / "00_programma.pdf", "BIANCA"] + pdfs
        bianca = pagina_bianca(out)
        files = [str(bianca if f == "BIANCA" else f) for f in pdfs]
        subprocess.run(["pdfunite", *files, str(out / "tutte_le_schede.pdf")], check=True)
        bianca.unlink()
        print("creato", out / "tutte_le_schede.pdf")
