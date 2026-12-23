'use strict';
const fixture = document.getElementById('fixture');
const report = document.getElementById('report');
const frame = document.querySelector('iframe');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const act = covercutPage.run;
let passed = 0;
function check(name, value) {
  if (!value) throw new Error(name);
  report.textContent += '\n✓ ' + name;
  passed++;
}
function select(a, start, b = a, end = b.length) {
  const range = document.createRange();
  range.setStart(a, start);
  range.setEnd(b, end);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
}
async function testPage() {
  fixture.innerHTML = '<p>Order #<b>AC</b>-182 done.</p><p>12 Example Lane<br>Suite 4</p>';
  const [order, address] = fixture.children;
  select(order.firstChild, 6, order.lastChild, 4);
  check('Reject changed selections', !act('cover', {}, 'different').ok && order.textContent.includes('182'));
  check('Multi-node blur removes source', act('cover', {}, '#AC-182').ok &&
    !order.innerHTML.includes('AC') && !order.innerHTML.includes('182') && order.textContent === 'Order  done.');
  order.querySelector('b').textContent = 'AC';
  await wait(20);
  check('Recover after a partial redraw of a formatted ID', !order.textContent.includes('AC') &&
    act('status').count === 1 && !act('status').missing);
  select(address.firstChild, 0, address.lastChild);
  check('Multiline sticker', act('cover', { style: 'sticker' }).count === 2 &&
    !address.textContent.includes('Example') && address.textContent.includes('PRIVATE'));
  check('Lock prevents undo and clear', act('lock').locked && !act('undo').ok && !act('clear').ok);
  act('lock');
  check('Independent undo', act('undo').count === 1 && address.textContent.includes('Suite 4'));
  check('Redo a multiline address', act('redo').count === 2 && !address.textContent.includes('Suite 4'));
  act('clear');
  check('Formatting survives restore', order.querySelector('b').textContent === 'AC' &&
    order.textContent === 'Order #AC-182 done.' && address.querySelector('br'));
  fixture.innerHTML = '<p>T-290 and T-290</p><p>T-<b>290</b></p><textarea>T-290</textarea>';
  const first = fixture.firstElementChild;
  select(first.firstChild, 0, first.firstChild, 5);
  check('Repeat matching across tags and in one node', act('cover', { style: 'block', repeats: true }).count === 3);
  check('Editable value left intact', fixture.querySelector('textarea').value === 'T-290');
  first.textContent = 'Refreshed T-290';
  const extra = document.createElement('p');
  extra.textContent = 'T-290';
  fixture.append(extra);
  await wait(20);
  check('Reapply after replacements and insertions', !first.textContent.includes('T-290') &&
    !extra.textContent.includes('T-290') && act('status').count === 3);
  act('clear');
  check('Undo restores new page content', first.textContent === 'Refreshed T-290');
  fixture.innerHTML = '<p>1T5-XX</p><p>1T5-XX</p>';
  select(fixture.firstChild.firstChild, 0);
  act('cover');
  fixture.firstChild.outerHTML = '<p>1T5-XX</p>';
  await wait(20);
  check('Local remask stays scoped', !fixture.firstChild.textContent && fixture.lastChild.textContent === '1T5-XX');
  fixture.firstChild.textContent = 'Different order';
  await wait(20);
  check('Detect a missing target', act('status').missing === 1);
  act('clear');
  check('Stale undo cannot overwrite new text', fixture.firstChild.textContent === 'Different order');
  fixture.innerHTML = '<p>Copy A-751 / Copy A-751</p>';
  const row = fixture.firstChild;
  select(row.firstChild, 18);
  act('cover', { style: 'block' });
  act('undo');
  act('redo');
  check('Redo covers exactly the second occurrence', row.textContent === 'Copy A-751 / Copy ');
  act('clear');
  fixture.innerHTML = '<p>Hi 🇫🇷</p><p>Rue de l’Été</p>';
  const unicode = fixture.lastChild;
  select(unicode.firstChild, 0);
  act('cover', { style: 'blur', repeats: true });
  const copy = document.createElement('span');
  copy.textContent = 'Rue de l’Été';
  fixture.firstChild.append(copy);
  await wait(20);
  check('Detect a new matching address in another paragraph', !copy.textContent && act('status').count === 2);
  act('clear');
  check('Keep multilingual text intact on undo', unicode.textContent === 'Rue de l’Été' && copy.textContent === 'Rue de l’Été');
  fixture.innerHTML = '<div contenteditable>leave me alone</div>';
  select(fixture.firstChild.firstChild, 0);
  check('Reject editable regions', !act('cover').ok && fixture.textContent === 'leave me alone');
  fixture.innerHTML = '<p>Contact <b>alex</b>@example.org &amp; +33 6 12 34 56 78</p><p>Order PC-808</p>';
  const filter = { email: true, phone: true, words: 'pc-808' };
  const counted = act('scan', {}, filter);
  check('Count matches without returning text', counted.found === 3 && !JSON.stringify(counted).includes('alex'));
  check('Cover categories as one edit', act('quick', { style: 'block' }, filter).count === 3 &&
    !/alex|33 6|PC-808/.test(fixture.textContent));
  fixture.lastChild.textContent = 'New contact pat@example.org';
  await wait(20);
  check('New email is covered after redraw', !fixture.textContent.includes('pat@'));
  check('Undo a full scan', !act('undo').count && fixture.textContent.includes('alex@example.org'));
  act('clear');
  fixture.replaceChildren();
}

async function testStudio() {
  const win = frame.contentWindow;
  const get = id => frame.contentDocument.getElementById(id);
  const surface = get('canvas');
  const raw = document.createElement('canvas');
  raw.width = 480;
  raw.height = 270;
  const pen = raw.getContext('2d');
  function paint() {
    pen.fillStyle = '#ff0000';
    pen.fillRect(0, 0, 480, 270);
    pen.fillStyle = '#ffffff';
    pen.fillText(String(performance.now()), 250, 200);
  }
  paint();
  // No real prompt, screen access or download during test runs.
  const share = win.navigator.mediaDevices.getDisplayMedia;
  const click = win.HTMLAnchorElement.prototype.click;
  const timer = setInterval(paint, 45);
  win.HTMLAnchorElement.prototype.click = () => {};
  win.navigator.mediaDevices.getDisplayMedia = async () => raw.captureStream(24);
  async function until(fn, timeout = 6000) {
    const start = Date.now();
    while (!fn()) {
      if (Date.now() - start > timeout) throw new Error('Timed out: ' + get('status').textContent);
      await wait(35);
    }
  }
  function drag(from, to) {
    const rect = surface.getBoundingClientRect();
    const [x, y] = from;
    const event = (type, a, b) => surface.dispatchEvent(new win.PointerEvent(type, {
      bubbles: true, clientX: rect.left + rect.width * a / surface.width,
      clientY: rect.top + rect.height * b / surface.height, pointerId: 7
    }));
    surface.setPointerCapture = () => {};
    event('pointerdown', x, y);
    event('pointermove', ...to);
    event('pointerup', ...to);
  }
  try {
    get('export').click();
    await until(() => !get('save').hidden);
    const png = await (await fetch(get('save').href)).blob();
    const bitmap = await createImageBitmap(png);
    check('PNG export is full size', bitmap.width === 1280 && bitmap.height === 800 && png.type === 'image/png');
    bitmap.close();
    get('solid').click();
    check('Opaque mode removes blur from the sample', get('solid').hidden);
    get('undo').click();
    get('new').click();
    check('Add a cover without dragging', get('count').textContent === '3');
    const before = +get('pos-w').value;
    surface.dispatchEvent(new win.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', altKey: true }));
    check('Resize by keyboard', +get('pos-w').value === before + 1);
    get('duplicate').click();
    check('Duplicate selected cover', get('count').textContent === '4');
    get('undo').click();
    get('undo').click();
    get('undo').click();
    get('live').click();
    await until(() => !get('record').hidden);
    check('Block recording before a cover is placed', get('record').disabled);
    frame.contentDocument.querySelector('[data-style=block]').click();
    drag([190, 130], [20, 20]);
    check('Reverse draw', get('count').textContent === '1');
    drag([60, 60], [110, 75]);
    const pixel = x => surface.getContext('2d').getImageData(x, 70, 1, 1).data[0];
    check('Move a cover', pixel(30) > 220 && pixel(210) < 70);
    drag([240, 145], [310, 170]);
    check('Resize a cover', pixel(280) < 70);
    get('undo').click();
    get('undo').click();
    check('Undo movement', pixel(30) < 70 && pixel(210) > 220);
    get('redo').click();
    check('Redo movement', pixel(30) > 220 && pixel(210) < 70);
    get('record').click();
    await until(() => !get('stop').hidden);
    await wait(1300);
    check('Lock edits while recording', get('undo').disabled && get('options').disabled);
    get('stop').click();
    await until(() => !get('save').hidden && get('stop').hidden);
    const clip = await (await fetch(get('save').href)).blob();
    const player = document.createElement('video');
    player.src = URL.createObjectURL(clip);
    player.muted = true;
    await player.play();
    await until(() => player.currentTime > .1);
    let frameCount = 0;
    while (!player.ended && frameCount < 15) {
      pen.drawImage(player, 0, 0);
      if (pen.getImageData(110, 70, 1, 1).data[0] > 70 || pen.getImageData(400, 70, 1, 1).data[0] < 210) {
        throw new Error('Unexpected recorded pixels.');
      }
      frameCount++;
      await wait(50);
    }
    player.pause();
    URL.revokeObjectURL(player.src);
    check('Decoded clip preserves selected coverage and surrounding pixels', frameCount >= 3);
    check('Editor recovered after recording', get('count').textContent === '2');
    const imported = new win.DataTransfer();
    imported.items.add(new win.File([clip], 'check.webm', { type: 'video/webm' }));
    get('file').files = imported.files;
    get('file').dispatchEvent(new win.Event('change'));
    await until(() => !get('playback').hidden);
    check('Import the recorded WebM', surface.width === 480);
    drag([280, 20], [440, 130]);
    get('mark').click();
    get('seek').value = .5;
    get('seek').dispatchEvent(new win.Event('input'));
    await wait(150);
    get('pos-x').value = 200;
    get('pos-x').dispatchEvent(new win.Event('change'));
    check('Mark two video positions', get('points').children.length === 2);
    get('sound').click();
    get('export').click();
    await until(() => !get('save').hidden && get('stop').hidden);
    check('Re-export an edited video', (await (await fetch(get('save').href)).blob()).size > 500);
  } finally {
    clearInterval(timer);
    win.navigator.mediaDevices.getDisplayMedia = share;
    win.HTMLAnchorElement.prototype.click = click;
  }
}

async function runTests() {
  document.getElementById('run').disabled = true;
  report.textContent = 'Running…';
  try {
    await testPage();
    await testStudio();
    report.textContent += '\nPASS • ' + passed + ' checks';
  } catch (error) {
    report.textContent += '\nFAIL • ' + error.message;
  }
}
document.getElementById('run').onclick = runTests;
