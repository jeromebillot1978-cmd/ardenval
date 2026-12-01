"""
Étape 9 — campagne de validation complète, sur le site en ligne.
Appareils : ordinateur (Chrome, Firefox, format CrazyGames 960×540), Android,
iPhone (portrait + paysage), iPad. Tests : chargement, tutoriel, royaume,
aventure, carte, sauvegarde, chat (+ langue, débordements, erreurs JS).
Usage : python3 campaign.py <profil> [url]
"""
from playwright.sync_api import sync_playwright
import json, sys, time, os

URL = sys.argv[2] if len(sys.argv) > 2 else 'https://ardenval.jercat.fr/'
PROFILE = sys.argv[1]
OUT = '/tmp/qa/camp'
os.makedirs(OUT, exist_ok=True)
FPS = "new Promise(r=>{let n=0;const t0=performance.now();function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(Math.round(n/2))}requestAnimationFrame(f)})"
TOK = "localStorage.getItem('ardenval_token')"
FR_SCAN = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fr_scan.js')).read()
results = []

def rec(test, status, detail, pg=None):
    shot = None
    if pg is not None and status != 'PASS':
        shot = f'{OUT}/{PROFILE}-{test}.png'
        try: pg.screenshot(path=shot)
        except Exception: shot = None
    results.append({'profile': PROFILE, 'test': test, 'status': status, 'detail': detail, 'shot': shot})
    print(f'[{status}] {test}: {detail}', flush=True)

def api(pg, path, method='GET', body=None):
    return pg.evaluate("""async ([p,m,b])=>{const r=await fetch('/api'+p,{method:m,headers:{Authorization:'Bearer '+localStorage.getItem('ardenval_token'),'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});return r.json()}""", [path, method, body])

with sync_playwright() as p:
    D = p.devices
    profiles = {
        'desktop-chrome': (p.chromium, {'viewport': {'width': 1280, 'height': 720}}, 0, False),
        'desktop-crazygames-960': (p.chromium, {'viewport': {'width': 960, 'height': 540}}, 0, False),
        'desktop-firefox': (p.firefox, {'viewport': {'width': 1366, 'height': 768}}, 0, False),
        'android-pixel7': (p.chromium, dict(D['Pixel 7']), 4, True),
        'android-pixel7-landscape': (p.chromium, dict(D['Pixel 7 landscape']), 4, True),
        'iphone13': (p.webkit, dict(D['iPhone 13']), 0, True),
        'iphone13-landscape': (p.webkit, dict(D['iPhone 13 landscape']), 0, True),
        'ipad': (p.webkit, dict(D['iPad (gen 7) landscape']), 0, True),
    }
    bt, dev, throttle, touch = profiles[PROFILE]
    dev['locale'] = 'en-US'
    if bt is p.firefox: dev['ignore_https_errors'] = True  # certificat du proxy de l'environnement de test (pas celui du site)
    b = bt.launch()
    ctx = b.new_context(**dev)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    if throttle:
        cdp = ctx.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate', {'rate': throttle})
        cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1.6e6, 'uploadThroughput': 0.75e6 / 8})

    def closem():
        return pg.evaluate("""(()=>{const m=document.getElementById('modal'); if(m.hidden) return false;
          const b=[...document.querySelectorAll('#modal-body button')].find(x=>/Continue|Great|Try again|Super|Continuer|Réessayer/i.test(x.innerText));
          (b||document.getElementById('modal-close')).click(); return true})()""")
    def closeall():
        for _ in range(6):
            if not closem(): return
            pg.wait_for_timeout(350)
    def coach():
        return pg.evaluate("(document.querySelector('.coach')||{}).innerText||''").replace('\n', ' | ')[:90]
    def coach_click():
        return pg.evaluate("""(()=>{const c=document.querySelector('.coach'); if(!c) return null;
          const b=[...c.querySelectorAll('button')].find(x=>!/Skip|Passer/.test(x.innerText) && x.dataset.coach!=='auto'); if(b){b.click(); return b.innerText} return null})()""")
    def nav(view):
        pg.evaluate(f"""(()=>{{const b=document.querySelector('#nav button[data-view="{view}"]'); if(b && !b.hidden){{b.click(); return}}
          const m=[...document.querySelectorAll('#nav button')].find(x=>/More|Plus/.test(x.innerText)); m?.click();
          setTimeout(()=>document.querySelector('[data-go="{view}"]')?.click(),300)}})()""")
        pg.wait_for_timeout(1500)

    def fight(limit=75):
        """Joue le combat d'action comme un joueur : avancer puis frapper (clavier ou commandes tactiles)."""
        end = time.time() + limit
        while time.time() < end and pg.evaluate("!!document.querySelector('.action-overlay')"):
            if touch:
                pg.evaluate("""(async()=>{const s=(ms)=>new Promise(r=>setTimeout(r,ms));const fire=(k,t)=>{const b=document.querySelector('.action-overlay [data-k="'+k+'"]'); if(b) b.dispatchEvent(new PointerEvent(t,{pointerId:k==='right'?7:8,bubbles:true,cancelable:true}))};
                  fire('right','pointerdown'); await s(160); fire('right','pointerup');
                  for(let i=0;i<4;i++){fire('attack','pointerdown'); await s(110); fire('attack','pointerup'); await s(110)}})()""")
                pg.wait_for_timeout(1200)
            else:
                pg.keyboard.down('ArrowRight'); pg.wait_for_timeout(250); pg.keyboard.up('ArrowRight')
                for _ in range(3): pg.keyboard.press('KeyJ'); pg.wait_for_timeout(110)

    # ------------------------------------------------------------ 1. Chargement
    t0 = time.time()
    pg.goto(URL)
    try:
        pg.wait_for_selector('.coach', state='attached', timeout=60000)
        tload = round(time.time() - t0, 1)
    except Exception:
        tload = None
    pg.wait_for_timeout(1200)
    ov = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    lang = pg.evaluate("document.documentElement.lang")
    fr = pg.evaluate(FR_SCAN)
    det = f'jouable en {tload} s · langue {lang} · largeur {ov[0]}/{ov[1]} px · textes FR visibles {len(fr)}'
    if tload is None: rec('chargement', 'FAIL', 'le jeu ne démarre pas en 60 s', pg)
    elif tload > 20 or ov[0] > ov[1] + 1 or lang != 'en' or fr: rec('chargement', 'WARNING' if tload <= 20 else 'FAIL', det, pg)
    else: rec('chargement', 'PASS', det)
    pg.screenshot(path=f'{OUT}/{PROFILE}-0-start.png')

    # ------------------------------------------------------------ 2. Tutoriel
    tt0 = time.time(); fought = False; tut_note = ''
    try:
        coach_click(); pg.wait_for_timeout(2500); closeall()          # cadeau
        pg.wait_for_timeout(500); coach_click()                       # combat
        pg.wait_for_selector('.action-overlay canvas', timeout=20000)
        pg.wait_for_timeout(800)
        if touch: pg.screenshot(path=f'{OUT}/{PROFILE}-2-action-touch.png')
        fight()
        fought = not pg.evaluate("!!document.querySelector('.action-overlay')")
        pg.wait_for_timeout(1500)
        tut_note = 'combat joué'
        closeall(); pg.wait_for_timeout(800)
        for i in range(70):
            if pg.evaluate("!!document.querySelector('.action-overlay')"): fight(); pg.wait_for_timeout(1500); closeall(); continue
            c = coach()
            if not c.strip():
                empty = locals().get('empty', 0) + 1
                if empty >= 4: break
                pg.wait_for_timeout(1000); continue
            empty = 0
            if ('STEP 5' in c.upper()) and pg.evaluate("document.getElementById('modal').hidden"):
                coach_click(); pg.wait_for_timeout(1300); pg.evaluate("document.querySelector('#modal-body [data-ans]')?.click()"); pg.wait_for_timeout(1500); closem(); continue
            if not closem(): coach_click()
            pg.wait_for_timeout(1300)
        pg.wait_for_timeout(1500); closeall(); pg.wait_for_timeout(500)
        st = api(pg, '/game/state')['state']
        done = bool(st.get('onboarding', {}).get('done'))
        ttut = round(time.time() - tt0, 1)
        det = f'{tut_note} · tutoriel terminé={done} en {ttut} s · niveau {st["level"]} · objectif: ' + pg.evaluate("(document.getElementById('objective')||{}).innerText||''").replace('\n', ' ')[:60]
        rec('tutoriel', 'PASS' if done else 'FAIL', det, pg if not done else None)
    except Exception as e:
        rec('tutoriel', 'FAIL', 'exception: ' + str(e)[:160], pg)
    pg.screenshot(path=f'{OUT}/{PROFILE}-2-after-tuto.png')

    # ------------------------------------------------------------ 3. Royaume
    try:
        closeall(); nav('kingdom')
        before = api(pg, '/game/state')['state']
        fps_k = pg.evaluate(FPS)
        clicked = pg.evaluate("""(()=>{const b=[...document.querySelectorAll('#view [data-action="build"]')].find(x=>!x.disabled); if(!b) return null; b.scrollIntoView({block:'center'}); b.click(); return (b.dataset.id||b.dataset.b||'bâtiment')})()""")
        pg.wait_for_timeout(1800); closeall()
        after = api(pg, '/game/state')['state']
        started = len(after.get('queue', [])) > len(before.get('queue', [])) or sum(after['buildings'].values()) > sum(before['buildings'].values())
        det = f'amélioration lancée ({clicked}) : {started} · {fps_k} img/s (vue isométrique)'
        if bt is p.webkit and fps_k < 25: det += ' (Safari émulé sans GPU ; mode allégé 30 img/s max)'
        rec('royaume', 'PASS' if started and fps_k >= 25 else ('WARNING' if started else 'FAIL'), det, pg if not (started and fps_k >= 25) else None)
        pg.screenshot(path=f'{OUT}/{PROFILE}-3-kingdom.png')
    except Exception as e:
        rec('royaume', 'FAIL', 'exception: ' + str(e)[:160], pg)

    # ------------------------------------------------------------ 4. Aventure
    try:
        closeall(); nav('adventure')
        pg.evaluate("""(()=>{const b=[...document.querySelectorAll('#view button')].find(x=>/Play|Jouer/.test(x.innerText) && !x.disabled); b?.click()})()""")
        pg.wait_for_selector('.action-overlay canvas', timeout=20000); pg.wait_for_timeout(1500)
        fps_a = pg.evaluate(FPS)
        ctrls = pg.evaluate("(()=>{const b=document.querySelector('.action-overlay [data-k=\"right\"]'); return b? b.getBoundingClientRect().width>0 : false})()")
        cw = pg.evaluate("(()=>{const c=document.querySelector('.action-overlay canvas').getBoundingClientRect(); return [Math.round(c.width),Math.round(c.height)]})()")
        pg.screenshot(path=f'{OUT}/{PROFILE}-4-adventure.png')
        pg.evaluate("document.querySelector('.action-overlay [data-a=\"quit\"]').click()"); pg.wait_for_timeout(1800)
        closed = not pg.evaluate("!!document.querySelector('.action-overlay')")
        closeall()
        det = f'{fps_a} img/s · canvas {cw[0]}×{cw[1]} · commandes tactiles visibles={ctrls} · retraite OK={closed}'
        ok = closed and (ctrls == touch)
        # WebKit sans écran (Safari émulé) dessine sans GPU : un vrai iPad/iPhone compose le canevas sur le GPU.
        status = 'PASS' if ok and fps_a >= 50 else ('WARNING' if ok and (fps_a >= 25 or bt is p.webkit) else 'FAIL')
        if bt is p.webkit and fps_a < 50: det += ' (Safari émulé sans GPU)'
        rec('aventure', status, det, pg if status != 'PASS' else None)
    except Exception as e:
        rec('aventure', 'FAIL', 'exception: ' + str(e)[:160], pg)

    # ------------------------------------------------------------ 5. Carte
    try:
        closeall(); nav('map')
        fps_m = pg.evaluate(FPS)
        before = api(pg, '/game/state')['state']
        exp0 = before['exploration'].get('pct', before['exploration'].get('explorePct', 0))
        known0 = sum(1 for x in before['map']['known'] if x) if isinstance(before['map'].get('known'), list) else None
        # case inexplorée voisine du château : on la touche sur le canevas
        pg.wait_for_timeout(800); closeall()   # fenêtre de résultat parfois affichée en retard
        # comme un joueur : dézoomer pour voir la lisière de la brume
        for _ in range(2): pg.evaluate("document.querySelector('#view [data-action=\"zoom\"][data-f=\"0.8\"]')?.click()"); pg.wait_for_timeout(300)
        box = pg.evaluate("(()=>{const c=document.querySelector('#world'); c.scrollIntoView({block:'center'}); const r=c.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]})()")
        explored = False; opened = False; toast_txt = ''
        cands = []
        cx, cy = 0.5, 0.5
        for step in range(1, 18):   # tous les 24 px dans 8 directions, depuis le château
            d = 24 * step
            for ux, uy in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)]:
                cands.append((cx + ux * d / box[2], cy + uy * d / box[3]))
        cands = [(dx, dy) for dx, dy in cands if 0.02 < dx < 0.98 and 0.02 < dy < 0.98]
        if os.environ.get('DBG'): pg.evaluate("window.__ev=[];const c=document.getElementById('world');['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'].forEach(t=>c.addEventListener(t,e=>__ev.push(t[7]+t[8]+':'+Math.round(e.clientX)+','+Math.round(e.clientY)+':'+e.pointerId+(e.isPrimary?'p':'')),true)); window.addEventListener('scroll',()=>__ev.push('SCROLL '+Math.round(scrollY)),true); document.addEventListener('click',e=>__ev.push('CLICK '+(e.target.id||e.target.className||e.target.tagName)+'@'+Math.round(e.clientX)+','+Math.round(e.clientY)),true)")
        panel0 = pg.evaluate("(document.getElementById('tile-panel')||{}).innerHTML||''")
        for dx, dy in cands:
            x, y = box[0] + box[2] * dx, box[1] + box[3] * dy
            # seulement là où la carte est réellement visible (pas sous une barre)
            # loin des boutons (Safari « attire » un toucher proche vers un bouton voisin)
            if not pg.evaluate("([x,y])=>[[0,0],[14,0],[-14,0],[0,14],[0,-14]].every(([a,b])=>document.elementFromPoint(x+a,y+b)?.id==='world')", [x, y]): continue
            if touch: pg.touchscreen.tap(x, y)
            else: pg.mouse.click(x, y)
            pg.wait_for_timeout(600)
            has = pg.evaluate("!!document.querySelector('#view [data-action=\"explore\"], #map-sheet [data-action=\"explore\"]')")
            if os.environ.get('DBG'): print('   cam', pg.evaluate("(window.__camlog||[]).splice(0).join(' ## ')")[:600], flush=True)
            if os.environ.get('DBG'): print('   ev', pg.evaluate("__ev.splice(0).join(' ')"), flush=True)
            if os.environ.get('DBG'): print('   tap', round(x), round(y), pg.evaluate("(document.getElementById('map-sheet').innerText||'').replace(/\\n/g,' ').slice(0,30)"), pg.evaluate("((document.getElementById('tile-panel').innerText||'').match(/\\(\\d+, \\d+\\)[^\\n]*/)||[''])[0]"), pg.evaluate("[scrollY, Math.round(document.getElementById('world').getBoundingClientRect().top)]"), has, flush=True)
            opened = opened or pg.evaluate("(document.getElementById('tile-panel')||{}).innerHTML||''") != panel0 or pg.evaluate("!!document.querySelector('#map-sheet:not([hidden])')")
            if has:
                pg.evaluate("(document.querySelector('#map-sheet [data-action=\"explore\"]')||document.querySelector('#view [data-action=\"explore\"]')).click()")
                pg.wait_for_timeout(2500)
                toast_txt = pg.evaluate("[...document.querySelectorAll('.toast, #toasts > *')].map(t=>t.innerText.replace(/\\n/g,' ')).join(' / ')")
                if os.environ.get('DBG'): print('   after explore: toasts=', toast_txt, '| sheet=', pg.evaluate("(document.getElementById('map-sheet').innerText||'').replace(/\\n/g,' ').slice(0,80)"), flush=True)
                closeall()
                # rencontre éventuelle : on choisit le premier choix
                pg.evaluate("document.querySelector('#modal:not([hidden]) [data-choice], #modal:not([hidden]) .btn-gold')?.click()"); pg.wait_for_timeout(1200); closeall()
                explored = True
                break
        after = api(pg, '/game/state')['state']
        known = lambda st: sum(1 for c in st['map']['terrain'] if c != '.')
        grew = known(after) > known(before)
        det = f'{fps_m} img/s · fiche de case ouverte={opened} · exploration réussie={explored and grew} ({known(before)} → {known(after)} cases connues)' + (f' · message: {toast_txt[:90]}' if not grew else '')
        pg.screenshot(path=f'{OUT}/{PROFILE}-5-map.png')
        status = 'PASS' if opened and explored and grew and fps_m >= 25 else ('WARNING' if opened and grew else 'FAIL')
        rec('carte', status, det, pg if status != 'PASS' else None)
    except Exception as e:
        rec('carte', 'FAIL', 'exception: ' + str(e)[:160], pg)

    # ------------------------------------------------------------ 6. Sauvegarde
    try:
        s0 = api(pg, '/game/state')['state']; me0 = api(pg, '/auth/me')['player']['username']
        snap0 = (s0['name'], s0['level'], json.dumps(s0['buildings'], sort_keys=True), s0['exploration']['pct'], s0['onboarding'].get('done'))
        pg.reload(); pg.wait_for_timeout(4000); closeall()
        s1 = api(pg, '/game/state')['state']; me1 = api(pg, '/auth/me')['player']['username']
        snap1 = (s1['name'], s1['level'], json.dumps(s1['buildings'], sort_keys=True), s1['exploration']['pct'], s1['onboarding'].get('done'))
        tut_back = bool(pg.evaluate("!!document.querySelector('.coach')"))
        same = snap0 == snap1 and me0 == me1
        rec('sauvegarde', 'PASS' if same and not tut_back else 'FAIL', f'même joueur={me0 == me1} · même royaume (niveau, bâtiments, exploration)={snap0 == snap1} · tutoriel relancé={tut_back}', pg if not same or tut_back else None)
    except Exception as e:
        rec('sauvegarde', 'FAIL', 'exception: ' + str(e)[:160], pg)

    # ------------------------------------------------------------ 7. Chat
    try:
        closeall()
        locked = pg.evaluate("document.querySelector('#nav button[data-view=\"chat\"]').hidden")
        pg.evaluate("(()=>{const b=document.querySelector('#nav button[data-view=\"chat\"]'); b.hidden=false; b.click()})()"); pg.wait_for_timeout(1800)
        pg.fill('#chat-in', f'Hello from {PROFILE}!'); pg.press('#chat-in', 'Enter'); pg.wait_for_timeout(3500)
        pg.fill('#chat-in', 'you are a f u c k i n g idiot, see www.cheat.com'); pg.press('#chat-in', 'Enter'); pg.wait_for_timeout(3500)
        log = pg.evaluate("document.getElementById('chat-log').innerText")
        clean_ok = f'Hello from {PROFILE}!' in log
        filt_ok = 'www.cheat' not in log and 'f u c k' not in log and '★' in log
        pg.screenshot(path=f'{OUT}/{PROFILE}-7-chat.png')
        det = f'menu Chat verrouillé jusqu’au niveau alliance={locked} · message normal affiché={clean_ok} · grossièreté + lien masqués={filt_ok}'
        rec('chat', 'PASS' if clean_ok and filt_ok else 'FAIL', det, pg if not (clean_ok and filt_ok) else None)
    except Exception as e:
        rec('chat', 'FAIL', 'exception: ' + str(e)[:160], pg)

    # ------------------------------------------------------------ Bilan technique
    fr = pg.evaluate(FR_SCAN)
    rec('langue (anglais)', 'PASS' if not fr else 'WARNING', f'{len(fr)} texte(s) FR visibles ' + ('; '.join(fr[:3]) if fr else ''), pg if fr else None)
    rec('erreurs JavaScript', 'PASS' if not errs else 'FAIL', f'{len(errs)} erreur(s) ' + '; '.join(errs[:3]), None)
    json.dump(results, open(f'{OUT}/{PROFILE}.json', 'w'), ensure_ascii=False, indent=1)
    b.close()
