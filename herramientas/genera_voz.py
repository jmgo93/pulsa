"""Graba las voces que falten y las empaqueta en `voz/` (un tomo por ritmo y un índice; las de la enciclopedia, un tomo por tema a ritmo normal).

Uso, desde la carpeta del juego:  python herramientas/genera_voz.py <carpeta-del-modelo-piper> [procesos]
Necesita: pip install "sherpa-onnx<2" numpy imageio-ffmpeg   (la 2 ya no convierte el texto en fonemas)
Se puede parar y seguir: lo grabado de la enciclopedia se va guardando en `.cache-voces`.
Para repetir una voz que suena mal: --otra "texto exacto"  (se puede poner varias veces)
"""
import hashlib, json, os, re, subprocess, sys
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


# Para la enciclopedia, palabra por palabra: son miles de nombres de fuera.
PRON = dict(x.replace("_", " ").split("=", 1) for l in (R / "herramientas/pronuncia.txt").read_text("utf-8").splitlines() if not l.startswith("#") for x in l.split())
BUSCA = re.compile(r"(?<![\w])(" + "|".join(sorted(map(re.escape, PRON), key=len, reverse=True)) + r")(?![\w])")
LETRA = dict(A="a", B="be", C="ce", D="de", E="e", F="efe", G="ge", H="hache", I="i", J="jota", K="ka", L="ele", M="eme", N="ene", O="o", P="pe", Q="cu", R="erre", S="ese", T="te", U="u", V="uve", W="uve doble", X="equis", Y="ye", Z="zeta")
SUB = str.maketrans("₀₁₂₃₄₅₆₇₈₉²", "01234567892")
ORDINAL = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo"]
ORDINAL_A = [o[:-1] + "a" if o else o for o in ORDINAL]
REINAS = {"Isabel", "Catalina", "Juana", "Cristina", "María", "Margarita"}
REYES = REINAS | set("Carlos Felipe Fernando Alfonso Enrique Luis José Amadeo Humberto Francisco Juan Pablo Abderramán Nicolás Ramsés Hassan Benedicto Napoleón Ricardo Jorge Guillermo Pedro Jaime Sancho León Pío Gregorio Inocencio Urbano Julio Alejandro Eduardo Jacobo Federico Otón Teodosio Constantino Tutmosis Seti Darío Ciro Artajerjes Filipo Ptolomeo Ramiro Ordoño".split())
# Siglas que se leen como una palabra. Las demás, letra a letra.
SE_LEEN = set("SEAT IKEA ABBA ETA OTAN AVE TALGO NASA ALF HAL CERN DEA EXO HAS MUERTO GO ICE LEGO UNESCO UNICEF RENFE SOS".split())


def romano(r):
    v = dict(I=1, V=5, X=10, L=50)
    return sum(-v[a] if b and v[b] > v[a] else v[a] for a, b in zip(r, r[1:] + " ") for b in [b.strip()])


def quien(m):
    """«Carlos II» es «segundo», «Luis XIV» es «catorce»."""
    if m[2] == "X" and m[1] not in REYES:
        return f"{m[1]} equis"
    n = romano(m[2])
    return f"{m[1]} {(ORDINAL_A if m[1] in REINAS else ORDINAL)[n] if n <= 10 and m[1] in REYES else n}"


def siglas(m):
    w = m[0]
    return w.capitalize() if w in SE_LEEN else " ".join(LETRA.get(x, x) for x in w)


def di_enciclopedia(t):
    if re.fullmatch(r"[A-Z][a-z]?", t):
        return ", ".join(LETRA.get(x.upper(), x) for x in t) + "."
    if re.fullmatch(r"(?:[A-Z][a-z]?[₀-₉]*){1,4}", t) and re.search("[₀-₉]", t):
        return " ".join(LETRA.get(x, x.translate(SUB)) for x in re.findall(r"[A-Z]|[₀-₉]", t)) + "."
    t = re.sub(r"\b(símbolo) ([A-Z])([a-z]?)\?", lambda m: f"{m[1]} {' '.join(LETRA.get(x.upper(), x) for x in m[2] + m[3])}?", t)
    t = re.sub(r"\b(siglo|en el|En el|del) ([IVX]+)\b", lambda m: f"{m[1]} {ORDINAL[romano(m[2])] if romano(m[2]) <= 10 else romano(m[2])}", t)
    t = re.sub(r"\b([A-ZÁÉÍÓÚ][a-záéíóúñ]+) ([IVX]{1,5})\b", quien, t)
    t = t.replace(" km", " kilómetros").replace("ºC", "grados").replace(" ºF", " grados Fárenjait").replace(" % ", " por ciento ")
    t = t.replace("E = mc²", "e igual a eme ce al cuadrado").replace("H&M", "hache y eme").replace("AC/DC", "Eisi Disi").replace("Fórmula V", "Fórmula quinta").replace("DS", "de ese")
    t = BUSCA.sub(lambda m: PRON[m[1]], t).replace(" & ", " and ")
    t = re.sub(r"\b[A-ZÑ]{2,}\b", siglas, t)
    return t if t[-1] in ".?!:" else t + "."


tts = None


def abre(modelo):
    global tts
    import sherpa_onnx as s
    m = Path(modelo)
    tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=1, vits=s.OfflineTtsVitsModelConfig(
        model=str(next(m.glob("*.onnx"))), tokens=str(m / "tokens.txt"), data_dir=str(m / "espeak-ng-data")))))


def clip(dicho, v, kbps):
    import imageio_ffmpeg, numpy as np
    a = tts.generate(dicho, sid=0, speed=v)
    x = np.array(a.samples)
    on = np.where(np.abs(x) > .012)[0]
    if len(on):
        x = x[max(0, on[0] - 600): on[-1] + 1800]
    x = x / max(.05, np.abs(x).max()) * .89
    mp3 = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "f32le", "-ar", str(a.sample_rate), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-id3v2_version", "0", "-write_xing", "0", "-b:a", f"{kbps}k", "-f", "mp3", "-"] if kbps < 40 else
                         [imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "f32le", "-ar", str(a.sample_rate), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-b:a", f"{kbps}k", "-f", "mp3", "-"],
                         input=x.astype("f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
    return mp3, round(len(x) / a.sample_rate * 1000)


def graba(t):
    return t, {r: clip(di(t), v, 40) for r, v in V.items()}


CACHE = R / ".cache-voces"


def guardado(t):
    return CACHE / hashlib.sha1(di_enciclopedia(t).encode()).hexdigest()


def graba_una(t):
    f = guardado(t)
    if not f.exists():
        mp3, ms = clip(di_enciclopedia(t), 1.0, 24)
        f.with_suffix(".tmp").write_bytes(ms.to_bytes(4, "big") + mp3)
        f.with_suffix(".tmp").replace(f)


def enciclopedia(modelo, procesos):
    tomos = json.loads(subprocess.run(["node", "herramientas/textos.mjs", "--enciclopedia"], cwd=R, stdout=subprocess.PIPE, check=True).stdout.decode("utf-8"))
    CACHE.mkdir(exist_ok=True)
    faltan = [t for ts in tomos.values() for t in ts if not guardado(t).exists()]
    print("Enciclopedia:", sum(map(len, tomos.values())), "textos;", len(faltan), "por grabar", flush=True)
    if faltan:
        with ProcessPoolExecutor(procesos, initializer=abre, initargs=(modelo,)) as p:
            for n, _ in enumerate(p.map(graba_una, faltan, chunksize=8), 1):
                if n % 200 == 0:
                    print(n, "de", len(faltan), flush=True)
    textos, total = {}, 0
    for viejo in VOZ.glob("e-*.mp3"):
        viejo.unlink()
    for i, (nombre, ts) in enumerate(tomos.items()):
        partes, en = [], 0
        for t in ts:
            b = guardado(t).read_bytes()
            textos[t] = [i, en, len(b) - 4, int.from_bytes(b[:4], "big")]
            partes.append(b[4:])
            en += len(b) - 4
        (VOZ / f"{nombre}.mp3").write_bytes(b"".join(partes))
        total += en
    (VOZ / "enciclopedia.json").write_text(json.dumps(dict(tomos=list(tomos), textos=textos), ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    print(f"Hecho. {len(tomos)} tomos, {total / 1e6:.1f} MB")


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
    print("Hecho.", {r: f"{en[r] / 1e6:.1f} MB" for r in V}, flush=True)
    enciclopedia(args[0], int(args[1]) if len(args) > 1 else max(1, (os.cpu_count() or 2) // 2))
