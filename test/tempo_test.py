"""Leistung bei einem grossen Dokument: Ein Entscheid braucht im Median weniger als 300 ms bis zum nächsten Bild. Misst Zeiten und läuft
deshalb allein, nach allen anderen Tests (test/run.py). Aufruf: python3 test/tempo_test.py. Exit-Code 1, wenn es zu lange dauert."""
import os, sys, time
from engine_test import FX, launch, serve, sync_playwright, url

serve('tempo')
with sync_playwright() as pw:
    br = launch(pw); pg = br.new_page(viewport={'width': 1280, 'height': 900}); pg.goto(url('tempo') + '/dist-local/index.html'); pg.wait_for_selector('#file', state='attached'); pg.wait_for_timeout(400)
    t0 = time.time(); pg.set_input_files('#file', [os.path.join(FX, 'gross_de.docx')]); pg.wait_for_function('DP.state.docs.length === 1 && !DP.state.busy', timeout=60000); t1 = time.time()
    pg.evaluate('DP.ui.go("check")'); pg.wait_for_timeout(300); t2 = pg.evaluate('(() => { const t = performance.now(); DP.ui.render(); return performance.now() - t; })()')
    # Ein Entscheid, während alle Absätze gezeigt sind (Sprung zum letzten Vorschlag): nur die betroffene Zeile wird neu aufgebaut
    pg.click('[data-fid="rv-prev"]'); pg.wait_for_selector('#dvTb'); pg.wait_for_timeout(1200)
    rows = pg.evaluate('document.querySelectorAll(".dv-row").length'); ms = []
    for k in range(5):
        ms.append(pg.evaluate('''() => new Promise(r => { const b = document.querySelector('[data-fid="tb-acc"]'); const t = performance.now(); b.click(); requestAnimationFrame(() => setTimeout(() => r(performance.now() - t), 0)); })'''))
        pg.wait_for_timeout(200); pg.click('[data-fid="rv-prev"]'); pg.wait_for_selector('#dvTb'); pg.wait_for_timeout(500)
    ms = sorted(round(x) for x in ms)
    print('Grossdokument: laden+prüfen', round(t1 - t0, 2), 's; Befunde', pg.evaluate('DP.state.res[DP.state.cur].rule.length'), '; Render', round(t2), 'ms; DOM-Knoten', pg.evaluate('document.querySelectorAll("*").length'), '; Entscheid bei', rows, 'gezeigten Absätzen (Median von 5)', ms[2], 'ms', ms)
    br.close()
print('FEHLER:', 'keine' if ms[2] < 300 else f'Entscheid {ms[2]} ms, erlaubt sind unter 300 ms')
sys.exit(0 if ms[2] < 300 else 1)
