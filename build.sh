#!/bin/sh
# Genera "Expediente001.html": el juego en un solo archivo (doble clic para jugar).
cd "$(dirname "$0")"
python3 - <<'PY'
import re
html = open('index.html', encoding='utf-8').read()
css = open('css/style.css', encoding='utf-8').read()
html = re.sub(r'<link rel="stylesheet" href="css/style\.css(\?[^"]*)?">', lambda m: '<style>\n' + css + '\n</style>', html)
for f in ['js/data.js', 'js/game.js']:
    js = open(f, encoding='utf-8').read()
    html = re.sub(r'<script src="%s(\?[^"]*)?"></script>' % re.escape(f), lambda m, js=js: '<script>\n' + js + '\n</script>', html)
open('Expediente001.html', 'w', encoding='utf-8').write(html)
print('Expediente001.html generado:', len(html), 'bytes')
PY
