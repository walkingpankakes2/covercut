'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas');
const output = canvas.getContext('2d');
const buffer = document.createElement('canvas');
const paint = buffer.getContext('2d');
const defaults = { style: 'sticker', theme: 0, color: 0, strength: 28, label: '' };
const titleCase = word => word[0].toUpperCase() + word.slice(1);
const clamp = (x, min, max) => Math.min(Math.max(x, min), max);

const example = sampleOrder();
let media = {
  source: example, name: 'order-receipt.png', type: 'sample',
  items: [
    { ...defaults, x: 74, y: 548, w: 285, h: 69 },
    { ...defaults, style: 'blur', x: 651, y: 544, w: 374, h: 114 }
  ],
  undo: [], redo: [], locked: false
};
let selected = -1;
let tool = { ...defaults };
let drag = null;
let recording = null;
let loading = false;
let resultUrl;
const editable = () => !media.locked && !recording && !loading;

function message(text = '', link = false) {
  $('status').textContent = text;
  $('notice').hidden = !text;
  $('save').hidden = !link;
}
$('dismiss').onclick = () => message();

function now() {
  return media.type === 'video' ? media.source.currentTime : 0;
}
function currentBox(item) {
  return CoverGeometry.at(item, now());
}
function pauseForEdit() {
  if (media.type === 'video') media.source.pause();
}
function moveBox(item, box) {
  if (item.keys?.length) CoverGeometry.setPoint(item, now(), box);
  else Object.assign(item, CoverGeometry.rect(box));
}
function draw(time = now()) {
  // A captured canvas only receives the final composited frame.
  paint.clearRect(0, 0, buffer.width, buffer.height);
  paint.drawImage(media.source, 0, 0, buffer.width, buffer.height);
  for (const item of media.items) paintCover(paint, item.keys ? { ...item, ...CoverGeometry.at(item, time) } : item);
  output.globalCompositeOperation = 'copy';
  output.drawImage(buffer, 0, 0);
}

function outline() {
  const box = $('selection');
  const item = media.items[selected] && currentBox(media.items[selected]);
  box.hidden = !item || !editable();
  if (box.hidden) return;
  for (const key of ['x','y','w','h']) {
    const field = $('pos-' + key);
    if (document.activeElement !== field) field.value = Math.round(item[key]);
  }
  const sx = canvas.clientWidth / canvas.width, sy = canvas.clientHeight / canvas.height;
  Object.assign(box.style, {
    left: (canvas.offsetLeft + sx * item.x) + 'px', top: (canvas.offsetTop + sy * item.y) + 'px',
    width: sx * item.w + 'px', height: sy * item.h + 'px'
  });
}

function installMedia(next) {
  media = next;
  selected = -1;
  drag = null;
  const src = media.source;
  buffer.width = canvas.width = src.videoWidth || src.naturalWidth || src.width;
  buffer.height = canvas.height = src.videoHeight || src.naturalHeight || src.height;
  $('filename').querySelector('span').textContent = media.type === 'image' ? 'Imported image' :
    media.type === 'video' ? 'Imported video' : media.name;
  $('size').textContent = canvas.width + ' × ' + canvas.height;
  $('sample').hidden = media.type !== 'sample';
  $('playback').hidden = media.type !== 'video';
  $('audio').checked = false;
  $('sound').checked = media.sound !== false;
  $('stage').classList.remove('magnified');
  $('surface').style.removeProperty('width');
  $('fit').textContent = 'Fit';
  $('surface').dataset.zoom = 1;
  $('smaller').disabled = true;
  $('larger').disabled = false;
  update();
}

function controls() {
  const live = media.type === 'live';
  const video = media.type === 'video';
  const busy = Boolean(recording) || loading;
  const frozen = !editable();
  for (const id of ['live', 'import', 'export']) {
    $(id).hidden = live || !!recording;
    $(id).disabled = busy;
  }
  $('export').replaceChildren(icon('download'), video ? 'Export video' : 'Export PNG');
  $('end').hidden = $('record').hidden = !live || busy;
  $('record').disabled = media.items.length === 0;
  $('stop').hidden = !recording;
  $('stop').replaceChildren(icon('stop'), live ? 'Stop & save' : 'Cancel export');
  $('include').hidden = !live || !media.stream?.getAudioTracks().length;
  $('audio').disabled = $('seek').disabled = $('play').disabled = busy;
  $('undo').disabled = frozen || !media.undo.length;
  $('redo').disabled = frozen || !media.redo.length;
  $('lock').disabled = busy || !media.items.length;
  $('lock').replaceChildren(icon(media.locked ? 'unlock' : 'lock'), media.locked ? 'Unlock' : 'Lock');
  $('new').disabled = frozen;
  $('copy').hidden = video || live || !!recording;
  $('copy').disabled = busy || !media.items.length;
  $('reuse').hidden = live || !!recording;
  $('reuse').disabled = busy;
  $('export').disabled = busy || !media.items.length;
  $('clip-sound').hidden = !video;
  $('sound').disabled = busy;
  $('geometry').hidden = selected < 0;
  $('motion').hidden = !video || selected < 0;
  const soft = media.items.filter(item => ['blur','pixel'].includes(item.style)).length;
  const moving = media.items.filter(item => item.keys?.length).length;
  $('solid').hidden = !soft || frozen;
  $('audit').classList.toggle('warn', !!soft || !media.items.length);
  $('review').querySelector('span').textContent =
    !media.items.length ? 'Add a cover before exporting or recording.' :
    soft ? (soft === 1 ? 'One cover retains' : soft + ' covers retain') + ' image detail. Use solid blocks for sensitive data.' :
    moving ? 'Review the full path of each moving cover before sharing.' :
    'All covers are opaque. Check their placement before sharing.';
  $('options').disabled = frozen;
  $('tool-title').textContent = selected === -1 ? 'Cover tools' : 'Edit cover';
  $('count').textContent = media.items.length;
  $('hint').querySelector('span').textContent = live ? 'Fixed positions. Keep the shared view still and Studio visible.' :
    media.locked ? 'Covers locked.' : video ? 'Select a cover to mark its position over time.' : 'Drag to cover. Click a cover to edit it.';
  $('filehint').hidden = live || busy;
  const current = media.items[selected] || tool;
  for (const button of document.querySelectorAll('[data-style]')) {
    button.setAttribute('aria-pressed', current.style === button.dataset.style);
  }
  $('blur').hidden = !['pixel','blur'].includes(current.style);
  $('strength-name').textContent = current.style === 'pixel' ? 'Pixel size' : 'Blur strength';
  $('fixed').disabled = !current.keys?.length;
  $('points').replaceChildren();
  for (const point of current.keys || []) {
    const jump = document.createElement('button');
    jump.textContent = point.t.toFixed(3) + 's';
    jump.setAttribute('aria-label', 'Jump to ' + jump.textContent);
    jump.onclick = () => { pauseForEdit(); media.source.currentTime = point.t; };
    const remove = document.createElement('button');
    remove.setAttribute('aria-label', 'Remove point at ' + jump.textContent);
    remove.append(icon('close'));
    remove.onclick = () => {
      if (!editable()) return;
      pauseForEdit();
      checkpoint();
      const box = currentBox(current);
      current.keys = current.keys.filter(p => p !== point);
      if (!current.keys.length) { delete current.keys; Object.assign(current, box); }
      update();
      $('mark').focus();
    };
    const pair = document.createElement('div');
    pair.append(jump, remove);
    $('points').append(pair);
  }
  $('stickers').hidden = current.style !== 'sticker';
  $('block').hidden = current.style !== 'block';
  for (const button of $('catalog').children) button.setAttribute('aria-pressed', current.theme === +button.value);
  for (const button of $('blockcolors').children) button.setAttribute('aria-pressed', current.color === +button.value);
  $('strength').value = current.strength;
  $('amount').textContent = current.strength;
  if ($('label').value !== current.label) $('label').value = current.label;
  $('list').replaceChildren();
  if (!media.items.length) {
    const empty = document.createElement('p');
    empty.className = 'small';
    empty.textContent = 'Drag over a detail to hide it.';
    $('list').append(empty);
  }
  media.items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'entry' + (selected === index ? ' active' : '');
    const pick = document.createElement('button');
    pick.className = 'ghost';
    const swatch = document.createElement('i');
    swatch.className = 'swatch';
    swatch.style.background = ['blur','pixel'].includes(item.style) ?
      'linear-gradient(125deg,#dfdce7,#696676,#eff0ff)' :
      item.style === 'block' ? blocks[item.color] : Covercut.colors[item.theme];
    const label = document.createElement('span');
    label.textContent = item.style === 'sticker' ? item.label.trim() || Covercut.labels[item.theme] : titleCase(item.style);
    if (item.keys?.length) label.textContent += ' · ' + item.keys.length + ' pts';
    pick.setAttribute('aria-label', 'Edit cover ' + (index + 1) + ', ' + label.textContent);
    pick.setAttribute('aria-pressed', selected === index);
    pick.append(swatch, label);
    pick.onclick = () => { pauseForEdit(); selected = index; update(); canvas.focus({ preventScroll: true }); };
    const remove = document.createElement('button');
    remove.className = 'ghost';
    remove.setAttribute('aria-label', 'Remove cover ' + (index + 1));
    remove.append(icon('close'));
    remove.onclick = () => dropCover(index);
    pick.disabled = remove.disabled = frozen;
    row.append(pick, remove);
    $('list').append(row);
  });
}

function update() {
  draw();
  outline();
  controls();
}

function checkpoint(previous = structuredClone(media.items)) {
  media.undo.push(previous);
  if (media.undo.length > 80) media.undo.shift();
  media.redo.length = 0;
}

function travel(from, to) {
  if (!editable() || drag || !from.length) return;
  to.push(media.items);
  media.items = from.pop();
  selected = -1;
  update();
}

function dropCover(index) {
  if (!editable() || drag || !media.items[index]) return;
  checkpoint();
  media.items.splice(index, 1);
  $('announcement').textContent = 'Removed cover ' + (index + 1);
  selected = -1;
  update();
}

function configure(values) {
  if (!editable() || drag) return;
  if (selected !== -1) {
    checkpoint();
    Object.assign(media.items[selected], values);
  }
  Object.assign(tool, values);
  update();
}

$('undo').onclick = () => travel(media.undo, media.redo);
$('redo').onclick = () => travel(media.redo, media.undo);
function addBox(duplicate = false) {
  if (!editable() || drag || (duplicate && selected < 0)) return;
  pauseForEdit();
  const width = canvas.width, height = canvas.height;
  const w = Math.max(1, Math.round(width * .26)), h = Math.max(1, Math.round(height * .11));
  let item = { ...tool, x: Math.floor((width - w)/2), y: Math.floor((height - h)/2), w, h };
  if (duplicate) {
    const previous = media.items[selected];
    item = { ...previous, ...currentBox(previous) };
    delete item.keys;
    item.x = Math.min(width - item.w, item.x + 14);
    item.y = Math.min(height - item.h, item.y + 14);
  }
  checkpoint();
  selected = media.items.push(item) - 1;
  update();
  canvas.focus({ preventScroll: true });
  $('announcement').textContent = 'Cover ' + (selected + 1) + ' selected. Use arrows to move and Alt plus arrows to resize.';
}
$('new').onclick = () => addBox();
$('duplicate').onclick = () => addBox(true);
$('done').onclick = () => { cancelDrag(); selected = -1; update(); canvas.focus({ preventScroll: true }); };
$('lock').onclick = () => {
  cancelDrag();
  media.locked = !media.locked;
  selected = -1;
  update();
};
$('strength').oninput = event => configure({ strength: +event.target.value });
$('label').oninput = event => configure({ label: event.target.value });
for (const button of document.querySelectorAll('[data-style]')) {
  button.onclick = () => configure({ style: button.dataset.style });
}
Covercut.labels.forEach((title, theme) => {
  const button = document.createElement('button');
  button.value = theme;
  const sample = document.createElement('strong');
  sample.textContent = title;
  sample.style.background = Covercut.colors[theme];
  button.append(sample);
  button.onclick = () => configure({ theme, label: '' });
  $('catalog').append(button);
});
blocks.forEach((shade, color) => {
  const button = document.createElement('button');
  button.value = color;
  button.style.setProperty('--swatch', shade);
  button.setAttribute('aria-label', ['Ink', 'White', 'Lilac', 'Orange', 'Mint'][color]);
  button.onclick = () => configure({ color });
  $('blockcolors').append(button);
});

function position(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = canvas.width / rect.width;
  return { x: clamp((event.clientX - rect.left) * scale, 0, canvas.width),
    y: clamp((event.clientY - rect.top) * canvas.height / rect.height, 0, canvas.height), scale };
}
function hit(point) {
  const { x, y, scale } = point;
  const current = media.items[selected] && currentBox(media.items[selected]);
  if (current) {
    for (const cx of [current.x, current.x + current.w]) {
      for (const cy of [current.y, current.y + current.h]) {
        if (Math.hypot(x - cx, y - cy) < 11 * scale) {
          return { type: 'size', index: selected, x: 2 * current.x + current.w - cx, y: 2 * current.y + current.h - cy };
        }
      }
    }
  }
  const index = media.items.findLastIndex(item => {
    const r = currentBox(item);
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  });
  return { type: index < 0 ? 'create' : 'move', index, x, y };
}

canvas.onpointerdown = event => {
  if (event.button !== 0 || !editable() || drag) return;
  pauseForEdit();
  canvas.focus({ preventScroll: true });
  const handle = hit(position(event));
  drag = { ...handle, original: structuredClone(media.items), id: event.pointerId };
  canvas.setPointerCapture(event.pointerId);
  selected = handle.index;
  if (selected === -1) {
    selected = media.items.length;
    media.items.push({ ...tool, x: handle.x, y: handle.y, w: 0, h: 0 });
  }
  outline();
};
function movePointer(event) {
  const point = position(event);
  if (!drag) {
    const type = hit(point).type;
    canvas.style.cursor = !editable() ? 'default' : type === 'size' ? 'nwse-resize' : type === 'move' ? 'move' : 'crosshair';
    return;
  }
  if (drag.id !== event.pointerId) return;
  const item = currentBox(media.items[selected]);
  if (drag.type === 'move') {
    if (point.x === drag.x && point.y === drag.y && !drag.moved) return;
    drag.moved = true;
    const start = currentBox(drag.original[selected]);
    item.x = clamp(start.x + point.x - drag.x, 0, canvas.width - item.w);
    item.y = clamp(start.y + point.y - drag.y, 0, canvas.height - item.h);
  } else {
    item.x = Math.min(drag.x, point.x);
    item.y = Math.min(drag.y, point.y);
    item.w = Math.abs(drag.x - point.x);
    item.h = Math.abs(drag.y - point.y);
  }
  moveBox(media.items[selected], item);
  draw();
  outline();
}
canvas.onpointermove = movePointer;
function cancelDrag() {
  if (!drag) return;
  media.items = drag.original;
  drag = null;
  selected = -1;
  update();
}
canvas.onpointercancel = cancelDrag;
canvas.onlostpointercapture = cancelDrag;
canvas.onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return;
  movePointer(event);
  const item = media.items[selected];
  if (currentBox(item).w < 2 || currentBox(item).h < 2) return cancelDrag();
  if (JSON.stringify(item) !== JSON.stringify(drag.original[selected])) checkpoint(drag.original);
  drag = null;
  update();
};
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || event.target.matches('input,textarea,select')) return;
  if (event.code === 'Space' && event.target === canvas && media.type === 'video') {
    event.preventDefault();
    $('play').click();
    return;
  }
  if (!editable()) return;
  if (event.key === 'Escape') {
    if (drag) cancelDrag();
    else $('done').click();
    return;
  }
  if (drag) return;
  if (event.ctrlKey || event.metaKey) {
    if (event.key.toLowerCase() === 'z') {
      event.preventDefault();
      $(event.shiftKey ? 'redo' : 'undo').click();
    }
    return;
  }
  if (event.key === 'n' && !event.repeat) return addBox();
  if (selected < 0) return;
  if (event.key === 'd' && !event.repeat) return addBox(true);
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    return dropCover(selected);
  }
  const vector = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
  if (vector) {
    event.preventDefault();
    pauseForEdit();
    const item = media.items[selected], box = currentBox(item);
    checkpoint();
    const step = event.shiftKey ? 10 : 1;
    if (event.altKey) {
      box.w = clamp(box.w + step * vector[0], 1, canvas.width - box.x);
      box.h = clamp(box.h + step * vector[1], 1, canvas.height - box.y);
    } else {
      box.x = clamp(box.x + step * vector[0], 0, canvas.width - box.w);
      box.y = clamp(box.y + step * vector[1], 0, canvas.height - box.h);
    }
    moveBox(item, box);
    update();
    $('announcement').textContent = 'Left, top, width, height in pixels. ' +
      [box.x,box.y,box.w,box.h].map(Math.round).join(', ');
  }
});
installMedia(media);
