# Genera i file SVG del logo ScontoVero (scritte convertite in tracciati).
# Uso: python3 -m pip install fonttools; python3 brand/logo.py <cartella con i .ttf di Archivo e JetBrains Mono> brand
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

TTF, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
INK, PAPER, RED = "#161616", "#ffffff", "#dc3c3d"

_fonts = {}
def font(name):
    if name not in _fonts: _fonts[name] = TTFont(f"{TTF}/{name}.ttf")
    return _fonts[name]

def kern_pairs(f):
    """Coppie di crenatura semplici (GPOS PairPos formato 1) per una resa più pulita."""
    pairs = {}
    if "GPOS" not in f: return pairs
    for lookup in f["GPOS"].table.LookupList.Lookup:
        if lookup.LookupType != 2: continue
        for st in lookup.SubTable:
            if getattr(st, "Format", None) == 1:
                cov = st.Coverage.glyphs
                for i, ps in enumerate(st.PairSet):
                    for pvr in ps.PairValueRecord:
                        v = getattr(pvr.Value1, "XAdvance", 0) if pvr.Value1 else 0
                        if v: pairs[(cov[i], pvr.SecondGlyph)] = v
            elif getattr(st, "Format", None) == 2:
                c1 = st.ClassDef1.classDefs; c2 = st.ClassDef2.classDefs
                for g in st.Coverage.glyphs:
                    pairs.setdefault(("__class__", id(st)), (st, c1, c2))
    return pairs

def kern(f, a, b):
    if "GPOS" not in f: return 0
    for lookup in f["GPOS"].table.LookupList.Lookup:
        if lookup.LookupType != 2: continue
        for st in lookup.SubTable:
            if a not in st.Coverage.glyphs: continue
            if st.Format == 1:
                ps = st.PairSet[st.Coverage.glyphs.index(a)]
                for pvr in ps.PairValueRecord:
                    if pvr.SecondGlyph == b and pvr.Value1: return getattr(pvr.Value1, "XAdvance", 0) or 0
            elif st.Format == 2:
                k1 = st.ClassDef1.classDefs.get(a, 0); k2 = st.ClassDef2.classDefs.get(b, 0)
                rec = st.Class1Record[k1].Class2Record[k2]
                if rec.Value1: return getattr(rec.Value1, "XAdvance", 0) or 0
    return 0

def text(name, s, size, x, y, anchor="start", track=0):
    """Restituisce (path d, larghezza) del testo s con la linea di base in y."""
    f = font(name); cmap = f.getBestCmap(); gs = f.getGlyphSet(); upm = f["head"].unitsPerEm
    sc = size / upm
    names = [cmap.get(ord(ch), ".notdef") for ch in s]
    adv = []
    for i, g in enumerate(names):
        a = f["hmtx"][g][0] + (kern(f, g, names[i + 1]) if i + 1 < len(names) else 0) + track * upm
        adv.append(a)
    width = sum(adv[:-1]) + f["hmtx"][names[-1]][0]
    if anchor == "middle": x -= width * sc / 2
    elif anchor == "end": x -= width * sc
    pen = SVGPathPen(gs); cx = 0
    for g, a in zip(names, adv):
        gs[g].draw(TransformPen(pen, (sc, 0, 0, -sc, x + cx * sc, y)))
        cx += a
    return pen.getCommands(), width * sc

def receipt(x0, y0, w, h, teeth, tooth):
    d = f"M{x0} {y0}H{x0+w}V{y0+h}"
    step = w / teeth
    for i in range(teeth):
        xa = x0 + w - step * i
        d += f"L{xa-step/2:.2f} {y0+h-tooth:.2f}L{xa-step:.2f} {y0+h:.2f}"
    return d + "Z"

def check(x, y, s, stroke, color):
    # spunta: x,y = angolo in basso; s = scala
    return f'<path d="M{x-6*s:.1f} {y-6*s:.1f}L{x:.1f} {y:.1f}L{x+13*s:.1f} {y-13*s:.1f}" fill="none" stroke="{color}" stroke-width="{stroke}" stroke-linecap="round" stroke-linejoin="round"/>'

# ---------- 1. logo completo (lo scontrino con le scritte) ----------
def completo(paper=PAPER, ink=INK):
    W, H = 200, 268
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="ScontoVero">',
           f'<path d="{receipt(12, 12, 176, 240, 9, 14)}" fill="{paper}" stroke="{ink}" stroke-width="6" stroke-linejoin="round"/>']
    d, _ = text("Archivo_wdth_wght_75_900", "SCONTO VERO", 23, W / 2, 60, "middle", track=0.03)
    out.append(f'<path d="{d}" fill="{ink}"/>')
    out.append(f'<path d="M44 80H156" stroke="{ink}" stroke-width="2.5" stroke-dasharray="3 5" stroke-linecap="round"/>')
    d, w = text("Archivo_wdth_wght_75_800", "49,99 €", 32, W / 2, 124, "middle")
    out.append(f'<path d="{d}" fill="{ink}" opacity=".55"/>')
    out.append(f'<path d="M{W/2-w/2-8:.1f} 118L{W/2+w/2+8:.1f} 108" stroke="{RED}" stroke-width="6" stroke-linecap="round"/>')
    d, w = text("Archivo_wdth_wght_75_900", "39,99 €", 42, W / 2 - 14, 174, "middle")
    out.append(f'<path d="{d}" fill="{ink}"/>')
    out.append(check(W / 2 - 14 + w / 2 + 16, 168, 1.15, 6.5, ink))
    out.append(f'<path d="M100 192V214M90 205L100 215L110 205" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    out.append("</svg>")
    return "\n".join(out)

# ---------- 2. simbolo (misure piccole: niente scritte) ----------
def simbolo(paper=PAPER, ink=INK, bg=None, small=False):
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="ScontoVero">']
    if bg: o.append(f'<rect width="64" height="64" rx="15" fill="{bg}"/>')
    sw = 5.5 if small else 4.5
    o.append(f'<path d="{receipt(14, 5, 36, 54, 4, 6)}" fill="{paper}" stroke="{ink}" stroke-width="{sw}" stroke-linejoin="round"/>')
    if not small:
        o.append(f'<path d="M23 14H41" stroke="{ink}" stroke-width="3.5" stroke-linecap="round"/>')
    y = 22 if small else 23
    o.append(f'<path d="M22 {y+1}H42" stroke="{ink}" stroke-opacity=".4" stroke-width="{5 if small else 4}" stroke-linecap="round"/>')
    o.append(f'<path d="M19 {y+4}L45 {y-3}" stroke="{RED}" stroke-width="{5.5 if small else 4.5}" stroke-linecap="round"/>')
    o.append(check(29, 46, 1 if small else 0.95, 6.5 if small else 5.5, ink))
    o.append("</svg>")
    return "\n".join(o)

# ---------- 3. orizzontale: simbolo + scritta ----------
def orizzontale(ink=INK, paper=PAPER):
    d, w = text("Archivo_wdth_wght_75_900", "ScontoVero", 58, 76, 52, "start", track=-0.01)
    W = 76 + w + 4
    s = simbolo(paper, ink).split("\n")[1:-1]
    return "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} 64" role="img" aria-label="ScontoVero">',
                      '<g>', *s, '</g>', f'<path d="{d}" fill="{ink}"/>', '</svg>'])

files = {
    "logo-completo.svg": completo(),
    "logo-completo-scuro.svg": completo(paper="#191918", ink="#f1f1ec"),
    "simbolo.svg": simbolo(),
    "simbolo-16.svg": simbolo(small=True),
    "icona.svg": simbolo(bg="#f5f5f1"),
    "logo-orizzontale.svg": orizzontale(),
    "logo-orizzontale-scuro.svg": orizzontale(ink="#f1f1ec", paper="#191918"),
}
for n, c in files.items():
    open(f"{OUT}/{n}", "w").write(c + "\n")
print("scritti:", ", ".join(files))
