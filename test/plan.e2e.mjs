// Browser test for the training plan screens. Run with:  node test/plan.e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
if (process.env.NODE_TEST_CONTEXT && !process.env.ERG_E2E) { console.log('SKIP plan e2e: run it directly'); process.exit(0); }
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.ERG_SHOTS || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, r));
const base = 'http://localhost:' + server.address().port + '/';
let fails = 0;
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || extra == null ? '' : '  -> ' + extra)); if (!ok) fails++; };
const browser = await chromium.launch();
const errors = [];
async function open(query, viewport) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + query);
  return page;
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const scr = page => page.evaluate(() => window.__erg.state.screen);

// 1. Before the first session (the Kickoff week starts part way through)
let p = await open('sim=1&home=1&date=2026-12-30');
check('opens on Today', await scr(p) === 'today');
check('before: says when the plan starts', /Your plan starts Friday, Jan 1/.test(await p.textContent('body')));
await shot(p, '1-before');

// 2. Friday Jan 1: strength, step by step
p = await open('sim=1&speed=30&home=1&date=2027-01-01');
check('Jan 1 header', /Friday, Jan 1/.test(await p.textContent('#planHead')) && /Week 1 of 24/.test(await p.textContent('#planWeek')));
check('today shows Strength A with a Start button', /Strength A/.test(await p.textContent('.pl-card h2')));
check('no text inputs on Today', (await p.locator('input[type=text], input[type=number], textarea').count()) === 0);
await shot(p, '2-today');
await p.locator('.pl-card [data-act=plan-open]').first().click();
const figs = await p.evaluate(() => [...new Set(window.__erg.PLAN.guided({ type: 'strength', which: 'A', week: 1 }, {}).map(s => s.fig))].filter(k => FIG.has(k)).length);
check('session page shows a figure for each move that has one', (await p.locator('.fg-strip svg.fig').count()) === figs);
check('the preview list uses still figures', (await p.locator('.fg-strip animate').count()) === 0);
check('session page says what each move is for', (await p.locator('.steps .why').count()) === 6);
check('session page lists each exercise with its time', await scr(p) === 'session' && /Split Squat · 2 × 8 each side · about \d+ min/.test(await p.textContent('.steps')) && /About \d+ min/.test(await p.textContent('.screen')));
await shot(p, '3-session');
await p.getByRole('button', { name: 'Start', exact: true }).click();
const visibleTiles = () => p.evaluate(() => [...document.querySelectorAll('.tile')].filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height > 150; }).length);
check('four exercise tiles visible at once, one current', await scr(p) === 'guide' && await visibleTiles() === 4 && (await p.locator('.tile.cur').count()) === 1);
const shown = await p.evaluate(() => [...document.querySelectorAll('.tile')].map(e => e.dataset.block));
check('tiles show time estimates', /about \d+ min/.test(await p.textContent('.tile.cur')));
const moving = () => p.evaluate(() => [...document.querySelectorAll('.tile')].map(e => [e.classList.contains('cur'), !!e.querySelector('animate, animateTransform, animateMotion'), !!e.querySelector('svg.fig')]));
const tiles = await moving();
check('at most one tile is animated, the current one, and every tile has a figure', shown.length === 4 && tiles.filter(x => x[1]).length === 1 && tiles.every(x => x[0] === x[1] && x[2]), JSON.stringify(tiles));
await p.waitForFunction(() => { const g = window.__erg.ui.g; return g.steps[g.i].block === 'splitsquat0' && !g.steps[g.i].rest; }, null, { timeout: 60000, polling: 50 });
check('current tile is Split Squat with the suggested weight', /Split Squat/.test(await p.textContent('.tile.cur')) && (await p.textContent('#gW')).trim() === '15 lb');
await shot(p, '4-strength');
await p.locator('#gPause').click();
const held = await p.evaluate(() => window.__erg.ui.g.left);
await p.waitForTimeout(500);
check('pause holds the clock', await p.evaluate(() => window.__erg.ui.g.left) === held);
await p.locator('#gPlus').click();
check('+15 s adds time', Math.abs(await p.evaluate(() => window.__erg.ui.g.left) - held - 15) < 0.01);
await p.locator('#gGo').click();
const after = await p.evaluate(() => { const g = window.__erg.ui.g; return [g.steps[g.i].block, g.steps[g.i].setNo, !!g.steps[g.i].rest]; });
check('Skip goes to the next set', after[0] === 'splitsquat0' && after[1] === 2 && !after[2], after.join());
await p.locator('#gBack').click();
check('Back restarts the current set', await p.evaluate(() => { const g = window.__erg.ui.g; return g.steps[g.i].setNo === 2 && g.left === g.steps[g.i].dur; }));

// the whole session with no clicks after Start
p = await open('sim=1&speed=60&home=1&date=2027-01-01');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
const est = await p.evaluate(() => window.__erg.PLAN.secondsOf(window.__erg.ui.g.steps));
await p.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 120000, polling: 100 });
const took = await p.evaluate(() => window.__erg.ui.g.elapsed);
check('Strength A runs to the end with zero clicks, within 5% of the estimate', Math.abs(took - est) / est < 0.05, took + ' vs ' + est);
check('finishing ticks the session off', await p.evaluate(() => !!window.__erg.plan.done['w01-fri-str']));
check('voice names the exercise, halfway, switch sides and what is next', await p.evaluate(() => { const t = window.__erg.spoken.join('|'); return /Single-Leg Glute Bridge\. 1 set of 8 each side/.test(t) && /Halfway/.test(t) && /Switch sides/.test(t) && /Rest\. Next: Split Squat, two dumbbells, 15 pounds each/.test(t); }));
check('one end screen asks about every dumbbell exercise, default right', (await p.locator('.felt-row').count()) === 4 && (await p.locator('.felt-row .btn.on').allTextContents()).join() === 'Right,Right,Right,Right');
await shot(p, '4b-felt');
await p.locator('[data-act=g-felt][data-ex=splitsquat0][data-v="1"]').click();
await p.getByRole('button', { name: 'Done', exact: true }).click();
check('"easy" raises next time’s weight, the rest stay', await p.evaluate(() => window.__erg.plan.weights.splitsquat0.w === 17.5 && window.__erg.plan.weights.rdl.w === 20));
check('Today says done and names tomorrow', /Done for today/.test(await p.textContent('body')) && /Tomorrow: Bike: Ramp Test/.test(await p.textContent('body')));
await p.reload();
check('progress survives a reload', /Done ✓/.test(await p.textContent('.pl-card')));

// 2b. Heavy phase: one side, change over, other side
p = await open('sim=1&speed=20&home=1&date=2027-03-04');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('week 10 is hips, trunk and shoulders, with the weight note', /Hips, trunk, shoulders/.test(await p.textContent('.screen')) && /last rep is hard but clean/.test(await p.textContent('.note')));
await p.getByRole('button', { name: 'Start', exact: true }).click();
const jump = fn => p.evaluate(src => { const g = window.__erg.ui.g, i = g.steps.findIndex(eval(src)); g.paused = false; document.querySelector('#gPause').click(); while (g.i < i) document.querySelector('#gGo').click(); }, fn);
await jump('s => s.block === "slsquat" && !s.rest');
check('left side first, bodyweight to start', /LEFT SIDE/.test(await p.textContent('.tile.cur .t-head')) && (await p.textContent('#gW')).trim() === 'bodyweight');
await p.locator('#gGo').click();
check('Skip goes to the 15 s changeover, the set not yet done', /SWITCH SIDES/.test(await p.textContent('.tile.cur .t-head')) && (await p.locator('.tile.cur .t-dots i.full').count()) === 0);
await p.locator('#gGo').click();
check('then the right side of the same set', /SET 1 OF 3 · RIGHT SIDE/.test(await p.textContent('.tile.cur .t-head')));
await p.locator('[data-act=g-w][data-d="1"]').click();
check('the first step up from bodyweight is 5 lb', (await p.textContent('#gW')).trim() === '5 lb');
await p.locator('[data-act=g-w][data-d="-1"]').click();
check('and back down again', (await p.textContent('#gW')).trim() === 'bodyweight');
await p.locator('#gGo').click();
check('Skip on the second side goes on to set 2, left', await p.evaluate(() => { const g = window.__erg.ui.g, st = g.steps[g.i]; return st.block === 'slsquat' && st.setNo === 2 && st.side === 'Left side' && g.steps[g.i - 1].dur === 75; }));
await shot(p, '4c-heavy');

// 3. Saturday Jan 2: the ramp test from the plan
p = await open('sim=1&speed=120&home=1&date=2027-01-02');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('bike session opens the ride preview with a way back to Today', await scr(p) === 'preview' && /‹ Today/.test(await p.textContent('.topbar')));
await p.getByRole('button', { name: 'Connect trainer' }).click();
await p.getByRole('button', { name: 'Demo trainer' }).click();
await p.getByRole('button', { name: 'Continue' }).click();
check('Continue returns to the planned ride', await scr(p) === 'preview');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('ramp test starts without an FTP', await scr(p) === 'ride');
await p.waitForFunction(() => window.__erg.state.ride.elapsed > 330, null, { timeout: 60000, polling: 100 });
await p.evaluate(() => window.__erg.finish());
check('finished ride ticks the plan', await p.evaluate(() => !!window.__erg.plan.done['w01-sat-bike']));
await p.getByRole('button', { name: 'Done' }).click();
check('Done goes back to Today', await scr(p) === 'today');

// 4. Run: timed blocks with treadmill speeds, no treadmill; portrait
p = await open('sim=1&speed=60&home=1&date=2027-01-19', { width: 768, height: 1024 });
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.locator('[data-act=plan-mph][data-d="0.1"]').click();
check('easy speed stepper', (await p.textContent('#easyMph')).trim() === '5.1 mph');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('run starts easy, shifted by the setting', /EASY RUN/.test(await p.textContent('.g-head')) && /5\.1 mph/.test(await p.textContent('.g-title')));
check('voice says the actual speed', await p.evaluate(() => /Treadmill at 5\.1/.test(window.__erg.spoken.join('|'))));
check('no treadmill: distance is labelled as an estimate', /mi est\./.test(await p.textContent('#gBeltLine')) && (await p.locator('#gSet').count()) === 0);
await shot(p, '5-run-portrait');
await p.locator('#gPause').click();
const t0 = await p.evaluate(() => window.__erg.ui.g.left);
await p.waitForTimeout(600);
check('pause holds the clock', Math.abs((await p.evaluate(() => window.__erg.ui.g.left)) - t0) < 0.01);
await p.locator('#gPause').click();
await p.waitForFunction(() => /STRIDE/.test(document.querySelector('.g-head').textContent), null, { timeout: 60000, polling: 50 });
check('strides at the shifted speed', /6\.6 mph/.test(await p.textContent('.g-title')));
await p.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 90000, polling: 250 });
check('run finishes by itself, hip reset included, and is ticked', await p.evaluate(() => !!window.__erg.plan.done['w04-tue-run'] && /Hip flexor stretch/.test(window.__erg.spoken.join('|'))));
await p.getByRole('button', { name: 'Back to Today' }).click();
await p.getByRole('button', { name: 'History' }).click();
check('the run is in History with an estimated distance', /25 min with 4 strides/.test(await p.textContent('.list')) && /mi est\./.test(await p.textContent('.list')));
await p.locator('[data-act=open-ride]').first().click();
const [tcx] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export TCX' }).click()]);
const xml = fs.readFileSync(await tcx.path(), 'utf8');
check('run exports as TCX Running with distance', xml.includes('Sport="Running"') && (xml.match(/<DistanceMeters>/g) || []).length > 100);

// 4b. Demo treadmill: belt readings, and the Set button only with the setting on
p = await open('sim=1&speed=10&home=1&date=2027-01-19');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: /Connect Treadmill/ }).click();
await p.getByRole('button', { name: 'Demo treadmill' }).click();
check('one plain line about the treadmill', /It says it accepts speed changes from an app\./.test(await p.textContent('#status')));
await p.getByRole('button', { name: 'Continue' }).click();
check('Continue returns to the run', await scr(p) === 'session');
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.waitForFunction(() => document.querySelector('#gBelt') && document.querySelector('#gBelt').className === 'on', null, { timeout: 30000, polling: 100 });
check('belt speed beside target, highlighted when matching; real distance', !/est\./.test(await p.textContent('#gBeltLine')));
check('setting off: no Set button, no writes', (await p.locator('#gSet').count()) === 0 && await p.evaluate(() => window.__erg.state.treadmill.log.length === 0));

p = await open('sim=1&speed=10&home=1&date=2027-01-19');
await p.getByRole('button', { name: 'Connect', exact: true }).click();
await p.getByRole('button', { name: 'Demo treadmill' }).click();
await p.locator('[data-act=toggle][data-k=tmControl]').click();
await p.getByRole('button', { name: 'Continue' }).click();
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('setting on: nothing written before the tap', await p.evaluate(() => window.__erg.state.treadmill.log.length === 0));
await p.locator('#gSet').click();
check('the tap sends the target speed', await p.evaluate(() => { const l = window.__erg.state.treadmill.log; return l.length === 2 && l[1].op === 2 && l[1].mph === 5; }));

p = await open('sim=1&speed=4&home=1&date=2027-01-01');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.waitForFunction(() => window.__erg.ui.g.i >= 1, null, { timeout: 30000 });
check('3-2-1 beeps before a timed block ends', await p.evaluate(() => window.__erg.testLog.beeps === 3));

// 5. Ending early does not tick; swim checklist; race day; rest day; week browsing
p = await open('sim=1&speed=60&home=1&date=2027-04-12');
check('first swim day has swim and strength', /Swim: 400 yards/.test(await p.textContent('body')) && /Strength A/.test(await p.textContent('body')));
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('swim is a checklist', /50 yards/.test(await p.textContent('.g-reps')));
await shot(p, '6-swim');
await p.locator('#gEnd').click();
check('End needs a second tap', await scr(p) === 'guide' && /End now\?/.test(await p.textContent('#gEnd')));
await p.locator('#gEnd').click();
check('stopping early does not tick it off', await scr(p) === 'gdone' && await p.evaluate(() => !window.__erg.plan.done['w16-mon-swim']) && /Stopped early/.test(await p.textContent('h1')));
p = await open('sim=1&home=1&date=2027-01-08');
check('Friday is a rest day', /Rest day/.test(await p.textContent('body')));
check('missed sessions are listed', /Earlier this week, not done yet/.test(await p.textContent('body')));
await p.locator('[data-act=plan-week][data-d="1"]').click();
check('can browse to next week', /Week 3 · Base 1/.test(await p.textContent('body')));
p = await open('sim=1&home=1&date=2027-06-13');
check('race day', /RACE: Pigman Sprint/.test(await p.textContent('.pl-card h2')) && /0 days to the Pigman/.test(await p.textContent('#planFocus')));
await shot(p, '7-race');
p = await open('sim=1&home=1&date=2027-06-20');
check('after the race the plan says so', /The plan is finished/.test(await p.textContent('body')));
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.getByRole('button', { name: /calendar/ }).click()]);
check('calendar file downloads', /\.ics$/.test(dl.suggestedFilename()));

// 6. The old harness entry point still lands on Connect
p = await open('sim=1');
check('bare ?sim=1 still opens on Connect', await scr(p) === 'connect');

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
