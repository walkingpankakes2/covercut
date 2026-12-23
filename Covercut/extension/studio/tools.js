'use strict';
for (const key of ['x','y','w','h']) {
  const field = $('pos-' + key);
  field.onchange = () => {
    if (!editable() || selected < 0 || drag) return;
    pauseForEdit();
    const item = media.items[selected], box = currentBox(item);
    const max = { x: canvas.width - box.w, y: canvas.height - box.h, w: canvas.width - box.x, h: canvas.height - box.y };
    if (Number.isFinite(field.valueAsNumber)) {
      checkpoint();
      box[key] = clamp(Math.round(field.valueAsNumber), +field.min, max[key]);
      moveBox(item, box);
      update();
    }
    field.value = Math.round(box[key]);
  };
}
$('mark').onclick = () => {
  if (!editable() || selected < 0 || media.type !== 'video') return;
  pauseForEdit();
  const item = media.items[selected];
  checkpoint();
  CoverGeometry.setPoint(item, now(), currentBox(item));
  update();
};
$('fixed').onclick = () => {
  if (!editable() || selected < 0 || media.type !== 'video') return;
  pauseForEdit();
  checkpoint();
  const item = media.items[selected];
  Object.assign(item, currentBox(item));
  delete item.keys;
  update();
};
function opaque(item) {
  return ['blur', 'pixel'].includes(item.style) ? { ...item, style: 'block', color: 0 } : item;
}
$('solid').onclick = () => {
  if (!editable() || drag) return;
  checkpoint();
  media.items = media.items.map(opaque);
  update();
  canvas.focus({ preventScroll: true });
};
$('sound').onchange = () => { media.sound = $('sound').checked; };
$('copy').onclick = async () => {
  if (!idle() || !media.items.length) return;
  try {
    draw();
    const data = new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject()));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': data })]);
    message('Covered image copied to your clipboard.');
  } catch { message('Clipboard access is unavailable here. Choose Export PNG instead.'); }
};
function zoom(delta) {
  const stage = $('stage'), surface = $('surface');
  const current = parseFloat(surface.dataset.zoom || 1);
  const old = stage.classList.contains('magnified') ? current : 1;
  const next = delta ? clamp(old + delta, 1, 4) : 1;
  const cx = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
  const cy = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
  const fitWidth = canvas.clientWidth / old;
  surface.dataset.zoom = next;
  stage.classList.toggle('magnified', next !== 1);
  surface.style.width = next === 1 ? '' : Math.round(fitWidth * next) + 'px';
  stage.scrollLeft = cx * stage.scrollWidth - stage.clientWidth / 2;
  stage.scrollTop = cy * stage.scrollHeight - stage.clientHeight / 2;
  $('fit').textContent = next === 1 ? 'Fit' : next + '×';
  $('smaller').disabled = next === 1;
  $('larger').disabled = next === 4;
  outline();
}
$('larger').onclick = () => zoom(.5);
$('smaller').onclick = () => zoom(-.5);
$('fit').onclick = () => zoom(0);
window.addEventListener('resize', () => {
  if ($('stage').classList.contains('magnified')) zoom(0);
  else outline();
});
if (typeof ResizeObserver === 'function') new ResizeObserver(outline).observe(canvas);
function theme(dark) {
  document.body.classList.toggle('night', dark);
  $('theme').setAttribute('aria-pressed', dark);
  $('theme').replaceChildren(icon(dark ? 'sun' : 'moon'));
}
theme(matchMedia('(prefers-color-scheme: dark)').matches);
$('theme').onclick = () => theme(!document.body.classList.contains('night'));
$('guide').onclick = () => $('help-dialog').showModal();
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();

$('reuse').onclick = () => {
  if (!idle()) return;
  pauseForEdit();
  const moving = media.items.some(i => i.keys?.length);
  $('layout-info').textContent = moving ? 'Make moving covers fixed to save the layout.' :
    !media.items.length ? 'Add a cover first or load an existing layout.' :
    'Current size ' + canvas.width + ' × ' + canvas.height + ' px';
  $('save-layout').disabled = !media.items.length || moving || media.items.length > 200;
  $('load-layout').disabled = !editable();
  $('batch').disabled = !media.items.length || moving || media.type === 'video';
  $('layout-dialog').showModal();
};
$('save-layout').onclick = () => {
  const data = CoverGeometry.layout(media.items, canvas.width, canvas.height);
  $('layout-dialog').close();
  saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'covercut-layout.json');
};
$('load-layout').onclick = () => $('layout-file').click();
$('layout-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file || !editable()) return;
  const original = media;
  try {
    if (file.size > 64000) throw new Error('Choose a smaller layout file.');
    const text = await file.text();
    const boxes = CoverGeometry.readLayout(JSON.parse(text), canvas.width, canvas.height);
    if (!editable() || media !== original || !$('layout-dialog').open) return;
    checkpoint();
    media.items.push(...boxes.map(box => ({ ...defaults, style: 'block', ...box })));
    selected = -1;
    update();
    $('layout-dialog').close();
    message('Layout applied. Check the placement of every block.');
  } catch (error) {
    $('layout-info').textContent = error instanceof SyntaxError ? 'Choose a valid Covercut layout.' : error.message;
  }
};

let batch;
const preview = $('batch-preview');
$('batch').onclick = () => $('batch-files').click();
$('batch-files').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (!files.length || !idle()) return;
  if (files.length > 20 || files.length * canvas.width * canvas.height > 60000000 ||
      files.some(f => !/^image\/(png|jpeg|webp|avif)$/i.test(f.type) || f.size > 40000000)) {
    $('layout-info').textContent = 'Use up to 20 PNG, JPEG, WebP or AVIF images, 40 MB each and 60 megapixels total.';
    return;
  }
  batch = { files, outputs: [], covers: structuredClone(media.items.map(opaque)) };
  $('layout-dialog').close();
  $('batch-dialog').showModal();
  review(batch);
};
$('batch-dialog').onclose = () => {
  batch = null;
  preview.width = preview.height = 1;
};
async function review(job) {
  const index = job.outputs.length;
  const remaining = job.files.length - index;
  $('batch-next').disabled = true;
  $('batch-status').textContent = 'Preparing image ' + (index + 1) + '…';
  preview.hidden = true;
  let image;
  try {
    image = await createImageBitmap(job.files[index]);
    if (job !== batch || !$('batch-dialog').open) return;
    if (image.width !== canvas.width || image.height !== canvas.height) throw new Error('size');
    preview.width = image.width;
    preview.height = image.height;
    const context = preview.getContext('2d');
    context.drawImage(image, 0, 0);
    for (const cover of job.covers) paintCover(context, cover);
    $('batch-status').textContent = 'Image ' + (index + 1) + ' of ' + job.files.length;
    preview.hidden = false;
    $('batch-next').textContent = remaining === 1 ? 'Approve & download ZIP' : 'Approve & next';
    $('batch-next').disabled = false;
  } catch (error) {
    if (job === batch) $('batch-status').textContent = 'Image ' + (index + 1) +
      (error.message === 'size' ? ' has a different size. Select matching images.' : ' could not be decoded. Choose a different image.');
  } finally { image?.close(); }
}
$('batch-next').onclick = async () => {
  const job = batch;
  if (!job) return;
  $('batch-next').disabled = true;
  try {
    const png = await new Promise(resolve => preview.toBlob(resolve, 'image/png'));
    if (job !== batch || !$('batch-dialog').open) return;
    if (!png?.size) throw new Error('Could not export this image.');
    job.outputs.push(png);
    if (job.outputs.length < job.files.length) return review(job);
    $('batch-status').textContent = 'Preparing your ZIP…';
    const zip = await covercutZip(job.outputs);
    if (job !== batch || !$('batch-dialog').open) return;
    $('batch-dialog').close();
    saveFile(zip, 'covercut-images.zip');
  } catch {
    if (job === batch) $('batch-status').textContent = 'Export failed. Try a smaller set of images.';
  }
};
