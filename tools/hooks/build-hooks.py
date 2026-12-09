#!/usr/bin/env python3
"""
Hausa's hooked letters, drawn from a font's OWN outlines (owner, 1 Dec 2026: the Hausa fallback "needs to look
like Epilogue").

Epilogue (and Source Sans 3 for ƙ Ƙ ƴ Ƴ) has no Ɓ Ɗ Ƙ ƙ Ƴ ƴ ɓ ɗ, so a Hausa word set in it fell back to another
design mid-word. This builds the missing letters from the font itself: each is its base letter (b d k y B D K Y)
joined to the font's own hook — the top of its **f** (stem and curve), mirrored for the left-hooked capitals Ɓ Ɗ —
so the stroke weight, curve and terminal are the font's, not a second designer's. Boolean operations by skia-pathops.

The result is a small font with only those letters, named "NGG Hooks …" (the source fonts are SIL OFL 1.1 with no
Reserved Font Name; this derivative is OFL too). CSS lists it right after the face it extends, with a
unicode-range of just these code points (assets/fonts/fonts.css), so it is downloaded only when such a letter is on
the page.

    python3 tools/hooks/build-hooks.py <source.ttf> <wght> <out.woff2> <family name> [letters]

`letters` defaults to all eight; Source Sans 3 already has ɓ ɗ Ɓ Ɗ, so its build asks only for ƙ Ƙ ƴ Ƴ.
Needs: fonttools, brotli, skia-pathops.
"""
import sys
import pathops
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.fontBuilder import FontBuilder

SRC, WGHT, OUT, FAMILY = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4]
WANT = sys.argv[5] if len(sys.argv) > 5 else "ƁƊƘƙƳƴɓɗ"

font = TTFont(SRC)
if "fvar" in font:
    font = instantiateVariableFont(font, {"wght": WGHT})
gs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font["head"].unitsPerEm
xh = font["OS/2"].sxHeight
cap = font["OS/2"].sCapHeight


def path_of(ch):
    p = pathops.Path()
    gs[cmap[ord(ch)]].draw(p.getPen(glyphSet=gs))
    return p


def rect(x0, y0, x1, y1):
    p = pathops.Path()
    pen = p.getPen()
    pen.moveTo((x0, y0)); pen.lineTo((x1, y0)); pen.lineTo((x1, y1)); pen.lineTo((x0, y1)); pen.closePath()
    return p


def op(a, b, kind):
    return pathops.op(a, b, kind)


def moved(p, dx, dy=0, sx=1):
    out = pathops.Path()
    pen = out.getPen()

    class T:
        def moveTo(s, pt): pen.moveTo((pt[0] * sx + dx, pt[1] + dy))
        def lineTo(s, pt): pen.lineTo((pt[0] * sx + dx, pt[1] + dy))
        def qCurveTo(s, *pts): pen.qCurveTo(*[(x * sx + dx, y + dy) for x, y in pts])
        def curveTo(s, *pts): pen.curveTo(*[(x * sx + dx, y + dy) for x, y in pts])
        def closePath(s): pen.closePath()
        def endPath(s): pen.endPath()
    p.draw(T())
    if sx < 0:   # mirroring reverses winding; put it back so the union fills
        out.reverse()
    return out


def bounds(p):
    bp = BoundsPen(None)
    p.draw(bp)
    return bp.bounds


def stem_span(p, y):
    """The left and right edge of the leftmost stroke crossing height y."""
    b = bounds(p)
    slab = op(p, rect(b[0] - 10, y - 2, b[2] + 10, y + 2), pathops.PathOp.INTERSECTION)
    sb = bounds(slab)
    # the leftmost contour of the slab
    xs = []
    for contour in slab.contours:
        cb = bounds(contour)
        if cb: xs.append(cb)
    xs.sort()
    return xs[0][0], xs[0][2], [c for c in xs]


# The font's own hook: the f above the point where its stem is plain (above the crossbar).
F = path_of("f")
fb = bounds(F)
Y0 = xh + (fb[3] - xh) * 0.18                       # where the stem is straight, above the crossbar
hook = op(F, rect(fb[0] - 50, Y0, fb[2] + 50, fb[3] + 50), pathops.PathOp.INTERSECTION)
f_left, f_right, _ = stem_span(F, Y0 + 5)
f_top = fb[3]
OVER = 24                                         # overlap so the union joins solidly


def hooked_top(base_ch, stem="left", mirror=False, top=None):
    """base letter with its stem's top replaced by the f's hook."""
    B = path_of(base_ch)
    bb = bounds(B)
    y = Y0 + 5
    spans = stem_span(B, y)[2]
    s = spans[0] if stem == "left" else spans[-1]
    sl, sr = s[0], s[2]
    lift = 0 if top is None else top - f_top
    if mirror:
        h = moved(hook, 0, lift, sx=-1)
        hb = bounds(h)
        hs = stem_span(h, Y0 + lift + 5)[2][-1]
        h = moved(h, sr - hs[2])                     # mirrored stem's right edge on the base stem's right edge
    else:
        h = moved(hook, sl - f_left, lift)
    cut = Y0 + lift + OVER
    body = op(B, rect(bb[0] - 400, bb[1] - 400, bb[2] + 400, cut), pathops.PathOp.INTERSECTION)
    # keep everything of the base that is not its stem's top (a capital's bowl and bar join there)
    rest = op(B, rect(sr + 1, cut - 1, bb[2] + 400, bb[3] + 400), pathops.PathOp.INTERSECTION)
    out = op(op(body, rest, pathops.PathOp.UNION), h, pathops.PathOp.UNION)
    return out


def hooked_arm(base_ch, top):
    """y/Y with its right arm rising into the f's hook."""
    B = path_of(base_ch)
    bb = bounds(B)
    arm_y = (xh if base_ch == "y" else cap) - 30
    spans = stem_span(B, arm_y)[2]
    s = spans[-1]                                 # the right arm at its top
    width = f_right - f_left
    lift = top - f_top
    h = moved(hook, s[2] - width - f_left, lift)  # hook's stem lands on the arm's outer edge
    hb = bounds(h)
    bridge = rect(s[2] - width, arm_y - 40, s[2], hb[1] + OVER)
    return op(op(B, bridge, pathops.PathOp.UNION), h, pathops.PathOp.UNION)


ascender = f_top
BUILD = {
    "ɓ": lambda: hooked_top("b"),
    "ɗ": lambda: hooked_top("d", stem="right"),
    "ƙ": lambda: hooked_top("k"),
    # The arm hooks a little above the x-height, as Hausa's ƴ is set; rising to the ascender read as a stray f.
    "ƴ": lambda: hooked_arm("y", top=xh + (ascender - xh) * 0.55),
    "Ɓ": lambda: hooked_top("B", mirror=True, top=cap + 40),
    "Ɗ": lambda: hooked_top("D", mirror=True, top=cap + 40),
    "Ƙ": lambda: hooked_top("K", top=cap + 40),
    "Ƴ": lambda: hooked_arm("Y", top=cap + 40),
}

glyph_order = [".notdef"]
glyphs, metrics, cmap_out = {}, {}, {}
pen = TTGlyphPen(None)
glyphs[".notdef"] = pen.glyph()
metrics[".notdef"] = (upm // 2, 0)
for ch in WANT:
    p = BUILD[ch]()
    b = bounds(p)
    base = {"ɓ": "b", "ɗ": "d", "ƙ": "k", "ƴ": "y", "Ɓ": "B", "Ɗ": "D", "Ƙ": "K", "Ƴ": "Y"}[ch]
    adv, lsb0 = font["hmtx"][cmap[ord(base)]]
    shift = max(0, lsb0 - b[0])                   # a left hook moves the letter right, never off its side bearing
    p = moved(p, shift)
    b = bounds(p)
    adv = int(round(max(adv + shift, b[2] + lsb0)))
    name = "uni%04X" % ord(ch)
    tp = TTGlyphPen(None)
    p.draw(Cu2QuPen(tp, 1.0, reverse_direction=False))
    g = tp.glyph()
    glyph_order.append(name)
    glyphs[name] = g
    metrics[name] = (adv, int(round(b[0])))
    cmap_out[ord(ch)] = name

fb2 = FontBuilder(upm, isTTF=True)
fb2.setupGlyphOrder(glyph_order)
fb2.setupCharacterMap(cmap_out)
fb2.setupGlyf(glyphs)
fb2.setupHorizontalMetrics(metrics)
hh = font["hhea"]
fb2.setupHorizontalHeader(ascent=hh.ascent, descent=hh.descent)
src_name = font["name"]
fb2.setupNameTable({
    "familyName": FAMILY, "styleName": "Regular",
    "copyright": (src_name.getDebugName(0) or "") + "; Hausa hooked letters drawn from its outlines for NGG (tools/hooks/build-hooks.py).",
    "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1.",
    "licenseInfoURL": "https://scripts.sil.org/OFL",
})
os2 = font["OS/2"]
fb2.setupOS2(sTypoAscender=os2.sTypoAscender, sTypoDescender=os2.sTypoDescender, sTypoLineGap=os2.sTypoLineGap,
             usWinAscent=os2.usWinAscent, usWinDescent=os2.usWinDescent, sxHeight=xh, sCapHeight=cap,
             usWeightClass=int(WGHT))
fb2.setupPost()
fb2.font.flavor = "woff2"
fb2.save(OUT)
print("wrote", OUT, "with", "".join(WANT))
