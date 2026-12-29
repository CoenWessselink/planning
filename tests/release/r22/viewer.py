"""Run with Python, Playwright, Pillow and CHROMIUM_BIN. No network, CAD or GPU required."""
import io
import os
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[3]
source = (root / 'js/4d/viewer.js').read_text(encoding='utf-8')
page_source = """<style>body{margin:0}#host{height:100vh}</style><div id="host"></div>
<script type="module">
import {createViewer} from './viewer.js';
const host = document.querySelector('#host');
let labels = [], picks = [];
const original = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function(...args) {
  labels.push(args); return original.apply(this,args);
};
const v = createViewer(host, id => picks.push(id));
// Two overlapping, optically distinguishable plates, each made of two independent meshes.
const point = (x,y,z) => [98512+x, 3114+y, 812+z];
const plate = (id,z) => ({id, meshes: [-1,0].map(x => ({
 positions: new Float32Array([...point(x,-1,z), ...point(x+1,-1,z), ...point(x+1,1,z), ...point(x,1,z)]),
 indices: new Uint32Array([0,1,2,2,3,0])
}))});
const objects = [plate('lower',0),plate('upper',.1)];
const axes = [{label:'K-4',points:[point(.3,-1,0),point(.3,0,0),point(.3,1,0)]}];
const state = (a,b,sel) => v.update(new Map([['lower',a],['upper',b]]),sel);
v.load(objects,axes);
Object.assign(window, {v,picks,objects,axes,labels,state});
</script>"""

def exercise(browser, backend):
    p = browser.new_page(viewport={'width':480, 'height':300}, has_touch=True)
    p.set_default_timeout(5000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: errors.append(m.text) if 'GL_INVALID' in m.text or m.type == 'error' else None)
    def route(r):
        if r.request.url.endswith('/viewer.js'):
            return r.fulfill(body=source,content_type='text/javascript')
        r.fulfill(body=page_source,content_type='text/html')
    p.route('**/*',route)
    p.goto('https://viewer.test/')
    p.wait_for_function('window.labels?.length>0')
    v = p.locator('canvas[data-renderer]')
    assert v.get_attribute('data-renderer') == backend
    assert p.evaluate('labels.at(-1)[0]') == 'K-4'
    def step(code):
        p.evaluate(code)
        p.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
    def screenshot():
        return Image.open(io.BytesIO(p.screenshot())).convert('RGB')
    def pixel():
        return screenshot().getpixel((256,150))
    xy = p.evaluate('labels.at(-1).slice(1,3)')
    step('v.rotate(90)')
    assert xy != p.evaluate('labels.at(-1).slice(1,3)')
    step("v.home();v.setGrids(false);state('active','future')")
    assert p.locator('canvas').last.is_hidden()
    r,g,b = pixel()
    assert b > g > r+50, (backend,r,g,b)
    p.mouse.click(256,150)
    assert p.evaluate('picks.at(-1)') == 'lower'
    step("state('built','late')")
    r,g,b = pixel()
    assert r>g+80 and r>b+80, (backend,r,g,b)
    p.touchscreen.tap(256,150)
    assert p.evaluate('picks.at(-1)') == 'upper'
    step("state('hidden','review')")
    r,g,b = pixel()
    assert r>g>b+60, (backend,r,g,b)
    step("state('hidden','review','upper')")
    r,g,b = pixel()
    assert g>r+80 and b>r+80, (backend,r,g,b)
    step("state('hidden','hidden')")
    assert min(pixel())>210
    p.mouse.click(256,150)
    assert p.evaluate('picks.length') == 2
    step("state('hidden','future')")
    assert min(pixel())>145
    p.touchscreen.tap(256,150)
    assert p.evaluate('picks.length') == 3
    step("state('built','active')")
    before = screenshot().tobytes()
    for button in ['left','right']:
        p.mouse.move(110,110)
        p.mouse.down(button=button)
        p.mouse.move(158,160,steps=2)
        p.mouse.up(button=button)
        step('void 0')
        after = screenshot().tobytes()
        assert before != after
        before = after
    assert p.evaluate('picks.length') == 3
    p.mouse.wheel(0,-200)
    p.wait_for_timeout(225)
    assert before != screenshot().tobytes()
    p.set_viewport_size({'width':350,'height':260})
    step('v.home();v.setGrids(true);v.load(objects)')
    assert p.locator('canvas').last.is_hidden()
    step("v.load(objects,axes);state('active','future')")
    assert p.locator('canvas').last.is_visible()
    if backend=='webgl2':
        v.evaluate("c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
        p.locator('canvas[data-renderer=cpu]').wait_for()
        step("state('hidden','late')")
        r,g,b = screenshot().getpixel((175,130))
        assert r>g+80 and r>b+80
    step('v.load([])')
    step('v.destroy();v.destroy()')
    assert not p.locator('canvas').count()
    assert not errors, errors
    p.close()

if __name__ == '__main__':
    with sync_playwright() as pw:
        for backend in ('webgl2','cpu'):
            args = ['--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader'] if backend=='webgl2' else ['--disable-webgl']
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN','/tmp/chromium'), args=args)
            exercise(browser,backend)
            print(backend,'OK')
            browser.close()
