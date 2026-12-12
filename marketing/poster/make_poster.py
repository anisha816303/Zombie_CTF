"""Finish the reusable A3 poster: grade the Blender art, add vector type and the vector QR code, export, and scan-test.

    pip install segno reportlab pypdfium2 pillow numpy opencv-python-headless zxing-cpp
    python make_poster.py <art.png> <folder with LeagueGothic.ttf and IBMPlexMonoSemiBold.ttf>

Art: blender -b -P zombie-ctf/scenes/poster.py -- --scale=1.333 --samples=128  (env POSTER_FONT=LeagueGothic.ttf)
All positions are page millimetres from the top left of the trimmed A3 sheet.
"""
import sys, os, tempfile
import numpy as np
from PIL import Image
import cv2, segno
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

URL = "https://deayanevents.pages.dev"
HERE = os.path.dirname(os.path.abspath(__file__))
ART, FONTS = sys.argv[1], sys.argv[2]
BLEED = 3
PX0, PY0, PW = 148.5 - 62, 318 - 62, 124.0      # the light panel in the art (see scenes/poster.py)
MINT, RED, INK, PANEL = (.85, 1, .95), (1, .33, .22), (.012, .035, .032), (.90, 1, .965)

# ── grade ────────────────────────────────────────────────────────────────
a = cv2.imread(ART, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535
H, W = a.shape[:2]
k = W / 303                                     # pixels per mm
def blur(x, s_mm):                              # big blurs at quarter size
    q = cv2.resize(x, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.GaussianBlur(q, (0, 0), s_mm * k / 4), (W, H), interpolation=cv2.INTER_LINEAR)
hi = np.clip(a - .42, 0, None) * 1.5
glow = blur(hi, 1.6) * .16 + blur(hi, 6) * .13 + blur(hi, 18) * .10
a = 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(glow, 0, 1))
g = a.mean(axis=2, keepdims=True)
a = np.clip(g + (a - g) * 1.06, 0, 1)            # saturation
a = np.where(a < .5, .5 * (2 * a) ** 1.08, 1 - .5 * (2 * (1 - a)) ** 1.10)   # gentle S-curve
a = np.clip(a * 1.05 + .004, 0, 1)
gr = np.random.default_rng(7).normal(0, 1, (H, W)).astype(np.float32)
gr = cv2.GaussianBlur(gr, (0, 0), .8); gr /= gr.std()
a = np.clip(a + gr[..., None] * .011 * (1 - .5 * a), 0, 1)   # fine grain stops banding in the dark areas in print
art = Image.fromarray((a[..., ::-1] * 255 + .5).astype(np.uint8))
JPG = os.path.join(tempfile.mkdtemp(), "art.jpg")   # only the picture is JPEG (q95, full colour); type and QR stay vector
art.save(JPG, quality=95, subsampling=0)

pdfmetrics.registerFont(TTFont("LG", os.path.join(FONTS, "LeagueGothic.ttf")))
pdfmetrics.registerFont(TTFont("PM", os.path.join(FONTS, "IBMPlexMonoSemiBold.ttf")))

q = segno.make(URL, error="q", micro=False, boost_error=True)
M = [list(r) for r in q.matrix]; N = len(M)
print("QR version", q.version, "level", q.error, "modules", N)


def draw(path, bleed):
    pw, ph = 297 + 2 * bleed, 420 + 2 * bleed
    c = canvas.Canvas(path, pagesize=(pw * mm, ph * mm), pageCompression=1)
    c.setTitle("Project Chrysalis"); c.setAuthor("Project Chrysalis")
    c.setTrimBox((bleed * mm, bleed * mm, (bleed + 297) * mm, (bleed + 420) * mm)); c.setBleedBox((0, 0, pw * mm, ph * mm))
    X = lambda x: (x + bleed) * mm
    Y = lambda y: (420 + bleed - y) * mm
    c.drawImage(ImageReader(JPG), X(-3), Y(423), 303 * mm, 426 * mm)

    def text(s, x, y, cap, font="LG", col=MINT, align="l", track=0.0, alpha=1.0):
        """cap = capital height in mm, track = extra space between letters in mm, y = baseline."""
        size = cap * mm / (.724 if font == "LG" else .698)
        w = pdfmetrics.stringWidth(s, font, size) + track * mm * (len(s) - 1)
        x0 = X(x) - (w / 2 if align == "c" else w if align == "r" else 0)
        t = c.beginText(x0, Y(y)); t.setFont(font, size); t.setCharSpace(track * mm)
        c.setFillColorRGB(*col, alpha=alpha); t.textOut(s); c.drawText(t); c.setFillAlpha(1)
        return w / mm

    text("A LIVE ZOMBIE", 106, 182, 5.6, track=1.5, align="r")
    text("ESCAPE GAME", 191, 182, 5.6, track=1.5)
    for i, (l, rr) in enumerate([("ONE OF US", "TALK TO"), ("IS ALREADY", "STRANGERS."), ("INFECTED.", "STAY HUMAN.")]):
        y = 268 + i * 12.6
        text(l, 73, y, 9.4, align="r", track=.35, col=RED if i == 2 else MINT)
        text(rr, 224, y, 9.4, track=.35)
    text("SCAN TO ENTER", 148.5, 404.5, 10.2, align="c", track=1.5)
    text("deayanevents.pages.dev", 148.5, 412, 3.1, font="PM", align="c", track=.45)

    # QR: flat panel + solid squares, 4 modules of quiet zone
    c.setFillColorRGB(*PANEL); c.rect(X(PX0 + .25), Y(PY0 + PW - .25), (PW - .5) * mm, (PW - .5) * mm, stroke=0, fill=1)
    u = PW / (N + 8.4); ox, oy = PX0 + 4.2 * u, PY0 + 4.2 * u
    c.setFillColorRGB(*INK)
    p = c.beginPath()
    for j in range(N):          # runs along rows, then along columns, so no hairline shows between modules
        for along_row in (True, False):
            i = 0
            while i < N:
                on = lambda n: M[j][n] if along_row else M[n][j]
                if not on(i): i += 1; continue
                e = i
                while e < N and on(e): e += 1
                if along_row: p.rect(X(ox + i * u), Y(oy + (j + 1) * u), (e - i) * u * mm, u * mm)
                elif e - i > 1: p.rect(X(ox + j * u), Y(oy + e * u), u * mm, (e - i) * u * mm)
                i = e
    c.drawPath(p, stroke=0, fill=1, fillMode=1)      # non-zero winding: overlaps stay solid
    c.save()
    print(path, round(os.path.getsize(path) / 1e6, 1), "MB, code", round(N * u, 1), "mm, module", round(u, 2), "mm")


draw(os.path.join(HERE, "chrysalis_poster_A3.pdf"), 0)
draw(os.path.join(HERE, "chrysalis_poster_A3_bleed3mm.pdf"), BLEED)

# ── rasterise the finished PDF and prove the code scans ──────────────────
import pypdfium2 as pdfium, zxingcpp
page = pdfium.PdfDocument(os.path.join(HERE, "chrysalis_poster_A3.pdf"))[0]
img = page.render(scale=300 / 72).to_pil().convert("RGB")
img.save(os.path.join(HERE, "chrysalis_poster_A3_300dpi.png"), dpi=(300, 300))
full = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
rng = np.random.default_rng(1)


def shot(width, angle=0, tilt=0, dark=1.0, soft=0, noise=0, jpg=90, cast=(1, 1, 1), glare=False):
    """The whole poster as a phone would see it: `width` px wide, rotated, seen from the side, dim, blurred, noisy."""
    h = round(width * 420 / 297)
    im = cv2.resize(full, (width, h), interpolation=cv2.INTER_AREA)
    pad = width // 4
    im = cv2.copyMakeBorder(im, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(120, 125, 130))
    H_, W_ = im.shape[:2]
    if tilt:
        d = tilt * W_
        im = cv2.warpPerspective(im, cv2.getPerspectiveTransform(np.float32([[0, 0], [W_, 0], [W_, H_], [0, H_]]),
             np.float32([[d, 0], [W_ - d, d * .9], [W_ - d, H_ - d * .9], [d, H_]])), (W_, H_))
    if angle: im = cv2.warpAffine(im, cv2.getRotationMatrix2D((W_ / 2, H_ / 2), angle, 1), (W_, H_))
    f = im.astype(np.float32) * dark * np.array(cast, np.float32)
    if glare:
        yy, xx = np.mgrid[0:H_, 0:W_]; f += 150 * np.exp(-(((xx - W_ * .6) / (W_ * .1)) ** 2 + ((yy - H_ * .7) / (H_ * .07)) ** 2))[..., None]
    if soft: f = cv2.GaussianBlur(f, (0, 0), soft)
    if noise: f += rng.normal(0, noise, f.shape)
    return cv2.imdecode(cv2.imencode(".jpg", np.clip(f, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, jpg])[1], 1)


TESTS = {
    "full res": dict(width=3508), "1080 px": dict(width=1080), "far away, 300 px wide": dict(width=300), "very far, 200 px": dict(width=200),
    "rotated 25": dict(width=900, angle=25), "upside down": dict(width=900, angle=180), "from the side": dict(width=900, tilt=.14),
    "dim room + noise": dict(width=900, dark=.22, noise=7), "out of focus": dict(width=900, soft=3), "red light": dict(width=900, dark=.6, cast=(.35, .4, 1), noise=5),
    "glare": dict(width=900, glare=True), "all at once": dict(width=700, angle=12, tilt=.08, dark=.45, soft=1.2, noise=6, jpg=55),
}
bad = 0
for n, kw in TESTS.items():
    im = shot(**kw)
    z = [r.text for r in zxingcpp.read_barcodes(im)] == [URL]
    o = cv2.QRCodeDetector().detectAndDecode(im)[0] == URL
    bad += not z
    print(f"{n:24s} zxing {'OK' if z else 'FAIL'}   opencv {'OK' if o else 'fail'}")
g = cv2.cvtColor(full, cv2.COLOR_BGR2GRAY)
print("ALL SCANS OK" if not bad else f"{bad} FAILED")
sys.exit(bool(bad))
