#!/usr/bin/env python3
"""Baixa logos de ativos (BR, US, CRIPTO) do radar para assets/logos/.

Uso: python3 scripts/logos.py [--forcar]
Idempotente: não baixa de novo o que já existe (salvo --forcar) e regera logos.json.
Imagens inválidas ou placeholders são descartados: o app mostra iniciais.
Rodar à mão de vez em quando; não faz parte do workflow.
"""
import argparse, hashlib, io, json, os, sys, time
import urllib.request, urllib.error
from collections import Counter
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(RAIZ, "assets", "logos")
URL_RADAR = "https://lubra-lucas.github.io/site-investimentos/data/radar.json"
PAUSA = 0.25
UA = {"User-Agent": "Mozilla/5.0 (logos.py; uso pessoal)"}

try:
    import cairosvg
except Exception:
    cairosvg = None

def fontes(mercado, r):
    """Lista de (url, formato) a tentar, em ordem."""
    if mercado == "BR":
        return [(f"https://icons.brapi.dev/icons/{r}.svg", "svg")]
    if mercado == "US":
        return [(f"https://financialmodelingprep.com/image-stock/{r}.png", "png"),
                (f"https://assets.parqet.com/logos/symbol/{r}?format=png", "png")]
    return [(f"https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/{r.lower()}.png", "png"),
            (f"https://assets.coincap.io/assets/icons/{r.lower()}@2x.png", "png")]

def baixar(url):
    time.sleep(PAUSA)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as f:
            return f.read()
    except (urllib.error.URLError, TimeoutError, OSError):
        return None

def normalizar(dados, fmt):
    """Bytes -> PIL RGBA 128x128 (ou None se inválido)."""
    try:
        if fmt == "svg":
            if cairosvg is None:
                return None
            dados = cairosvg.svg2png(bytestring=dados, output_width=256, output_height=256)
        im = Image.open(io.BytesIO(dados)); im.load()
        im = im.convert("RGBA")
    except Exception:
        return None
    if im.width < 16 or im.height < 16:
        return None
    bb = im.getchannel("A").getbbox()
    if not bb:
        return None  # vazia
    lado = max(im.size)
    quad = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    quad.paste(im, ((lado - im.width) // 2, (lado - im.height) // 2))
    quad = quad.resize((128, 128), Image.LANCZOS)
    cores = quad.convert("RGBa").getcolors(maxcolors=64)
    if cores is not None and len(cores) <= 2:
        return None  # praticamente lisa
    return quad

def png_bytes(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return b.getvalue()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--forcar", action="store_true", help="baixa de novo mesmo o que já existe")
    forcar = ap.parse_args().forcar
    local = os.path.join(RAIZ, "data", "radar.json")
    if os.path.exists(local):
        radar = json.load(open(local, encoding="utf-8"))
    else:
        radar = json.loads(baixar(URL_RADAR))
    os.makedirs(DEST, exist_ok=True)
    ativos = [a for a in radar["ativos"] if a["mercado"] in ("BR", "US", "CRIPTO")]
    mapa, stats, sem = {}, Counter(), []
    for a in ativos:
        t, r, m = a["ticker"], a["rotulo"], a["mercado"]
        nome = f"{r}.png"
        caminho = os.path.join(DEST, nome)
        if os.path.exists(caminho) and not forcar:
            mapa[t] = nome; stats[m] += 1; continue
        ok = False
        for url, fmt in fontes(m, r):
            im = normalizar(baixar(url) or b"", fmt)
            if im is not None:
                open(caminho, "wb").write(png_bytes(im))
                mapa[t] = nome; stats[m] += 1; ok = True
                print(f"ok   {t} <- {url}")
                break
        if not ok:
            sem.append(t); print(f"sem  {t}")
    # placeholders: mesmo conteúdo em 3+ empresas diferentes (classes ON/PN/UNT da
    # mesma empresa, ex. KLBN3/4/11, compartilham o logo legitimamente: agrupa por raiz de 4 letras)
    hashes = {t: hashlib.md5(open(os.path.join(DEST, f), "rb").read()).hexdigest() for t, f in mapa.items()}
    raiz = {a["ticker"]: (a["rotulo"][:4] if a["mercado"] == "BR" else a["rotulo"]) for a in ativos}
    donos = {}
    for t, h in hashes.items():
        donos.setdefault(h, set()).add(raiz[t])
    rep = {h for h, d in donos.items() if len(d) >= 3}
    for t in [t for t, h in hashes.items() if h in rep]:
        os.remove(os.path.join(DEST, mapa[t])); del mapa[t]; sem.append(t)
        print(f"descartado (placeholder repetido) {t}")
    # remove órfãos
    usados = set(mapa.values())
    for f in os.listdir(DEST):
        if f.endswith(".png") and f not in usados:
            os.remove(os.path.join(DEST, f))
    json.dump(dict(sorted(mapa.items())), open(os.path.join(DEST, "logos.json"), "w"), indent=1)
    por = Counter(a["mercado"] for a in ativos if a["ticker"] in mapa)
    tot = Counter(a["mercado"] for a in ativos)
    for m in ("BR", "US", "CRIPTO"):
        print(f"{m}: {por[m]}/{tot[m]}")
    print("sem logo:", " ".join(sorted(sem)))

if __name__ == "__main__":
    main()
