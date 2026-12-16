import { Room, safeName } from './network.js';
import { qr, scan } from './lib/qr.js';
import { riders, hex } from './race.js';

const dialog = document.getElementById('lobby');
const $ = (id) => document.getElementById(id);
const button = (id, name, primary = false) =>
  '<button id="' + id + '" class="lanBtn ' + (primary ? 'primary' : '') + '">' + name + '</button>';
const input =
  '<textarea rows="2" id="codeIn" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Verbindungscode" placeholder="Code hier einfügen"></textarea>';
const scanBtn = button('scan', 'QR scannen');
let room,
  camera,
  callbacks,
  nick = '',
  screen;
export const openRoom = () => room;
function stopCamera() {
  camera?.getTracks().forEach((t) => t.stop());
  camera = null;
  $('cam')?.remove();
}
export function hideLobby() {
  stopCamera();
  dialog.close();
}
export function leaveLobby() {
  room?.close();
  room = null;
  hideLobby();
}
function message(text) {
  if ($('roomStatus')) $('roomStatus').textContent = text;
}
function shell(title, html, back) {
  stopCamera();
  screen = title;
  dialog.innerHTML =
    '<div class="eyebrow">LineRacer · WLAN</div><h2 id="roomTitle">' +
    title +
    '</h2>' +
    html +
    '<p id="roomStatus" role="status"></p><button id="leave">← ' +
    (room ? 'Verlassen' : 'Zurück') +
    '</button>';
  if (!dialog.open) dialog.showModal();
  dialog.oncancel = (e) => {
    e.preventDefault();
    back();
  };
  $('leave').onclick = back;
  dialog.scrollTop = 0;
  dialog.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}
function codeCard() {
  return (
    '<div class="exchange"><canvas id="qrCode" aria-label="QR-Code"></canvas><div><textarea id="codeOut" rows="3" readonly aria-label="Code zum Teilen"></textarea>' +
    button('copy', 'Kopieren') +
    '</div></div>'
  );
}
function showCode(data) {
  const out = $('codeOut');
  out.value = data;
  out.onclick = () => out.select();
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(data);
      message('In die Zwischenablage kopiert.');
    } catch {
      out.select();
      message('Markierten Code mit der Kopierfunktion deines Geräts kopieren.');
    }
  };
  const display = $('qrCode');
  const code = qr(0, 'M');
  try {
    code.addData(data);
    code.make();
  } catch {
    display.hidden = true;
    return;
  }
  const n = code.getModuleCount();
  const c = display.getContext('2d');
  display.width = display.height = (n + 8) * 5;
  c.fillStyle = 'white';
  c.fillRect(0, 0, display.width, display.height);
  c.fillStyle = 'black';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (code.isDark(y, x)) c.fillRect((x + 4) * 5, (y + 4) * 5, 5, 5);
  display.onclick = () => display.classList.toggle('larger');
}
function reader(onCode) {
  $('scan').onclick = async () => {
    if (camera) {
      stopCamera();
      $('scan').textContent = 'QR scannen';
      return;
    }
    const target = $('codeIn');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (!dialog.open || !target.isConnected) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camera = stream;
      $('scan').textContent = 'Kamera aus';
      const video = document.createElement('video');
      video.id = 'cam';
      video.muted = true;
      video.playsInline = true;
      target.before(video);
      video.srcObject = stream;
      await video.play();
      video.scrollIntoView({ block: 'nearest' });
      const canvas = document.createElement('canvas'),
        c = canvas.getContext('2d', { willReadFrequently: true });
      const tick = () => {
        if (camera !== stream) return;
        if (video.readyState >= 2) {
          const n = Math.min(900, video.videoWidth, video.videoHeight);
          canvas.width = canvas.height = n;
          c.drawImage(video, (video.videoWidth - n) / 2, (video.videoHeight - n) / 2, n, n, 0, 0, n, n);
          const code = scan(c.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' });
          if (code) {
            stopCamera();
            $('scan').textContent = 'QR scannen';
            target.value = code.data;
            onCode();
            return;
          }
        }
        setTimeout(tick, 180);
      };
      tick();
    } catch {
      stopCamera();
      message('Kamera nicht verfügbar. Du kannst den Code einfügen.');
    }
  };
}
function link(host) {
  room = new Room(host, nick, {
    data: (data, id) => {
      if (data.type === 'lobby') {
        if (dialog.open) roster();
        else callbacks.lobby();
        return;
      }
      callbacks.data(data, id);
    },
    change: (status, slot) => {
      if (status === 'failed') {
        message(
          'Keine Verbindung. Prüfe, ob beide Geräte im selben WLAN sind und einander erreichen dürfen.',
        );
        return;
      }
      if (status === 'lost' && !room.host) {
        leaveLobby();
        callbacks.lost();
        return;
      }
      if (dialog.open) roster();
      else callbacks.drop(slot);
    },
  });
  return room;
}
export function showLobby(hooks, invite = '') {
  callbacks = hooks;
  const start = () => {
    leaveLobby();
    shell(
      'LAN-Rennen',
      '<p>Bis zu sechs Fahrer im selben WLAN. Freie Plätze übernimmt die KI.</p>' +
        '<label for="nick">Dein Name</label><input id="nick" autocomplete="off" maxlength="14" placeholder="Pilot">' +
        '<div class="lane">' +
        button('host', 'Raum erstellen', true) +
        button('join', 'Beitreten') +
        '</div>',
      leaveLobby,
    );
    $('nick').value = nick;
    $('host').onclick = () => {
      nick = safeName($('nick').value, 'Host');
      link(true);
      roster();
    };
    $('join').onclick = () => {
      nick = safeName($('nick').value, 'Gast');
      join();
    };
  };
  const join = () => {
    shell(
      'Beitreten',
      '<p>Füge die Einladung ein oder scanne den QR-Code des Gastgebers.</p>' +
        input +
        '<div class="lane">' +
        button('answer', 'Antwort erzeugen', true) +
        scanBtn +
        '</div>',
      start,
    );
    $('codeIn').value = invite;
    const run = async () => {
      const text = $('codeIn').value;
      const guest = link(false);
      $('answer').disabled = true;
      message('Erzeuge Antwort …');
      try {
        const reply = await guest.join(text);
        if (guest !== room || guest.closed) return;
        shell(
          'Antwort teilen',
          '<p>Sende diesen Code an den Gastgeber zurück oder lass ihn den QR-Code scannen. Lass dieses Fenster offen.</p>' +
            codeCard(),
          start,
        );
        showCode(reply);
        message('Warte auf den Gastgeber …');
      } catch (e) {
        if (room === guest) {
          guest.close();
          room = null;
          message(e.message);
          $('answer').disabled = false;
        }
      }
    };
    $('answer').onclick = run;
    reader(run);
  };
  start();
  if (invite) {
    $('join').classList.add('primary');
    $('host').classList.remove('primary');
    $('join').focus();
    message('Einladung erkannt. Wähle „Beitreten“.');
  }
}
function roster() {
  const { host, names } = room;
  const open = names.filter(Boolean).length;
  const entries = names
    .map(
      (n, i) =>
        '<div class="row"><span class="name"><i style="background:' +
        hex(riders[i][1]) +
        '"></i>' +
        safeName(n, riders[i][0]) +
        '</span><span>' +
        (n ? (i === 0 ? 'Host' : i === room.slot ? 'Du' : 'Verbunden') : 'KI') +
        '</span></div>',
    )
    .join('');
  shell(
    'Startfeld',
    entries +
      (host
        ? '<div class="lane">' +
          (open < 6 ? button('invite', 'Einladen', open === 1) : '') +
          button('launch', 'Rennen starten', open > 1) +
          '</div>'
        : '<p>Verbunden. Der Gastgeber startet das Rennen.</p>'),
    callbacks.home,
  );
  if (!host) return;
  $('launch').disabled = open < 2;
  $('launch').onclick = () => {
    hideLobby();
    callbacks.start();
  };
  if (open === 1) message('Lade einen zweiten Fahrer ein.');
  if (open < 6) $('invite').onclick = inviteGuest;
}
export function backToRoom() {
  room.locked = false;
  if (room.host) room.broadcast(room.info());
  roster();
}
async function inviteGuest() {
  const host = room;
  const cancel = () => {
    host.cancel();
    roster();
  };
  shell(
    'Einladen',
    '<p>1. Teile die Einladung mit genau einem Gast. Beide Tabs müssen offen bleiben.</p>' +
      codeCard() +
      '<p>2. Füge die Antwort des Gastes ein oder scanne sie.</p>' +
      input +
      '<div class="lane">' +
      button('accept', 'Verbinden', true) +
      scanBtn +
      '</div>',
    cancel,
  );
  $('leave').textContent = '← Zurück zum Startfeld';
  $('accept').disabled = $('copy').disabled = $('scan').disabled = true;
  message('Erzeuge Einladung …');
  try {
    const code = await host.invite();
    if (host !== room || !host.pending || screen !== 'Einladen') return;
    const base = location.protocol === 'https:' ? location.href.split('#')[0] + '#join=' : '';
    showCode(base + code);
    $('accept').disabled = $('copy').disabled = $('scan').disabled = false;
    message('Code nur mit Mitspielern teilen. Er enthält lokale Verbindungsdaten.');
    const run = async () => {
      try {
        $('accept').disabled = true;
        message('Verbinde …');
        await host.accept($('codeIn').value);
      } catch (e) {
        if ($('accept')) {
          $('accept').disabled = false;
          message(e.message);
        }
      }
    };
    $('accept').onclick = run;
    reader(run);
  } catch (e) {
    if (host === room && screen === 'Einladen') message(e.message);
  }
}
window.addEventListener('pagehide', leaveLobby);
