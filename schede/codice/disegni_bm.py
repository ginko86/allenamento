"""Disegni degli esercizi delle sedute B e M e delle varianti per settimana.
Posa grigia = partenza, posa nera = arrivo, frecce = movimento."""
import math
from figure import (build, scene, arrow, text, ground, mat, wall, table, ball,
                    chair, solve_trunk, line, svg, add, angle_of, GROUND, GHOST,
                    INK, THIGH, SHIN, SHOULDER, NECK_HEAD, TRUNK, HEAD_R)
from disegni import P, _bisect, squat as _squat

G = GROUND


def tag(s):
    return text(196, 10, s, 7.5, anchor="end", weight=500, color="#555")


def trunk_to_y(hip, y, length=SHOULDER, side=-1):
    """Angolo del tronco (verso sinistra se side=-1) per portare il punto
    a distanza `length` dall'anca all'altezza y."""
    c = (y - hip[1]) / length
    c = max(-1, min(1, c))
    a = math.degrees(math.acos(c))
    return side * a


# ---------------------------------------------------------------- gambe B
def stacco_una_gamba():
    wx = 130
    hand = (wx - 3, 44)
    a = ("ankle0", 92, G)
    s = build(P(legs=[(0, 0), (-6, -40)], arms=[("ik", hand, 1), (0, 0)], anchor=a))
    e = build(P(trunk=100, legs=[(8, -8), (-80, -80)], arms=[("ik", hand, 1), (0, 0)], anchor=a))
    arr = arrow((s["head"][0] - 4, s["head"][1] - 9), (e["head"][0] + 2, e["head"][1] - 11),
                bend=12, label="busto avanti", label_pos=(150, 14))
    arr += arrow((s["toe1"][0] - 4, s["toe1"][1] + 2), (e["toe1"][0] + 4, e["toe1"][1] + 8),
                 bend=-10)
    arr += text(36, 84, "gamba dietro", 8.5) + text(36, 94, "in linea", 8.5)
    return scene(s, e, ground() + wall(wx, 20, G, side=1),
                 text(165, 80, "schiena piatta", 8.5, weight=500) +
                 text(165, 90, "spingi sul tallone", 8.5, weight=500), arr)


def _supine(hip, ankle, shoulder_y=G - 6, arms_to=None):
    """Posa supina: testa a sinistra, anca in `hip`, talloni in `ankle`."""
    t = trunk_to_y(hip, shoulder_y + 1)
    pose = dict(trunk=t, hip=hip, facing=1,
                legs=[("ik", ankle, 1), ("ik", ankle, 1)],
                arms=[(90, 90), (90, 90)])
    J = build(pose)
    hands = arms_to or (J["shoulder"][0] + 28, G - 2)
    pose["arms"] = [("ik", hands, 1), ("ik", hands, 1)]
    J = build(pose)
    # spalle, collo e testa appoggiati sul tappetino, a sinistra delle spalle
    sh = J["shoulder"]
    J["neck"] = (sh[0] - 4, G - 6)
    J["head"] = (sh[0] - 4 - NECK_HEAD, G - HEAD_R - 1)
    return J


def ponte(variante="terra", pausa=False):
    lab = "3 s fermo in alto" if pausa else "stringi i glutei 1 s"
    if variante == "terra":
        ank = (142, G)
        s = _supine((100, G - 5), ank)
        e = _supine((106, G - 19), ank)
        extra = ground() + mat(14, 190)
        info = text(150, 30, lab, 9)
    elif variante == "palla":
        r = 13
        ank = (150, G - 2 * r + 1)
        s = _supine((98, G - 5), ank)
        e = _supine((104, G - 25), ank)
        extra = ground() + mat(14, 190) + ball(152, r)
        info = text(150, 30, "talloni sulla palla", 9) + text(150, 41, lab, 8.5, weight=500)
    else:  # curl
        r = 13
        a0 = (176, G - 2 * r + 1)
        a1 = (146, G - 2 * r + 1)
        s = _supine((130, G - 22), a0)
        e = _supine((114, G - 27), a1)
        extra = (ground() + mat(14, 196) +
                 f'<circle cx="178" cy="{G-r}" r="{r}" fill="none" stroke="{GHOST}" stroke-width="1.2"/>' +
                 ball(148, r))
        info = text(100, 22, "bacino sempre alto:", 9) + text(100, 33, "rotola la palla verso i glutei e riallunga", 8, weight=500)
        arr = arrow((176, G - 2 * r - 6), (150, G - 2 * r - 6), bend=6)
        return scene(s, e, extra, info, arr)
    arr = arrow((s["hip"][0] - 2, s["hip"][1] - 6), (e["hip"][0] - 2, e["hip"][1] - 8), bend=0)
    return scene(s, e, extra, info, arr)


def affondo_laterale():
    la, ra = (52, G), (148, G)
    base = dict(trunk=180, facing=1, foot=[90, -90])

    def pose(hip, bend_r, bend_l):
        p = dict(base, hip=hip, legs=[("ik", ra, bend_r), ("ik", la, bend_l)])
        J = build(dict(p, arms=[(0, 0), (0, 0)]))
        hands = (J["shoulder"][0], J["shoulder"][1] + 14)
        return build(dict(p, arms=[("ik", hands, -1), ("ik", hands, 1)]))
    s = pose((100, G - 44), 1, -1)
    e = pose((124, G - 28), 1, -1)
    arr = arrow((s["hip"][0] + 6, s["hip"][1] - 4), (e["hip"][0] - 2, e["hip"][1] - 6), bend=-6,
                label="bacino indietro e di lato", label_pos=(60, 16))
    return scene(s, e, ground(), tag("vista di fronte") +
                 text(40, 88, "gamba tesa", 8, weight=500) +
                 text(168, 70, "tallone a terra", 8, weight=500), arr, front=True)


# --------------------------------------------------------- spinta e trazione
def pike(variante="sedia"):
    if variante == "sedia":
        hand, hip0, hip1, ank = (82, G - 26), (130, G - 46), (122, G - 42), (146, G)
        extra = ground() + chair(70, 96, G - 24)
        info = text(60, 18, "mani su una sedia stabile", 8.5, weight=500)
        d1 = 18
    else:
        hand, hip0, hip1, ank = (80, G), (112, G - 42), (104, G - 40), (132, G)
        extra = ground()
        info = text(60, 18, "mani a terra", 8.5, weight=500)
        d1 = 20

    def mk(hip):
        return lambda t: dict(trunk=t, hip=hip, facing=-1, foot=[-120, -120],
                              legs=[("ik", ank, -1), ("ik", ank, -1)],
                              arms=[("ik", hand, 1), ("ik", hand, 1)])
    t0 = solve_trunk(mk(hip0), "shoulder", hand, 30, -179, -20)
    t1 = solve_trunk(mk(hip1), "shoulder", hand, d1, -179, -20)
    s, e = build(mk(hip0)(t0)), build(mk(hip1)(t1))
    arr = arrow((s["head"][0] - 10, s["head"][1] - 2), (e["head"][0] - 10, e["head"][1] + 2), bend=6,
                label=None)
    arr += text(4, 34, "testa verso", 8.5, anchor="start") + text(4, 44, "le mani", 8.5, anchor="start")
    return scene(s, e, extra, info + text(150, 20, "bacino alto, a V", 8.5, weight=500), arr)


def face_pull():
    anc = (190, 20)
    a = ("ankle0", 70, G)
    s0 = build(P(anchor=a))
    sh = s0["shoulder"]
    h0 = add(sh, angle_of(sh, anc), 30)
    s = build(P(anchor=a, arms=[("ik", h0, 1), ("ik", h0, 1)]))
    ear = (s0["head"][0] + 2, s0["head"][1] + 3)
    e = build(P(anchor=a, arms=[("ik", ear, -1), ("ik", ear, -1)]))
    band = (line(anc, s["hand0"], "#bdbdbd", 1.4) + line(anc, e["hand0"], "#333", 1.4) +
            line((anc[0] + 2, 4), (anc[0] + 2, G), "#555", 2) +
            f'<circle cx="{anc[0]}" cy="{anc[1]}" r="2.5" fill="#333"/>')
    arr = arrow((s["hand0"][0] + 2, s["hand0"][1] + 8), (e["hand0"][0] + 6, e["hand0"][1] + 10),
                bend=-6, label="mani verso le orecchie", label_pos=(128, 58))
    return scene(s, e, ground() + band,
                 text(128, 70, "gomiti alti e aperti,", 8, weight=500) +
                 text(128, 80, "chiudi le scapole 1 s", 8, weight=500), arr)


# ------------------------------------------------------------------ core
def plank_laterale():
    elbow = (48, G - 2)
    shoulder = (48, G - 18)
    ankle = (shoulder[0] + math.sqrt(76 ** 2 - (G - shoulder[1]) ** 2), G)

    def pose(hip):
        t = angle_of(hip, shoulder)
        p = dict(trunk=t, hip=hip, facing=1, foot=[90, 90],
                 legs=[("ik", ankle, 1), ("ik", ankle, 1)], arms=[(0, -90), (0, 0)])
        J = build(p)
        p["arms"] = [("ik", (elbow[0] - 14, G - 2), -1), ("ik", (hip[0] + 1, hip[1] - 4), 1)]
        return build(p)
    # partenza: bacino a terra
    hs = (shoulder[0] + math.sqrt(28 ** 2 - (G - 5 - shoulder[1]) ** 2), G - 5)
    # arrivo: anca sulla retta spalla-caviglia
    ux, uy = ankle[0] - shoulder[0], ankle[1] - shoulder[1]
    n = math.hypot(ux, uy)
    he = (shoulder[0] + ux / n * 28, shoulder[1] + uy / n * 28)
    s, e = pose(hs), pose(he)
    arr = arrow((hs[0] + 2, hs[1] + 2), (he[0] + 2, he[1] - 6), bend=-6,
                label="alza il bacino", label_pos=(100, 60))
    return scene(s, e, ground() + mat(10, 190),
                 tag("vista di fronte") + text(100, 24, "spalle, bacino e caviglie in linea", 8.5, weight=500),
                 arr, front=True)


def pallof():
    """Vista dall'alto: elastico ancorato a sinistra, le mani spingono avanti."""
    cx, cy = 110, 46
    sh_l, sh_r = (cx - 17, cy), (cx + 17, cy)
    chest = (cx, cy + 12)
    out = (cx, cy + 44)
    anc = (12, cy + 10)
    parts = [
        line((8, 10), (8, 98), "#555", 2),
        f'<circle cx="{anc[0]}" cy="{anc[1]}" r="2.5" fill="#333"/>',
        # partenza (grigia)
        line(anc, chest, "#bdbdbd", 1.4),
        line(sh_l, chest, GHOST, 3), line(sh_r, chest, GHOST, 3),
        # arrivo (nera)
        line(anc, out, "#333", 1.4),
        line(sh_l, out, INK, 3), line(sh_r, out, INK, 3),
        f'<ellipse cx="{cx}" cy="{cy}" rx="20" ry="6.5" fill="white" stroke="{INK}" stroke-width="2.6"/>',
        f'<circle cx="{cx}" cy="{cy}" r="7" fill="white" stroke="{INK}" stroke-width="2.6"/>',
        f'<path d="M{cx-3},{cy+6} L{cx},{cy+9} L{cx+3},{cy+6}" fill="none" stroke="{INK}" stroke-width="1.4"/>',
        arrow((cx + 8, chest[1] + 2), (cx + 8, out[1] - 2), label=None),
        text(cx + 44, cy + 32, "spingi avanti", 9),
        text(cx + 44, cy + 43, "e tieni 1 s", 8.5, weight=500),
        text(60, 18, "il busto non ruota", 8.5),
        text(60, 28, "verso l'elastico", 8.5),
        tag("vista dall'alto"),
    ]
    return svg("\n".join(parts))


# ------------------------------------------------------------------ Tabata B
def pattinatore(salto=False):
    """Vista di fronte. Giunti scritti a mano (la cinematica di lato non
    basta): appoggio sulla gamba destra del disegno, l'altra incrociata
    dietro, mano opposta verso il piede d'appoggio."""
    R = {"ankle0": (150, G), "toe0": (157, G), "knee0": (157, 80), "hip": (146, 63),
         "knee1": (156, 80), "ankle1": (171, 92), "toe1": (176, 96),
         "neck": (141, 32), "shoulder": (142, 36), "head": (140, 23),
         "elbow0": (156, 58), "hand0": (166, 80),
         "elbow1": (128, 46), "hand1": (114, 38)}
    L = {k: (200 - x, y) for k, (x, y) in R.items()}
    lab = "salto basso di lato" if salto else "passo laterale lungo"
    arr = arrow((76, 58), (124, 58), bend=12 if salto else 2)
    w1, w2 = lab.rsplit(" ", 1)
    arr += text(100, 80, w1, 8) + text(100, 90, w2, 8)
    return scene(L, R, ground(), tag("vista di fronte") +
                 text(100, 107, "mano opposta verso il piede d'appoggio", 8, weight=500), arr)


def plank_tocco_spalla():
    t = -114

    def mk(t, arms):
        return dict(trunk=t, facing=-1, legs=[(t + 180, t + 180)] * 2, arms=arms,
                    foot=[t + 180 - 150, t + 180 - 150], anchor=("hand1", 52, G))
    t = _bisect(lambda t: build(mk(t, [(0, 0), (0, 0)]))["toe1"][1] - G, -135, -95)
    s = build(mk(t, [(0, 0), (0, 0)]))
    target = (s["shoulder"][0] + 2, s["shoulder"][1] - 2)
    e = build(mk(t, [("ik", target, 1), (0, 0)]))
    arr = arrow((s["hand0"][0] - 6, s["hand0"][1] - 4), (e["hand0"][0] - 8, e["hand0"][1] + 2),
                bend=-8, label="tocca la spalla opposta", label_pos=(118, 30))
    return scene(s, e, ground(), text(118, 42, "bacino fermo, piedi larghi", 8, weight=500), arr)


# -------------------------------------------------------------- mobilità M
def _quadrupede(arms=None, legs1=None):
    hip = (132, G - 26)
    t = trunk_to_y(hip, G - 31, SHOULDER)
    p = dict(trunk=t, hip=hip, facing=-1, foot=[None, None],
             legs=[(0, 90), legs1 or (0, 90)], arms=arms or [(0, 0), (0, 0)])
    return build(p)


def gatto_cammello():
    J = _quadrupede()
    return scene(J, J, ground() + mat(20, 180),
                 text(70, 16, "espira: schiena arrotondata", 8.5, weight=500) +
                 text(70, 27, "inspira: schiena inarcata", 8.5, weight=500, color="#777"),
                 "", curves=(-6, 10))


def bird_dog():
    s = _quadrupede()
    e = _quadrupede(arms=[(-95, -95), (0, 0)], legs1=(95, 95))
    arr = arrow((s["hand0"][0] - 2, s["hand0"][1] - 10), (e["hand0"][0] + 4, e["hand0"][1] - 6),
                bend=8, label="braccio avanti", label_pos=(48, 30))
    arr += arrow((s["knee1"][0] + 6, s["knee1"][1] - 4), (e["ankle1"][0] - 4, e["ankle1"][1] - 6),
                 bend=-8, label="gamba opposta dietro", label_pos=(150, 30))
    return scene(s, e, ground() + mat(14, 196), text(100, 12, "in linea con la schiena, tieni 1 s", 8.5, weight=500), arr)


def affondo_rotazione():
    a = ("ankle0", 120, G)
    legs = [(78, -2), (-58, -70)]
    s0 = build(P(trunk=128, legs=legs, anchor=a))
    floor = (s0["ankle0"][0] - 10, G)
    s = build(P(trunk=128, legs=legs, anchor=a, arms=[("ik", floor, 1), ("ik", floor, 1)]))
    e = build(P(trunk=128, legs=legs, anchor=a, arms=[("ik", floor, 1), (180, 180)]))
    arr = arrow((s["hand1"][0] + 10, s["hand1"][1] - 14), (e["hand1"][0] + 6, e["hand1"][1] + 2),
                bend=10, label="ruota il busto,", label_pos=(48, 18))
    return scene(s, e, ground(), text(48, 29, "braccio al soffitto", 8.5) +
                 text(48, 40, "cambia lato a metà", 8, weight=500), arr)


def squat_profondo():
    a = ("ankle0", 80, G)
    s = build(P(arms=[(90, 90), (90, 90)], anchor=a))
    e = build(P(trunk=152, legs=[(100, -38), (100, -38)], arms=[(95, 95), (95, 95)], anchor=a))
    arr = arrow((s["hip"][0] - 14, s["hip"][1]), (e["hip"][0] - 10, e["hip"][1] + 2),
                bend=8, label="scendi in basso", label_pos=(40, 40))
    return scene(s, e, ground(), text(160, 70, "fermo 3 s,", 9) +
                 text(160, 81, "ginocchia in fuori", 8.5, weight=500), arr)


# ----------------------------------------------------- varianti di A per settimana
def squat_elastico():
    a = ("ankle0", 80, G)
    st = build(P(anchor=a))
    sq = build(P(trunk=140, legs=[(80, -25), (80, -25)], anchor=a))

    def held(J0, pose):
        tgt = (J0["shoulder"][0] + 5, J0["shoulder"][1] + 1)
        return build(dict(pose, arms=[("ik", tgt, -1), ("ik", tgt, -1)]))
    s = held(st, P(anchor=a))
    e = held(sq, P(trunk=140, legs=[(80, -25), (80, -25)], anchor=a))
    band = (line((s["ankle0"][0] + 2, G - 1), s["hand0"], "#bbb", 1.6, dash="3 2") +
            line((e["ankle0"][0] + 2, G - 1), e["hand0"], "#333", 1.6, dash="3 2"))
    arr = arrow((s["hip"][0] - 14, s["hip"][1]), (e["hip"][0] - 10, e["hip"][1] + 2),
                bend=8, label="giù in 3 s", label_pos=(40, 40))
    return scene(s, e, ground(), band + text(160, 60, "elastico sotto i piedi,", 8, weight=500) +
                 text(160, 70, "tenuto alle spalle", 8, weight=500) +
                 text(160, 84, "fermo 1 s · su in 1 s", 8.5), arr)


def piegamento_basso():
    top = G - 24
    hand = (138, top)
    ankle = (68, G)

    def mk(t):
        return dict(trunk=t, legs=[(t - 180, t - 180), (t - 180, t - 180)],
                    arms=[("ik", hand, -1), ("ik", hand, -1)], anchor=("ankle0",) + ankle)
    t0 = solve_trunk(mk, "shoulder", hand, 30, 170, 92)
    t1 = solve_trunk(mk, "shoulder", hand, 13, 170, 92)
    s, e = build(mk(t0)), build(mk(t1))
    arr = arrow((s["neck"][0] - 4, s["neck"][1] - 12), (e["neck"][0] - 4, e["neck"][1] - 10),
                bend=-5, label="petto verso il bordo", label_pos=(150, 16))
    return scene(s, e, ground() + chair(124, 150, top + 2),
                 text(60, 30, "piano più basso,", 8.5, weight=500) +
                 text(60, 40, "o mani a terra", 8.5, weight=500), arr)


ALL = {
    "stacco_una_gamba": stacco_una_gamba,
    "ponte_terra": lambda: ponte("terra"),
    "ponte_palla": lambda: ponte("palla"),
    "ponte_curl": lambda: ponte("curl"),
    "affondo_laterale": affondo_laterale,
    "pike_sedia": lambda: pike("sedia"),
    "pike_terra": lambda: pike("terra"),
    "face_pull": face_pull,
    "plank_laterale": plank_laterale,
    "pallof": pallof,
    "pattinatore": pattinatore,
    "pattinatore_salto": lambda: pattinatore(True),
    "plank_tocco_spalla": plank_tocco_spalla,
    "gatto_cammello": gatto_cammello,
    "affondo_rotazione": affondo_rotazione,
    "squat_profondo": squat_profondo,
    "bird_dog": bird_dog,
    "ponte_pausa": lambda: ponte("terra", True),
    "squat_elastico": squat_elastico,
    "piegamento_basso": piegamento_basso,
}

if __name__ == "__main__":
    import sys
    html = ['<html><body style="display:grid;grid-template-columns:repeat(4,300px);gap:6px;margin:4px">']
    for k, f in ALL.items():
        html.append(f'<div style="border:1px solid #ccc"><div style="font:11px sans-serif">{k}</div>{f()}</div>')
    html.append("</body></html>")
    open(sys.argv[1], "w").write("\n".join(html))
