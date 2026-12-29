"""The Olympic table tennis hall of 2024 as a rough but measured model.   python show_court.py <out dir> bake|look [samples]      (pip install bpy pillow)
Every size below was measured in photographs taken in the hall on 29 July 2024 (Wikimedia Commons, CC BY 4.0, see assets/CREDITS.md): the table is 2.74 x 1.525 x 0.76 m, that gives the
position of the camera and with it everything that stands on the floor. Colours are sampled from the same pictures. The words and patterns on the cloth are our own.
Blender axes: x to the player's right, y towards the opponent, z up. One mesh, one picture with the colours, one with the calculated light."""
import bpy, math, sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from mathutils import Vector
OUT, MODE, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 64; os.makedirs(OUT, exist_ok=True)
# ---- picture with all colours ------------------------------------------------------------------------------------------------------------------
A = 2048; im = Image.new('RGB', (A, A), '#17384c'); D = ImageDraw.Draw(im); FONT = next((p for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.exists(p)), None); font = lambda s: ImageFont.truetype(FONT, s) if FONT else ImageFont.load_default(s)
COL = dict(floor='#5f6160', arena='#3f98a3', top='#9d9d98', black='#1b1b1f', pink='#e9b4dc', navy='#1c4a66', navy2='#17405a', wall='#1d4259', mint='#4fc9bf', red='#b31f31', seat='#24477a', riser='#6c7278', truss='#16181b', roof='#4b5150', chair='#175468', white='#e8ebe8', steel='#8f979b', teal='#2d8a96', pad='#d9b9d2', duct='#7d8482')
SW = {}
for i, (k, c) in enumerate(COL.items()): D.rectangle((i * 64, 0, i * 64 + 63, 63), fill=c); SW[k] = (i * 64 + 16, 16, i * 64 + 47, 47)
def art(x0, y0, w, h, seed, kind):                                                          # large plain shapes in four blues and greens: quarter discs, rings, stripes, dots
    r = np.random.RandomState(seed); P = ['#1c4a66', '#2a7f8e', '#5ccfc6', '#a9e4dd', '#17405a']; t = Image.new('RGB', (w, h), P[0]); d = ImageDraw.Draw(t); n = max(1, round(w / h)); c = w / n
    for i in range(n):
        x = i * c; a, b = r.choice(3, 2, replace=False); m = kind[i % len(kind)]; d.rectangle((x, 0, x + c, h), fill=P[a])
        if m == 'q': o = r.randint(2); d.ellipse((x - c if o else x, 0, x + c if o else x + 2 * c, 2 * h), fill=P[(b + 1) % 4]); d.ellipse((x - c * .5 if o else x + c * .5, h * .5, x + c * .5 if o else x + 1.5 * c, 1.5 * h), fill=P[a])
        elif m == 'f':
            for k in range(6): d.pieslice((x, h * .02, x + c * 2, h * 2), 180 + k * 15, 180 + k * 15 + 15, fill=P[(a + k) % 4])
            d.ellipse((x + c * .62, h * .66, x + c * 1.38, h * 1.4), fill=P[0])
        elif m == 's': [d.rectangle((x, k * h / 8, x + c, k * h / 8 + h / 16), fill=P[b]) for k in range(8)]
        elif m == 'd': [d.ellipse((x + k * c / 9, j * h / 9, x + k * c / 9 + c / 22, j * h / 9 + c / 22), fill=P[3]) for k in range(9) for j in range(9)]
        elif m == 't': d.polygon([(x, h), (x + c, h), (x + c, 0)], fill=P[(b + 1) % 4])
        e = Image.new('RGB', (w, h)); e.paste(t); t = Image.composite(t, e, Image.linear_gradient('L').resize((w, h)).point(lambda v: 255)); d = ImageDraw.Draw(t)
    im.paste(t.crop((0, 0, w, h)), (x0, y0)); return x0, y0
def words(x0, y0, w, h, s, bg, size, fg='#eef4f2'): D.rectangle((x0, y0, x0 + w - 1, y0 + h - 1), fill=bg); D.multiline_text((x0 + w / 2, y0 + h / 2), s, fill=fg, font=font(size), anchor='mm', align='center', spacing=size * .12)
T = {}                                                                                       # panels 1.42 x 0.77 m
for i, (n, k) in enumerate([('a0', 'qf'), ('a1', 'fd'), ('a2', 'sq'), ('a3', 'tf')]): art(i * 512, 64, 512, 278, 11 + i, k); T[n] = (i * 512 + 3, 67, i * 512 + 508, 339)
words(0, 342, 512, 278, 'TABLE\nTENNIS', COL['navy'], 78); T['w0'] = (3, 345, 508, 617); words(512, 342, 512, 278, 'CENTRE\nCOURT', COL['teal'], 72); T['w1'] = (515, 345, 1020, 617); words(1024, 342, 512, 278, '', COL['navy'], 9); T['ball'] = (1027, 345, 1532, 617); D.ellipse((1200, 401, 1360, 561), outline='#eef4f2', width=9); D.arc((1140, 401, 1300, 561), -62, 62, fill='#eef4f2', width=9)
words(1536, 342, 512, 278, '', COL['navy2'], 9); T['plain'] = (1539, 345, 2044, 617); [D.line((1536 + k * 128, 342, 1536 + k * 128 + 6, 620), fill='#1a455f', width=5) for k in range(1, 4)]
art(0, 622, 2048, 246, 5, 'sqfdqtfs'); words(560, 622, 620, 246, 'TABLE TENNIS', COL['navy'], 74); T['band'] = (3, 625, 2044, 865); D.rectangle((0, 870, 2047, 930), fill=COL['navy']); [D.text((60 + k * 256, 900), 'TABLE TENNIS', fill='#dfeae8', font=font(22), anchor='lm') for k in range(8)]; T['ledge'] = (3, 873, 2044, 927)
words(0, 934, 512, 340, '', COL['mint'], 9); T['desk'] = (3, 937, 508, 1270); q = Image.new('RGBA', (300, 300), (0, 0, 0, 0)); e = ImageDraw.Draw(q); e.rectangle((60, 90, 240, 210), outline='#175468', width=6); e.line((150, 78, 150, 222), fill='#175468', width=6); [(e.ellipse((x - 26, y - 26, x + 26, y + 26), fill='#175468'), e.line((x, y, x + sx * 44, y + 40 * sx), fill='#175468', width=11)) for x, y, sx in ((44, 62, -1), (256, 238, 1))]; q = q.rotate(-35, resample=3); im.paste(q, (106, 954), q)
words(516, 934, 512, 340, '', COL['black'], 9); D.rectangle((516, 934, 1027, 1273), outline=COL['red'], width=26); T['score'] = (518, 936, 1025, 1271); [D.text((x, y), s, fill='#c58a1e', font=font(z), anchor='mm') for x, y, s, z in ((640, 1000, 'PLAYER 1', 26), (900, 1000, 'PLAYER 2', 26), (700, 1130, '4', 90), (772, 1130, '-', 70), (846, 1130, '2', 90))]
words(1032, 934, 340, 200, '', '#1470b8', 9); [D.rectangle((1040 + k * 66, 1080, 1096 + k * 66, 1126), fill=c) for k, c in enumerate(('#2a9d57', '#c33', '#2a9d57', '#3aa0d8', '#c33'))]; D.rectangle((1130, 950, 1270, 1070), fill='#43b04a'); T['screen'] = (1034, 936, 1370, 1132)
SRGB = np.asarray(im)
# ---- the mesh: quads with a place in the colour picture and one in the light picture -----------------------------------------------------------------
Qv, Qt, Qd = [], [], []
def quad(a, b, c, d, t='black', dens=16, flip=False): Qv.append((a, b, c, d) if not flip else (b, a, d, c)); Qt.append(SW[t] if t in SW else T.get(t, t)); Qd.append(dens)          # a b c d: lower left, lower right, upper right, upper left as seen from its bright side
def box(x0, x1, y0, y1, z0, z1, t='black', dens=16, faces='xXyYzZ', tex=None):
    f = tex or {}; g = lambda k: f.get(k, t)
    if 'x' in faces: quad((x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), g('x'), dens)
    if 'X' in faces: quad((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), g('X'), dens)
    if 'y' in faces: quad((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), g('y'), dens)
    if 'Y' in faces: quad((x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1), g('Y'), dens)
    if 'z' in faces: quad((x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0), g('z'), dens)
    if 'Z' in faces: quad((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), g('Z'), dens)
def panel(p, q, h, front, back='plain', dens=20, th=.03):                                    # a cloth panel standing between two floor points; "front" is seen from the left of p -> q
    p, q = np.array(p, float), np.array(q, float); u = (q - p) / np.linalg.norm(q - p); n = np.array([-u[1], u[0]]) * th / 2; a, b, c, d = p + n, q + n, q - n, p - n; g = .012; P = lambda v, z: (v[0], v[1], z)
    quad(P(b - u * g, .01), P(a + u * g, .01), P(a + u * g, h), P(b - u * g, h), front, dens); quad(P(d + u * g, .01), P(c - u * g, .01), P(c - u * g, h), P(d + u * g, h), back, dens); quad(P(d, h), P(c, h), P(b, h), P(a, h), 'navy2', 8)
def fence(p, q, seq, h=.77, w=1.42, dens=20, flip=False):
    p, q = np.array(p, float), np.array(q, float); L = np.linalg.norm(q - p); n = max(1, round(L / w))
    for i in range(n): a, b = p + (q - p) * i / n, p + (q - p) * (i + 1) / n; (panel(b, a, h, seq[i % len(seq)], dens=dens) if flip else panel(a, b, h, seq[i % len(seq)], dens=dens))
def base(cx, cy, dens=64, full=True):                                                        # arch: feet 1.88 x 1.06 m, top 0.58 m, band 0.06 .. 0.11 m; measured points (0.94, 0) (0.65, 0.29) (0.35, 0.49) (0, 0.58)
    N = 20 if full else 8; o = lambda t: (.94 * t, .58 * (1 - abs(t) ** 2.15)); i = lambda t: (.84 * t, .52 * (1 - abs(t) ** 2.15)); ts = np.linspace(-1, 1, N + 1)
    for s in (-1, 1):
        x = cx + s * .53
        for a, b in zip(ts[:-1], ts[1:]):
            oa, ob, ia, ib = o(a), o(b), i(a), i(b); f = lambda p, dx=0: (x + dx * s, cy + p[1 - 1], p[1]); quad(f(ia, .006), f(ib, .006), f(ob, .006), f(oa, .006), 'pink', dens, s < 0); quad((x, cy + ia[0], 0), (x, cy + ib[0], 0), f(ib), f(ia), 'black', dens, s < 0)
            quad((x - s * .14, cy + oa[0], oa[1]), (x - s * .14, cy + ob[0], ob[1]), (x, cy + ob[0], ob[1]), (x, cy + oa[0], oa[1]), 'pink' if full and False else 'black', dens, s > 0)
    for a, b in zip(ts[:-1], ts[1:]):                                                        # shell between the two sides, open at the ends (the pink-rimmed notch)
        oa, ob = o(a), o(b)
        if min(oa[1], ob[1]) > .16: quad((cx + .53, cy + oa[0], oa[1] - .012), (cx + .53, cy + ob[0], ob[1] - .012), (cx - .53, cy + ob[0], ob[1] - .012), (cx - .53, cy + oa[0], oa[1] - .012), 'black', dens)
    for s in (-1, 1):
        y = cy + s * .84; M = 8 if full else 3; k = lambda t: (cx + .53 * t, y - s * .10 * (1 - t * t), .03 + .17 * (1 - abs(t) ** 3))
        for j in range(M): a, b = k(-1 + 2 * j / M), k(-1 + 2 * (j + 1) / M); quad((a[0], a[1], a[2]), (b[0], b[1], b[2]), (b[0], b[1], b[2] + .022), (a[0], a[1], a[2] + .022), 'pink', dens, s > 0); quad((a[0], a[1], a[2] + .022), (b[0], b[1], b[2] + .022), (b[0], b[1] - s * .06, max(b[2], .19) + .02), (a[0], a[1] - s * .06, max(a[2], .19) + .02), 'black', dens, s > 0)
        for x in (-.40, .40): X = cx + x; a, b = (cy + s * .58, .36), (cy + s * .90, .70); [quad((X - w, a[0], a[1] + o2), (X + w, a[0], a[1] + o2), (X + w, b[0], b[1] + o2), (X - w, b[0], b[1] + o2), t, dens, fl) for w, o2, t, fl in ((.05, .03, 'black', s > 0), (.05, -.03, 'pink', s < 0))]; [quad((X + e * .05, a[0], a[1] - .03), (X + e * .05, b[0], b[1] - .03), (X + e * .05, b[0], b[1] + .03), (X + e * .05, a[0], a[1] + .03), 'pink', dens, (e > 0) == (s < 0)) for e in (-1, 1)]
    box(cx - .30, cx + .30, cy - .16, cy + .16, .54, .70, 'black', dens, 'xXyY')
def table(cx, cy): box(cx - .7625, cx + .7625, cy - 1.37, cy + 1.37, .70, .76, 'black', 16, 'xXyYzZ', {'Z': 'top'}); [box(cx - .7625, cx + .7625, cy + a, cy + b, .7602, .7606, 'white', 12, 'Z') for a, b in ((-1.37, -1.345), (1.345, 1.37))]; [box(cx + a, cx + b, cy - 1.37, cy + 1.37, .7602, .7606, 'white', 12, 'Z') for a, b in ((-.7625, -.7375), (.7375, .7625), (-.004, .004))]; box(cx - .915, cx + .915, cy - .006, cy + .006, .76, .905, 'black', 12, 'yYZ'); base(cx, cy, 16, False)
def desk(cx, dens=40): x = cx - 2.9; box(x - .45, x + .25, -.53, .53, .06, .74, 'chair', dens, 'xXyYZ', {'X': 'desk', 'Z': 'white'}); box(x + .2502, x + .2506, -.50, .50, .08, .72, 'desk', dens, 'X')
def boards(cx):                                                                              # inner corner close to the umpire's desk, outer corner back at the fence
    for s in (-1, 1): a, b = (cx - 3.45, s * .52), (cx - 4.10, s * 1.56); l, r = (b, a) if s > 0 else (a, b); quad((*r, .02), (*l, .02), (*l, .80 if l is a else .86), (*r, .80 if r is a else .86), 'score', 30)
def chair(cx): x = cx + 1.61; box(x, x + .62, 0.0, 1.0, 0, .46, 'chair', 30, 'xXyYZ'); box(x + .56, x + .66, 0.0, 1.0, .46, .80, 'chair', 30, 'xXyYZ'); [box(x + .02, x + .54, a, b, .46, .56, 'chair', 30, 'xXyYZ', {'Z': 'pad'}) for a, b in ((0, .16), (.84, 1.0))]; box(x + .1, x + .13, 1.16, 1.19, 0, .72, 'black', 12, 'xXyY'); box(x + .08, x + .11, .98, 1.40, .72, 1.0, 'black', 40, 'xXyYZ', {'X': 'screen'})
SEQ = ['a0', 'w0', 'ball', 'a1', 'w1', 'a2', 'ball', 'w0', 'a3']; HL = 9.6; HW = 4.25
def court(cx, main):
    k = 1 if main else .4
    if main:                                                                                 # dark grey mat in patches: fine light close to the table
        for x0, x1, y0, y1, dn in ((-1.9, 1.9, -2.6, 2.6, 72), (-HW, -1.9, -2.6, 2.6, 30), (1.9, HW, -2.6, 2.6, 30), (-HW, HW, 2.6, HL, 22), (-HW, HW, -HL, -2.6, 22)): box(cx + x0, cx + x1, y0, y1, 0, 0.0, 'floor', dn, 'Z')
        base(cx, 0)
    else: box(cx - HW, cx + HW, -HL, HL, 0, 0.0, 'floor', 6, 'Z'); table(cx, 0)
    for s in (-1, 1): box(cx + s * (HW - .07) - .02, cx + s * (HW - .07) + .02, -HL, HL, 0, .002, 'pink', 6, 'Z'); box(cx - HW, cx + HW, s * (HL - .07) - .02, s * (HL - .07) + .02, 0, .002, 'white', 6, 'Z')
    dn = 22 if main else 8; fence((cx - HW, -HL + .9), (cx - HW, HL - .9), SEQ, dens=dn, flip=True); fence((cx + HW, -HL + .9), (cx + HW, HL - .9), ['plain'], dens=dn)
    for s in (-1, 1): fence((cx - HW + .9, s * HL), (cx + HW - .9, s * HL), ['w1', 'a1', 'ball', 'a3', 'w0'], dens=dn, flip=s > 0); [fence((cx + e * HW, s * (HL - .9)), (cx + e * (HW - .9), s * HL), ['ball'], w=1.3, dens=dn, flip=(s > 0) == (e < 0)) for e in (-1, 1)]
    desk(cx); boards(cx); chair(cx)
def stand(p, u, n, L, z0, rows, seats, aisles=(), tread=.85, rise=.42, dens=5):              # p: corner on the floor, u: along, n: away from the court
    p, u, n = (np.array(v, float) for v in (p, u, n)); F = lambda a, d, z: (*(p + u * a + n * d), z)
    for t in range(rows):
        d, z = t * tread, z0 + t * rise; quad(F(0, d, z - rise), F(L, d, z - rise), F(L, d, z), F(0, d, z), 'riser', dens); quad(F(0, d, z), F(L, d, z), F(L, d + tread, z), F(0, d + tread, z), 'riser', dens); a = .4
        while a < L - .3:
            if not any(abs(a - x) < .75 for x in aisles): seats.append([*[round(float(v), 3) for v in F(a, d + .42, z)], round(math.atan2(-n[0], -n[1]), 4), t])
            a += .56
        s = [0, *aisles, L]
        for a0, a1 in zip(s[:-1], s[1:]): a0, a1 = a0 + (.7 if a0 else 0), a1 - (.7 if a1 < L else 0); quad(F(a0, d + .62, z + .38), F(a1, d + .62, z + .38), F(a1, d + .70, z + .80), F(a0, d + .70, z + .80), 'seat', dens); quad(F(a0, d + .25, z + .40), F(a1, d + .25, z + .40), F(a1, d + .64, z + .38), F(a0, d + .64, z + .38), 'seat', dens)
SEATS = []; XL, XR, YE = -27.5, 7.4, 11.65
box(XL, 22, -26, 26, -.02, -.012, 'arena', 5, 'Z'); [court(c, c == 0) for c in (0, -10.5, -21)]
def wall(p, q, dens=14):                                                                     # ledge 0.77, patterned band to 2.43, dark wall to 3.41
    p, q = np.array(p, float), np.array(q, float); L = np.linalg.norm(q - p); u = (q - p) / L; n = np.array([u[1], -u[0]]); m = max(1, round(L / 13.6)); P = lambda v, z: (v[0], v[1], z)
    for i in range(m): a, b = p + u * L * i / m, p + u * L * (i + 1) / m; quad(P(a - n * .25, .02), P(b - n * .25, .02), P(b - n * .25, .77), P(a - n * .25, .77), 'ledge', dens); quad(P(a - n * .25, .77), P(b - n * .25, .77), P(b, .77), P(a, .77), 'navy2', 5); quad(P(a, .77), P(b, .77), P(b, 2.43), P(a, 2.43), 'band', dens); quad(P(a, 2.43), P(b, 2.43), P(b, 2.47), P(a, 2.47), 'white', 5); quad(P(a, 2.47), P(b, 2.47), P(b, 3.41), P(a, 3.41), 'wall', dens); quad(P(a, 3.41), P(b, 3.41), P(b + n * .5, 3.41), P(a + n * .5, 3.41), 'wall', 5)
for s in (1, -1): (wall((XL, s * YE), (XR + 6, s * YE)) if s > 0 else wall((XR + 6, s * YE), (XL, s * YE))); stand((XL, s * YE + .5) if s > 0 else (XR + 6, s * YE - .5), (s, 0), (0, s), XR + 6 - XL, 3.0, 11, SEATS, (6.5, 13.5, 20.5, 27.5, 34))
wall((XL, -YE), (XL, YE)); stand((XL - .5, -YE), (0, 1), (-1, 0), 2 * YE, 3.0, 11, SEATS, (5.5, 11.6, 17.7))
fence((XR, YE - .5), (XR, -YE + .5), ['a2', 'w0', 'a0', 'ball', 'a1', 'w1'], h=1.0, w=2.0, dens=14, flip=False); fence((XR, -YE + .5), (XR, YE - .5), ['plain'], h=1.0, w=2.0, dens=4); stand((XR + .9, YE - .5), (0, -1), (1, 0), 2 * YE - 1, .75, 12, SEATS, (5.3, 11.15, 17), rise=.36)
# roof, trusses along the tables with rows of floodlights, two air ducts
quad((XL - 12, -26, 12.4), (22, -26, 12.4), (22, 26, 12.4), (XL - 12, 26, 12.4), 'roof', 2, True); LAMPS = []
for x in (9.5, 6, 2.5, -1.5, -5, -8.5, -12.5, -16, -19.5, -24):
    for dx, z in ((-.22, 9.3), (.22, 9.3), (0, 9.72)): box(x + dx - .035, x + dx + .035, -20, 20, z - .035, z + .035, 'truss', 3, 'xXz')
    for k in range(40): y = -19.5 + k; e = 1 if k % 2 else -1; quad((x - .22 * e, y, 9.28), (x - .22 * e + .05, y, 9.28), (x + .22 * e + .05, y + 1, 9.28), (x + .22 * e, y + 1, 9.28), 'truss', 3, True); [quad((x + d, y, 9.3), (x + d, y + .05, 9.3), (x, y + .55, 9.72), (x, y + .5, 9.72), 'truss', 3, d < 0) for d in (-.22, .22)]
    for y in range(-15, 16, 5): LAMPS.append((x, y + (1.2 if x % 2 else 0), 9.05))
for a, b in (((XL - 10, 21.5), (19, 21.5)), ((19, -21.5), (XL - 10, -21.5)), ((XL - 9.9, -21.5), (XL - 9.9, 21.5)), ((18.6, 21.5), (18.6, -21.5))): quad((*a, 5), (*b, 5), (*b, 12.4), (*a, 12.4), 'riser', 2)
for y in (-14, 14.5):
    for k in range(10): a, b = k * math.pi / 5, (k + 1) * math.pi / 5; quad((XL - 10, y + .5 * math.cos(b), 11 + .5 * math.sin(b)), (20, y + .5 * math.cos(b), 11 + .5 * math.sin(b)), (20, y + .5 * math.cos(a), 11 + .5 * math.sin(a)), (XL - 10, y + .5 * math.cos(a), 11 + .5 * math.sin(a)), 'duct', 2)
for x in range(-36, 22, 6): box(x - .12, x + .12, -26, 26, 11.7, 12.4, 'riser', 2, 'xXz')
# ---- light picture: every quad gets its own rectangle ------------------------------------------------------------------------------------------------
S2, SH = 2048, 1024; V = np.array(Qv, float); wq = np.maximum(np.linalg.norm(V[:, 1] - V[:, 0], axis=1), np.linalg.norm(V[:, 2] - V[:, 3], axis=1)); hq = np.maximum(np.linalg.norm(V[:, 3] - V[:, 0], axis=1), np.linalg.norm(V[:, 2] - V[:, 1], axis=1)); dn = np.array(Qd, float) * 1.25; R = np.stack([np.clip(np.ceil(wq * dn), 2, 1000), np.clip(np.ceil(hq * dn), 2, 1000)], 1).astype(int) + 2
order = np.argsort(-R[:, 1]); x = y = row = 0; at = np.zeros_like(R)
for i in order:
    w, h = R[i]
    if x + w > S2: x = 0; y += row; row = 0
    at[i] = x, y; x += w; row = max(row, h)
print('quads', len(Qv), 'light picture filled to', y + row, 'of', SH, 'seats', len(SEATS), 'lamps', len(LAMPS)); assert y + row <= SH
me = bpy.data.meshes.new('hall'); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; me = bpy.data.meshes.new('hall'); me.from_pydata([p for q in Qv for p in q], [], [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(Qv))]); u0, u1 = me.uv_layers.new(name='UVMap'), me.uv_layers.new(name='light'); a0, a1 = np.zeros((len(Qv) * 4, 2)), np.zeros((len(Qv) * 4, 2))
for i, (t, (px, py), (w, h)) in enumerate(zip(Qt, at, R)): X0, Y0, X1, Y1 = t; a0[4 * i:4 * i + 4] = [(X0 / A, 1 - Y1 / A), (X1 / A, 1 - Y1 / A), (X1 / A, 1 - Y0 / A), (X0 / A, 1 - Y0 / A)]; b = [(px + 1, py + 1), (px + w - 1, py + 1), (px + w - 1, py + h - 1), (px + 1, py + h - 1)]; a1[4 * i:4 * i + 4] = np.array(b) / (S2, SH)
u0.data.foreach_set('uv', a0.ravel()); u1.data.foreach_set('uv', a1.ravel()); o = bpy.data.objects.new('hall', me); S.collection.objects.link(o); im.save(f'{OUT}/colour.png'); m = bpy.data.materials.new('hall'); m.use_nodes = True; N, K = m.node_tree.nodes, m.node_tree.links; bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = .85; tx = N.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(f'{OUT}/colour.png'); uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; K.new(uv.outputs[0], tx.inputs[0]); K.new(tx.outputs[0], bs.inputs['Base Color']); me.materials.append(m)
for x, y, z in LAMPS: l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = .5, .35; l.energy = 170 if abs(x) < 8 else 140; l.color = (1, .985, .96); q = bpy.data.objects.new('l', l); q.location = (x, y, z); S.collection.objects.link(q)
for x, y in ((4, 9), (-4, 12), (-11, 8), (1, -9)): l = bpy.data.lights.new('t', 'AREA'); l.size = 1.2; l.energy = 900; l.color = (.05, .9, .85); q = bpy.data.objects.new('t', l); q.location = (x, y, 10.4); q.rotation_euler = (math.pi, 0, 0); S.collection.objects.link(q)          # the green light on the roof
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .62, .66, 1); S.world.node_tree.nodes['Background'].inputs[1].default_value = .55
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.max_bounces = 4; S.cycles.use_denoising = True
json.dump({'seats': [v for s in SEATS for v in s], 'lamps': LAMPS}, open(f'{OUT}/hall.json', 'w'), separators=(',', ':'))
if MODE == 'look':                                                                           # the photograph's own camera, found by tools/blender/measure.py
    def tbl(): bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .73)); q = bpy.context.object; q.scale = (1.525, 2.74, .06); mm = bpy.data.materials.new('t'); mm.use_nodes = True; mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.34, .34, .31, 1); q.data.materials.append(mm); bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .836)); q = bpy.context.object; q.scale = (1.83, .01, .15); mm = bpy.data.materials.new('n'); mm.use_nodes = True; mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.01, .01, .012, 1); q.data.materials.append(mm)
    tbl()
    for name, W2, H2 in (('cam12', 1280, 630), ('cam15', 1280, 960)):
        p = np.load(f'{OUT}/../{name}.npy'); yw, pi, ro, f = p[3], p[4], p[5], p[6] * 1000; F = np.array([math.sin(yw) * math.cos(pi), math.cos(yw) * math.cos(pi), math.sin(pi)]); Rr = np.cross(F, [0, 0, 1]); Rr /= np.linalg.norm(Rr); Dn = np.cross(F, Rr); R2, D2 = math.cos(ro) * Rr + math.sin(ro) * Dn, -math.sin(ro) * Rr + math.cos(ro) * Dn; B = lambda v: Vector((-v[1], v[0], v[2]))
        c = bpy.data.cameras.new(name); c.sensor_width = 36; c.lens = f / W2 * 36; c.shift_x = (W2 / 2 - p[7] * 100) / W2; c.shift_y = -(H2 / 2 - p[8] * 100) / W2; c.clip_end = 200; c.clip_start = 18 if name == 'cam12' else 9; q = bpy.data.objects.new(name, c); S.collection.objects.link(q); from mathutils import Matrix
        q.matrix_world = Matrix.Translation(B(p[:3])) @ Matrix((B(R2), -B(D2), -B(F))).transposed().to_4x4(); S.camera = q; S.render.resolution_x, S.render.resolution_y = W2, H2; S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = .55; S.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
    sys.exit()
L = bpy.data.images.new('light', S2, SH, float_buffer=True); L.colorspace_settings.name = 'Non-Color'; t = N.new('ShaderNodeTexImage'); t.image = L; uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'light'; K.new(uv.outputs[0], t.inputs[0]); N.active = t; bpy.context.view_layer.objects.active = o; o.select_set(True); me.uv_layers.active = u1
S.cycles.use_denoising = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3); a = np.empty(S2 * SH * 4, np.float32); L.pixels.foreach_get(a); a = a.reshape(SH, S2, 4)[..., :3]; np.save(f'{OUT}/light.npy', a[::4, ::4])
for i in range(len(Qv)):                                                                     # take the grain out inside each rectangle
    (px, py), (w, h) = at[i], R[i]; b = a[py:py + h, px:px + w].copy()
    for _ in range(2 if Qd[i] > 40 else 4):
        for ax in (0, 1): e = np.pad(b, [(1, 1) if j == ax else (0, 0) for j in range(3)], 'edge'); s = b.shape[ax]; b = .5 * b + .25 * np.take(e, range(0, s), ax) + .25 * np.take(e, range(2, s + 2), ax)
    a[py:py + h, px:px + w] = b
k = float(np.percentile(a[a.sum(2) > 0], 99.5)); j = json.load(open(f'{OUT}/hall.json')); j['k'] = round(k, 4); j['table'] = [round(float(v), 4) for v in np.median(a.reshape(-1, 3)[a.reshape(-1, 3).sum(1) > 0], 0)]; json.dump(j, open(f'{OUT}/hall.json', 'w'), separators=(',', ':')); a = np.clip(a / k, 0, 1); a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055); a = np.clip(a + (np.random.rand(SH, S2, 1) - .5) / 255, 0, 1); Image.fromarray((a[::-1] * 255 + .5).astype(np.uint8)).save(f'{OUT}/light.webp', quality=86, method=6); im.save(f'{OUT}/colour.webp', quality=88, method=6)
me.uv_layers.active = u0; bpy.ops.export_scene.gltf(filepath=f'{OUT}/hall.glb', use_selection=True, export_normals=False, export_materials='NONE', export_texcoords=True); print('DONE', k)
