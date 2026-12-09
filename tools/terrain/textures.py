"""
Placeholder detail textures for the aerial terrain shader (seamless, 512 px, top-down).
Arek can replace any of them with his own generations (maps2d/tekstury/PROMPTY.md): same file name,
square, it is resized to 1024 and made seamless again by --fix.

  python3 tools/terrain/textures.py            # write placeholders
  python3 tools/terrain/textures.py --fix a.png las   # take Arek's image as public/art/terrain/textures/las.jpg
  python3 tools/terrain/textures.py --pack <dir>      # Arek's pack: <dir>/<type>/<type>-0N.png (3 variants each)

Arek's pack (tekstury-satelitarne-60.zip): 20 types x 3 variants, 1254 px, each ~500 m (~9 world units).
Every variant wraps and the variants share their edges, so any grid of them is seamless: --pack lays
each used type out as a 3x3 mosaic of shuffled variants (one texture, three times the period).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/art/terrain/textures"
N = 512
rng = np.random.default_rng(7)


def spectral(n=N, beta=2.0, lo=2):
    """Periodic noise in [0,1] (power spectrum 1/f^beta): tiles by construction."""
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None, :] ** 2
    f[0, 0] = 1
    amp = f ** (-beta / 2)
    amp[np.sqrt(f) < lo / n] = 0
    ph = rng.random(f.shape) * 2 * np.pi
    a = np.fft.irfft2(amp * np.exp(1j * ph), s=(n, n))
    a = (a - a.min()) / (a.max() - a.min())
    return a.astype(np.float32)


def ramp(t, cols):
    cols = np.array(cols, np.float32) / 255
    x = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(x.astype(int), len(cols) - 2)
    f = (x - i)[..., None]
    return cols[i] * (1 - f) + cols[i + 1] * f


def save(name, rgb):
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(OUT / f"{name}.jpg", quality=90)
    print("wrote", name)


def seamless(img):
    """Cross-fade an image with its half-shifted copy so all four edges wrap."""
    a = np.asarray(img, np.float32)
    n = a.shape[0]
    s = np.roll(a, (n // 2, n // 2), (0, 1))
    t = np.abs(np.linspace(-1, 1, n))
    w = np.maximum(t[:, None], t[None, :]) ** 3  # 1 at the original's edges -> use the shifted copy there
    w = w[..., None]
    return Image.fromarray(np.clip(a * (1 - w) + s * w, 0, 255).astype(np.uint8))


def canopy():
    """Forest canopy cut from Arek's Goldshire painting (his style); gaps filled with shadow."""
    src = Image.open(ROOT / "public/maps2d/s_goldshire/canopy.webp").convert("RGBA")
    a = np.asarray(src, np.float32)
    alpha = a[..., 3] / 255
    best, at = -1, (0, 0)
    for y in range(0, src.height - 300, 20):
        for x in range(0, src.width - 300, 20):
            v = alpha[y:y + 300, x:x + 300].mean()
            if v > best:
                best, at = v, (x, y)
    x, y = at
    crop = a[y:y + 300, x:x + 300]
    al = crop[..., 3:4] / 255
    shadow = np.array([22, 30, 14], np.float32)
    rgb = crop[..., :3] * al + shadow * (1 - al)
    img = Image.fromarray(rgb.astype(np.uint8)).resize((N, N), Image.BICUBIC)
    print(f"canopy crop at {at}, cover {best:.2f}")
    return seamless(img)


def main():
    # Meadow: lush grass, soft patches, tiny flowers and darker tufts.
    n1, n2, n3 = spectral(beta=2.2), spectral(beta=1.2), spectral(beta=0.6)
    g = ramp(0.55 * n1 + 0.3 * n2 + 0.15 * n3, [(58, 92, 34), (86, 124, 46), (112, 146, 60), (138, 160, 72)])
    specks = rng.random((N, N))
    g[specks > 0.996] = [0.85, 0.82, 0.55]
    g[(specks < 0.004)] = [0.18, 0.28, 0.12]
    save("laka", g)
    # Dry meadow (Westfall-like gold).
    d = ramp(0.55 * n1 + 0.3 * spectral(beta=1.3) + 0.15 * n3, [(120, 110, 54), (160, 142, 72), (190, 170, 96), (150, 150, 80)])
    save("laka-sucha", d)
    # Rock: ridged noise, cracks, a little moss.
    r = spectral(beta=1.8)
    rid = 1 - np.abs(r * 2 - 1)
    cr = spectral(beta=1.4)
    rock = ramp(0.6 * rid + 0.4 * cr, [(70, 68, 66), (110, 106, 100), (150, 146, 138), (186, 182, 172)])
    moss = (spectral(beta=2.0) > 0.68)[..., None]
    rock = rock * (1 - 0.35 * moss) + np.array([0.33, 0.40, 0.22]) * 0.35 * moss
    save("skala", rock)
    # Bare earth and sand.
    save("ziemia", ramp(0.6 * spectral(beta=1.6) + 0.4 * spectral(beta=0.5), [(84, 64, 42), (116, 92, 62), (140, 116, 82), (120, 110, 70)]))
    save("piasek", ramp(0.6 * spectral(beta=1.8) + 0.4 * spectral(beta=0.4), [(170, 152, 112), (196, 180, 138), (214, 200, 160), (184, 170, 128)]))
    canopy().save(OUT / "las.jpg", quality=90)
    print("wrote las")


PACK = ["las", "las-ciemny", "las-jesien", "las-iglasty", "laka", "laka-sucha", "zarosla", "pole", "sad",
        "skala", "ziemia", "piasek", "trzcina"]
CELL = 448  # px per variant: ~50 px per world unit, about what the closest zoom shows


def pack(src):
    r = np.random.default_rng(11)
    OUT.mkdir(parents=True, exist_ok=True)
    for t in PACK:
        vs = [Image.open(Path(src) / t / f"{t}-0{i}.png").convert("RGB").resize((CELL, CELL), Image.LANCZOS) for i in (1, 2, 3)]
        m = Image.new("RGB", (CELL * 3, CELL * 3))
        order = [0, 1, 2] * 3
        r.shuffle(order)
        for k, v in enumerate(order):
            m.paste(vs[v], ((k % 3) * CELL, (k // 3) * CELL))
        m.save(OUT / f"{t}.jpg", quality=86)
        a = np.asarray(m, np.float32)
        print(f"wrote {t}  wrap diff {np.abs(a[0] - a[-1]).mean():.1f}/{np.abs(a[:, 0] - a[:, -1]).mean():.1f}")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--pack":
        pack(sys.argv[2])
        sys.exit()
    if len(sys.argv) == 4 and sys.argv[1] == "--fix":
        img = Image.open(sys.argv[2]).convert("RGB")
        s = min(img.size)
        img = img.crop(((img.width - s) // 2, (img.height - s) // 2, (img.width + s) // 2, (img.height + s) // 2)).resize((1024, 1024), Image.LANCZOS)
        OUT.mkdir(parents=True, exist_ok=True)
        seamless(img).save(OUT / f"{sys.argv[3]}.jpg", quality=90)
        print("wrote", sys.argv[3])
    else:
        main()
