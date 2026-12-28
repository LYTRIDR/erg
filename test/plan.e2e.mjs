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

// 1. The day before the plan starts
let p = await open('sim=1&home=1&date=2026-12-27');
check('opens on Today', await scr(p) === 'today');
check('day before: says when the plan starts', /Your plan starts Monday, Dec 28/.test(await p.textContent('body')));
await shot(p, '1-before');

// 2. Week 1 Monday: strength, step by step
p = await open('sim=1&speed=30&home=1&date=2026-12-28');
check('Monday week 1 header', /Monday, Dec 28/.test(await p.textContent('#planHead')) && /Week 1 of 24/.test(await p.textContent('#planWeek')));
check('today shows Strength A with a Start button', /Strength A/.test(await p.textContent('.pl-card h2')));
check('no text inputs on Today', (await p.locator('input[type=text], input[type=number], textarea').count()) === 0);
await shot(p, '2-today');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('session page shows a figure for each lift', (await p.locator('.fg-strip svg.fig').count()) === 7);
check('session page lists the lifts', await scr(p) === 'session' && /Goblet Squat: 2 × 10/.test(await p.textContent('.steps')));
await shot(p, '3-session');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('guide starts on the warm-up', await scr(p) === 'guide' && /WARM-UP/.test(await p.textContent('.g-head')));
await p.waitForFunction(() => { const g = window.__erg.ui.g; return g.steps[g.i].t === 'set'; }, null, { timeout: 20000 });
check('warm-up runs itself and lands on Goblet Squat set 1', /SET 1 OF 2/.test(await p.textContent('.g-head')) && /Goblet Squat/.test(await p.textContent('.g-main')));
check('the set screen shows a moving figure of the exercise', (await p.locator('.g-fig svg.fig animate').count()) > 4);
check('starting weight shown', (await p.textContent('#gW')).trim() === '20 lb');
await shot(p, '4-set');
await p.locator('[data-act=g-w][data-d="1"]').click();
check('weight stepper moves one notch', (await p.textContent('#gW')).trim() === '22.5 lb');
await p.getByRole('button', { name: 'Set done' }).click();
check('rest timer follows a set', /REST/.test(await p.textContent('.g-head')) && /set 2 of 2/.test(await p.textContent('.g-sub')));
await p.getByRole('button', { name: 'Skip rest' }).click();
await p.getByRole('button', { name: 'Set done' }).click();
check('after the last set it asks how the weight felt', /How did 22.5 lb feel/.test(await p.textContent('.g-main')));
await p.getByRole('button', { name: /Easy/ }).click();
check('"easy" raises next time’s weight', await p.evaluate(() => window.__erg.plan.weights.goblet.w === 25));
// tap through the rest of the session
for (let i = 0; i < 400 && await scr(p) === 'guide'; i++) {
  const st = await p.evaluate(() => { const g = window.__erg.ui.g; return g.steps[g.i].t; });
  if (st === 'felt') await p.locator('[data-act=g-felt][data-v="0"]').first().click();
  else await p.locator('#gGo').click();
}
check('finishing ticks the session off', await scr(p) === 'gdone' && await p.evaluate(() => !!window.__erg.plan.done['w01-mon-str']));
await p.getByRole('button', { name: 'Back to Today' }).click();
check('Today says done and names tomorrow', /Done for today/.test(await p.textContent('body')) && /Tomorrow: Bike: Easy Spin 30/.test(await p.textContent('body')));
await p.reload();
check('progress survives a reload', /Done ✓/.test(await p.textContent('.pl-card')));

// 3. Week 1 Tuesday: bike from the plan, no FTP needed for the easy spin
p = await open('sim=1&speed=120&home=1&date=2026-12-29');
await p.locator('.pl-card [data-act=plan-open]').first().click();
check('bike session opens the ride preview with a way back to Today', await scr(p) === 'preview' && /‹ Today/.test(await p.textContent('.topbar')));
await p.getByRole('button', { name: 'Connect trainer' }).click();
await p.getByRole('button', { name: 'Demo trainer' }).click();
await p.getByRole('button', { name: 'Continue' }).click();
check('Continue returns to the planned ride', await scr(p) === 'preview');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('easy spin starts without an FTP', await scr(p) === 'ride');
await p.waitForFunction(() => window.__erg.state.screen === 'summary', null, { timeout: 60000, polling: 250 });
check('finished ride ticks the plan', await p.evaluate(() => !!window.__erg.plan.done['w01-tue-bike']));
await p.getByRole('button', { name: 'Done' }).click();
check('Done goes back to Today', await scr(p) === 'today');

// 4. Week 1 Wednesday: run, timed blocks with treadmill speeds; portrait
p = await open('sim=1&speed=60&home=1&date=2026-12-30', { width: 768, height: 1024 });
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.locator('[data-act=plan-mph][data-d="0.1"]').click();
check('easy speed stepper', (await p.textContent('#easyMph')).trim() === '5.1 mph');
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('run starts with a walk at 3.5', /WALK/.test(await p.textContent('.g-head')) && /3\.5 mph/.test(await p.textContent('.g-title')));
check('voice says what to do', await p.evaluate(() => /Walk, 5 min\. Treadmill at 3\.5/.test(window.__erg.spoken.join('|'))));
await p.waitForFunction(() => /EASY RUN/.test(document.querySelector('.g-head').textContent), null, { timeout: 20000 });
check('first run block at the easy speed', /5\.1 mph/.test(await p.textContent('.g-title')) && /Round 1 of 4/.test(await p.textContent('.r-int')));
await shot(p, '5-run-portrait');
await p.locator('#gPause').click();
const t0 = await p.evaluate(() => window.__erg.ui.g.left);
await p.waitForTimeout(600);
check('pause holds the clock', Math.abs((await p.evaluate(() => window.__erg.ui.g.left)) - t0) < 0.01);
await p.locator('#gPause').click();
await p.waitForFunction(() => window.__erg.state.screen === 'gdone', null, { timeout: 90000, polling: 250 });
check('run finishes by itself, hip reset included, and is ticked', await p.evaluate(() => !!window.__erg.plan.done['w01-wed-run'] && /Hip flexor stretch/.test(window.__erg.spoken.join('|'))));
p = await open('sim=1&speed=4&home=1&date=2026-12-28');
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
await p.waitForFunction(() => window.__erg.ui.g.i >= 1, null, { timeout: 30000 });
check('3-2-1 beeps before a timed block ends', await p.evaluate(() => window.__erg.testLog.beeps === 3));

// 5. Ending early does not tick; swim checklist; race day; rest day; week browsing
p = await open('sim=1&speed=60&home=1&date=2027-02-22');
check('week 9 Monday has swim and strength', /Swim: 600 yards/.test(await p.textContent('body')) && /Strength A/.test(await p.textContent('body')));
await p.locator('.pl-card [data-act=plan-open]').first().click();
await p.getByRole('button', { name: 'Start', exact: true }).click();
check('swim is a checklist', /100 yards/.test(await p.textContent('.g-reps')));
await shot(p, '6-swim');
await p.locator('#gEnd').click();
check('End needs a second tap', await scr(p) === 'guide' && /End now\?/.test(await p.textContent('#gEnd')));
await p.locator('#gEnd').click();
check('stopping early does not tick it off', await scr(p) === 'gdone' && await p.evaluate(() => !window.__erg.plan.done['w09-mon-swim']) && /Stopped early/.test(await p.textContent('h1')));
p = await open('sim=1&home=1&date=2027-01-01');
check('Friday is a rest day', /Rest day/.test(await p.textContent('body')));
check('missed sessions are listed', /Earlier this week, not done yet/.test(await p.textContent('body')));
await p.locator('[data-act=plan-week][data-d="1"]').click();
check('can browse to next week', /Week 2 · Rebuild/.test(await p.textContent('body')) && /Ramp Test/.test(await p.textContent('body')));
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
