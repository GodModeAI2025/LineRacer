import * as T from './lib/three.module.min.js';

export function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  draw(c, w, h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function gradient(c, w, h, stops, horizontal = false) {
  const g = c.createLinearGradient(0, 0, horizontal ? w : 0, horizontal ? 0 : h);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}
function grit(c, w, h, seed, strength) {
  const random = seeded(seed);
  const data = c.getImageData(0, 0, w, h);
  for (let i = 0; i < data.data.length; i += 4) {
    const g = strength * (random() + random() - 1);
    for (let n = 0; n < 3; n++) data.data[i + n] += g;
  }
  c.putImageData(data, 0, 0);
}
export function roadTexture() {
  return texture(1024, 1024, (c, w, h) => {
    const rand = seeded(102);
    gradient(
      c,
      w,
      h,
      [
        [0, '#64303c'],
        [0.06, '#462534'],
        [0.13, '#202039'],
        [0.45, '#34334a'],
        [0.5, '#393649'],
        [0.88, '#202039'],
        [0.95, '#49273a'],
        [1, '#67303c'],
      ],
      true,
    );
    for (let i = 0; i < 8600; i++) {
      c.fillStyle = rand() > 0.48 ? '#060d1b25' : '#ece9ff0e';
      c.fillRect(rand() * w, rand() * h, rand() * 3, rand() * 94);
    }
    for (let i = 0; i < 5; i++) {
      const x = 90 + i * 211;
      c.fillStyle = '#15132370';
      c.fillRect(x, 0, 3, h);
      c.fillStyle = '#63647961';
      c.fillRect(x + 3, 0, 1.5, h);
    }
    for (let y = 0; y < 1024; y += 512) {
      c.fillStyle = '#151223';
      c.fillRect(0, y, w, 3);
      c.fillStyle = '#a1adc640';
      c.fillRect(0, y + 3, w, 2);
      for (let x = 60; x < w; x += 84) {
        c.fillStyle = '#101524ac';
        c.fillRect(x, y + 9, 13, 4);
      }
    }
    for (const x of [342, 675]) {
      c.fillStyle = '#eee6f67d';
      c.fillRect(x, 20, 7, 160);
      c.fillRect(x, 532, 7, 160);
    }
    for (let side = 0; side < 2; side++) {
      c.save();
      if (side) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      c.fillStyle = '#101929';
      c.fillRect(0, 0, 55, h);
      c.fillStyle = '#b8aa9d';
      c.fillRect(61, 0, 6, h);
      c.fillStyle = '#ff5a37';
      c.fillRect(51, 0, 5, h);
      for (let y = 0; y < h; y += 64) {
        c.fillStyle = '#e74b58';
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(42, y + 32);
        c.lineTo(42, y + 58);
        c.lineTo(0, y + 26);
        c.fill();
      }
      c.restore();
    }
    grit(c, w, h, 902, 26);
  });
}
export function towerTexture(style) {
  return texture(384, 1024, (c, w, h) => {
    const rand = seeded(306 + style);
    gradient(c, w, h, [
      [0, '#3b2959'],
      [0.32, '#1c2041'],
      [1, '#0e122a'],
    ]);
    for (let y = 0; y < h; y += 16) {
      c.fillStyle = '#101429';
      c.fillRect(0, y, w, 4);
      const bright = rand() < 0.22;
      for (let x = 0; x < w; x += 12) {
        const lit = rand() < (bright ? 0.7 : 0.21) && y > 28;
        c.fillStyle = lit ? ['#ffad73', '#ffeda3', '#7acdff', '#f493c8'][Math.floor(rand() * 4)] : '#6a75b5';
        c.globalAlpha = lit ? 0.23 + rand() * 0.63 : 0.09 + rand() * 0.07;
        c.fillRect(x + 1, y + 4, 10, 9);
        c.globalAlpha = 1;
        if (lit) {
          c.fillStyle = '#0a1234aa';
          c.fillRect(x + 3, y + 8 + rand() * 2, 3, 5);
          if (rand() > 0.6) c.fillRect(x + 6, y + 7, 2, 6);
        }
      }
    }
    gradient(c, w, h, [
      [0, '#230d2400'],
      [0.56, '#09162d40'],
      [1, '#09153686'],
    ]);
    for (let x = 0; x < w; x += 48) {
      c.fillStyle = '#10182ba2';
      c.fillRect(x, 0, 4, h);
      c.fillStyle = '#57648b';
      c.fillRect(x, 0, 1, h);
    }
    const led = ['#ff3169', '#18efff', '#ffc266', '#7b3bff'][style];
    c.shadowBlur = 14;
    c.shadowColor = led;
    c.fillStyle = led;
    for (let i = 0; i < 3; i++) {
      c.fillRect(6 + i * 7, 0, 3, h * (0.42 + 0.2 * i));
      c.fillRect(6, i * 7 + 4, w - 12, 3);
    }
    for (let i = 0; i < 2; i++) c.fillRect(w - 16 + i * 7, h * 0.46, 3, h);
    c.shadowBlur = 0;
    for (let y = 244; y < h; y += 256) {
      c.fillStyle = '#0a122f';
      c.fillRect(0, y, w, 25);
      c.fillStyle = '#54568b';
      c.fillRect(0, y, w, 2);
    }
  });
}
export function softLight() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [s, a] of [
      [0, 1],
      [0.12, 0.73],
      [0.32, 0.32],
      [0.56, 0.105],
      [1, 0],
    ])
      g.addColorStop(s, 'rgba(255,255,255,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
export function arrowsTexture() {
  return texture(256, 512, (c, w, h) => {
    gradient(
      c,
      w,
      h,
      [
        [0, '#51ffff'],
        [0.04, '#008899'],
        [0.5, '#073a66'],
        [0.96, '#008899'],
        [1, '#51ffff'],
      ],
      true,
    );
    c.shadowColor = '#12ffff';
    c.shadowBlur = 23;
    for (let y = 10; y < h; y += 128) {
      c.beginPath();
      c.moveTo(18, y + 53);
      c.lineTo(128, y);
      c.lineTo(238, y + 53);
      c.lineTo(238, y + 106);
      c.lineTo(128, y + 53);
      c.lineTo(18, y + 106);
      c.closePath();
      c.fillStyle = '#70ffff';
      c.fill();
      c.fillStyle = 'white';
      c.fill();
    }
  });
}
export function directionTexture(left) {
  return texture(512, 128, (c, w, h) => {
    c.fillStyle = '#1f1220';
    c.fillRect(0, 0, w, h);
    if (left) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    c.shadowColor = '#ff2e00';
    c.shadowBlur = 18;
    c.fillStyle = '#ffad56';
    for (let i = 0; i < 5; i++) {
      const x = i * 102;
      c.beginPath();
      c.moveTo(x, 9);
      c.lineTo(x + 48, 9);
      c.lineTo(x + 98, 64);
      c.lineTo(x + 48, 119);
      c.lineTo(x, 119);
      c.lineTo(x + 49, 64);
      c.fill();
    }
  });
}
export function bannerTexture(text, alt = false) {
  return texture(1024, 128, (c, w, h) => {
    c.fillStyle = alt ? '#ff5029' : '#11192e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = alt ? '#171224' : '#ff5029';
    c.fillRect(0, 0, w, 5);
    c.fillRect(0, h - 5, w, 5);
    for (let i = 0; i < 10; i++) {
      for (const x of [i * 24, w - (i + 1) * 24]) {
        c.fillStyle = alt ? '#21182a' : '#ff5031';
        c.fillRect(x, 16 + (i % 2) * 24, 24, 24);
        c.fillRect(x, 64 + (i % 2) * 24, 24, 24);
      }
    }
    c.fillStyle = alt ? '#151426' : '#fff4df';
    c.font = 'italic 900 78px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText(text, w / 2, 93, 460);
  });
}
