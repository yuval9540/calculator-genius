/* ציור תעודת "גאון המחשבון" על canvas והורדתה כתמונה. שום מידע לא נשלח או נשמר. */
(function (root) {
  'use strict';
  const WIDTH = 1600, HEIGHT = 1130;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  // data: { name, levelName, date }
  async function draw(canvas, texts, data) {
    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(name).trim();
    const character = await loadImage(ASSETS.character);
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const c = canvas.getContext('2d');
    c.direction = 'rtl';
    c.textAlign = 'center';

    c.fillStyle = color('--surface');
    c.fillRect(0, 0, WIDTH, HEIGHT);
    c.fillStyle = color('--blue');
    c.fillRect(0, 0, WIDTH, 34);
    c.fillRect(0, HEIGHT - 34, WIDTH, 34);
    c.strokeStyle = color('--line');
    c.lineWidth = 4;
    c.strokeRect(56, 90, WIDTH - 112, HEIGHT - 180);

    const text = (value, y, size, weight, ink, maxWidth) => {
      do {
        c.font = `${weight} ${size}px ${color('--font')}`;
        size -= 2;
      } while (c.measureText(value).width > (maxWidth || 1300) && size > 24);
      c.fillStyle = color(ink);
      c.fillText(value, WIDTH / 2, y);
    };
    text(texts.heading, 210, 46, 600, '--text-soft');
    text(texts.title, 340, 124, 700, '--blue-dark');
    text(texts.given, 450, 40, 400, '--text');
    text(data.name, 560, 84, 700, '--text', 1000);
    c.fillStyle = color('--blue');
    c.fillRect(WIDTH / 2 - 330, 596, 660, 4);
    text(texts.body.replace('{level}', data.levelName), 680, 42, 400, '--text');
    text(texts.body2, 740, 42, 400, '--text');

    const h = 330, w = h * character.width / character.height;
    c.drawImage(character, 120, HEIGHT - 110 - h, w, h);
    c.font = `600 34px ${color('--font')}`;
    c.fillStyle = color('--text');
    c.fillText(texts.signature, 120 + w / 2, HEIGHT - 120 - h);
    c.fillText(texts.date, WIDTH - 300, HEIGHT - 190);
    c.font = `400 34px ${color('--font')}`;
    c.fillText(data.date, WIDTH - 300, HEIGHT - 145);
  }

  function download(canvas, fileName) {
    canvas.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    }, 'image/png');
  }

  root.Certificate = { draw, download };
})(window);
