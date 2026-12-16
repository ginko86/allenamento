"""Disegni degli esercizi. Ogni funzione restituisce un SVG.
Posa grigia = partenza, posa nera = arrivo, frecce = movimento."""
from figure import (build, scene, arrow, text, ground, mat, wall, table,
                    solve_trunk, line, GROUND, INK)

STAND = dict(trunk=180, legs=[(0, 0), (0, 0)], arms=[(0, 0), (0, 0)])


def P(**kw):
    p = dict(STAND)
    p.update(kw)
    return p


def squat(veloce=False):
    a = ("ankle0", 80, GROUND)
    s = build(P(arms=[(90, 90), (90, 90)], anchor=a))
    e = build(P(trunk=140, legs=[(80, -25), (80, -25)],
                arms=[(100, 95), (100, 95)], anchor=a))
    lab = "1 s giù · 1 s su" if veloce else "giù in 3 s"
    arr = arrow((s["hip"][0] - 14, s["hip"][1]), (e["hip"][0] - 10, e["hip"][1] + 2),
                bend=8, label=lab, label_pos=(40, 40))
    extra = "" if veloce else text(165, 78, "fermo 1 s") + text(165, 88, "su in 1 s")
    return scene(s, e, ground(), extra, arr)


def affondo_indietro():
    a = ("ankle0", 120, GROUND)
    s = build(P(anchor=a))
    e = build(P(legs=[(80, 0), (-12, -95)], anchor=a))
    arr = arrow((s["toe1"][0] - 6, GROUND - 4), (e["ankle1"][0] + 4, GROUND - 4),
                bend=-10)
    arr += text(32, 48, "passo lungo") + text(32, 59, "indietro")
    arr += arrow((s["hip"][0] + 14, s["hip"][1] - 4), (e["hip"][0] + 16, e["hip"][1] + 2),
                 bend=-4)
    return scene(s, e, ground(), text(e["knee0"][0] + 12, e["knee0"][1] - 2, "90°") +
                 text(30, 80, "ginocchio", 8, weight=500) + text(30, 89, "quasi a terra", 8, weight=500), arr)


def wall_sit(sec=30):
    wx = 60
    a = ("ankle0", wx + 5 + 24, GROUND)
    arms = [(25, -155), (25, -155)]
    s = build(P(legs=[(30, 30), (30, 30)], arms=arms, anchor=a))
    e = build(P(legs=[(90, 0), (90, 0)], arms=arms, anchor=a))
    # sposta in x così il bacino tocca il muro
    arr = arrow((wx + 12, s["hip"][1] - 20), (wx + 12, e["hip"][1] - 22),
                bend=0, label="scivola giù", label_pos=(wx + 42, s["hip"][1] - 22))
    return scene(s, e, ground() + wall(wx, side=-1),
                 text(e["knee0"][0] + 4, e["knee0"][1] - 6, "90°") +
                 text(150, 60, f"{sec} s fermo", 9), arr)


def piegamento_inclinato():
    top = 62
    hand = (138, top)
    ankle = (60, GROUND)

    def mk(t, d_ua=None):
        return dict(trunk=t, legs=[(t - 180, t - 180), (t - 180, t - 180)],
                    arms=[("ik", hand, -1), ("ik", hand, -1)],
                    anchor=("ankle0",) + ankle)
    t0 = solve_trunk(mk, "shoulder", hand, 30.5, 170, 95)
    t1 = solve_trunk(mk, "shoulder", hand, 13, 170, 95)
    s, e = build(mk(t0)), build(mk(t1))
    arr = arrow((s["neck"][0] - 4, s["neck"][1] - 12), (e["neck"][0] - 4, e["neck"][1] - 10),
                bend=-5, label="petto verso il tavolo", label_pos=(150, 22))
    return scene(s, e, ground() + table(128, 190, top),
                 text(40, 30, "corpo", 8.5, weight=500) + text(40, 40, "in linea", 8.5, weight=500), arr)


def rematore_trx():
    anc = (186, 6)
    ankle = (120, GROUND)

    def mk_arms(t, arms):
        return dict(trunk=t, legs=[(t + 180, t + 180), (t + 180, t + 180)],
                    arms=arms, anchor=("ankle0",) + ankle)
    # partenza: braccia tese verso l'ancoraggio
    t0 = -142
    s0 = build(mk_arms(t0, [(0, 0), (0, 0)]))
    from figure import angle_of, add
    ang = angle_of(s0["shoulder"], anc)
    s = build(mk_arms(t0, [(ang, ang), (ang, ang)]))
    L = ((anc[0] - s["hand0"][0]) ** 2 + (anc[1] - s["hand0"][1]) ** 2) ** 0.5
    # arrivo: corpo più verticale, mani al petto (lunghezza cinghia uguale)
    t1 = solve_trunk(lambda t: mk_arms(t, [(0, 0), (0, 0)]), "shoulder", anc, L + 6, -142, -179)
    e0 = build(mk_arms(t1, [(0, 0), (0, 0)]))
    hand_e = add(e0["shoulder"], 50, 10)  # mano a lato del petto
    e = build(mk_arms(t1, [("ik", hand_e, -1), ("ik", hand_e, -1)]))
    straps = (line(anc, s["hand0"], "#bdbdbd", 1.4) + line(anc, e["hand0"], "#333", 1.4) +
              f'<circle cx="{anc[0]}" cy="{anc[1]}" r="2.5" fill="#333"/>')
    arr = arrow((s["neck"][0] - 8, s["neck"][1] - 10), (e["neck"][0] - 8, e["neck"][1] - 12),
                bend=-6, label="tira", label_pos=(70, 18))
    return scene(s, e, ground() + straps,
                 text(168, 68, "gomiti vicini,", 8.5, weight=500) +
                 text(168, 78, "chiudi le scapole", 8.5, weight=500), arr)


def _bisect(f, lo, hi, n=50):
    flo = f(lo)
    for _ in range(n):
        mid = (lo + hi) / 2
        if (f(mid) > 0) == (flo > 0):
            lo, flo = mid, f(mid)
        else:
            hi = mid
    return (lo + hi) / 2


def plank():
    # avambracci a terra, punte dei piedi a terra, corpo in linea
    def mk(t):
        return dict(trunk=t, legs=[(t + 180, t + 180)] * 2, arms=[(0, -90), (0, -90)],
                    facing=-1, foot=[t + 180 - 150, t + 180 - 150],
                    anchor=("toe0", 172, GROUND))
    t = _bisect(lambda t: build(mk(t))["elbow0"][1] - GROUND + 1.5, -125, -91)
    e = build(mk(t))
    guide = line((e["head"][0] - 8, e["head"][1]), (e["ankle0"][0] + 8, e["ankle0"][1]),
                 "#777", 1, dash="3 3")
    return scene(None, e, ground() + mat(10, 190), guide +
                 text(100, 30, "fermo 30 s, respira", 9) +
                 text(100, 42, "gomiti sotto le spalle, corpo in linea", 8.5, weight=500), "")


def dead_bug():
    a = ("hip", 112, GROUND - 9)
    base = dict(trunk=-90, facing=1, anchor=a)
    s = build(dict(base, legs=[(180, 90), (180, 90)], arms=[(180, 180), (180, 180)]))
    e = build(dict(base, legs=[(180, 90), (97, 97)], arms=[(-97, -97), (180, 180)]))
    arr = arrow((s["hand0"][0] - 4, s["hand0"][1] + 2), (e["hand0"][0] + 2, e["hand0"][1] - 6),
                bend=10, label="braccio", label_pos=(48, 40))
    arr += arrow((s["ankle1"][0] + 4, s["ankle1"][1] - 2), (e["ankle1"][0] - 2, e["ankle1"][1] - 6),
                 bend=-10, label="gamba opposta", label_pos=(160, 40))
    return scene(s, e, ground() + mat(14, 196),
                 text(112, 106, "schiena bassa schiacciata sul tappetino", 8, weight=500), arr)


def mountain_climber():
    def mk(t, legs):
        return dict(trunk=t, facing=-1, legs=legs, arms=[(0, 0), (0, 0)],
                    foot=[t + 180 - 150, t + 180 - 150], anchor=("hand0", 52, GROUND))
    t = _bisect(lambda t: build(mk(t, [(t + 180, t + 180)] * 2))["toe1"][1] - GROUND, -135, -95)
    straight = (t + 180, t + 180)
    s = build(mk(t, [straight, straight]))
    e = build(mk(t, [(-50, 20), straight]))
    arr = arrow((s["knee0"][0] + 2, s["knee0"][1] + 7), (e["knee0"][0] + 3, e["knee0"][1] + 7),
                bend=6)
    return scene(s, e, ground(), text(120, 34, "ginocchio al petto, alterna", 8) +
                 text(120, 46, "bacino basso, mani sotto le spalle", 8, weight=500), arr)


A = {
    "squat_lento": squat,
    "affondo_indietro": affondo_indietro,
    "wall_sit": wall_sit,
    "piegamento_inclinato": piegamento_inclinato,
    "rematore_trx": rematore_trx,
    "plank": plank,
    "dead_bug": dead_bug,
    "squat_veloce": lambda: squat(True),
    "mountain_climber": mountain_climber,
}

if __name__ == "__main__":
    import sys
    html = ['<html><body style="display:grid;grid-template-columns:repeat(3,330px);gap:8px">']
    for k, f in A.items():
        html.append(f'<div style="border:1px solid #ccc"><div>{k}</div>{f()}</div>')
    html.append("</body></html>")
    open(sys.argv[1], "w").write("\n".join(html))
