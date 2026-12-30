"""Vídeo de fondo propio: luces de verbena desenfocadas, en bucle y con pista de audio en silencio."""
import numpy as np, subprocess
W, H, F, N = 640, 360, 24, 24 * 12
rng = np.random.default_rng(7)
y, x = np.mgrid[0:H, 0:W].astype("f4")
base = np.stack([16 + 14 * y / H, 40 + 30 * y / H, 43 + 27 * y / H], -1)
L = [(rng.random() * W, H * (.35 + .75 * rng.random()), 14 + 46 * rng.random(), rng.integers(1, 3), rng.random() * 6.28, rng.choice(3)) for _ in range(26)]
C = np.array([[255, 160, 70], [240, 90, 60], [255, 215, 140]], "f4")
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(F), "-i", "-", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest",
    "-vf", "scale=1280:720:flags=bicubic,noise=alls=3:allf=t", "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p", "-crf", "27", "-maxrate", "900k", "-bufsize", "1800k", "-g", "48", "-c:a", "aac", "-b:a", "32k", "-movflags", "+faststart", "publico/fondo.mp4"], stdin=subprocess.PIPE)
for n in range(N):
    t = 2 * np.pi * n / N; f = base.copy()
    for cx, cy, r, k, fa, c in L:
        d = np.hypot(x - cx - 70 * np.cos(t * k + fa), y - cy - 34 * np.sin(t * k + fa))
        f += (np.clip((r - d) / 26, 0, 1) * (.11 + .07 * np.sin(t * k + fa * 3)))[..., None] * C[c]
    p.stdin.write(np.clip(f, 0, 255).astype("u1").tobytes())
p.stdin.close(); assert p.wait() == 0
def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
import os
ff("-stream_loop", "4", "-i", "publico/fondo.mp4", "-c", "copy", "-movflags", "+faststart", "publico/largo.mp4"); os.replace("publico/largo.mp4", "publico/fondo.mp4")
ff("-i", "publico/fondo.mp4", "-c:v", "libvpx", "-b:v", "420k", "-c:a", "libvorbis", "publico/fondo.webm")
s = ["-f", "lavfi", "-i", "color=0x10282b:s=320x180:r=10:d=8", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-shortest"]
ff(*s, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "baseline", "-c:a", "aac", "-b:a", "24k", "-movflags", "+faststart", "publico/vela.mp4")
ff(*s, "-c:v", "libvpx", "-b:v", "50k", "-c:a", "libvorbis", "publico/vela.webm")
