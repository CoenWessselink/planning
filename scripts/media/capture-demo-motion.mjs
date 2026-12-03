#!/usr/bin/env node
/**
 * Record the real application against its existing fictional public-demo fixtures.
 * No production access, credentials, generated UI, or application-source changes.
 *
 * npm ci && npx playwright install chromium
 * node scripts/media/capture-demo-motion.mjs
 * node scripts/media/capture-demo-motion.mjs --out /tmp/cws-capture --scene capacity
 * node scripts/media/capture-demo-motion.mjs --chromium /path/to/chromium
 */
import {createServer} from 'node:http';
import {readFile, mkdir, writeFile, rename, stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
import path from 'node:path';

const sceneNames = ['projects', 'gantt-recalculate', 'capacity'];
const options = {repo: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), scenes: []};
for (let index = 2; index < process.argv.length; index += 1) {
  const flag = process.argv[index];
  if (flag === '--help' || flag === '-h') {
    console.log(`Record real CWS demo clips using the project's Playwright dependency.

Usage: node scripts/media/capture-demo-motion.mjs [options]
  --repo PATH       Repository root; defaults to this script's repository
  --out PATH        Output directory; defaults to <repo>/website/video-source
  --chromium PATH   Optional Chromium executable; defaults to Playwright's browser
  --scene NAME      Record one scene; repeat for several. Default: all three.
                    ${sceneNames.join(', ')}

The server and browser run within this one process invocation. External requests
are blocked. Only fictional browser-local demo data is used. ffprobe, when
available, supplies duration and codec metadata. Recapture dates follow the real
demo fixture's current date; committed source clips make the final edit rebuildable.
`);
    process.exit(0);
  }
  const value = process.argv[++index];
  if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
  if (flag === '--repo') options.repo = path.resolve(value);
  else if (flag === '--out') options.out = path.resolve(value);
  else if (flag === '--chromium') options.chromium = path.resolve(value);
  else if (flag === '--scene' && sceneNames.includes(value)) options.scenes.push(value);
  else throw new Error(`Unknown option or scene: ${flag} ${value}`);
}

const root = options.repo;
const out = options.out || path.join(root, 'website/video-source');
const wanted = new Set(options.scenes.length ? options.scenes : sceneNames);
const require = createRequire(path.join(root, 'package.json'));
const {chromium, expect} = require('@playwright/test');
const {DEMO_SECTORS, isDemoSector} = await import(pathToFileURL(path.join(root, 'demo/functions/_demo_core.js')).href);
const viewport = {width: 1600, height: 900};
const injections = '<link rel="stylesheet" href="/css/demo.css"><script src="/js/core/locale.js"></script><script src="/js/demo/locale.js"></script><script src="/js/demo/config.js"></script><script src="/js/demo/fixtures.js"></script><script src="/js/demo/runtime.js"></script>';
const cropGuidance = {
  demoBanner: {x: 0, y: 0, width: 1600, height: 46},
  projects: {x: 16, y: 150, width: 1567, height: 280},
  projectDialog: {x: 160, y: 167, width: 1280, height: 539},
  ganttTasksAndChart: {x: 175, y: 320, width: 1408, height: 405},
  ganttChart: {x: 780, y: 320, width: 803, height: 405},
  capacity: {x: 16, y: 150, width: 1567, height: 600},
};
let sourceCommit = 'unknown';
try { sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim(); } catch {}
const manifestPath = path.join(out, 'manifest.json');
const manifest = {
  schemaVersion: 1,
  sourceCommit,
  capturedAt: new Date().toISOString(),
  viewport,
  scene: 'Real CWS public demo; fictional Staalbouwer sector data',
  demoCaption: 'Demo · fictieve projectgegevens',
  timingNote: 'Markers are approximate seconds from page creation. Trim loading and the static video tail.',
  behaviorNote: 'Dragging updates the task and dependency lines. Successor dates move after the real Planning → Herbereken planning command.',
  cropGuidance,
  clips: [],
};
try {
  const previous = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.clips = (previous.clips || []).filter(clip => !wanted.has(clip.name));
} catch {}

const sessions = new Map();
const apiHits = [];
let origin;
const payload = id => ({
  ok: true,
  session: {id, selectedSector: sessions.get(id) || 'staalbouwer', expiresAt: new Date(Date.now() + 3600000).toISOString()},
  sectors: DEMO_SECTORS,
});
const server = createServer(async (req, res) => {
  const json = (data, status = 200) => {
    res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
    res.end(JSON.stringify(data));
  };
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const id = /\bdemo_test_session=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    if (pathname.startsWith('/api/')) {
      apiHits.push({path: pathname, method: req.method});
      if (pathname === '/api/demo/session') return id ? json(payload(id)) : json({ok: false}, 401);
      if (pathname === '/api/demo/sector' && req.method === 'POST' && id) {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const {sector} = JSON.parse(raw);
        if (!isDemoSector(sector)) return json({ok: false}, 400);
        sessions.set(id, sector);
        return json(payload(id));
      }
      return json({ok: false}, 404);
    }
    if (pathname === '/js/demo/config.js') {
      res.writeHead(200, {'Content-Type': 'text/javascript'});
      return res.end(`window.CWS_DEMO_CONFIG=Object.freeze(${JSON.stringify({build: 'cws-public-demo-v1', websiteUrl: `${origin}/`, signupUrl: `${origin}/aanmelden/`})});`);
    }
    const filename = ['/', '/app/', '/app/index.html'].includes(pathname) ? 'index.html'
      : pathname === '/keuze/' ? 'demo/keuze/index.html'
        : pathname === '/start/' ? 'demo/start/index.html' : pathname.replace(/^\//, '');
    const full = path.resolve(root, filename);
    if (!full.startsWith(root + path.sep)) return json({ok: false}, 404);
    let bytes = await readFile(full);
    const extension = path.extname(full);
    if (extension === '.html' && !filename.startsWith('demo/')) {
      bytes = Buffer.from(bytes.toString().replace(/<head>/i, `<head>${injections}`));
    }
    const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp'};
    res.writeHead(200, {'Content-Type': types[extension] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const round = value => Math.round(value * 1000) / 1000;
async function target(locator, selector) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No visible target: ${selector}`);
  return {selector, box, point: {x: box.x + box.width / 2, y: box.y + box.height / 2}};
}
async function fileMetadata(filename) {
  const bytes = await readFile(filename);
  const metadata = {bytes: (await stat(filename)).size, sha256: createHash('sha256').update(bytes).digest('hex')};
  try {
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', filename], {encoding: 'utf8'}));
    const video = probe.streams.find(stream => stream.codec_type === 'video');
    Object.assign(metadata, {durationSeconds: Number(probe.format.duration), codec: video.codec_name, width: video.width, height: video.height, frameRate: video.r_frame_rate});
  } catch {}
  return metadata;
}

await mkdir(path.join(out, 'raw'), {recursive: true});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
origin = `http://127.0.0.1:${server.address().port}`;
let browser;
async function record(name, module, actions) {
  if (!wanted.has(name)) return;
  const context = await browser.newContext({viewport, deviceScaleFactor: 1, recordVideo: {dir: path.join(out, 'raw'), size: viewport}});
  await context.addCookies([{name: 'demo_test_session', value: name, url: origin}]);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const zero = Date.now();
  const page = await context.newPage();
  const result = {name, file: `${name}.webm`, sourceCommit, markers: [], browserErrors: []};
  manifest.clips.push(result);
  const mark = (label, extra = {}) => {
    const marker = {label, seconds: round((Date.now() - zero) / 1000), ...extra};
    result.markers.push(marker);
    console.log(JSON.stringify({name, label, seconds: marker.seconds}));
  };
  page.on('pageerror', error => result.browserErrors.push(String(error)));
  try {
    await page.goto(`${origin}/app/`);
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready', 'true');
    await page.evaluate(app => Router.loadApp(app), module);
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', module);
    const frame = page.frameLocator('#appFrame');
    await frame.locator('body').evaluate(() => document.fonts.ready);
    await pause(700);
    mark('ready');
    await actions({page, frame, mark});
    await pause(1000);
    mark('end');
  } catch (error) {
    result.failed = String(error);
    process.exitCode = 1;
    console.error(`${name}: ${error.message}`);
  } finally {
    await context.close();
    if (result.failed) result.file = `${name}.failed.webm`;
    const filename = path.join(out, result.file);
    await rename(await page.video().path(), filename);
    Object.assign(result, await fileMetadata(filename));
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  }
}

try {
  browser = await chromium.launch({headless: true, ...(options.chromium ? {executablePath: options.chromium} : {})});
  await record('projects', 'projecten', async ({page, frame, mark}) => {
    await pause(1200);
    const projectNumber = frame.locator('#rows tr[data-cws-row-key="ST-DEMO-2"] [data-key="nr"]');
    const projectTarget = await target(projectNumber, '#rows tr[data-cws-row-key="ST-DEMO-2"] [data-key="nr"]');
    await projectNumber.dblclick();
    mark('project-open', {action: {type: 'double-click', ...projectTarget}});
    await expect(frame.locator('#npBackdrop')).toBeVisible();
    await pause(1900);
    const closeTarget = await target(frame.locator('#npClose'), '#npClose');
    await frame.locator('#npClose').click();
    mark('project-close', {action: {type: 'click', ...closeTarget}});
    await pause(700);
    const navTarget = await target(page.locator('[data-top-app="gantt"]'), '[data-top-app="gantt"]');
    await page.locator('[data-top-app="gantt"]').click();
    mark('gantt-navigation', {action: {type: 'click', ...navTarget}});
    await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app', 'gantt');
    const ganttFrame = page.frameLocator('#appFrame');
    await ganttFrame.locator('#projectSearch').fill('Entresol');
    const choice = ganttFrame.locator('[data-project-id="ST-DEMO-2"]');
    const choiceTarget = await target(choice, '[data-project-id="ST-DEMO-2"]');
    await choice.click();
    mark('gantt-open', {action: {type: 'click', ...choiceTarget}});
    await pause(1800);
  });

  await record('gantt-recalculate', 'gantt', async ({page, frame, mark}) => {
    await expect(frame.locator('#tableRows tr[data-id]')).toHaveCount(9);
    await frame.locator('#projectSearch').fill('Entresol');
    await frame.locator('[data-project-id="ST-DEMO-2"]').click();
    await frame.locator('#depsBtn').click();
    await pause(500);
    const schedule = () => page.evaluate(() => structuredClone(CWS.getState().ganttV2.byProject['ST-DEMO-2'].sched));
    mark('before-drag', {schedule: await schedule()});
    await pause(1400);
    const barTarget = await target(frame.locator('.bar[data-id="ST-DEMO-2-T2"]:not(.summary)').first(), '.bar[data-id="ST-DEMO-2-T2"]:not(.summary)');
    const dayWidth = Number(await frame.locator('#timeline').getAttribute('data-day-width'));
    const start = barTarget.point;
    const end = {x: start.x + dayWidth * 4, y: start.y};
    await page.mouse.move(start.x, start.y);
    await pause(350);
    await page.mouse.down();
    mark('drag-start', {action: {type: 'drag', ...barTarget, from: start, to: end, calendarDays: 4}});
    for (let step = 1; step <= 28; step += 1) {
      await page.mouse.move(start.x + dayWidth * 4 * step / 28, start.y);
      await pause(35);
    }
    await pause(200);
    await page.mouse.up();
    mark('drag-committed', {schedule: await schedule()});
    await pause(850);
    const menu = frame.locator('summary').filter({hasText: 'Planning'});
    const menuTarget = await target(menu, 'summary:has-text("Planning")');
    await menu.click();
    mark('planning-menu', {action: {type: 'click', ...menuTarget}});
    await pause(400);
    const recalculateTarget = await target(frame.locator('#recalcBtn'), '#recalcBtn');
    await frame.locator('#recalcBtn').click();
    mark('recalculated', {action: {type: 'click', ...recalculateTarget}, schedule: await schedule()});
    await page.mouse.click(812, 119);
    await pause(1800);
    const dayTarget = await target(frame.locator('[data-zoom="day"]'), '[data-zoom="day"]');
    await frame.locator('[data-zoom="day"]').click();
    mark('day-view', {action: {type: 'click', ...dayTarget}});
    await pause(1900);
  });

  await record('capacity', 'capaciteit', async ({frame, mark}) => {
    await expect(frame.locator('#matrix')).toBeVisible();
    await pause(1400);
    const departmentTarget = await target(frame.locator('#deptSel'), '#deptSel');
    await frame.locator('#deptSel').selectOption('D3');
    mark('production-selected', {action: {type: 'select', value: 'D3', label: 'Productie', ...departmentTarget}});
    await pause(1600);
    const expandTarget = await target(frame.locator('#expandBtn'), '#expandBtn');
    await frame.locator('#expandBtn').click();
    mark('projects-expanded', {action: {type: 'click', ...expandTarget}});
    await pause(1600);
    await frame.locator('#deptSel').selectOption('D4');
    mark('assembly-selected', {action: {type: 'select', value: 'D4', label: 'Montage', ...departmentTarget}});
    await pause(1800);
    mark('kpis', {values: await frame.locator('.capacity-kpis').innerText()});
  });
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  manifest.network = {externalRequestsBlocked: true, apiHits};
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
