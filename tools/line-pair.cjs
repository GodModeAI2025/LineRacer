// Optionaler Test am Vorschau-Server. Er teilt nur den Link zwischen den beiden Testprofilen.
const { chromium, firefox, webkit } = require('playwright');
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const [mode = 'online', engine = 'chrome', out] = process.argv.slice(2);
const url = process.env.TARGET || 'http://127.0.0.1:4328/';
const online = mode === 'online',
  mobile = engine !== 'firefox',
  full = process.env.FULL === '1';
assert.ok(['online', 'wlan'].includes(mode));
const click = (p, id) => p.locator('#' + id).click();
const wait = (p, s) => p.locator(s).first().waitFor({ state: 'visible', timeout: 33000 });
const ready = (p) => wait(p, '#hud:not([hidden])');
async function state(p) {
  return p.evaluate(() => {
    const text = (id) => document.getElementById(id)?.textContent;
    return {
      screen: text('roomTitle'),
      phase: document.querySelector('#menu').hidden ? 'race' : document.querySelector('#menu').className,
      loading: !document.querySelector('#loading').hidden,
      status: text('roomStatus')?.slice(0, 160),
      grid: [...document.querySelectorAll('#lobby .name')].map((e) => e.innerText),
      lap: text('lap'),
      speed: text('speed'),
      time: text('timer'),
      place: text('place'),
      item: text('itemName'),
    };
  });
}
async function main() {
  const browsers = [],
    pages = [],
    errors = [],
    clients = [],
    report = { mode, engine, full };
  if (out) fs.mkdirSync(out, { recursive: true });
  async function open(guest, href) {
    const b = await (guest && engine !== 'chrome'
      ? { firefox, webkit }[engine].launch({ headless: true })
      : chromium.launch({ channel: 'chrome', headless: true }));
    browsers.push(b);
    const p = await b.newPage(
      guest && mobile
        ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1152, height: 648 } },
    );
    pages.push(p);
    p.setDefaultTimeout(15500);
    const sockets = [];
    clients.push({ version: b.version(), sockets });
    p.on('websocket', (ws) => sockets.push(new URL(ws.url()).host));
    p.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    await p.goto(href);
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 19000 });
    assert.deepEqual(sockets, [], 'Vor der Freigabe wurde bereits vermittelt.');
    assert.equal(await p.evaluate(() => location.hash), '');
    return p;
  }
  const both = (fn) => Promise.all(pages.map(fn));
  const record = async (key) => {
    report[key] = await both(state);
    if (out)
      await both((p, i) =>
        p.screenshot({ path: path.join(out, key + '-' + i + '.jpg'), quality: 90, scale: 'css' }),
      );
  };
  try {
    const host = await open(false, url);
    await host.locator('#choices button').nth(1).click();
    await host.fill('#nick', 'Mara');
    await click(host, 'host');
    await click(host, online ? 'internet' : 'invite');
    if (online) {
      assert.match(await host.locator('#lobby').innerText(), /PeerJS Cloud/);
      assert.deepEqual(clients[0].sockets, []);
      await click(host, 'connect');
    }
    await wait(host, '#codeOut');
    await host.waitForFunction(() => document.querySelector('#codeOut')?.value.length > 0);
    let href = await host.inputValue('#codeOut');
    if (online) assert.ok(href.startsWith(url + '?v=2.3#online=1.') && /[a-f0-9]{32}$/.test(href));
    else if (!href.includes('#join=')) href = url + '#join=' + href;
    const guest = await open(true, href);
    await guest.fill('#nick', 'Timo');
    if (online) await click(guest, 'connect');
    else {
      await click(guest, 'join');
      await click(guest, 'answer');
      await guest.waitForFunction(() => document.querySelector('#codeOut')?.value.length > 0);
      await host.fill('#codeIn', await guest.inputValue('#codeOut'));
    }
    await wait(host, '#launch:enabled');
    await guest.waitForFunction(() => document.querySelector('#lobby .name')?.innerText === 'Mara');
    await record('startfeld');
    for (const p of report.startfeld) assert.deepEqual(p.grid.slice(0, 2), ['Mara', 'Timo']);
    for (const c of clients) assert.deepEqual(c.sockets, online ? ['0.peerjs.com'] : []);
    console.log(mode, engine, 'Startfeld');
    await click(host, 'launch');
    await both(ready);
    if (mobile) {
      const arrow = (side) => guest.locator('#touch [data-key=' + side + ']');
      await arrow('left').hover();
      await guest.mouse.down();
      await arrow('right').hover();
      assert.equal(await guest.locator('#touch .held').getAttribute('data-key'), 'right');
      await guest.mouse.up();
      assert.equal(await guest.locator('#touch .held').count(), 0);
      if (engine === 'chrome') {
        const cdp = await guest.context().newCDPSession(guest);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59, bottom: 20 } });
        await guest.setViewportSize({ width: 852, height: 283 });
        await wait(guest, '#hud.rear');
        const clear = await guest.evaluate(() => {
          const box = (selector) => document.querySelector(selector).getBoundingClientRect();
          return box('.timer').right < box('#pauseBtn').left && box('#map').bottom < box('.speed').top;
        });
        assert.ok(clear, 'Rennzeit und Tacho müssen mit Displayausschnitt lesbar bleiben');
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
        await cdp.detach();
        await guest.setViewportSize({ width: 390, height: 844 });
      }
    }
    await both((p) => p.keyboard.down('w'));
    await both((p) =>
      p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 130, null, {
        timeout: 42000,
      }),
    );
    await record('fahrt');
    await host.keyboard.press('p');
    await wait(guest, '#menu.pause');
    await record('pause');
    await both((p) => p.keyboard.up('w'));
    await guest.waitForTimeout(360);
    assert.equal((await state(guest)).time, report.pause[1].time);
    await host.keyboard.press('p');
    await both(ready);
    await both((p) => p.keyboard.down('w'));
    await guest.keyboard.press('Space');
    await guest.keyboard.press('e');
    await both((p) =>
      p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 176, null, {
        timeout: 15000,
      }),
    );
    await host.waitForFunction(
      (t) => document.querySelector('#timer').textContent !== t,
      report.pause[0].time,
    );
    await record('weiter');
    console.log(mode, engine, 'Fahrt, gemeinsame Pause und Fortsetzung');
    if (full) {
      await both((p) => p.locator('#menu.results').waitFor({ timeout: 260000 }));
      await record('ziel');
      const standings = await both((p) => p.locator('#panel .row').allTextContents());
      assert.equal(standings[0].length, 6);
      assert.deepEqual(standings[0], standings[1]);
      report.standings = standings;
      assert.match(await host.locator('#choices button').first().innerText(), /Level 2/i);
      await both((p) => p.keyboard.up('w'));
      await host.locator('#choices button').first().click();
      await both(ready);
      await both((p) => p.keyboard.down('w'));
      await both((p) =>
        p.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 85, null, {
          timeout: 42000,
        }),
      );
      await record('folge');
      for (const rider of report.folge) {
        assert.equal(rider.phase, 'race');
        assert.equal(rider.lap, '1');
      }
    }
    await host.keyboard.press('p');
    await wait(guest, '#menu.pause');
    await host.locator('#choices button').last().click();
    await wait(guest, '#menu.home');
    assert.deepEqual(errors, []);
    report.clients = clients;
    console.log(mode, engine, 'Raum beendet');
    if (out) fs.writeFileSync(path.join(out, 'pruefung.json'), JSON.stringify(report, null, 2) + '\n');
  } catch (e) {
    console.error(errors, await both(state).catch(() => []));
    throw e;
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 565).replace(/#(join|online)=[^ ]+/g, '#…'));
  process.exitCode = 1;
});
