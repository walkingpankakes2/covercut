const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Minimal text-and-element fixture for isolated-world page mutations.
// tests/browser.html exercises the native DOM and real range geometry separately.
function page() {
  let observe;
  class Item {
    constructor(tag, value) {
      this.tagName = tag;
      this.nodeType = tag ? 1 : 3;
      this.data = value;
      this.childNodes = [];
      this.style = {};
    }
    get length() { return this.data.length; }
    get isConnected() { return this === root || !!this.parentNode?.isConnected; }
    get parentElement() { return this.parentNode; }
    get firstChild() { return this.childNodes[0]; }
    get textContent() { return this.data ?? this.childNodes.map(n => n.textContent).join(''); }
    set textContent(value) {
      for (const n of this.childNodes) n.parentNode = null;
      this.childNodes = [];
      this.append(new Item(null, value));
    }
    append(n) { this.childNodes.push(n); n.parentNode = this; }
    replaceWith(other) {
      const parent = this.parentNode;
      parent.childNodes[parent.childNodes.indexOf(this)] = other;
      other.parentNode = parent;
      this.parentNode = null;
    }
    splitText(i) {
      const n = new Item(null, this.data.slice(i));
      this.data = this.data.slice(0, i);
      n.parentNode = this.parentNode;
      const a = this.parentNode.childNodes;
      a.splice(a.indexOf(this) + 1, 0, n);
      return n;
    }
    matches(tags) { return tags.split(',').includes(this.tagName); }
    closest(tags) { return this.matches(tags) ? this : this.parentNode?.closest(tags); }
    contains(node) { return node === this || this.childNodes.some(n => n.contains(node)); }
    setAttribute() {}
  }
  const root = new Item('body');
  function add(value) {
    const p = new Item('p');
    p.textContent = value;
    root.append(p);
    return p;
  }
  const document = {
    body: root, createElement: tag => new Item(tag), createTextNode: value => new Item(null, value),
    createRange: () => ({ setStart() {}, setEnd() {}, getClientRects() { return [{ width: 120 }]; } }),
    createTreeWalker(node) {
      return {
        currentNode: node,
        parentNode() { return this.currentNode = this.currentNode.parentNode; },
        nextSibling() {
          const siblings = this.currentNode.parentNode?.childNodes || [];
          const next = siblings[siblings.indexOf(this.currentNode) + 1];
          return next ? this.currentNode = next : null;
        },
        nextNode() {
          if (this.currentNode.firstChild) return this.currentNode = this.currentNode.firstChild;
          while (this.currentNode !== node) {
            if (this.nextSibling()) return this.currentNode;
            this.parentNode();
          }
          return null;
        }
      };
    }
  };
  const ctx = vm.createContext({
    document, window: { getSelection() { return { removeAllRanges() {} }; } }, performance,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 }, NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 },
    getComputedStyle: () => ({ fontSize: '16px' }),
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      disconnect() { observe = null; }
      observe() { observe = this.fn; }
    }
  });
  for (const file of ['shared.js', 'detect.js', 'page.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../extension', file), 'utf8'), ctx);
  }
  return { add, root, act: ctx.covercutPage.run,
    redraw: target => observe?.([{ type: 'childList', target, removedNodes: [], addedNodes: target.childNodes }]) };
}

test('Page scans give counts only, follow redraws, then undo and redo as a group', () => {
  const { add, root, act, redraw } = page();
  const first = add('User Alex — alex@example.org, backup alex@example.org');
  const second = add('Call +1 (415) 555-0199');
  const opts = { email: true, phone: true, words: 'Alex' };
  const preview = act('scan', {}, opts);
  assert.equal(preview.found, 4);
  assert.doesNotMatch(JSON.stringify(preview), /alex|415/i);
  assert.ok(root.textContent.includes('415'));
  const applied = act('quick', { style: 'block' }, opts);
  assert.equal(applied.count, 4);
  assert.doesNotMatch(root.textContent, /alex|415/i);
  first.textContent = 'New contact sam@example.net';
  redraw(first);
  assert.doesNotMatch(first.textContent, /sam/);
  const added = add('Welcome ALEX');
  redraw(added);
  assert.doesNotMatch(added.textContent, /ALEX/);
  assert.equal(act('status').count, 3);
  assert.equal(act('undo').count, 0);
  assert.equal(first.textContent, 'New contact sam@example.net');
  assert.equal(second.textContent, 'Call +1 (415) 555-0199');
  assert.equal(added.textContent, 'Welcome ALEX');
  assert.equal(act('redo').count, 3);
  assert.doesNotMatch(root.textContent, /sam|415|alex/i);
  assert.equal(act('clear').count, 0);
  assert.equal(act('status').canRedo, false);
});
test('Unsupported terms do not change the page and stickers restore correctly', () => {
  const { add, act } = page();
  const node = add('Order PC-02422');
  assert.equal(act('quick', {}, { words: 'x' }).ok, false);
  assert.equal(act('quick', {}, { email: true }).found, 0);
  assert.equal(node.textContent, 'Order PC-02422');
  assert.equal(act('quick', { style: 'sticker' }, { words: 'pc-02422' }).count, 1);
  assert.equal(node.textContent, 'Order PRIVATE');
  act('clear');
  assert.equal(node.textContent, 'Order PC-02422');
});
