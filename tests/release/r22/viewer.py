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
const events={camera:[],box:[],context:[],measure:[],pick:[]};
const v = createViewer(host, (id,how) => {picks.push(id); events.pick.push(how)},
 {box:(ids,add)=>events.box.push([ids,add]),measure:value=>events.measure.push(value),
 context:(...args)=>events.context.push(args),camera:cam=>events.camera.push(cam)});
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
Object.assign(window, {v,picks,objects,axes,labels,state,events,point,plate});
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
    def samples(image):
        return image.get_flattened_data() if hasattr(image,'get_flattened_data') else image.getdata()
    def pixel():
        return screenshot().getpixel((256,150))
    step("v.setGrids(false); v.view('top'); state('built','active','upper')")
    base=screenshot()
    step("v.setHelperGrid(true)")
    helper=screenshot()
    diffs=sum(1 for a,b in zip(samples(base),samples(helper)) if abs(a[0]-b[0])>8)
    assert diffs>1000,diffs
    step("v.setOutlines(true)")
    border=screenshot()
    n=sum(1 for x,y,z in samples(border) if x<12 and abs(y-61)<22 and abs(z-113)<22)
    print(backend,'grid',diffs,'border',n,flush=True)
    assert n>650,n
    assert pixel()==helper.getpixel((256,150))
    step("v.setOutlines(false);v.setHelperGrid(false)")
    assert screenshot().tobytes()==base.tobytes()
    step("v.setOutlines(true);state('built','active','lower')")
    # Hidden behind the unselected opaque upper plate, no outline must leak through.
    occluded=screenshot()
    assert not sum(1 for x,y,z in samples(occluded) if x<12 and abs(y-61)<6 and abs(z-113)<6)
    step("v.setHelperGrid(true);state('built','active','upper');v.clip({axis:'x',value:98512})")
    cut=screenshot()
    assert sum(1 for y in range(60,220) if cut.getpixel((239,y))[1]<105)>120
    step("v.clip(null);v.zoom(1.25)")
    assert p.evaluate("v.camera().zoom===1.25")
    step("v.zoom(.8);v.zoom(NaN);v.zoom(-1);v.zoom(0)")
    assert p.evaluate("v.camera().zoom===1")
    step('void 0')
    assert screenshot().tobytes()==border.tobytes()
    step('v.home();v.setOutlines(false);v.setHelperGrid(false);v.setGrids(true)')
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
    step("state('hidden','soon')")
    r,g,b = pixel()
    assert r>g>b+60, (backend,r,g,b)
    step("state('hidden','review')")
    r,g,b = pixel()
    assert b>r>g+25, (backend,r,g,b)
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
    # One section across both meshes, retaining only the left-hand side.
    step("v.home();v.view('top');state('built','active');v.clip({axis:'x',value:98512.25})")
    def at(x,y,z=.1):
        return p.evaluate('xyz=>v.project(point(...xyz))',[x,y,z])
    assert at(.6,0) is None
    r,g,b = screenshot().getpixel((225,155))
    assert b>g>r+50
    assert min(screenshot().getpixel((312,150)))>210
    p.mouse.click(312,150)
    assert p.evaluate('picks.length')==3
    p.keyboard.down('Control')
    p.mouse.click(225,155)
    p.keyboard.up('Control')
    assert p.evaluate('events.pick.at(-1).additive && picks.at(-1)==="upper"')
    p.mouse.click(225,155,button='right')
    assert p.evaluate('events.context.at(-1)')==['upper',225,155]
    step("v.clip({axis:'y',value:3114,reverse:true})")
    assert at(0,.5) and at(0,-.5) is None
    p.mouse.click(225,180)
    assert p.evaluate('picks.length')==4
    step("v.clip({axis:'z',value:812.05})")
    p.mouse.click(225,155)
    assert p.evaluate("picks.at(-1)==='lower'")
    r,g,b=pixel()
    assert g>r and g>b
    step("v.clip(null)")
    assert p.evaluate("v.occluded(point(0,0,0),'lower')&&!v.occluded(point(0,0,.1),'upper')")
    step("v.mode('box');v.clip({axis:'x',value:98512})")
    p.keyboard.down('Control')
    p.mouse.move(110,40);p.mouse.down();p.mouse.move(328,190,steps=2);p.mouse.up()
    p.keyboard.up('Control')
    assert p.evaluate("events.box.at(-1)")==[['lower','upper'],True]
    p.mouse.move(290,50);p.mouse.down();p.mouse.move(405,210);p.mouse.up()
    assert p.evaluate("events.box.at(-1)")==[[],False]
    step("v.clip(null);v.mode('measure')")
    # Slightly off corners, snap to exact mesh points, never a point on the raster.
    x,y=at(-1,1)
    p.mouse.click(x+3,y+3)
    first=p.evaluate("events.measure.at(-1)")
    assert first['b'] is None and first['distance'] is None
    assert first['a'][:2]==[98511,3115]
    x,y=at(1,1)
    p.mouse.click(x-3,y+3)
    second=p.evaluate("events.measure.at(-1)")
    assert abs(second['distance']-2)<1e-5,second
    p.locator('canvas').last.wait_for(state='visible')
    step("v.mode('orbit')")
    assert p.locator('canvas').last.is_hidden()
    step("v.update(new Map([['lower','hidden'],['upper','built']]),null,new Set(),new Map([['upper',0xff00ff]]))")
    r,g,b=pixel()
    assert r>160 and b>160 and g<20
    # Freshly rendered frame available synchronously, including with a discarded WebGL backbuffer.
    frame=p.evaluate("""()=>{const c=document.createElement('canvas');c.width=640;c.height=400;
      const ctx=c.getContext('2d');const ok=v.capture(ctx,10,10,600,380);
      return [ok,...ctx.getImageData(330,200,1,1).data]}""")
    assert frame[0] and frame[1]>160 and frame[3]>160 and frame[2]<20 and frame[4]==255,frame
    step("v.update(new Map(),null,new Set(['upper']))")
    r,g,b=pixel()
    assert g>r+80 and b>r+80
    p.mouse.dblclick(276,168)
    assert p.evaluate('Math.abs(v.camera().pivot[0]-98512)>.1')
    step('v.pivot(point(.5,0,.1));v.lockPivot(true);window.cam=v.camera();v.rotate(33)')
    x,y=at(.5,0)
    assert abs(x-240)<.001 and abs(y-150)<.001
    p.mouse.dblclick(250,150)
    assert p.evaluate('v.camera().pivot.join()===cam.pivot.join()')
    p.keyboard.down('Shift')
    p.mouse.move(250,140);p.mouse.down();p.mouse.move(270,170);p.mouse.up()
    assert p.evaluate('v.camera().x===0 && v.camera().y===0')
    step('v.lockPivot(false)')
    p.mouse.move(250,140);p.mouse.down();p.mouse.move(270,170);p.mouse.up()
    p.keyboard.up('Shift')
    assert p.evaluate('v.camera().x===20 && v.camera().y===30')
    step("v.restore(JSON.parse(JSON.stringify(cam)))")
    assert p.evaluate('v.camera().yaw===cam.yaw&&v.camera().tilt===cam.tilt&&v.camera().x===0')
    for name in ['front','back','right','left','top','bottom','iso']:
        step("v.view('"+name+"')")
        assert p.evaluate('events.camera.at(-1).tilt===v.camera().tilt')
    step("""v.load([objects[0],{id:'far',meshes:plate('far',0).meshes.map(m=>({...m,
       positions:m.positions.map((a,i)=>i%3===0?a+22:a)}))}]);v.view('top');v.focus(['far'])""")
    assert p.evaluate("v.camera().zoom>1 && Math.abs(v.camera().pivot[0]-98534)<1e-4")
    p.mouse.click(240,150)
    assert p.evaluate("picks.at(-1)==='far'")
    last_count=p.evaluate('events.camera.length')
    p.set_viewport_size({'width':350,'height':260})
    p.wait_for_function('events.camera.length>'+str(last_count))
    step('v.home();v.setGrids(true);v.load(objects)')
    assert p.locator('canvas').last.is_hidden()
    step("v.load(objects,axes);state('active','future')")
    p.locator('canvas').last.wait_for(state='visible')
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
