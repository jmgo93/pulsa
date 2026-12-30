"""Genera las voces incluidas. Uso: python3 genera_voz.py <carpeta-del-modelo-piper>"""
import hashlib, json, re, subprocess, sys, wave, os
from pathlib import Path
import numpy as np, sherpa_onnx
R = Path(__file__).resolve().parent.parent
M = Path(sys.argv[1])
src = (R / "src/dominio/lectura.ts").read_text()
frases = re.findall(r"^\s+(?:bienvenida|correcta|podio|ultima): '(.+)',$", src, re.M)
assert len(frases) == 4
for f in (R / "src/modos").glob("*.ts"):
    frases += re.findall(r"^  voz: '(.+)',$", f.read_text(), re.M)
pregs = []
for l in (R / "herramientas/preguntas.txt").read_text().splitlines():
    if not l.strip() or l.startswith("#"): continue
    c = [x.strip() for x in l.split(" | ")]
    assert len(c) == 9, l
    pregs.append(dict(tema=c[0], dificultad=int(c[1]), edadMinima=int(c[2]), texto=c[3], opciones=c[4:8], explicacion=c[8]))
(R / "paquetes/base.json").write_text(json.dumps(pregs, ensure_ascii=False, indent=1))
textos = list(dict.fromkeys(frases + [t for p in pregs for t in [p["texto"], *p["opciones"], p["explicacion"]]]))
DIC = {"Buzz Aldrin": "Bas Áldrin", "Neil Armstrong": "Nil Ármstrong", "Mae Jemison": "Mei Yémison", "Sally Ride": "Sali Raid", "Michael Collins": "Máikel Cólins", "William Shakespeare": "Uíliam Chéspir",
       "Charles Dickens": "Charls Díkens", "Oscar Wilde": "Óscar Guaild", "Jane Austen": "Yein Ósten", "Joan Miró": "Yoan Miró", "Peter Pan": "Píter Pan", "Aldrin": "Áldrin", "Armstrong": "Ármstrong", "Louvre": "Lubr", "El Thyssen": "El Tisen", "Sídney": "Sídnei", "Perth": "Pert"}
def di(t):
    for k, v in DIC.items(): t = t.replace(k, v)
    return t if t[-1] in ".?!:" else t + "."
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(next(M.glob("*.onnx"))), tokens=str(M / "tokens.txt"), data_dir=str(M / "espeak-ng-data")), num_threads=2)))
V = dict(lento=.82, normal=1.0, rapido=1.35, ametralladora=1.7)
out = R / "publico/voz"; out.mkdir(parents=True, exist_ok=True)
viejo = json.loads((out / 'indice.json').read_text()) if (out / 'indice.json').exists() else {}
man = {}
for n, t in enumerate(textos):
    h = hashlib.sha1(t.encode()).hexdigest()[:16]; man[h] = {}
    if h in viejo: man[h] = viejo[h]; continue
    for r, v in V.items():
        f = out / f"{h}.{r}.mp3"
        a = tts.generate(di(t), sid=0, speed=v); x = np.array(a.samples)
        on = np.where(np.abs(x) > .012)[0]
        if len(on): x = x[max(0, on[0] - 600): on[-1] + 1800]
        x = x / max(.05, np.abs(x).max()) * .89
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(a.sample_rate), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-b:a", "40k", str(f)], input=x.astype("f4").tobytes(), check=True)
        man[h][r] = round(len(x) / a.sample_rate * 1000)
    if n % 60 == 0: print(n, len(textos), flush=True)
for f in out.glob('*.mp3'):
    if f.name.split('.')[0] not in man: f.unlink()
(out / "indice.json").write_text(json.dumps(man))
print(len(pregs), "preguntas", len(textos), "textos")
