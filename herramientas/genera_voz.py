"""Graba las voces que falten y las empaqueta en `voz/` (un tomo por ritmo y un índice).

Uso, desde la carpeta del juego:  python herramientas/genera_voz.py <carpeta-del-modelo-piper> [procesos]
Necesita: pip install "sherpa-onnx<2" numpy imageio-ffmpeg   (la 2 ya no convierte el texto en fonemas)
Para repetir una voz que suena mal: --otra "texto exacto"  (se puede poner varias veces)
"""
import json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

R = Path(__file__).resolve().parent.parent
VOZ = R / "voz"
V = dict(lento=.82, normal=1.0, rapido=1.35, ametralladora=1.7)
# Cómo hay que escribir algunos nombres para que la voz española los diga bien.
DIC = {
    "Buzz Aldrin": "Bas Áldrin", "Neil Armstrong": "Nil Ármstrong", "Mae Jemison": "Mei Yémison", "Sally Ride": "Sali Raid", "Michael Collins": "Máikel Cólins",
    "William Shakespeare": "Uíliam Chéspir", "Charles Dickens": "Charls Díkens", "Oscar Wilde": "Óscar Guaild", "Jane Austen": "Yein Ósten", "Joan Miró": "Yoan Miró",
    "Peter Pan": "Píter Pan", "Louvre": "Lubr", "El Thyssen": "El Tisen", "Sídney": "Sídnei", "Perth": "Pert",
    "Vincent van Gogh": "Vínsent van Gog", "Claude Monet": "Clod Moné", "Paul Cézanne": "Pol Sesán", "Julio Verne": "Julio Bern", "Alejandro Dumas": "Alejandro Dumá",
    "Phileas Fogg": "Fíleas Fog", "Verrocchio": "Verroquio", "Miss Marple": "Mis Márpel", "Agatha Christie": "Ágata Cristi", "Mary Shelley": "Meri Chéli",
    "Virginia Woolf": "Viryinia Gulf", "Emily Brontë": "Émili Bronti", "Hércules Poirot": "Hércules Puaró", "Albert Einstein": "Álbert Áinstain", "Isaac Newton": "Isaac Niuton",
    "Nikola Tesla": "Níkola Tesla", "Galileo Galilei": "Galileo Galiléi", "Alexander Fleming": "Alexánder Fléming", "Marie Curie": "Marí Curí", "Severo Ochoa": "Severo Ochoa",
    "Johannes Gutenberg": "Yojánes Gútenberg", "Benjamin Franklin": "Bényamin Fránklin", "Jocelyn Bell": "Yóslin Bel", "Rosalind Franklin": "Rósalind Fránklin",
    "Ada Lovelace": "Eida Lóvleis", "Wellington": "Uélinton", "Auckland": "Ókland", "Christchurch": "Cráistcherch", "Queenstown": "Cuínstaun", "Hubble": "Jábel", "Voyager": "Vóyayer",
    "Sputnik": "Espútnik", "Eiffel": "Éifel", "Beethoven": "Betóven", "Mozart": "Mótsart", "mozzarella": "mozarela", "Titanic": "Titánic", "Rosetta": "Roseta", "Himalaya": "Himalaya",
    "Euler": "Óiler", "Bernini": "Bernini", "Taskent": "Taskent", "Machu Picchu": "Machu Pichu", "Tutankamón": "Tutankamón", "Hammurabi": "Jamurabi",
}


def di(t):
    for k, v in DIC.items():
        t = t.replace(k, v)
    return t if t[-1] in ".?!:" else t + "."


tts = None


def abre(modelo):
    global tts
    import sherpa_onnx as s
    m = Path(modelo)
    tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=1, vits=s.OfflineTtsVitsModelConfig(
        model=str(next(m.glob("*.onnx"))), tokens=str(m / "tokens.txt"), data_dir=str(m / "espeak-ng-data")))))


def graba(t):
    import imageio_ffmpeg, numpy as np
    clips = {}
    for r, v in V.items():
        a = tts.generate(di(t), sid=0, speed=v)
        x = np.array(a.samples)
        on = np.where(np.abs(x) > .012)[0]
        if len(on):
            x = x[max(0, on[0] - 600): on[-1] + 1800]
        x = x / max(.05, np.abs(x).max()) * .89
        mp3 = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "f32le", "-ar", str(a.sample_rate), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-b:a", "40k", "-f", "mp3", "-"],
                             input=x.astype("f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
        clips[r] = (mp3, round(len(x) / a.sample_rate * 1000))
    return t, clips


if __name__ == "__main__":
    otras, args = [], []
    it = iter(sys.argv[1:])
    for a in it:
        otras.append(next(it)) if a == "--otra" else args.append(a)
    textos = json.loads(subprocess.run(["node", "herramientas/textos.mjs"], cwd=R, stdout=subprocess.PIPE, check=True).stdout.decode("utf-8"))
    ind = json.loads((VOZ / "indice.json").read_text("utf-8")) if (VOZ / "indice.json").exists() else {}
    tomos = {r: (VOZ / f"{r}.bin").read_bytes() if (VOZ / f"{r}.bin").exists() else b"" for r in V}
    hechos = {t: {r: (tomos[r][e[r][0]:e[r][0] + e[r][1]], e[r][2]) for r in V} for t, e in ind.items() if t in textos and t not in otras}
    faltan = [t for t in textos if t not in hechos]
    print(len(textos), "textos;", len(faltan), "por grabar;", len(ind) - len(hechos), "sobran o se repiten", flush=True)
    if faltan:
        with ProcessPoolExecutor(int(args[1]) if len(args) > 1 else max(1, (os.cpu_count() or 2) // 2), initializer=abre, initargs=(args[0],)) as p:
            for n, (t, c) in enumerate(p.map(graba, faltan), 1):
                hechos[t] = c
                if n % 50 == 0:
                    print(n, "de", len(faltan), flush=True)
    nuevo, partes = {}, {r: [] for r in V}
    en = dict.fromkeys(V, 0)
    for t in textos:
        nuevo[t] = {}
        for r in V:
            b, ms = hechos[t][r]
            nuevo[t][r] = [en[r], len(b), ms]
            partes[r].append(b)
            en[r] += len(b)
    VOZ.mkdir(exist_ok=True)
    for r in V:
        (VOZ / f"{r}.bin").write_bytes(b"".join(partes[r]))
    (VOZ / "indice.json").write_text(json.dumps(nuevo, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    print("Hecho.", {r: f"{en[r] / 1e6:.1f} MB" for r in V})
