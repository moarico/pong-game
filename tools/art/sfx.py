# Cuts, layers and masters every sound effect from CC0 recordings (plus a few synth layers) into one pack of mp3s.
import sys, os, json, struct, subprocess, numpy as np, glob; sys.path.insert(0, '/tmp/claude-0/s/552883659600/scratchpad/tools')
from feat import rd
from scipy import signal as sg
from concurrent.futures import ThreadPoolExecutor
S = '/tmp/claude-0/s/552883659600/scratchpad/'; F = S + 'dl/snd/fx/'; SR = 44100; rng = np.random.default_rng(3); OUT = {}; IDX = {}
for p in glob.glob(F + '**/*', recursive=True):
    b = os.path.basename(p)
    if os.path.isfile(p) and not b.startswith('._') and b.rsplit('.', 1)[-1] in ('ogg', 'wav', 'mp3', 'flac'): IDX.setdefault(os.path.relpath(p, F).split('/')[0][:4] + ':' + b.split('.mp3')[0].replace('sfx100v2_', '').replace('bfh1_', '').rsplit('.', 1)[0] if '/' in os.path.relpath(p, F) else b.rsplit('.', 1)[0], p)
C = {}
def g(n, a=0, b=None, trim=True):
    if n not in C: C[n] = rd(IDX[n])
    x = C[n]; x = x[int(a * SR):(int(b * SR) if b else None)].copy()
    if trim and len(x): e = np.abs(x); k = np.argmax(e > e.max() * .06); x = x[max(0, k - 90):]
    return norm(x)
def norm(x, p=.95): return x / (np.abs(x).max() + 1e-9) * p
def sp(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'high', fs=SR, output='sos'), x)
def fade(x, i=.001, o=.03): n = int(i * SR); m = min(len(x), int(o * SR)); x = x.copy(); x[:n] *= np.linspace(0, 1, n) if n else 1; x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def dec(x, t): return x * np.exp(-np.arange(len(x)) / SR / t)
def mix(*L):  # (sound, gain, delay)
    n = max(len(x) + int(d * SR) for x, _, d in L); o = np.zeros(n)
    for x, k, d in L: s = int(d * SR); o[s:s + len(x)] += x * k
    return o
def tone(f, t, d, h=(1,), f2=None):
    n = int(t * SR); u = np.arange(n) / SR; fr = f if f2 is None else f + (f2 - f) * (1 - np.exp(-u / (t * .25))); ph = 2 * np.pi * np.cumsum(np.full(n, fr) if np.isscalar(fr) else fr) / SR; return sum(a * np.sin(ph * (k + 1)) for k, a in enumerate(h)) * np.exp(-u / d)
def nz(t, d=9): n = int(t * SR); return dec(rng.standard_normal(n) * .3, d)
def sat(x, k=1.5): return np.tanh(x * k) / np.tanh(k)
def verb(x, t=.35, w=.2, f=3500): n = int(t * 3 * SR); ir = lp(rng.standard_normal(n), f) * np.exp(-np.arange(n) / SR / t); ir[:300] = 0; y = sg.fftconvolve(np.pad(x, (0, n)), ir)[:len(x) + n]; return np.pad(x, (0, n)) + norm(y) * w
def put(n, x, loop=False, p=.92): OUT[n] = (norm(np.asarray(x, float), p), loop)
def gun(path, t, L=.55, thump=(95, .09, .8), body=.5, crack=.35, tail=.22, sp_=1.0, wet=.22, drive=1.7):
    x = rd(glob.glob(S + 'dl/snd/ffsl/Prepared SFX Library/**/' + path + '*', recursive=True)[0]); x = x[int((t - .004) * SR):int((t + 1.3) * SR)]; x = norm(x); x = sp(x, sp_); k = np.argmax(np.abs(x) > .2); x = x[max(0, k - 60):]; n = len(x); env = np.minimum(1, np.exp(-(np.arange(n) / SR - .05) / tail)); d = x * env
    s = mix((sat(d, drive), 1, 0), (norm(lp(d, 420)), body, 0), (norm(dec(hp(x, 2600), .018)), crack, 0), (tone(thump[0] * 1.9, .3, thump[1], f2=thump[0]), thump[2], .002)); s = verb(s, .22, wet, 2600)[:int(L * 1.9 * SR)]; return fade(sat(norm(s), 1.35), .0005, L * .8)
G = {'ar': [('D_24P', .55), ('D_24P', 3.91), ('D_32P', .7)], 'smg': [('P_30P', .96), ('P_30P', 4.38), ('P_22P', 1.15)], 'pistol': [('X_31P', 1.08), ('X_39P', 1.41)], 'shotgun': [('N_30P', 1.7), ('O_21P', .43)], 'sniper': [('M_21P', 1.03), ('W_29P', .57)], 'lmg': [('C_28P', .61), ('C_28P', 3.25), ('C_31P', .35)]}
K = {'ar': dict(L=.5, thump=(88, .07, .75)), 'smg': dict(L=.34, thump=(120, .045, .5), tail=.12, sp_=1.08, crack=.45), 'pistol': dict(L=.42, thump=(110, .06, .7), tail=.16), 'shotgun': dict(L=.8, thump=(62, .15, 1.0), body=.8, tail=.3, drive=2.2), 'sniper': dict(L=1.2, thump=(55, .2, 1.0), body=.75, tail=.45, wet=.4, drive=2.2, sp_=.94), 'lmg': dict(L=.46, thump=(78, .08, .9), body=.65, tail=.18, sp_=.95)}
for k, v in G.items():
    for i, (p, t) in enumerate(v): put('g_%s%d' % (k, i), gun(p, t, **K[k]))
put('g_rocket0', fade(mix((g('25-C:cannon_02'), .9, 0), (lp(nz(.9, .25), 2400), 1.6, 0), (tone(120, .5, .16, f2=48), 1, 0)), .001, .3)); ex = rd(IDX['chunky']); 
put('explode', fade(sat(mix((norm(ex[:int(2.6 * SR)]), 1, 0), (g('25-C:cannon_01'), .8, 0), (tone(92, .9, .28, f2=30), 1.2, 0), (g('sfx_:rock_falling_01') if 'sfx_:rock_falling_01' in IDX else nz(.1), .25, .3)), 1.6), .001, .8))
R = {}
def find(s): 
    for k in IDX:
        if k.split(':')[-1] == s or k == s: return k
    raise KeyError(s)
def q(s, *a, **k): return g(find(s), *a, **k)
put('magout', fade(q('gunreload1', .0, .55))); put('magin', fade(mix((q('clipload1'), 1, 0), (q('metal_hit_05'), .25, .01)))); put('bolt', fade(q('assaultriflereload1_0', .75, 1.5))); put('pump', fade(q('shotguncock_0'), .001, .08)); put('shell', fade(q('Shell in Chamber', .45, .95))); put('empty', fade(q('switch_01', 0, .2))); put('equip', fade(mix((q('equipment_clicks3', .15, .75), 1, 0), (q('items_01'), .3, 0)), .001, .1)); put('scope', fade(q('switch_02'), .001, .05))
for i, n in enumerate(('SandL1', 'SandR2', 'SandL3', 'SandR1')): put('st_grass%d' % i, fade(lp(q('Fantozzi-' + n), 5200) + .35 * lp(q('Fantozzi-' + n), 300), .002, .08), p=.8)
for i, n in enumerate(('StoneL1', 'StoneR1', 'StoneL3', 'StoneR3')): put('st_stone%d' % i, fade(mix((q('Fantozzi-' + n), 1, 0), (tone(90, .08, .02), .5, 0)), .001, .08), p=.8)
for i, n in enumerate(('footstep_wood_03', 'footstep_wood_04', 'footstep_wood_01', 'wood_hit_02')): put('st_wood%d' % i, fade(mix((q(n), 1, 0), (tone(120, .09, .025), .4, 0)), .001, .07), p=.8)
for i, n in enumerate(('metal_steps_03', 'metal_steps_09', 'metal_steps_15', 'metal_steps_21')): put('st_metal%d' % i, fade(q(n)[:int(.35 * SR)], .001, .1), p=.7)
for i, n in enumerate(('footstep_wet_01', 'footstep_wet_02', 'footstep_wet_03')): put('st_water%d' % i, fade(q(n), .001, .08), p=.8)
put('jump', fade(mix((lp(nz(.16, .05), 1800), .8, 0), (lp(q('Fantozzi-SandL2'), 3000), .5, 0)), .003, .08), p=.6); put('land', fade(mix((q('Fantozzi-StoneR2'), .8, 0), (tone(95, .2, .06, f2=48), 1.1, 0), (lp(q('hit_04'), 1500), .5, 0)), .001, .1))
for i, n in enumerate(('impactwood14', 'impactwood11', 'impactwood12')): put('chop%d' % i, fade(mix((q(n)[:int(.55 * SR)], 1, 0), (tone(150, .14, .04, f2=80), .7, 0)), .001, .2))
for i, n in enumerate(('rock_breaking_01', 'rock_falling_01', 'rock_breaking_03')): put('mine%d' % i, fade(mix((q(n)[:int(.5 * SR)], .9, 0), (q('rock_hit_01'), .8, 0), (tone(210, .1, .03), .35, 0)), .001, .2))
for i, n in enumerate(('metal_hit_02', 'metal_hit_04', 'metal_hit_06')): put('clang%d' % i, fade(mix((q(n)[:int(.5 * SR)], 1, 0), (q('metal_06')[:int(.4 * SR)], .35, 0), (tone(160, .1, .03), .5, 0)), .001, .2))
put('crit', fade(verb(mix((tone(1568, .35, .09, (1, .3, .15)), .6, 0), (tone(2349, .4, .11, (1, .2)), .5, .035), (q('hit_05'), .4, 0)), .12, .15), .001, .1)); put('swing', fade(lp(sp(q('swish-9', trim=False), .55), 3500), .004, .1), p=.7); put('swing1', fade(lp(sp(q('swish-7', trim=False), .5), 3200), .004, .1), p=.7)
put('punch', fade(mix((q('qubodupPunch03')[:int(.3 * SR)], 1, 0), (tone(110, .15, .04, f2=60), .8, 0)), .001, .12))
put('hit', fade(mix((q('hit_05')[:int(.09 * SR)], .7, 0), (tone(1250, .07, .016, (1, .5, .3)), .8, 0), (tone(300, .06, .014), .5, 0)), .0005, .03)); put('hithead', fade(mix((tone(1900, .16, .035, (1, .4, .3, .2)), .8, 0), (q('glass_hit_01')[:int(.15 * SR)], .5, 0), (tone(2850, .18, .04), .4, .02), (tone(220, .08, .02), .5, 0)), .0005, .06)); put('hitshield', fade(mix((q('glass_hit_02')[:int(.16 * SR)], .7, 0), (tone(880, .12, .03, (1, .2, .4)), .6, 0)), .0005, .05))
put('shieldbreak', fade(verb(mix((q('glass_breaking_06'), 1, 0), (q('glass_falling_02'), .5, .05), (tone(1400, .5, .12, (1, .3, .2), f2=320), .7, 0)), .18, .2), .001, .2)); put('elim', fade(verb(mix((tone(523, .5, .13, (1, .5, .3, .2)), .5, 0), (tone(784, .5, .14, (1, .5, .3)), .5, .07), (tone(1046, .8, .22, (1, .4, .3)), .6, .14), (q('hit_08'), .5, 0)), .25, .25), .001, .3)); put('knock', fade(mix((tone(440, .3, .08, (1, .5, .4)), .6, 0), (tone(660, .4, .1, (1, .5, .3)), .6, .06)), .001, .1))
for i, n in enumerate(('wood_hit_01', 'wood_hit_03')): put('bwood%d' % i, fade(mix((q(n), 1, 0), (q('wood_01')[:int(.25 * SR)], .5, .01), (tone(140, .12, .035, f2=80), .8, 0)), .001, .08))
put('bstone0', fade(mix((q('item_stone_02'), .8, 0), (q('rock_falling_02'), .7, 0), (tone(110, .14, .04, f2=60), 1, 0)), .001, .1)); put('bmetal0', fade(mix((q('metal_08')[:int(.4 * SR)], .7, 0), (q('slam_06')[:int(.3 * SR)], .6, 0), (tone(130, .14, .04, f2=70), .8, 0)), .001, .12))
put('kwood0', fade(mix((q('crack05')[:int(.9 * SR)], 1, 0), (q('wood_falling_01'), .7, .06), (tone(110, .3, .08, f2=45), .8, 0)), .001, .3)); put('kwood1', fade(mix((q('crack10')[:int(.8 * SR)], 1, 0), (q('wood_breaking_04'), .8, 0), (tone(100, .3, .08, f2=45), .8, 0)), .001, .3)); put('kstone0', fade(mix((q('rock_breaking_02'), 1, 0), (q('rock_falling_03'), .7, .08), (tone(85, .35, .1, f2=38), 1, 0)), .001, .3)); put('kmetal0', fade(mix((q('metal_falling_02'), 1, 0), (q('metal_falling_01'), .5, .05), (q('slam_02'), .6, 0), (tone(90, .3, .08, f2=40), .7, 0)), .001, .3)); put('glass0', fade(mix((q('glass_breaking_03'), 1, 0), (q('glass_falling_02'), .5, .1)), .001, .2)); put('glass1', fade(mix((q('glass_breaking_06'), 1, 0), (q('glass_falling_04'), .5, .1)), .001, .2))
for i, n in enumerate(('hit_09', 'hit_11')): put('iw%d' % i, fade(mix((q('wood_breaking_0%d' % (i + 1)), .8, 0), (q(n), .4, 0)), .0005, .05), p=.7)
for i, n in enumerate(('rock_falling_05', 'rock_falling_06')): put('is%d' % i, fade(q(n)[:int(.3 * SR)], .0005, .08), p=.7)
for i, n in enumerate(('metal_hit_01', 'metal_falling_04')): put('im%d' % i, fade(mix((q(n), 1, 0), (tone(2600 + 500 * i, .16, .04, f2=1700), .35, .005)), .0005, .08), p=.7)
put('id0', fade(lp(q('rock_falling_04')[:int(.2 * SR)], 2500), .0005, .08), p=.7); put('flesh', fade(mix((lp(q('qubodupPunch02'), 3000)[:int(.18 * SR)], 1, 0)), .0005, .07), p=.8); put('hurt', fade(mix((q('qubodupPunch04')[:int(.25 * SR)], 1, 0), (tone(130, .16, .05, f2=60), .8, 0)), .0005, .1))
put('whiz0', fade(hp(sp(q('swish-13', trim=False), .8), 900), .001, .03)); put('whiz1', fade(hp(sp(q('swish-11', trim=False), .9), 900), .001, .03)); put('whoosh', fade(lp(sp(q('swish-3', trim=False), .32), 2600), .02, .2))
def shimmer(t, notes, d=.3, step=.06): return mix(*[(tone(f, t, d, (1, .25, .12)), .5 / (1 + .15 * i), i * step) for i, f in enumerate(notes)])
put('chest', fade(verb(mix((q('wooded_box_open'), 1, 0), (q('item_coins_02'), .45, .12), (shimmer(.9, (784, 988, 1175, 1568, 1976), .28, .055), .8, .1)), .3, .25), .001, .5)); put('ammobox', fade(mix((q('lock_open_01'), .8, 0), (q('metal_08')[:int(.4 * SR)], .5, .12), (q('item_misc_04'), .5, .25)), .001, .15)); put('pickup', fade(mix((q('item_misc_04'), .8, 0), (tone(660, .12, .03), .35, 0), (tone(990, .14, .035), .35, .04)), .001, .06)); put('pickgun', fade(mix((q('clipload2'), .8, 0), (q('items_02')[:int(.3 * SR)], .5, 0), (tone(523, .14, .035), .3, .02), (tone(784, .16, .04), .3, .07)), .001, .06)); put('drop', fade(mix((q('hit_07'), .8, 0), (tone(120, .12, .04, f2=60), .6, 0)), .001, .08)); put('rare', fade(verb(shimmer(.9, (659, 988, 1318, 1976), .26, .07), .3, .3), .001, .4))
put('bandage', fade(np.tile(mix((q('paper_02'), .7, 0), (q('paper_01'), .6, .5)), 2)[:int(1.9 * SR)], .02, .2), p=.6); put('drink', fade(mix((q('bubble_01'), .7, 0), (q('bubble_02'), .7, .35), (q('bubble_03'), .7, .75), (q('slime_03')[:int(.4 * SR)], .3, .2)), .01, .2), p=.7); put('healed', fade(verb(shimmer(.7, (523, 659, 784, 1046), .22, .05), .22, .25), .001, .3)); put('shielded', fade(verb(mix((shimmer(.7, (587, 880, 1174), .25, .05), 1, 0), (tone(240, .6, .2, f2=720), .4, 0)), .22, .25), .001, .3))
put('glider', fade(mix((q('air_02'), .7, 0), (lp(q('paper_04'), 3000), .5, 0), (tone(160, .25, .07, f2=70), .7, .03), (lp(sp(q('swish-3', trim=False), .3), 2200), .8, 0)), .002, .2)); put('splash', fade(q('splash_07') if 'wate:splash_07' in IDX else q('splash_01'), .001, .2)); put('death', fade(verb(mix((tone(300, .8, .2, (1, .5, .4, .3), f2=1500), .4, 0), (hp(nz(.5, .12), 1200), .5, .05), (q('glass_falling_03'), .4, .1)), .25, .3), .001, .4)); put('poof', fade(lp(nz(.4, .09), 2200), .002, .1))
put('click', fade(q('click_003'), .001, .03), p=.7); put('hover', fade(q('tick_002'), .001, .02), p=.5); put('confirm', fade(verb(q('confirmation_002'), .1, .1), .001, .1), p=.8); put('back', fade(q('back_002'), .001, .04), p=.7); put('deny', fade(q('error_004'), .001, .05), p=.7); put('open', fade(q('maximize_006'), .001, .05), p=.6); put('tick', fade(tone(880, .1, .025, (1, .3)), .001, .03), p=.7); put('go', fade(verb(tone(1320, .5, .13, (1, .3, .1)), .15, .2), .001, .2), p=.8); put('marker', fade(q('drop_003'), .001, .05), p=.7)
put('horn', fade(verb(sat(mix((tone(311, .55, 9, (1, .7, .5, .35, .2)), .5, 0), (tone(392, .55, 9, (1, .7, .5, .3, .2)), .5, 0)), 1.2), .2, .15), .01, .5)); put('stormwarn', fade(verb(mix((tone(196, 1.4, .5, (1, .6, .4, .3)), .5, 0), (tone(233, 1.4, .5, (1, .6, .4, .3)), .5, .28), (tone(65, 1.6, .6), .7, 0)), .5, .35), .01, .8)); put('crash', fade(mix((q('metal_falling_01'), 1, 0), (q('slam_02'), .9, 0), (tone(80, .4, .1, f2=36), 1, 0), (q('glass_breaking_01'), .4, .02)), .001, .3)); put('thunder', fade(q('thunder_01', .6), .02, 1.5)); put('levelup', fade(verb(shimmer(1.1, (523, 659, 784, 1046, 1318), .35, .09), .35, .3), .001, .5))
def loop(x, T):  # periodic body with crossfade, 0.2 s of repeated lead-in and tail so the mp3 padding never lands inside the loop
    n = int(T * SR); f = int(min(.5, T / 3) * SR); x = np.resize(x, n + f) if len(x) < n + f else x[:n + f]; y = x[:n].copy(); w = np.linspace(0, 1, f); y[:f] = x[:f] * np.sqrt(w) + x[n:n + f] * np.sqrt(1 - w); m = int(.2 * SR); return np.concatenate([y[-m:], y, y[:m]])
def eng(T=1.0, f=30, o=(1, .8, .55, .5, .35, .3, .2, .16, .12, .1, .07, .06)): n = int(T * SR); u = np.arange(n) / SR; x = sum(a * np.sin(2 * np.pi * f * (k + 1) * u + k * k * .7) for k, a in enumerate(o)); r = rng.standard_normal(n); R = np.fft.rfft(r); R[int(900 * T):] *= .05; R[:int(60 * T)] = 0; r = np.fft.irfft(R, n); r /= r.std(); return sat(x * .45 + r * .12 * (1 + .8 * np.sin(2 * np.pi * f * u)), 1.6)
put('l_engine', loop(eng(), 1.0), True, .8); put('l_bus', loop(mix((eng(2.0, 22), .7, 0), (lp(norm(q('loop_highway')[:2 * SR]), 700), .5, 0)), 2.0), True, .8); put('l_wind', loop(rd(IDX['wind']), 6), True, .8); put('l_birds', loop(norm(rd(IDX['park_ambience_birds'])[5 * SR:30 * SR]), 20), True, .7); put('l_sea', loop(lp(q('loop_water_03'), 1800), 8), True, .7); put('l_storm', loop(mix((lp(q('ambi:' if 0 else 'loop_rain'), 3000)[:9 * SR], .5, 0), (lp(rng.standard_normal(9 * SR), 180, 3), 3., 0), (lp(np.resize(rd(IDX['wind']), 9 * SR), 900), .8, 0)), 8), True, .8)
n = int(4 * SR); u = np.arange(n) / SR; put('l_chest', loop(sum(a * np.sin(2 * np.pi * f * u + p) * (.55 + .45 * np.sin(2 * np.pi * r * u + p)) for f, a, r, p in ((523.25, .5, .5, 0), (784, .45, .75, 1), (1046.5, .35, 1, 2), (1568, .25, 1.25, 3), (2093, .16, 1.75, 4), (261.75, .4, .25, 5))), 4), True, .6); put('l_heal', loop(sum(a * np.sin(2 * np.pi * f * u) * (.6 + .4 * np.sin(2 * np.pi * 2 * u + p)) for f, a, p in ((440, .5, 0), (660, .4, 1), (880, .25, 2))), 1), True, .5); put('l_tire', loop(lp(hp(rng.standard_normal(2 * SR), 500), 1500), 1.2), True, .6)
os.makedirs(S + 'art/out/sfx', exist_ok=True)
def enc(kv):
    n, (x, lo) = kv; r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k' if lo or len(x) > SR else '96k', '-f', 'mp3', '-'], input=np.asarray(x, np.float32).tobytes(), capture_output=True); open(S + 'art/out/sfx/%s.mp3' % n, 'wb').write(r.stdout); return n, r.stdout, round(len(x) / SR, 3), lo
h = {}; pay = bytearray()
with ThreadPoolExecutor(3) as ex2:
    for n, b, d, lo in ex2.map(enc, OUT.items()): h[n] = [len(pay), len(b), d, 1 if lo else 0]; pay += b
j = json.dumps({'s': h}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(S + 'art/out/sfx.bin', 'wb').write(b'SDP1' + struct.pack('<I', len(j)) + j + bytes(pay)); print(len(h), 'sounds', len(pay) // 1024, 'KB')
