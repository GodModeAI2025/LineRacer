// Playwright. Vom Startbild bis zur Meisterschaftswertung. Gegen den lokalen Vorschau-Server.
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright');
const output = process.argv[2],
  id = process.argv[3] || 'Probe',
  dir = output && path.join(output, id);
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }),
    errors = [],
    shots = [];
  try {
    const p = await b.newPage({ viewport: { width: 1152, height: 648 } });
    if (dir) fs.mkdirSync(dir, { recursive: true });
    p.on('pageerror', (err) => errors.push(err.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.addInitScript(() => {
      let queue = new Map(),
        num = 0,
        t = 1100;
      performance.now = () => t;
      window.requestAnimationFrame = (cb) => {
        queue.set(++num, cb);
        return num;
      };
      window.cancelAnimationFrame = (key) => queue.delete(key);
      // Ein Startwert nur für das Solorennen. Keine Einladungen im Testprofil.
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? a.fill(7744) : random(a));
      window.stepFrames = (n) => {
        while (n-- > 0) {
          t += 1000 / 30;
          const jobs = queue;
          queue = new Map();
          for (const cb of jobs.values()) cb(t);
        }
      };
    });
    await p.goto(process.env.TARGET || 'http://127.0.0.1:4328/');
    await p.waitForFunction(() => document.querySelector('#loading').hidden, null, {
      polling: 100,
      timeout: 14000,
    });
    const turn = (n) => p.evaluate((n) => window.stepFrames(n), n);
    let at = 0;
    async function shot(key) {
      const data = await p.evaluate(() => {
        const e = (id) => document.getElementById(id);
        return {
          phase: e('menu').hidden ? 'race' : e('menu').className,
          time: e('timer').textContent,
          lap: e('lap').textContent,
          speed: e('speed').textContent,
          rank: e('place').textContent,
          item: e('itemName').textContent,
          info: e('alert').textContent,
          curve: e('bend')?.innerText,
        };
      });
      const name = String(shots.length + 1).padStart(2, '0') + '-' + key;
      shots.push({ name, frame: at, ...data });
      console.log(name, at, ...Object.values(data));
      if (dir)
        await p.screenshot({ path: path.join(dir, name + '.jpg'), quality: 94, animations: 'disabled' });
      assert.deepEqual(errors, []);
    }
    await shot('start');
    await p.keyboard.press('Enter');
    for (let i = 0; i < 15 && (await p.evaluate(() => !document.getElementById('loading').hidden)); i++)
      await turn(1);
    assert.ok(await p.evaluate(() => !document.querySelector('#hud').hidden));
    await p.keyboard.down('w');
    await shot('startfeld');
    const actions = new Map([
      [233, 'e'],
      [305, 'Space'],
      [470, 'e'],
      [595, 'e'],
      [710, 'Space'],
      [842, 'e'],
      [962, 'e'],
      [1156, 'Space'],
      [1182, 'e'],
      [1383, 'e'],
      [1576, 'e'],
      [1788, 'e'],
      [1830, 'Space'],
      [1991, 'e'],
      [2145, 'e'],
      [2273, 'Space'],
      [2352, 'e'],
      [2621, 'e'],
      [2750, 'Space'],
      [2894, 'e'],
      [3090, 'e'],
    ]);
    const shotsAt = new Map([
      [154, 'boxen'],
      [228, 'lichtmauer'],
      [265, 'ausfahrt'],
      [324, 'schild'],
      [455, 'kurve'],
      [802, 'tunnel'],
      [1203, 'zweite'],
      [1940, 'hafen'],
      [2680, 'dritte'],
    ]);
    for (const n of [...new Set([...actions.keys(), ...shotsAt.keys(), 4300])].sort((a, b) => a - b)) {
      let d = n - at;
      while (d > 0) {
        const count = Math.min(d, 120);
        await turn(count);
        d -= count;
      }
      at = n;
      if (actions.has(n)) await p.keyboard.press(actions.get(n));
      if (shotsAt.has(n)) await shot(shotsAt.get(n));
    }
    await p.keyboard.up('w');
    await shot('ziel');
    assert.equal(shots.length, 12);
    assert.equal(shots.at(-1).phase, 'results');
    assert.equal(shots.at(-1).lap, '3');
    assert.equal(shots[3].item, 'Lichtmauer');
    assert.equal(shots[3].curve, 'LINKS');
    assert.equal(shots[5].curve, 'RECHTS · 65 M');
    assert.match(await p.locator('#panel').textContent(), /Beste Runde/);
    if (dir) fs.writeFileSync(path.join(dir, 'fahrt.json'), JSON.stringify(shots, null, 2) + '\n');
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
