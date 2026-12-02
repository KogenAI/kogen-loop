"""Exercise the bounded-output observer beyond the old 30-second retrieval."""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

root = pathlib.Path.cwd()
slug = 'loop-bounded-shell-handle-wait'
controls = json.loads((root / '.kogen/intents' / slug / 'controls.json').read_text())
with tempfile.TemporaryDirectory() as work:
    tmp = pathlib.Path(work)
    replacements = {}
    for path, edit in controls['correct']['files'].items():
        dest = tmp / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / path, dest)
        subprocess.run(['git', 'apply', '-'], cwd=tmp, input=edit['patch'], text=True, check=True)
        replacements[str(root / path)] = str(dest)
    overlay = tmp / 'overlay.json'
    overlay.write_text(json.dumps({'Replace': replacements}))
    env = dict(os.environ, GOFLAGS='-overlay=' + str(overlay))
    if sys.argv[1] == 'bad':
        # Same byte count and status; only the bytes read from the actor are wrong.
        tr = tmp / 'tr'
        tr.write_text('#!/bin/sh\nexec ' + shutil.which('tr') + ' "$1" y\n')
        tr.chmod(0o755)
        env['PATH'] = str(tmp) + os.pathsep + env['PATH']
    row = dict(mode='bound', requests=4, starts=1, waits='45,300,30', advertised='yes')
    proc = subprocess.run([env['KOGEN_NODE'], 'features/steps/' + slug + '__round.js', json.dumps(row)], env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if proc.returncode and 'panic: running output not bounded inside envelope' in proc.stdout:
        print('rejected substituted cumulative bytes')
        sys.exit(1)
    if proc.returncode:
        sys.exit(proc.stdout)
    print('accepted bounded round')
