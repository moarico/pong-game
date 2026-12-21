import subprocess, numpy as np, sys, glob
def rd(p, sr=44100): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy()
if __name__ == '__main__':
    for p in sys.argv[1:]:
        for f in sorted(glob.glob(p, recursive=True)):
            if '/._' in f or f.endswith('.flac') and 'ljud' not in f: continue
            x = rd(f)
            if len(x) < 100: continue
            e = np.abs(x); pk = e.max(); on = np.argmax(e > pk * .1) / 44100; S = np.abs(np.fft.rfft(x * 1.0)); fr = np.fft.rfftfreq(len(x), 1 / 44100); c = (S * fr).sum() / S.sum(); w = 441; env = np.array([np.sqrt((x[i:i + w] ** 2).mean()) for i in range(0, len(x) - w, w)]) if len(x) > 2 * w else np.array([0]); t60 = (np.where(env > env.max() * .1)[0][-1] + 1) / 100 if len(env) else 0; hits = 0; last = -99
            for i, v in enumerate(env):
                if v > env.max() * .45 and i - last > 9: hits += 1
                if v > env.max() * .25: last = i
            print('%-34s len %.2f pk %.2f on %.2f eff %.2f cen %5.0f hits %d' % (f.split('/')[-1], len(x) / 44100, pk, on, t60, c, hits))
