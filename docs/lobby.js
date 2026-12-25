import { Room, safeName } from './network.js?v=2.3';
import { extraServer } from './wire.js?v=2.3';
import { qr } from './lib/qr.js';
import { makeScanner } from './scanner.js';
import { riders, hex } from './race.js?v=2.1';

const dialog = document.getElementById('lobby');
const version = '2.3';
const $ = (id) => document.getElementById(id);
const button = (id, name, primary = false) =>
  '<button id="' + id + '" class="lanBtn ' + (primary ? 'primary' : '') + '">' + name + '</button>';
const input =
  '<textarea rows="2" id="codeIn" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Verbindungscode" placeholder="Code hier einfügen"></textarea>';
const scanBtn =
  button('scan', 'QR scannen') +
  '<label class="lanBtn importQR">QR-Bild<input type="file" id="imageFile" accept="image/*" aria-label="QR-Bild wählen"></label>';
let room,
  camera,
  callbacks,
  nick = '',
  screen;
export const openRoom = () => room;
function stopCamera() {
  camera?.getTracks().forEach((t) => t.stop());
  camera = null;
  $('viewfinder')?.remove();
  if ($('scan')) $('scan').textContent = 'QR scannen';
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
function message(text, waiting = false) {
  const status = $('roomStatus');
  if (!status) return;
  status.textContent = text;
  status.classList.toggle('waiting', waiting);
}
function shell(title, html, back) {
  stopCamera();
  screen = title;
  dialog.onpaste = null;
  dialog.classList.toggle('reply', title === 'Antwort teilen');
  dialog.innerHTML =
    '<div class="eyebrow">LineRacer · Mehrspieler · ' +
    version +
    '</div><h2 id="roomTitle">' +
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
      if (out.isConnected) $('copy').textContent = 'Kopiert ✓';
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
  display.width = display.height = (n + 8) * 8;
  c.fillStyle = 'white';
  c.fillRect(0, 0, display.width, display.height);
  c.fillStyle = 'black';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (code.isDark(y, x)) c.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8);
  display.onclick = () => display.classList.toggle('larger');
}
function reader(onCode) {
  const target = $('codeIn'),
    scanButton = $('scan');
  const read = makeScanner();
  const use = (text) => {
    if (!target.isConnected || target.readOnly) return;
    stopCamera();
    target.value = text;
    onCode();
  };
  const readFile = async (file) => {
    stopCamera();
    let img;
    try {
      img = await createImageBitmap(file);
      for (let i = 0; i < 4; i++) {
        const code = await read(img, i);
        if (code) return use(code);
      }
      if (target.isConnected)
        message('Kein QR-Code erkannt. Wähle einen Ausschnitt mit dem vollständigen Code.');
    } catch {
      if (target.isConnected) message('Dieses Bild lässt sich nicht lesen.');
    } finally {
      img?.close();
    }
  };
  $('imageFile').onchange = (e) => {
    const file = e.target.files[0];
    if (file) readFile(file);
    e.target.value = '';
  };
  // Only react to an explicit paste in this dialog. Never poll the clipboard.
  dialog.onpaste = (e) => {
    if (!target.isConnected || target.readOnly) return;
    const image = e.clipboardData?.files[0];
    if (image?.type.startsWith('image/')) {
      e.preventDefault();
      readFile(image);
      return;
    }
    const text = e.clipboardData?.getData('text/plain');
    if ($('accept') && text) {
      e.preventDefault();
      use(text);
    }
  };
  target.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onCode();
    }
  };
  scanButton.onclick = async () => {
    if (camera) {
      stopCamera();
      message('Kamera aus. Du kannst einen Code einfügen.');
      return;
    }
    scanButton.disabled = true;
    message('Kamera wird geöffnet …', true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (!dialog.open || !target.isConnected || target.readOnly) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camera = stream;
      scanButton.textContent = 'Kamera aus';
      const box = document.createElement('div');
      box.id = 'viewfinder';
      const video = document.createElement('video');
      video.id = 'cam';
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      box.append(video);
      target.before(box);
      video.srcObject = stream;
      await video.play();
      if (camera !== stream) return;
      box.scrollIntoView({ block: 'center' });
      message(
        'Halte den QR-Code ruhig und vollständig in die Mitte. Tippe auf dem anderen Gerät auf den Code, um ihn zu vergrößern.',
      );
      let frame = 0;
      const tick = async () => {
        if (camera !== stream) return;
        if (video.readyState >= 2 && video.videoWidth) {
          try {
            const code = await read(video, frame++);
            if (camera !== stream) return;
            if (code) return use(code);
            if (frame === 18)
              message(
                'Noch kein Code erkannt. Gehe näher heran oder füge mit ⌘V den Code oder ein Bildschirmfoto ein.',
              );
          } catch {
            if (camera === stream) message('Bild nicht lesbar. Bitte Code einfügen oder QR-Bild wählen.');
          }
        }
        if (camera === stream) setTimeout(tick, 105);
      };
      tick();
    } catch {
      if (target.isConnected) {
        stopCamera();
        message('Kamera nicht verfügbar. Füge den Code ein oder wähle ein QR-Bild.');
      }
    } finally {
      if (!target.readOnly) scanButton.disabled = false;
    }
  };
}
function link(host) {
  room = new Room(host, nick, {
    progress: (text) => message(text, true),
    data: (data, id) => {
      if (data.type === 'lobby') {
        if (dialog.open) roster(data.reason);
        else callbacks.lobby(data.reason);
        return;
      }
      callbacks.data(data, id);
    },
    change: (status, slot, reason) => {
      if (status === 'failed') {
        stopCamera();
        if (screen === 'Online einladen' || screen === 'Mitfahren' || screen === 'Link teilen') {
          if ($('connect')) $('connect').disabled = false;
          if (!host) {
            room.close();
            room = null;
          }
          message('Der Platz ist nicht erreichbar. Erzeugt einen neuen Link und prüft die Verbindung.');
          return;
        }
        if (host) {
          message(
            'Der Gast war nicht erreichbar. Beide Geräte müssen im selben WLAN sein und die Spielseite geöffnet lassen. Erstelle eine neue Einladung.',
          );
          if ($('accept')) {
            $('accept').disabled = false;
            $('accept').textContent = 'Neue Einladung';
            $('accept').onclick = inviteGuest;
          }
        } else {
          message(
            'Die Verbindung ist abgelaufen. Lass dir eine neue Einladung geben und wähle erneut „Beitreten“.',
          );
          if ($('leave')) $('leave').textContent = '← Erneut beitreten';
        }
        $('roomStatus')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (status === 'lost' && !room.host) {
        leaveLobby();
        callbacks.lost(reason);
        return;
      }
      if (dialog.open) {
        if (status === 'lost' && room.pending) return message('Ein anderer Gast hat den Raum verlassen.');
        roster();
      } else callbacks.drop(slot);
    },
  });
  return room;
}
export function showLobby(hooks, invite = '', notice = '') {
  callbacks = hooks;
  const start = () => {
    leaveLobby();
    shell(
      'Mehrspieler',
      '<p>Erstelle ein Rennen für bis zu sechs Fahrer. Du hast einen Einladungslink bekommen? Öffne ihn direkt auf deinem Gerät.</p>' +
        '<label for="nick">Dein Name</label><input id="nick" autocomplete="off" maxlength="14" placeholder="Pilot">' +
        '<div class="lane">' +
        button('host', 'Raum erstellen', true) +
        button('join', 'WLAN-Code') +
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
      if ($('answer').disabled) return;
      stopCamera();
      const text = $('codeIn').value;
      const guest = link(false);
      $('answer').disabled = $('codeIn').readOnly = true;
      message('Erzeuge Antwort …', true);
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
        message('Warte auf den Gastgeber …', true);
      } catch (e) {
        if (room === guest) {
          guest.close();
          room = null;
          message(e.message);
          $('answer').disabled = $('codeIn').readOnly = false;
        }
      }
    };
    $('answer').onclick = run;
    reader(run);
  };
  if (invite && typeof invite === 'object') {
    leaveLobby();
    return inviteOnline(invite);
  }
  start();
  if (notice) message(notice);
  if (invite) {
    $('join').classList.add('primary');
    $('host').classList.remove('primary');
    $('join').focus();
    message('Einladung erkannt. Wähle „WLAN-Code“.');
  }
}
const notices = {
  cancel: 'Start abgebrochen. Ihr könnt es im selben Raum noch einmal versuchen.',
  timeout:
    'Ein Gerät ist noch nicht bereit. Lasst LineRacer auf allen Geräten im Vordergrund und startet erneut.',
  graphics: 'Ein Gerät konnte die Strecke nicht anzeigen. Prüft dort WebGL 2 und startet erneut.',
  lost: 'Ein Fahrer hat die Verbindung verloren. Lade ihn vor dem Start erneut ein.',
};
function roster(reason) {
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
          (open < 6
            ? button('internet', 'Online einladen', open === 1) + button('invite', 'WLAN-Code')
            : '') +
          button('launch', 'Rennen starten', open > 1) +
          '</div>'
        : '<p>Verbunden. Der Gastgeber startet das Rennen.</p>'),
    callbacks.home,
  );
  const notice = typeof reason === 'string' && Object.hasOwn(notices, reason);
  if (notice) message(notices[reason]);
  if (!host) return;
  $('launch').disabled = open < 2;
  $('launch').onclick = () => {
    hideLobby();
    callbacks.start();
  };
  if (!notice) {
    if (open === 1) message('Lade einen zweiten Fahrer ein.');
    else message('Verbunden. Wähle „Rennen starten“ oder lade weitere Fahrer ein.');
  }
  if (open < 6) {
    $('invite').onclick = inviteGuest;
    $('internet').onclick = () => inviteOnline(null);
  }
}
export function backToRoom(reason) {
  room.locked = false;
  if (room.host) room.broadcast(room.info({ reason }));
  roster(reason);
}
function inviteOnline(invite) {
  const guest = Boolean(invite);
  const cancel = () => {
    if (guest) return leaveLobby();
    room.cancel();
    roster();
  };
  shell(
    guest ? 'Mitfahren' : 'Online einladen',
    '<p>' +
      (guest
        ? 'Du hast eine Einladung zu einem Rennen erhalten. '
        : 'Erzeuge für jeden Gast einen eigenen Link. ') +
      'Nach deiner Bestätigung helfen PeerJS Cloud und Google STUN beim Verbindungsaufbau. Sie sehen Verbindungsdaten. Die andere Seite kann deine IP-Adresse sehen.</p>' +
      (guest
        ? '<label for="nick">Dein Name</label><input id="nick" autocomplete="off" maxlength="14" placeholder="Gast">'
        : '') +
      '<details><summary>Eigener TURN-Server, falls nötig</summary>' +
      '<p>Nur für diese Verbindung. Zugangsdaten auf jedem Gerät selbst eingeben.</p>' +
      '<label>Adresse<input id="turnURL" placeholder="turns:server.example:5349" autocomplete="off"></label>' +
      '<label>Benutzername<input id="turnUser" autocomplete="off"></label>' +
      '<label>Passwort<input id="turnPass" type="password" autocomplete="off"></label></details>' +
      '<div class="lane">' +
      button('connect', guest ? 'Beitreten' : 'Link erstellen', true) +
      '</div>',
    cancel,
  );
  if (guest) $('nick').value = nick;
  const connect = $('connect');
  connect.onclick = async () => {
    if (connect.disabled) return;
    let turn;
    try {
      turn = extraServer($('turnURL').value.trim(), $('turnUser').value, $('turnPass').value);
    } catch (e) {
      return message(e.message);
    }
    $('turnPass').value = '';
    if (guest) {
      nick = safeName($('nick').value, 'Gast');
      link(false);
    }
    const current = room;
    connect.disabled = true;
    message('Verbindung wird vorbereitet …', true);
    try {
      await current.online(invite, turn, (hash) => {
        if (current !== room || !connect.isConnected) return;
        shell(
          'Link teilen',
          '<p>Schicke den Link privat an einen Gast. Wer ihn zuerst öffnet und beitritt, kann diesen Platz belegen. Lass dieses Fenster offen.</p>' +
            codeCard(),
          cancel,
        );
        showCode(location.origin + location.pathname + '?v=' + version + hash);
        message('Warte auf den Gast …', true);
      });
    } catch (e) {
      if (current !== room || !connect.isConnected) return;
      if (guest) {
        current.close();
        room = null;
      }
      message(e.message);
      connect.disabled = false;
    }
  };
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
      '<p>2. Antwort hier einfügen oder scannen. Die Verbindung startet automatisch.</p>' +
      input +
      '<div class="lane">' +
      button('accept', 'Verbinden', true) +
      scanBtn +
      '</div>',
    cancel,
  );
  $('leave').textContent = '← Zurück zum Startfeld';
  $('accept').disabled = $('copy').disabled = $('scan').disabled = $('imageFile').disabled = true;
  message('Erzeuge Einladung …', true);
  try {
    const code = await host.invite();
    if (host !== room || !host.pending || screen !== 'Einladen') return;
    const base =
      location.protocol === 'https:' ? location.origin + location.pathname + '?v=' + version + '#join=' : '';
    showCode(base + code);
    $('accept').disabled = $('copy').disabled = $('scan').disabled = $('imageFile').disabled = false;
    message('Code nur mit Mitspielern teilen. Er enthält lokale Verbindungsdaten.');
    const accept = $('accept'),
      target = $('codeIn');
    const run = async () => {
      if (accept.disabled || !target.isConnected || !host.pending) return;
      stopCamera();
      accept.disabled = target.readOnly = $('scan').disabled = $('imageFile').disabled = true;
      accept.textContent = 'Verbinde …';
      message('Prüfe Antwort …', true);
      $('roomStatus').scrollIntoView({ block: 'nearest' });
      try {
        await host.accept(target.value);
        if (target.isConnected && host.pending) message('Antwort erkannt. Suche den Gast im WLAN …', true);
      } catch (e) {
        if (target.isConnected && host.pending) {
          accept.disabled = target.readOnly = $('scan').disabled = $('imageFile').disabled = false;
          accept.textContent = 'Verbinden';
          message(e.message);
          target.select();
        }
      }
    };
    accept.onclick = run;
    target.oninput = () => {
      if (target.value.trim().length > 24) run();
    };
    if (matchMedia('(pointer:fine)').matches) target.focus({ preventScroll: true });
    reader(run);
  } catch (e) {
    if (host === room && screen === 'Einladen') {
      host.cancel();
      message(e.message);
      $('accept').textContent = 'Erneut versuchen';
      $('accept').disabled = false;
      $('accept').onclick = inviteGuest;
    }
  }
}
window.addEventListener('pagehide', leaveLobby);
