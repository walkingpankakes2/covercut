'use strict';
const blocks = ['#1d1b20', '#ffffff', '#b69ae8', '#ff693e', '#8dc7ae'];
const ink = '#1c1b20';

function sampleOrder() {
  const page = document.createElement('canvas');
  page.width = 1280;
  page.height = 800;
  const g = page.getContext('2d');
  function text(str, x, y, size, weight = 500, color = ink, face = 'Arial, "Liberation Sans", sans-serif') {
    g.font = weight + ' ' + size + 'px ' + face;
    g.fillStyle = color;
    g.fillText(str, x, y);
  }
  function line(x1, y1, x2, y2, width = 2, color = '#d5d4ce') {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function shape(path, fill, stroke = ink, width = 5) {
    const p = new Path2D(path);
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.strokeStyle = stroke;
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (width) g.stroke(p);
  }
  g.fillStyle = '#fffef9';
  g.fillRect(0, 0, page.width, page.height);
  // A fictional receipt doubles as the first editable canvas.
  g.save();
  g.translate(76, 57);
  shape('M0 10 23 0 46 10 46 34 23 47 0 34Z', '#ff673b', ink, 3.5);
  shape('M0 10 23 22 46 10M23 22V47M12 5 35 17V27', null, ink, 3);
  g.restore();
  text('Parcel Club', 138, 97, 44, 800);
  text('ORDER RECEIPT', 1002, 91, 24, 600, '#504e55', 'monospace');
  line(76, 144, 1204, 144);
  g.letterSpacing = '-4px';
  text('It’s on the way!', 72, 300, 91, 800);
  g.letterSpacing = '0px';
  text('Your package has shipped. Thanks for your order!', 78, 368, 30, 400, '#53515a');
  g.save();
  g.translate(995, 305);
  g.rotate(-0.12);
  g.fillStyle = '#ddccfa';
  g.beginPath();
  g.ellipse(6, 8, 201, 111, -.14, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.setLineDash([9, 10]);
  shape('M-236 60C-57 71-165-104-202-17C-212 54 210-1 214-103', null, ink, 3);
  g.restore();
  shape('M-93 -62 12 -109 111 -52 94 61-16 108-110 48Z', '#ff834f');
  shape('M-93 -62 12 -109 111 -52 0 -7Z', '#ffb17a');
  shape('M0 -7 111 -52 94 61-16 108Z', '#ef6034');
  shape('M-57 -78 -20 -95 76 -38 70 3 62 1 54 10 47 6 36 16 42 -26Z', '#fff0bd', ink, 4);
  line(0, -7, -16, 108, 5, ink);
  g.lineCap = 'round';
  line(-76, -6, -78, 5, 7, ink);
  line(-36, 16, -38, 27, 7, ink);
  shape('M-87 17Q-78 54-48 40', null, ink, 6);
  line(8, 65, 38, 53, 5, ink);
  line(6, 76, 36, 64, 5, ink);
  g.restore();
  line(76, 461, 1204, 461);
  text('Order number', 77, 530, 29, 600, '#5d5a62');
  text('Delivery address', 664, 530, 29, 600, '#5d5a62');
  text('#PC-20842', 77, 599, 40, 700);
  text('12 Example Lane', 664, 592, 36);
  text('Sample City, 01234', 664, 639, 36);
  line(76, 685, 1204, 685);
  text('Tracked delivery', 77, 753, 29, 600);
  for (let x = 945, i = 0; x < 1200; i++) {
    const width = [4, 2, 5, 8, 2, 4, 3][i % 7];
    line(x, 719, x, 764, width, ink);
    x += width + 3 + (i % 3);
  }
  return page;
}

const patch = document.createElement('canvas');
const patchContext = patch.getContext('2d');
function paintCover(context, item) {
  // Always round outwards so the crop edge contains no half-covered pixels.
  const x = Math.floor(item.x);
  const y = Math.floor(item.y);
  const w = Math.ceil(item.x + item.w) - x;
  const h = Math.ceil(item.y + item.h) - y;
  if (w < 1 || h < 1) return;
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  if (item.style === 'blur' || item.style === 'pixel') {
    const scale = Math.max(2, item.strength * context.canvas.width / 1050);
    const smallWidth = Math.max(1, Math.floor(w / scale));
    const smallHeight = Math.max(1, Math.floor(h / scale));
    if (patch.width !== smallWidth || patch.height !== smallHeight) {
      patch.width = smallWidth;
      patch.height = smallHeight;
    }
    patchContext.clearRect(0, 0, smallWidth, smallHeight);
    patchContext.imageSmoothingQuality = 'high';
    patchContext.drawImage(context.canvas, x, y, w, h, 0, 0, smallWidth, smallHeight);
    context.clearRect(x, y, w, h);
    context.imageSmoothingEnabled = item.style !== 'pixel';
    context.imageSmoothingQuality = 'high';
    context.drawImage(patch, x, y, w, h);
  } else if (item.style === 'block') {
    context.fillStyle = blocks[item.color];
    context.fillRect(x, y, w, h);
  } else {
    context.fillStyle = Covercut.colors[item.theme];
    context.fillRect(x, y, w, h);
    context.lineWidth = Math.max(2, h * 0.095);
    context.strokeStyle = ink;
    context.strokeRect(x, y, w, h);
    const title = item.label.trim() || Covercut.labels[item.theme];
    context.fillStyle = ink;
    context.font = 'italic 900 100px Arial, "Liberation Sans", sans-serif';
    const size = Math.min(h * 0.72, w * 80 / Math.max(1, context.measureText(title).width));
    context.font = 'italic 900 ' + size + 'px Arial, "Liberation Sans", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(title, x + w / 2, y + h * 0.54);
  }
  context.restore();
}
