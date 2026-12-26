import {
  createRace,
  step,
  STEP,
  DRAW_TIME,
  SHIELD_TIME,
  RECHARGE,
  formatTime,
  hex,
  riders,
  abilities,
  paceBoost,
} from './race.js?v=2.1';
import { createTrack, clamp, mod } from './track.js?v=2.1';
import { loadCareer, saveCareer, fresh, standings, POINTS, award } from './career.js';
import { Sound } from './audio.js?v=2.1';
import { World } from './world.js?v=2.3.1';
import { snapshot, readFrame, START_WAIT, onlineSlot } from './network.js?v=2.3';
import { showLobby, openRoom, hideLobby, leaveLobby, backToRoom } from './lobby.js?v=2.3';

const $ = (id) => document.getElementById(id);
const menu = $('menu'),
  choices = $('choices'),
  panel = $('panel');
const config = { music: 50, fx: 65, difficulty: 1, particles: 1, mirror: true };
const difficulties = ['Leicht', 'Normal', 'Profi'];
const sound = new Sound(config),
  keys = new Set(),
  touch = new Map();
const coarse = matchMedia('(pointer:coarse)');
let career = loadCareer(),
  lanScore = fresh(),
  track = createTrack(career.level);
let state = 'home',
  cursor = 0,
  actions = [],
  world,
  race,
  previous = 0,
  countdown = 3,
  carry = 0,
  shieldRequest = false,
  itemRequest = false,
  returnTo = 'home',
  alertTime = 0,
  toastTimer,
  session = null,
  serial = 0,
  streamTime = 0,
  lastKeys = 0,
  lastMask = -1,
  launchNumber = 0,
  waitTimer;
const symbol = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
const action = (icon, name, run) => ({ icon, name, run });
const key = (k) => '<kbd>' + k + '</kbd>';
const row = (text, k) => '<div class="row"><span>' + text + '</span><span>' + k + '</span></div>';
const heading = (sub, title) => '<div class="eyebrow">' + sub + '</div><h2>' + title + '</h2>';
const arrows = '<svg viewBox="0 0 16 16"><path d="M8 14V2M3 7l5-5 5 5"/></svg>';
const arrow = (rotation) => key(arrows.replace('<svg', '<svg style="transform:rotate(' + rotation + 'deg)"'));
const tips = '<span>' + arrow(0) + arrow(180) + 'Auswählen</span><span>' + key('Enter') + 'Bestätigen</span>';
const score = () => (session ? lanScore : career);
const guest = () => session && !session.host;
function resetKeys() {
  keys.clear();
  touch.clear();
  shieldRequest = itemRequest = false;
  for (const el of document.querySelectorAll('#touch .held')) el.classList.remove('held');
}
function toast(text, ms = 2000) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').textContent = ''), ms);
}
function select(i, beep = true) {
  cursor = (i + actions.length) % actions.length;
  for (const [j, el] of [...choices.children].entries()) {
    el.classList.toggle('selected', j === cursor);
    el.tabIndex = j === cursor ? 0 : -1;
  }
  if (beep && choices.parentElement.scrollHeight > choices.parentElement.clientHeight)
    choices.children[cursor].scrollIntoView({ block: 'nearest' });
  if (beep) sound.cue('move');
}
function activate(direction = 1) {
  const item = actions[cursor];
  if (item.setting) {
    item.run(direction);
    choices.children[cursor].querySelector('output').textContent = item.value();
    sound.levels();
    sound.cue('move');
  } else {
    sound.cue('ok');
    item.run();
  }
}
function setting(name, id, values) {
  const value = () => (values ? values[config[id]] : config[id] + ' %');
  return {
    name,
    setting: true,
    value,
    run: (dir) => {
      config[id] = values
        ? (config[id] + dir + values.length) % values.length
        : clamp(config[id] + dir * 5, 0, 100);
    },
  };
}
function raceTable(overall) {
  const c = score(),
    me = session?.slot ?? 0;
  const order = overall ? standings(c) : race.order.map((b) => b.id);
  const title = overall ? ['Fahrer', 'Siege', 'Gesamt'] : ['Fahrer', 'Zeit', 'Punkte', 'Gesamt'];
  return (
    '<div class="ranking ' +
    (overall ? 'overall' : '') +
    '"><div class="columns">' +
    title.map((s) => '<span>' + s + '</span>').join('') +
    '</div>' +
    order
      .map((id, i) => {
        const [name, color] = riders[id],
          b = overall ? null : race.bikes[id];
        const driver = session ? session.names[id] || b?.name || name : name;
        return (
          '<div class="row ' +
          (id === me ? 'self' : '') +
          '"><span class="name">0' +
          (i + 1) +
          ' <i style="background:' +
          hex(color) +
          '"></i>' +
          driver +
          '</span>' +
          (overall
            ? '<span>' + c.wins[id] + '</span>'
            : '<time>' +
              (b.finish ? formatTime(b.finish) : '+' + Math.ceil(race.finishLine - b.d) + ' m') +
              '</time><span>+' +
              POINTS[i] +
              '</span>') +
          '<b>' +
          c.points[id] +
          '</b></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function results() {
  const b = race.player;
  const laps = b.times.map((t, i, arr) => t - (arr[i - 1] || 0));
  const stats = [
    ['Beste Runde', laps.length ? formatTime(Math.min(...laps)) : '–'],
    ['Boosts', b.padCount + ' / ' + race.track.pads.length * 3],
    ['Items', b.used],
    ['Treffer', b.hits],
  ];
  return (
    heading(
      'Level ' + race.level + ' · ' + race.track.name,
      race.place === 1 ? 'Sieg!' : 'Platz ' + race.place + ' / 6',
    ) +
    '<div class="line">' +
    stats.map(([n, v]) => '<span>' + n + '<strong>' + v + '</strong></span>').join('') +
    '</div>' +
    raceTable(false)
  );
}
function home() {
  $('loading').hidden = true;
  clearTimeout(waitTimer);
  leaveLobby();
  session = null;
  lanScore = fresh();
  if (track.level !== career.level) track = createTrack(career.level);
  show('home');
}
function back() {
  if (state === 'powers') return show('controls');
  if (state === 'ranking') return show(returnTo, returnTo === 'home' ? 2 : guest() ? 0 : 1);
  if (state === 'controls' || state === 'settings')
    return show(
      returnTo,
      state === 'controls' ? (returnTo === 'home' ? 3 : 1) : returnTo === 'pause' ? 3 : 4,
    );
  if (state === 'results') {
    if (!session) home();
    else if (session.host) backToRoom();
    return;
  }
  if (state === 'pause' && (!guest() || !race.hostPaused)) resume();
}
function section(id) {
  return () => {
    returnTo = state;
    show(id);
  };
}
function show(next, index = 0) {
  state = next;
  drawNext();
  resetKeys();
  document.activeElement?.blur();
  const overRace =
    state === 'pause' || (returnTo === 'pause' && ['settings', 'controls', 'powers'].includes(state));
  menu.hidden = false;
  menu.className = state;
  $('scene').hidden = !overRace;
  $('art').hidden = overRace;
  $('hud').hidden = true;
  $('tips').innerHTML = tips;
  sound.playMode(overRace ? 'pause' : 'menu');
  panel.innerHTML = '';
  const nextLevel = score().level;
  if (!overRace && track.level !== nextLevel) track = createTrack(nextLevel);
  const preview = overRace ? race.track : track;
  $('trackName').textContent = 'Lv. ' + preview.level + ' · ' + preview.name;
  $('trackInfo').textContent =
    (preview.length / 1000).toFixed(2).replace('.', ',') + ' km  /  3 Runden  /  6 Fahrer';
  map($('circuit'), preview);
  switch (state) {
    case 'home':
      actions = [
        action('flag', career.level > 1 ? 'Level ' + career.level + ' starten' : 'Rennen starten', () =>
          start(),
        ),
        action('lan', 'Mehrspieler', () => showLobby(hooks)),
        action('cup', 'Meisterschaft', section('ranking')),
        action('keys', 'Steuerung', section('controls')),
        action('gear', 'Einstellungen', section('settings')),
      ];
      break;
    case 'controls':
      panel.innerHTML = heading('LineRacer', 'Steuerung') + (coarse.matches ?
        row('Gas', 'Automatisch') +
        row('Lenken', 'Zwischen Pfeilen wischen') +
        row('Bremsen', 'Bremse halten') +
        row('Schild', symbol('guard') + ' 3 s Schutz') +
        row('Item', symbol('loot') + ' Box sammeln, dann tippen') +
        row('Pause', symbol('pause') + ' oben rechts') +
        '<p>Lenken und Bremsen geht mit zwei Fingern gleichzeitig.</p>' :
        row('Gas geben', key('W') + '<i>oder</i>' + arrow(0)) +
        row('Bremsen', key('S') + '<i>oder</i>' + arrow(180)) +
        row('Lenken', key('A') + key('D') + '<i>oder</i>' + arrow(270) + arrow(90)) +
        row('Item einsetzen', key('E') + '<i>oder</i>' + key('Shift')) +
        row('Schild', key('Leertaste')) +
        row('Pause', key('Esc') + '<i>oder</i>' + key('P')) +
        row('Rückspiegel', key('Q')) +
        row('Ton / Vollbild', key('M') + key('F')) +
        '<p>Türkise Pfeile geben dir Tempo. Der Schild schützt dich 3 Sekunden und lädt in 9 Sekunden nach.</p>');
      actions = [action('loot', 'Fähigkeiten', () => show('powers')), action('back', 'Zurück', back)];
      break;
    case 'powers':
      panel.innerHTML =
        heading('Blitzboxen', 'Fähigkeiten') +
        Object.entries(abilities)
          .map(
            ([id, a]) =>
              '<div class="power" style="--accent:' +
              a.color +
              '">' +
              symbol(id) +
              '<div><b>' +
              a.name +
              '</b> ' +
              a.help +
              '</div></div>',
          )
          .join('') +
        '<p>Jede Blitzbox gibt es nur einmal pro Runde. Sobald das Symbol einrastet, ist dein Item bereit. Der Schild durchbricht Lichtmauern.</p>';
      actions = [action('back', 'Zurück', back)];
      break;
    case 'settings':
      panel.innerHTML = heading('LineRacer', 'Einstellungen');
      actions = [
        setting('Musik', 'music'),
        setting('Effekte', 'fx'),
        setting('Partikel', 'particles', ['Aus', 'An']),
        action('back', 'Zurück', back),
      ];
      if (!overRace) actions.unshift(setting('Gegner', 'difficulty', difficulties));
      $('tips').innerHTML =
        '<span>' + arrow(270) + arrow(90) + 'Ändern</span><span>' + key('Esc') + 'Zurück</span>';
      break;
    case 'ranking':
      panel.innerHTML =
        heading(session ? 'Mehrspieler-Serie' : 'Nach ' + (career.level - 1) + ' Rennen', 'Meisterschaft') +
        raceTable(true) +
        '<p>Punkte für Platz 1 bis 6 · ' +
        POINTS.join(' / ') +
        '. Bei Gleichstand zählen Siege. ' +
        (session
          ? 'Die Mehrspieler-Serie gilt für diesen Raum.'
          : 'Die Serie läuft ohne letztes Level. Der Spielstand bleibt in diesem Browser.') +
        '</p>';
      actions = [action('back', 'Zurück', back)];
      break;
    case 'pause':
      panel.innerHTML = heading(
        race.track.name + ' · Runde ' + race.lap + ' / 3',
        guest() ? (race.hostPaused ? 'Host pausiert' : 'Rennmenü') : 'Pause',
      );
      if (guest() && !race.hostPaused) panel.innerHTML += '<p>Das Rennen läuft weiter.</p>';
      actions = guest()
        ? [
            ...(race.hostPaused ? [] : [action('play', 'Weiterfahren', resume)]),
            action('home', 'Raum verlassen', home),
          ]
        : [
            action('play', 'Weiterfahren', resume),
            action('keys', 'Steuerung', section('controls')),
            action('restart', 'Neu starten', () => start(session)),
            action('gear', 'Einstellungen', section('settings')),
            action('home', session ? 'Raum schließen' : 'Hauptmenü', home),
          ];
      break;
    case 'results':
      panel.innerHTML = results();
      if (guest()) panel.innerHTML += '<p>Der Gastgeber wählt das nächste Rennen.</p>';
      actions = [
        ...(!guest() ? [action('flag', 'Level ' + nextLevel + ' starten', () => start(session))] : []),
        action('cup', 'Gesamtstand', section('ranking')),
        action(
          session?.host ? 'lan' : 'home',
          session ? (guest() ? 'Raum verlassen' : 'Zum Startfeld') : 'Hauptmenü',
          session?.host ? backToRoom : home,
        ),
      ];
      break;
  }
  choices.replaceChildren();
  for (const [i, item] of actions.entries()) {
    const btn = document.createElement('button');
    btn.className = 'choice';
    btn.innerHTML =
      (item.icon ? symbol(item.icon) : '') +
      item.name +
      (item.setting
        ? '<output>' + item.value() + '</output>'
        : symbol('go').replace('<svg', '<svg class="go"'));
    btn.onpointermove = (e) => {
      if (e.pointerType === 'mouse' && cursor !== i) select(i);
    };
    btn.onfocus = () => {
      if (cursor !== i) select(i);
    };
    btn.onclick = (e) => {
      select(i, false);
      const box = btn.getBoundingClientRect();
      activate(e.detail && (e.clientX - box.x) / box.width < 0.81 ? -1 : 1);
    };
    choices.append(btn);
  }
  choices.parentElement.scrollTop = 0;
  select(index, false);
}
function toggleMute() {
  sound.muted = !sound.muted;
  sound.levels();
  $('audio').innerHTML = symbol(sound.muted ? 'silent' : 'sound');
  $('audio').setAttribute('aria-pressed', String(sound.muted));
  toast(sound.muted ? 'Ton aus' : 'Ton an');
}
async function toggleFull() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
    else if (document.documentElement.webkitRequestFullscreen)
      document.documentElement.webkitRequestFullscreen();
    else throw Error();
  } catch {
    toast('Vollbild nicht verfügbar');
  }
}
for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
  document.addEventListener(
    ev,
    () =>
      ($('full').innerHTML = symbol(
        document.fullscreenElement || document.webkitFullscreenElement ? 'shrink' : 'expand',
      )),
  );
$('full').onclick = toggleFull;
$('audio').onclick = toggleMute;
if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen)
  $('full').hidden = true;
$('pauseBtn').onclick = pause;
window.addEventListener('pointerdown', () => sound.unlock());
const driving = () => state === 'race';
function clear() {
  resetKeys();
  if (driving() && !session) pause();
  if (guest()) session.broadcast({ type: 'keys', mask: 0 });
}
window.addEventListener('blur', clear);
document.addEventListener('visibilitychange', () => {
  sound.levels();
  if (document.hidden) {
    clear();
    if (driving() && session?.host) pause();
  }
});
const pads = $('touch').querySelectorAll('button');
function hold(id, next) {
  if (next) touch.set(id, next);
  else touch.delete(id);
  const pressed = [...touch.values()];
  for (const pad of pads) pad.classList.toggle('held', pressed.includes(pad.dataset.key));
}
for (const button of pads) {
  const key = button.dataset.key;
  button.addEventListener('pointerdown', (e) => {
    if (!driving() || e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    hold(e.pointerId, key);
    if (key === 'shield' && countdown <= 0) shieldRequest = true;
    if (key === 'use' && countdown <= 0) itemRequest = true;
  });
  // Der erste Knopf hält den Finger fest, auch wenn er zum anderen Lenkpfeil gleitet.
  if (key === 'left' || key === 'right') button.addEventListener('pointermove', (e) => {
    if (!touch.has(e.pointerId)) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('#touch button')?.dataset.key;
    if ((over === 'left' || over === 'right') && touch.get(e.pointerId) !== over) hold(e.pointerId, over);
  });
  const up = (e) => { if (touch.has(e.pointerId)) hold(e.pointerId); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(ev, up);
}
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || $('lobby').open) return;
  if (!$('loading').hidden) {
    if (e.code === 'Escape' && session?.starting) return cancelStart();
    if (state === 'loading' || driving()) keys.add(e.code);
    return;
  }
  sound.unlock();
  const k = e.code;
  if (k === 'Tab' || (k === 'Enter' && document.activeElement?.tagName === 'A')) return;
  if (
    ['Space', 'Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)
  )
    e.preventDefault();
  if (e.repeat && (driving() || !k.startsWith('Arrow'))) return;
  if (k === 'KeyM') return toggleMute();
  if (k === 'KeyF') return toggleFull();
  if (k === 'Escape' || (k === 'KeyP' && (driving() || state === 'pause'))) {
    if (driving()) pause();
    else back();
    return;
  }
  if (driving()) {
    if (k === 'KeyQ') {
      config.mirror = !config.mirror;
      return;
    }
    keys.add(k);
    if (k === 'Space' && countdown <= 0) shieldRequest = true;
    if (['KeyE', 'ShiftLeft', 'ShiftRight'].includes(k) && countdown <= 0) itemRequest = true;
    return;
  }
  if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') {
    if (document.activeElement.closest('.tools')) document.activeElement.click();
    else activate();
    return;
  }
  if (k.startsWith('Arrow') || ['KeyA', 'KeyS', 'KeyW', 'KeyD'].includes(k)) document.activeElement?.blur();
  if (k === 'ArrowUp' || k === 'KeyW') select(cursor - 1);
  if (k === 'ArrowDown' || k === 'KeyS') select(cursor + 1);
  if (actions[cursor].setting) {
    if (k === 'ArrowLeft' || k === 'KeyA') activate(-1);
    if (k === 'ArrowRight' || k === 'KeyD') activate();
  }
});
function count(value) {
  $('count').hidden = false;
  $('count').textContent = value || 'Los!';
  $('count').classList.remove('pop');
  void $('count').offsetWidth;
  $('count').classList.add('pop');
  sound.cue(value ? 'tick' : 'go');
}
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(resolve));
function returnToGrid(reason) {
  if (!session) return;
  clearTimeout(waitTimer);
  session.finishLoading();
  $('loading').hidden = true;
  show('home');
  backToRoom(reason);
}
function cancelStart(reason = 'cancel') {
  if (!session?.starting) return;
  if (guest()) session.broadcast({ type: 'notReady', id: session.starting.id, reason });
  returnToGrid(reason);
}
$('cancelStart').onclick = () => cancelStart();

function showWaiting() {
  const grid = session?.starting;
  if (!grid || grid.waiting.has(session.slot)) return;
  const drivers = [...grid.waiting].map((seat) => session.names[seat]).join(', ');
  $('loadText').textContent = session.host
    ? 'Warte auf ' + drivers + ' …'
    : 'Warte auf den gemeinsamen Start …';
}
function begin() {
  clearTimeout(waitTimer);
  if (session) {
    const { id } = session.starting;
    if (session.host) session.broadcast({ type: 'go', id });
    session.finishLoading();
  }
  $('loading').hidden = true;
  resume(false);
  count(3);
}
function riderReady(id, seat) {
  if (!session?.starting || session.starting.id !== id) return;
  if (session.confirmReady(id, seat)) {
    if (session.host) return begin();
    session.broadcast({ type: 'ready', id });
  }
  showWaiting();
}
async function start(lan = null, order = null) {
  session = lan;
  const level = lan ? lanScore.level : career.level;
  const id = order?.id ?? ++launchNumber;
  if (lan) {
    lan.cancel();
    lan.startLoading(id);
    if (!lan.peers.size) return cancelStart('lost');
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => cancelStart('timeout'), START_WAIT);
    if (lan.host)
      lan.broadcast(lan.info({ type: 'start', id, difficulty: config.difficulty, career: lanScore }));
  }
  const attempt = lan?.starting;
  const current = () => state === 'loading' && session === lan && lan?.starting === attempt;
  state = 'loading';
  resetKeys();
  menu.hidden = true;
  $('hud').hidden = true;
  $('loading').hidden = false;
  $('cancelStart').hidden = !lan;
  $('loadText').textContent = 'Level ' + level + ' · Strecke wird aufgebaut …';
  // Keep the lobby connection responsive between CPU work and the first GPU frame.
  await nextPaint();
  await nextPaint();
  if (!current()) return;
  try {
    if (track.level !== level) track = createTrack(level);
    race = createRace(
      order?.difficulty ?? config.difficulty,
      track,
      lan?.names ?? ['Du'],
      crypto.getRandomValues(new Uint32Array(1))[0],
    );
    race.player = race.bikes[lan?.slot ?? 0];
    race.events = race.player.events;
    race.place = race.player.place;
    countdown = 3;
    carry = 0;
    alertTime = 0;
    streamTime = 0;
    lastMask = -1;
    $('alert').textContent = '';
    $('arrival').hidden = true;
    $('hud').style.setProperty('--bike', hex(race.player.color));
    $('scene').hidden = false;
    $('art').hidden = true;
    world ??= new World($('scene'));
    await nextPaint();
    if (!current()) return;
    world.reset(track);
    $('loadText').textContent = 'Level ' + level + ' · Grafik wird vorbereitet …';
    await nextPaint();
    if (!current()) return;
    world.draw(race, 0, config.particles, config.mirror);
    await nextPaint();
    if (!current()) return;
    if (world.renderer.getContext().isContextLost()) throw Error('WebGL-Kontext verloren');
    refresh(config.mirror);
  } catch (err) {
    console.error(err);
    // A failed WebGL context cannot be reused when the host retries the race.
    world?.renderer.dispose();
    world = null;
    const canvas = $('scene');
    canvas.replaceWith(canvas.cloneNode(false));
    if (lan) return cancelStart('graphics');
    home();
    toast('Strecke nicht geladen. Bitte WebGL 2 prüfen und erneut versuchen.', 5000);
    return;
  }
  if (!lan) return begin();
  riderReady(id, lan.slot);
}
function pause() {
  if (session?.host) session.broadcast({ type: 'pause' });
  if (guest()) session.broadcast({ type: 'keys', mask: 0 });
  show('pause');
}
function resume(broadcast = true) {
  if (state !== 'loading') resetKeys();
  document.activeElement?.blur();
  state = 'race';
  drawNext();
  menu.hidden = true;
  $('art').hidden = true;
  $('scene').hidden = false;
  $('hud').hidden = false;
  if (broadcast && session?.host) session.broadcast({ type: 'resume' });
  sound.playMode('race');
  resize();
  previous = performance.now();
}
function say(text, seconds) {
  $('alert').textContent = text;
  alertTime = race.time + seconds;
}
function finish() {
  if (state === 'results') return;
  if (session) lanScore = award(lanScore, race);
  else {
    career = award(career, race);
    if (!saveCareer(career)) toast('Speichern gesperrt. Die Serie bleibt in diesem Tab.', 4600);
  }
  show('results');
}
const messages = {
  contact: 'Lichtspur!',
  block: 'Abgewehrt',
  shield: 'Schild aktiv',
  bump: 'Kontakt!',
  pulseHit: 'Impuls!',
  barrierHit: 'Lichtmauer!',
  slowed: 'Zeitfalle!',
  scoreHit: 'Treffer!',
};
function cue(ev) {
  sound.cue(ev);
  if (ev === 'lap') say(race.lap === 3 ? 'Letzte Runde' : 'Runde 2 / 3', 1.45);
  else if (messages[ev]) say(messages[ev], 0.65);
  else if (abilities[ev]) say(abilities[ev].name, 0.83);
}
const hooks = {
  home,
  start: () => start(openRoom()),
  lobby: returnToGrid,
  lost: (reason) => {
    const whileLoading = !!session?.starting;
    home();
    if (whileLoading && reason !== 'closed')
      showLobby(hooks, '', 'Verbindung beim Start unterbrochen. Lass dir eine neue Einladung geben.');
    else toast('Verbindung zum Gastgeber beendet.', 3700);
  },
  drop: (id) => {
    if (!session?.host) return;
    if (session.starting || countdown > 0) return returnToGrid('lost');
    if (!race) return;
    const b = race.bikes[id];
    b.human = false;
    toast(b.name + ' fährt mit KI weiter.');
  },
  data: (msg, id) => {
    if (msg.type === 'ready' && session?.host) return riderReady(msg.id, id);
    // A guest can press Cancel just as the host's countdown reaches the network.
    if (
      msg.type === 'notReady' &&
      session?.host &&
      msg.id === launchNumber &&
      (session.starting || countdown > 0)
    ) {
      returnToGrid(['timeout', 'graphics'].includes(msg.reason) ? msg.reason : 'cancel');
      return;
    }
    if (msg.type === 'start') {
      hideLobby();
      lanScore = msg.career;
      start(openRoom(), msg);
      return;
    }
    if (!guest() || !race) return;
    if (msg.type === 'go') {
      if (session.starting?.id === msg.id && session.starting?.waiting.size === 0) begin();
      return;
    }
    if (session.starting || !session.locked) return;
    if (msg.type === 'pause') {
      race.hostPaused = true;
      show('pause');
      return;
    }
    if (msg.type === 'resume') {
      race.hostPaused = false;
      resume(false);
      return;
    }
    if (msg.type === 'cue' && Array.isArray(msg.events)) {
      for (const ev of msg.events.slice(0, 12)) if (typeof ev === 'string' && ev.length <= 16) cue(ev);
    }
    if (msg.type === 'frame' || msg.type === 'end') {
      const old = Math.ceil(countdown);
      if (!readFrame(race, msg, session.slot)) return;
      countdown = msg.left;
      if (Math.ceil(countdown) < old) count(Math.ceil(countdown));
      if (race.finished) finish();
    }
  },
};
function update(dt, now) {
  const pressed = [...touch.values()];
  const gas = coarse.matches || keys.has('KeyW') || keys.has('ArrowUp');
  const brake = keys.has('KeyS') || keys.has('ArrowDown') || pressed.includes('brake');
  $('hud').classList.toggle('braking', brake);
  const steer =
    Number(keys.has('KeyD') || keys.has('ArrowRight') || pressed.includes('right')) -
    Number(keys.has('KeyA') || keys.has('ArrowLeft') || pressed.includes('left'));
  if (guest()) {
    const mask =
      (gas ? 1 : 0) |
      (brake ? 2 : 0) |
      (steer > 0 ? 4 : steer < 0 ? 8 : 0) |
      (shieldRequest ? 16 : 0) |
      (itemRequest ? 32 : 0);
    if (mask !== lastMask || now - lastKeys > 90) {
      session.broadcast({ type: 'keys', mask });
      lastKeys = now;
      lastMask = mask;
    }
    itemRequest = shieldRequest = false;
  } else {
    if (countdown > 0) {
      const n = Math.ceil(countdown);
      countdown = Math.max(0, countdown - dt);
      if (Math.ceil(countdown) !== n) count(Math.ceil(countdown));
    } else {
      carry += dt;
      while (carry >= STEP && !race.finished) {
        step(race, { gas, brake, steer, shield: shieldRequest, use: itemRequest }, STEP, session?.collect());
        shieldRequest = itemRequest = false;
        carry -= STEP;
      }
    }
    for (const ev of race.events) cue(ev);
    race.events.length = 0;
    if (session) {
      for (const b of race.bikes.slice(1))
        if (b.events.length) {
          session.tell(b.id, { type: 'cue', events: b.events });
          b.events.length = 0;
        }
      streamTime += dt;
      if (streamTime >= 1 / 36 || race.finished) {
        session.broadcast(snapshot(race, countdown, ++serial), !race.finished);
        streamTime = 0;
      }
    }
    if (race.finished) return finish();
  }
  if (race.time > alertTime) $('alert').textContent = '';
  const b = race.player;
  sound.rev(b.finish ? 0 : b.v, gas, paceBoost(b));
  const rear = config.mirror;
  world.draw(race, dt, config.particles, rear);
  refresh(rear);
}
const draws = Object.keys(abilities);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const tiles = draws.map((id) => {
  const tile = document.createElement('span');
  tile.innerHTML = symbol(id);
  tile.style.color = abilities[id].color;
  $('reel').append(tile);
  return tile;
});
let lastTick = -1;
function spin(b) {
  const draw = $('draw'),
    rolling = b.pickup > 0;
  const show = !!b.item && !b.finish && (rolling || b.itemAge < 0.72);
  draw.hidden = !show;
  $('hud').classList.toggle('drawing', show);
  if (!show) {
    lastTick = -1;
    return b.item || b.active;
  }

  // Use race time for the reel, so it pauses and settles with the simulation.
  const left = clamp(b.pickup / DRAW_TIME, 0, 1);
  const turns = 12 * left ** 1.55;
  const tick = Math.round(turns);
  if (rolling && tick !== lastTick && tick > 0) sound.cue('roll');
  lastTick = tick;
  const target = draws.indexOf(b.item);
  const selected = draws[(target + tick) % draws.length];
  const offset = target + (reduceMotion.matches ? tick : turns);
  draw.style.setProperty('--accent', abilities[selected].color);
  draw.classList.toggle('landed', !rolling);
  draw.style.opacity = rolling ? 1 : clamp((0.72 - b.itemAge) * 5, 0, 1);
  for (const [i, tile] of tiles.entries()) {
    const delta = mod(i - offset + 2.5, 5) - 2.5;
    const distance = Math.abs(delta);
    tile.style.opacity = clamp(1 - distance * 0.4, 0, 1) * (!rolling && distance > 0.5 ? 0.24 : 1);
    tile.style.transform =
      'translateX(' + delta * 110 + '%) scale(' + (1 - 0.19 * Math.min(2, distance)) + ')';
  }
  $('reward').textContent = rolling ? '' : abilities[b.item].name;
  return selected;
}
function nextBend(b) {
  // Look up the generated route, including the start of the next lap.
  const limit = Math.min(race.finishLine - b.d, b.v * 1.65);
  for (let gap = 0; gap < limit; gap += 5) {
    const curve = race.track.at(b.d + gap).curve;
    if (Math.abs(curve) < 0.0054) continue;
    const turn = curve > 0 ? 'Rechts' : 'Links';
    return gap > 5 ? turn + ' · ' + gap + ' m' : turn;
  }
  return '';
}
function refresh(rear = false) {
  const b = race.player;
  if (race.time > 0.85 && !$('count').hidden) $('count').hidden = true;
  const bend = $('bend');
  const cue = nextBend(b);
  bend.hidden = !cue;
  if (bend.textContent !== cue) bend.textContent = cue;
  bend.classList.toggle('left', cue.startsWith('Links'));
  $('place').textContent = race.place;
  $('lap').textContent = race.lap;
  $('timer').textContent = formatTime(b.finish || race.time);
  $('speed').textContent = b.finish ? '0' : Math.round(3.6 * b.v);
  $('shieldtext').textContent =
    b.shield > 0
      ? Math.ceil(b.shield) + ' s'
      : b.charge < 1
        ? Math.ceil((1 - b.charge) * RECHARGE) + ' s'
        : 'Bereit';
  if (coarse.matches) {
    $('touch').classList.toggle('protected', b.shield > 0);
    $('touch').classList.toggle('charged', b.charge >= 1);
  }
  $('charge').style.transform = 'scaleX(' + (b.shield > 0 ? b.shield / SHIELD_TIME : b.charge) + ')';
  $('rpm').style.transform = 'scaleX(' + Math.min(b.v / 101, 1) + ')';
  $('boost').hidden = !paceBoost(b);
  $('hud').classList.toggle('turbo', paceBoost(b));
  $('mirror').hidden = !rear;
  $('hud').classList.toggle('rear', rear);
  if (race.finishBy > 0) {
    $('arrival').hidden = false;
    $('arrival').textContent =
      (b.finish ? 'Im Ziel · ' : 'Zielschluss · ') + Math.max(0, Math.ceil(race.finishBy - race.time)) + ' s';
  }
  const id = spin(b),
    rolling = b.pickup > 0,
    active = !!b.active && !b.item,
    ability = abilities[id],
    panel = $('item');
  const tag = id + (rolling ? 'roll' : active ? 'active' : b.active ? 'queued' : '');
  if (panel.dataset.key !== tag) {
    panel.dataset.key = tag;
    panel.style.setProperty('--accent', ability?.color || '#e4e6f4');
    panel.querySelector('use').setAttribute('href', '#' + (id || 'loot'));
    $('itemName').textContent = rolling ? 'Blitzbox' : ability?.name || 'Item';
    $('itemTip').textContent = rolling
      ? 'Wird geöffnet'
      : active
        ? 'Aktiv'
        : b.item
          ? b.active
            ? 'Warten'
            : 'Einsetzen'
          : 'Box sammeln';
    panel.classList.toggle('rolling', rolling);
    $('touch')
      .querySelector('[data-key="use"] use')
      .setAttribute('href', '#' + (id || 'loot'));
    $('touch').classList.toggle('usable', !!b.item && !b.active && !rolling);
    $('touch').querySelector('[data-key="use"]').ariaLabel = ability ? ability.name + ' · ' + $('itemTip').textContent : 'Fähigkeit einsetzen';
    $('touch').style.setProperty('--accent', ability?.color || '#e4e6f4');
  }
  panel.querySelector('i').style.transform =
    'scaleX(' +
    (rolling ? 1 - b.pickup / DRAW_TIME : active ? b.timer / ability.duration : b.item ? 1 : 0) +
    ')';
  panel.classList.toggle('picked', !!b.item && !rolling && b.itemAge < 0.38);
  map($('map'), race.track, race);
}
function map(canvas, course, r) {
  const ctx = canvas.getContext('2d'),
    size = canvas.height;
  ctx.clearRect(0, 0, canvas.width, size);
  ctx.save();
  const { minX, maxX, minZ, maxZ } = course.bounds;
  const zoom = Math.min(canvas.width / (maxX - minX + 100), size / (maxZ - minZ + 100));
  ctx.translate(canvas.width / 2, size / 2);
  ctx.scale(zoom, zoom);
  const pos = (d) => [course.at(d).x - (maxX + minX) / 2, course.at(d).z - (maxZ + minZ) / 2];
  ctx.beginPath();
  for (let i = 0; i < course.length; i += 7) ctx.lineTo(...pos(i));
  ctx.closePath();
  ctx.lineWidth = r ? 35 : 60;
  ctx.strokeStyle = '#071123ad';
  ctx.stroke();
  ctx.lineWidth = r ? 13 : 30;
  ctx.strokeStyle = r ? '#fff5e3bf' : '#ff6165';
  ctx.stroke();
  ctx.fillStyle = '#ffae4e';
  ctx.fillRect(pos(0)[0] - 13, pos(0)[1] - 7, 26, 14);
  if (r)
    for (const b of [...r.bikes.filter((b) => b !== r.player), r.player]) {
      if (b.finish) continue;
      ctx.beginPath();
      ctx.arc(...pos(b.d), b === r.player ? 23 : 15, 0, Math.PI * 2);
      ctx.fillStyle = hex(b.color);
      ctx.strokeStyle = b === r.player ? 'white' : '#112238';
      ctx.lineWidth = b === r.player ? 7 : 5;
      ctx.fill();
      ctx.stroke();
    }
  ctx.restore();
}
const effects = $('effects'),
  ctx = effects.getContext('2d');
const sparks = Array.from({ length: 72 }, () => [Math.random(), Math.random(), Math.random()]);
function resize() {
  effects.width = innerWidth;
  effects.height = innerHeight;
  world?.resize();
}
function overlay(now) {
  const w = effects.width,
    h = effects.height;
  ctx.clearRect(0, 0, w, h);
  if (!config.particles || reduceMotion.matches) return;
  if (state === 'home' || state === 'results') {
    for (const [x, y, z] of sparks) {
      const f = (now * 0.000095 * (1 + z) + y) % 1;
      const xx = w * (0.4 + x * 0.64 - f * 0.19),
        yy = h * (1 - f * (0.8 - z * 0.3));
      ctx.fillStyle = 'rgba(255,136,47,' + 0.82 * Math.sin(Math.PI * f) * z + ')';
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + 1, yy - 2);
      ctx.lineTo(xx + z * 9, yy - 5 * z);
      ctx.fill();
    }
  } else if (driving() && race.player.hit > 0) {
    const t = 1 - race.player.hit / 0.38;
    ctx.fillStyle = 'rgba(255,73,25,' + 0.18 * (1 - t) ** 3 + ')';
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, z] of sparks) {
      const f = t + z * 0.23;
      const xx = w * (0.5 + (x - 0.5) * f * 1.35),
        yy = h * (0.85 - f * (y - 0.36) + 0.33 * f * f);
      ctx.strokeStyle = 'rgba(255,' + Math.round(y * 170 + 84) + ',49,' + (1 - t) + ')';
      ctx.lineWidth = 1 + z * 2;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + 17 * (x - 0.5), yy - 11 * (y - 0.3));
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (driving() && race.player.boost > 0) {
    for (const [x, y, z] of sparks) {
      const f = (now * 0.0018 + y) % 1,
        a = 6.28 * x,
        dx = w * Math.cos(a) * f,
        dy = h * Math.sin(a) * f;
      if (f < 0.32) continue;
      ctx.strokeStyle = 'rgba(162,248,255,' + 0.47 * z + ')';
      ctx.beginPath();
      ctx.moveTo(w / 2 + dx * 0.84, h * 0.45 + dy * 0.84);
      ctx.lineTo(w / 2 + dx, h * 0.45 + dy);
      ctx.stroke();
    }
  }
}
let pendingFrame = 0;
function drawNext() {
  pendingFrame ||= requestAnimationFrame(frame);
}
function frame(now) {
  pendingFrame = 0;
  const dt = clamp((now - previous) / 1000, 0, 0.1);
  previous = now;
  if (driving()) update(dt, now);
  overlay(now);
  if (driving() || (config.particles && !reduceMotion.matches && (state === 'home' || state === 'results'))) drawNext();
}
export function init() {
  window.addEventListener('resize', resize);
  resize();
  show('home');
  if (location.hash.startsWith('#join=') || location.hash.startsWith('#online=')) {
    const online = location.hash.startsWith('#online=');
    const invite = online ? onlineSlot(location.hash) : location.hash.slice(6);
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch {}
    if (online && !invite) toast('Unvollständige Einladung. Lass dir einen neuen Link schicken.', 4800);
    else showLobby(hooks, invite);
  }
  reduceMotion.addEventListener('change', drawNext);
}
