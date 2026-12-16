"""Figure stilizzate in SVG, viste di lato, costruite per cinematica diretta.

Angoli in gradi: 0 = verso il basso, 90 = verso destra, 180 = verso l'alto,
-90 = verso sinistra. Coordinate SVG (y cresce verso il basso).
"""
import math

# Lunghezze dei segmenti (unità del disegno; figura in piedi alta circa 96)
TRUNK = 32       # anca -> collo
SHOULDER = 28    # anca -> spalla (lungo il tronco)
NECK_HEAD = 9    # collo -> centro testa
HEAD_R = 7
THIGH = 24
SHIN = 24
FOOT = 6
UPPER_ARM = 16
FOREARM = 15

GROUND = 100

GHOST = "#b4b4b4"
INK = "#111111"


def d(a):
    r = math.radians(a)
    return math.sin(r), math.cos(r)


def add(p, a, length):
    dx, dy = d(a)
    return (p[0] + dx * length, p[1] + dy * length)


def angle_of(p, q):
    """Angolo (nella convenzione sopra) del vettore p->q."""
    return math.degrees(math.atan2(q[0] - p[0], q[1] - p[1]))


def ik_arm(shoulder, target, bend, a=UPPER_ARM, b=FOREARM):
    """Gomito per un braccio a due segmenti che porta la mano su target.
    bend = +1 o -1 sceglie da che parte si piega il gomito."""
    dist = math.dist(shoulder, target)
    dist = min(dist, a + b - 1e-6)
    base = angle_of(shoulder, target)
    cos_alpha = (a * a + dist * dist - b * b) / (2 * a * dist)
    alpha = math.degrees(math.acos(max(-1, min(1, cos_alpha))))
    elbow = add(shoulder, base + bend * alpha, a)
    hand = add(elbow, angle_of(elbow, target), b)
    return elbow, hand


def build(pose):
    """pose: dict con trunk, legs [(coscia, tibia), ...], arms [(braccio,
    avambraccio) | ('ik', (x, y), bend)], facing (+1 destra, -1 sinistra),
    anchor (nome_giunto, x, y)."""
    facing = pose.get("facing", 1)
    hip = (0.0, 0.0)
    t = pose["trunk"]
    if isinstance(t, tuple):  # ("verso", x, y): tronco orientato verso un punto
        hx, hy = pose["hip"]
        t = angle_of((hx, hy), (t[1], t[2]))
    J = {"hip": hip,
         "shoulder": add(hip, t, SHOULDER),
         "neck": add(hip, t, TRUNK),
         "head": add(hip, t, TRUNK + NECK_HEAD)}
    leg_ik = []
    for i, leg in enumerate(pose["legs"]):
        if leg[0] == "ik":
            leg_ik.append(i)
            continue
        th, sh = leg
        J[f"knee{i}"] = add(hip, th, THIGH)
        J[f"ankle{i}"] = add(J[f"knee{i}"], sh, SHIN)
        fa = pose.get("foot", [None, None])[i]
        if fa is None:
            fa = sh + 90 * facing
        J[f"toe{i}"] = add(J[f"ankle{i}"], fa, FOOT)
    # le braccia con IK hanno bisogno della posizione finale: prima ancoriamo
    ax, ay = 0.0, 0.0
    if "hip" in pose:
        ax, ay = pose["hip"]
    elif "anchor" in pose and not pose["anchor"][0].startswith("hand"):
        name, x, y = pose["anchor"]
        ax, ay = x - J[name][0], y - J[name][1]
    elif "anchor" in pose:
        # ancoraggio sulla mano: solo con angoli espliciti
        tmp = dict(J)
        ua, fa_ = pose["arms"][int(pose["anchor"][0][-1])]
        e = add(tmp["shoulder"], ua, UPPER_ARM)
        h = add(e, fa_, FOREARM)
        name, x, y = pose["anchor"]
        ax, ay = x - h[0], y - h[1]
    J = {k: (v[0] + ax, v[1] + ay) for k, v in J.items()}
    for i in leg_ik:
        _, target, bend = pose["legs"][i]
        k, a = ik_arm(J["hip"], target, bend, THIGH, SHIN)
        J[f"knee{i}"], J[f"ankle{i}"] = k, a
        sh = angle_of(k, a)
        fa = pose.get("foot", [None, None])[i]
        if fa is None:
            fa = sh + 90 * facing
        J[f"toe{i}"] = add(a, fa, FOOT)
    for i, arm in enumerate(pose["arms"]):
        if arm[0] == "ik":
            e, h = ik_arm(J["shoulder"], arm[1], arm[2])
        else:
            e = add(J["shoulder"], arm[0], UPPER_ARM)
            h = add(e, arm[1], FOREARM)
        J[f"elbow{i}"], J[f"hand{i}"] = e, h
    return J


def solve_trunk(make_pose, joint, target, dist, lo, hi, steps=400):
    """Trova l'angolo del tronco per cui il giunto dista `dist` da target.
    Scorre da `lo` verso `hi` e prende il primo attraversamento, poi
    raffina per bisezione. Errore se non c'è soluzione nell'intervallo."""
    def f(t):
        return math.dist(build(make_pose(t))[joint], target) - dist
    prev_t, prev_f = lo, f(lo)
    for i in range(1, steps + 1):
        t = lo + (hi - lo) * i / steps
        ft = f(t)
        if (ft > 0) != (prev_f > 0):
            a, b, fa = prev_t, t, prev_f
            for _ in range(50):
                m = (a + b) / 2
                fm = f(m)
                if (fm > 0) == (fa > 0):
                    a, fa = m, fm
                else:
                    b = m
            return (a + b) / 2
        prev_t, prev_f = t, ft
    raise ValueError(f"nessuna soluzione per {joint} tra {lo} e {hi}")


def line(p, q, color, w, opacity=1.0, dash=None):
    extra = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<line x1="{p[0]:.1f}" y1="{p[1]:.1f}" x2="{q[0]:.1f}" '
            f'y2="{q[1]:.1f}" stroke="{color}" stroke-width="{w}" '
            f'stroke-linecap="round" stroke-opacity="{opacity}"{extra}/>')


def draw(J, color=INK, w=3.2, legs=2, arms=2, curve=0, front=False):
    """Arti lontani (indice 1) più chiari, per dare profondità.
    Nella vista di fronte (front=True) i due lati hanno lo stesso tono."""
    out = []
    far_op = 1.0 if front else 0.45
    for i in reversed(range(arms)):
        op = far_op if i == 1 else 1
        out.append(line(J["shoulder"], J[f"elbow{i}"], color, w * 0.9, op))
        out.append(line(J[f"elbow{i}"], J[f"hand{i}"], color, w * 0.9, op))
    for i in reversed(range(legs)):
        op = far_op if i == 1 else 1
        out.append(line(J["hip"], J[f"knee{i}"], color, w, op))
        out.append(line(J[f"knee{i}"], J[f"ankle{i}"], color, w, op))
        out.append(line(J[f"ankle{i}"], J[f"toe{i}"], color, w * 0.8, op))
    if curve:
        hx, hy = J["hip"]; nx, ny = J["neck"]
        dx, dy = nx - hx, ny - hy
        n = math.hypot(dx, dy)
        cx, cy = (hx + nx) / 2 - dy / n * curve, (hy + ny) / 2 + dx / n * curve
        out.append(f'<path d="M{hx:.1f},{hy:.1f} Q{cx:.1f},{cy:.1f} {nx:.1f},{ny:.1f}" '
                   f'fill="none" stroke="{color}" stroke-width="{w*1.15}" stroke-linecap="round"/>')
    else:
        out.append(line(J["hip"], J["neck"], color, w * 1.15))
    h = J["head"]
    out.append(f'<circle cx="{h[0]:.1f}" cy="{h[1]:.1f}" r="{HEAD_R}" '
               f'fill="white" stroke="{color}" stroke-width="{w*0.8}"/>')
    return "\n".join(out)


def arrow(p, q, bend=0.0, label=None, label_pos=None, color=INK):
    """Freccia curva da p a q. bend sposta il punto di controllo
    perpendicolarmente (positivo = a sinistra del verso p->q)."""
    mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
    dx, dy = q[0] - p[0], q[1] - p[1]
    n = math.hypot(dx, dy) or 1
    cx, cy = mx - dy / n * bend, my + dx / n * bend
    s = (f'<path d="M{p[0]:.1f},{p[1]:.1f} Q{cx:.1f},{cy:.1f} '
         f'{q[0]:.1f},{q[1]:.1f}" fill="none" stroke="{color}" '
         f'stroke-width="1.6" marker-end="url(#ah)"/>')
    if label:
        lx, ly = label_pos or (cx, cy)
        s += (f'<text x="{lx:.1f}" y="{ly:.1f}" font-size="9.5" '
              f'font-weight="600" fill="{color}" text-anchor="middle">'
              f'{label}</text>')
    return s


def text(x, y, s, size=9.5, anchor="middle", weight=600, color=INK):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" '
            f'font-weight="{weight}" fill="{color}" '
            f'text-anchor="{anchor}">{s}</text>')


def ground(x0=4, x1=196, y=GROUND):
    return (f'<line x1="{x0}" y1="{y}" x2="{x1}" y2="{y}" stroke="#555" '
            f'stroke-width="1.2"/>')


def mat(x0, x1, y=GROUND):
    return (f'<rect x="{x0}" y="{y-2.5}" width="{x1-x0}" height="2.5" '
            f'fill="#d6d6d6" stroke="#888" stroke-width="0.6"/>')


def wall(x, y0=8, y1=GROUND, side=-1):
    hatch = "".join(
        line((x, y), (x + side * 5, y + 5), "#777", 0.8)
        for y in range(int(y0), int(y1) - 4, 7))
    return line((x, y0), (x, y1), "#444", 2) + hatch


def table(x0, x1, top):
    return (f'<rect x="{x0}" y="{top}" width="{x1-x0}" height="3.5" '
            f'fill="#cfcfcf" stroke="#555" stroke-width="0.8"/>' +
            line((x0 + 4, top + 3.5), (x0 + 4, GROUND), "#555", 2) +
            line((x1 - 4, top + 3.5), (x1 - 4, GROUND), "#555", 2))


def svg(body, w=200, h=108):
    return (f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" '
            f'font-family="Inter, DejaVu Sans, sans-serif">'
            f'<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" '
            f'markerWidth="5" markerHeight="5" orient="auto-start-reverse">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="{INK}"/></marker></defs>'
            f'{body}</svg>')


def scene(start, end, extras_before="", extras_after="", arrows="", curves=(0, 0), front=False):
    """start: giunti della posa di partenza (grigia) o None;
    end: giunti della posa di arrivo (nera)."""
    parts = [extras_before]
    if start is not None:
        parts.append(draw(start, GHOST, 3.0, curve=curves[0], front=front))
    parts.append(draw(end, INK, 3.2, curve=curves[1], front=front))
    parts.append(extras_after)
    parts.append(arrows)
    return svg("\n".join(parts))


def ball(cx, r, y=GROUND):
    return (f'<circle cx="{cx}" cy="{y-r}" r="{r}" fill="#e4e4e4" stroke="#555" '
            f'stroke-width="1.2"/>')


def chair(x0, x1, top):
    """Sedia vista di lato: seduta, gambe, schienale a sinistra."""
    return (line((x0, top), (x1, top), "#555", 3) + line((x0 + 2, top), (x0 + 2, GROUND), "#555", 2) +
            line((x1 - 2, top), (x1 - 2, GROUND), "#555", 2) +
            line((x0 + 1, top), (x0 + 1, top - 30), "#555", 2.5))
