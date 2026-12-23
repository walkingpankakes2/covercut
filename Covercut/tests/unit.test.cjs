const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'extension');
const source = name => fs.readFileSync(path.join(root, name), 'utf8');
const manifest = JSON.parse(source('manifest.json'));
require('../extension/shared.js');

test('Only user-initiated page access and local preferences', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'contextMenus', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
  assert.ok(manifest.description.length <= 132);
  for (const [size, file] of Object.entries(manifest.icons)) {
    const data = fs.readFileSync(path.join(root, file));
    assert.equal(data.readUInt32BE(16), +size);
    assert.equal(data.readUInt32BE(20), +size);
  }
});

test('All extension scripts parse without build tools', () => {
  for (const script of fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.js'))) {
    new vm.Script(source(script), { filename: script });
  }
});

test('Local resources resolve and the two optional links are isolated', () => {
  for (const page of [manifest.action.default_popup, 'studio/index.html']) {
    const html = source(page);
    const external = [];
    for (const [tag, target] of html.matchAll(/<[^<>]+(?:src|href)="([^"]+)"[^<>]*>/g)) {
      if (target.startsWith('https://')) {
        external.push(target);
        assert.match(tag, /rel="noopener noreferrer"/);
        assert.match(tag, /^<a /);
      } else {
        const local = path.join(root, path.dirname(page), target.split('?')[0]);
        assert.ok(local.startsWith(root) && fs.existsSync(local), target);
      }
    }
    assert.deepEqual(external, ['https://nexdecode.app/', 'https://www.instagram.com/nexdecodeapp/']);
    assert.doesNotMatch(html, /<(?:iframe|script) [^>]*src="http|on(?:click|load)=/);
  }
  for (const file of ['page.js', 'worker.js', 'studio/drawing.js', 'studio/media.js']) {
    assert.doesNotMatch(source(file), /nexdecode|instagram|fetch\(|new WebSocket|sendBeacon/i);
  }
});

test('Discard unexpected fields and invalid preferences', () => {
  assert.deepEqual(Covercut.settings({ style: 'fake', repeats: 'true', theme: -1, order: 'sample' }),
    { style: 'blur', theme: 0, repeats: false });
  assert.deepEqual(Covercut.settings({ style: 'block', theme: 3, repeats: true }),
    { style: 'block', theme: 3, repeats: true });
});

test('Literal matching with punctuation and repeated values', () => {
  const special = '#$97.2+*?^()[]{}|\\';
  const text = special + ' ' + special;
  assert.deepEqual(Covercut.find(text, special, 10), [[0, special.length], [special.length + 1, text.length]]);
  assert.deepEqual(Covercut.find('A.9 A-9', 'A.9', 10), [[0, 3]]);
});

test('Multiline matching preserves the real Unicode offsets', () => {
  const value = '☕ 12\u00a0Rue\nde  l’Été 🏠';
  const [[start, end]] = Covercut.find(value, '12 Rue de l’Été 🏠', 20);
  assert.equal(value.slice(start, end), value.slice(2));
  assert.deepEqual(Covercut.find('ID-1 ID-2', 'id-1', 2), []);
});

test('Bound the number of copies', () => {
  assert.equal(Covercut.find('ABC'.repeat(500), 'ABC', 100).length, 100);
  assert.deepEqual(Covercut.find('words', ' ', 100), []);
});

function extensionHost(fail = false) {
  const calls = [];
  const menus = {};
  const prefs = { style: 'blur', repeats: true, theme: 0 };
  const handlers = {};
  const hook = key => ({ addListener(listener) { handlers[key] = listener; } });
  const chrome = {
    runtime: { id: 'test', onInstalled: hook('install'), onMessage: hook('message') },
    contextMenus: {
      removeAll(callback) { callback(); },
      create(item) { menus[item.id] = item; },
      update(id, item) { Object.assign(menus[id], item); },
      onClicked: hook('menu')
    },
    commands: { onCommand: hook('command') },
    storage: { local: { get: async () => prefs }, onChanged: hook('change') },
    scripting: {
      async executeScript(input) {
        calls.push(input);
        if (fail) throw new Error('restricted');
        if (input.files) return [{ documentId: 'original-frame' }];
        return [{ result: { ok: true, count: 2 } }];
      }
    },
    action: {
      setBadgeText(data) { calls.push(data); },
      setTitle(data) { calls.push(data); },
      setBadgeBackgroundColor(data) { calls.push(data); }
    }
  };
  const sandbox = vm.createContext({ chrome });
  sandbox.importScripts = (...files) => files.forEach(file => vm.runInContext(source(file), sandbox));
  vm.runInContext(source(manifest.background.service_worker), sandbox);
  return { calls, handlers, menus };
}

test('A single selection item never echoes the selected text', async () => {
  const { handlers, menus } = extensionHost();
  await handlers.install();
  assert.equal(Object.values(menus).filter(item => item.contexts.includes('selection')).length, 1);
  assert.match(menus.cover.title, /Blur/);
  assert.doesNotMatch(menus.cover.title, /%s/);
  handlers.change({ style: { newValue: 'sticker' } }, 'local');
  assert.match(menus.cover.title, /sticker/);
});

test('Menu targets the clicked frame then pins the same document', async () => {
  const { handlers, calls } = extensionHost();
  await handlers.menu({ menuItemId: 'cover', frameId: 7, selectionText: 'SAMPLE-109' }, { id: 21 });
  assert.equal(calls[0].target.tabId, 21);
  assert.equal(calls[0].target.frameIds[0], 7);
  assert.equal(calls[1].target.documentIds[0], 'original-frame');
  assert.equal(calls[1].args[2], 'SAMPLE-109');
  assert.ok(calls[1].args[1].repeats);
  assert.doesNotMatch(JSON.stringify(calls.slice(2)), /SAMPLE-109/);
});

test('Keyboard command covers the active tab and reports a count', async () => {
  const { handlers, calls } = extensionHost();
  await handlers.command('cover', { id: 42 });
  assert.equal(calls[0].target.frameIds[0], 0);
  assert.equal(calls[1].args[0], 'cover');
  assert.ok(calls.some(item => item.text === '2'));
});

test('A restricted page produces a warning and no second injection', async () => {
  const { handlers, calls } = extensionHost(true);
  await handlers.command('cover', { id: 42 });
  assert.equal(calls.filter(item => item.target).length, 1);
  assert.ok(calls.some(item => item.text === '!'));
});

test('A redraw updates the badge without using page text', () => {
  const { handlers, calls } = extensionHost();
  const sender = { id: 'test', frameId: 0, tab: { id: 12 } };
  handlers.message({ type: 'coverage', count: 2, check: true }, sender);
  assert.ok(calls.some(item => item.text === '!'));
  handlers.message({ type: 'coverage', count: 3, check: false }, sender);
  assert.ok(calls.some(item => item.text === '3'));
});

require('../extension/detect.js');
require('../extension/studio/geometry.js');
require('../extension/studio/archive.js');
const { detect, options } = CovercutDetect;
function matches(text, settings) {
  return detect(text, options(settings)).hits.map(([a, b]) => text.slice(a,b));
}
test('International email, phone formats and split spacing', () => {
  for (const phone of ['+33 6 12 34 56 78', '+1 (415) 555-0199', '(415) 555-0199', '01.22.33.44.55', '06\u202f99\u202f88\u202f77\u202f66']) {
    assert.deepEqual(matches('Contact ' + phone + ' now', { phone: true }), [phone]);
  }
  assert.deepEqual(matches('Hi élise+2@école.fr.', { email: true }), ['élise+2@école.fr']);
  assert.deepEqual(matches('2026-03-03', { phone: true }), []);
});
test('IPv4 range and separate category switches', () => {
  assert.deepEqual(matches('192.168.10.45 - 254.0.254.255 or 999.0.1.1', { ip: true }), ['192.168.10.45','254.0.254.255']);
  assert.deepEqual(matches('192.168.10.45', { phone: true }), []);
  assert.deepEqual(matches('ABC 1111 2222 3333 4444 2026', { number: true }), ['1111 2222 3333 4444 2026']);
});
test('Typed terms stay literal, case insensitive and merge overlapping hits', () => {
  assert.deepEqual(matches('EXAMPLE.com + a+b / Alex@example.com', { email: true, words: 'example.com\na+b\nAlex' }),
    ['EXAMPLE.com','a+b','Alex@example.com']);
  assert.deepEqual(matches('[a].* [a] other', { words: '[a].*' }), ['[a].*']);
  assert.deepEqual(matches('Rue DE\nla PAIX', { words: 'rue de la paix' }), ['Rue DE\nla PAIX']);
});
test('Overly broad scans are bounded and invalid terms rejected', () => {
  const result = detect('hello '.repeat(400), options({ words: 'hello' }));
  assert.equal(result.hits.length, 100);
  assert.ok(result.limited);
  assert.throws(() => options({ words: 'x' }));
  assert.throws(() => options({ words: 'x'.repeat(101) }));
  assert.throws(() => options({}));
  assert.ok(detect('1'.repeat(50000), options({ number: true })).limited);
});
test('Only box coordinates and dimensions are serialized to a layout, never labels or source data', () => {
  const input = { x: 1.5, y: 3, w: 12, h: 20, label: 'hidden name', style: 'sticker', path: '/private' };
  const mask = CoverGeometry.layout([input], 100, 100);
  const boxes = CoverGeometry.readLayout(mask, 100, 100);
  assert.deepEqual(boxes, [{ x: 1.5, y: 3, w: 12, h: 20 }]);
  assert.doesNotMatch(JSON.stringify(mask), /private|label|sticker/);
  assert.throws(() => CoverGeometry.readLayout(mask, 99, 100));
  for (const box of [null, { ...input, x: -1 }, { ...input, h: 0 }, { ...input, y: Infinity }, { ...input, w: 105 }]) {
    assert.throws(() => CoverGeometry.readLayout({ ...mask, boxes: [box] }, 100, 100));
  }
});
test('Video positions interpolate, clamp and replace points at the same time', () => {
  const item = {};
  const a = { x: 0, y: 10, w: 100, h: 40 }, b = { x: 50, y: 0, w: 60, h: 20 };
  CoverGeometry.setPoint(item, 3, a);
  CoverGeometry.setPoint(item, 1, a);
  CoverGeometry.setPoint(item, 3.00001, b);
  assert.equal(item.keys.length, 2);
  assert.deepEqual(CoverGeometry.at(item, 0), a);
  assert.deepEqual(CoverGeometry.at(item, 2), { x: 25, y: 5, w: 80, h: 30 });
  assert.deepEqual(CoverGeometry.at(item, 6), b);
});
test('Batch archive uses generic filenames and valid ZIP records', async () => {
  const result = await covercutZip([new Blob(['123456789']),new Blob(['two'])]);
  const bytes = Buffer.from(await result.arrayBuffer());
  assert.equal(bytes.readUInt32LE(0),0x04034b50);
  assert.equal(bytes.readUInt32LE(14),0xcbf43926);
  assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
  assert.equal(bytes.readUInt16LE(bytes.length-12),2);
  assert.ok(bytes.includes('covercut-02.png'));
  await assert.rejects(covercutZip([new Blob()]));
});
test('Editor DOM hooks, IDs, stylesheet and individual script order agree', () => {
  const html = source('studio/index.html');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [,file] of html.matchAll(/<script src="([^"]+)"/g)) {
    const script = source('studio/' + file);
    for (const [,id] of script.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
    // Browser classic scripts share a lexical scope. Compile together below as a collision check.
    new vm.Script(script);
  }
  new vm.Script([...html.matchAll(/<script src="([^"]+)"/g)].map(m => source('studio/' + m[1])).join('\n'));
});
