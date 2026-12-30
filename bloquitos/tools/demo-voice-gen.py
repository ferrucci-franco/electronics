"""Bloquitos — the voice of the animated guide, made by a machine (the recordings of 30/12/2026).

    pip install kokoro-onnx soundfile          (and ffmpeg)
    KOKORO_DIR=<folder with kokoro-v1.0.int8.onnx and voices-v1.0.bin> python3 tools/demo-voice-gen.py [fr|en|es|<step> ...]
    node tools/demo-voice.js                   (the list of what exists)

The model and its voices (Kokoro v1.0, Apache 2.0) are the files of the release « model-files-v1.0 » of
github.com/thewh1teagle/kokoro-onnx. Voices: ff_siwis (fr), bf_emma (en), ef_dora (es). A recording made by a
person can replace any file: same name, same folder.
"""
import sys, json, re, os, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
M = os.environ.get('KOKORO_DIR', '.')
k = Kokoro(M + '/kokoro-v1.0.int8.onnx', M + '/voices-v1.0.bin')
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
i18n = open(root + '/js/i18n.js', encoding='utf8').read()
demo = open(root + '/js/demo.js', encoding='utf8').read()
steps = re.search(r"G\.STEPS = \[([^\]]*)\]", demo).group(1).replace("'", '').replace(' ', '').split(',')
node = "const s=require('fs').readFileSync(process.argv[1],'utf8');const o={};for(const k of process.argv.slice(2)){const m=s.match(new RegExp('^\\\\s*dm_'+k+': (\\\\[.*\\\\]),\\\\s*$','m'));o[k]=new Function('return '+m[1])();}console.log(JSON.stringify(o))"
T = json.loads(subprocess.check_output(['node', '-e', node, root + '/js/i18n.js'] + steps))
V = {'fr': ('ff_siwis', 'fr-fr'), 'en': ('bf_emma', 'en-gb'), 'es': ('ef_dora', 'es')}
only = sys.argv[1:]
tmp = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'bq-voice.wav')
for li, l in enumerate(['fr', 'en', 'es']):
    if only and l not in only and not any(o in steps for o in only): continue
    os.makedirs(f'{root}/audio/demo/{l}', exist_ok=True)
    for s in steps:
        if only and not (l in only or s in only): continue
        tx = T[s][li].replace('«', '').replace('»', '').replace('“', '').replace('”', '').replace('(PDF)', 'PDF').replace('unditas.com', {'fr': 'ounditas point com', 'en': 'oonditas dot com', 'es': 'unditas punto com'}[l])
        if l != 'es': tx = tx.replace('unditas', 'ounditas' if l == 'fr' else 'oonditas').replace('Bloquitos', 'Blokitos' if l == 'fr' else 'Blokeetos')
        a, sr = k.create(tx, voice=V[l][0], speed=1.0, lang=V[l][1])
        sf.write(tmp, a, sr)
        subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18:TP=-2', '-ac', '1', '-ar', '24000', '-b:a', '56k', f'{root}/audio/demo/{l}/{s}.mp3'])
        print(l, s, round(len(a) / sr, 1), flush=True)
