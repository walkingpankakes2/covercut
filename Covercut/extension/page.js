// An isolated session for one document. The popup and shortcut share it even
// after Chrome suspends the worker. A page reload intentionally starts clean.
(() => {
  if (globalThis.covercutPage) return;
  const { clean, find, settings, colors, labels } = Covercut;
  const practice = document.currentScript?.hasAttribute('data-practice') ? document.getElementById('receipt') : null;
  const maxMatches = 100;
  const maxChars = 4096;
  const maxScan = 500000;
  const excluded = 'input,textarea,select,script,style,noscript,template,svg,math,canvas,iframe,object';
  const barriers = 'address,article,aside,blockquote,br,dd,div,dt,footer,h1,h2,h3,h4,h5,h6,header,li,main,p,pre,section,td,th,tr';
  const masks = new WeakSet();
  const active = [];
  const undone = [];
  let burstStart = 0;
  let repairs = 0;
  let locked = false;
  let notice;
  let limited = false;

  function snapshot() {
    const count = active.reduce((sum, rule) => sum + rule.matches.length, 0);
    const missing = active.filter(rule => !rule.matches.length || rule.remnants.length).length;
    let message = '';
    if (missing) message = 'A covered section changed. Check the page before recording.';
    if (limited) message = 'Automatic coverage is limited on this page. Check for visible details.';
    return { ok: true, count, missing, limited, locked, message,
      canUndo: active.length > 0, canRedo: undone.length > 0 };
  }

  function fail(message) {
    // All messages are static. A recorder should never see the selection here.
    if (!locked) {
      notice?.remove();
      const box = document.createElement('span');
      notice = box;
      box.setAttribute('role', 'status');
      box.style.cssText = 'all:initial;position:fixed;inset:auto 16px 16px auto;z-index:2147483647;padding:12px 16px;max-width:320px;background:#211e25;color:white;border-radius:10px;font:14px/1.4 system-ui;pointer-events:none';
      box.textContent = message;
      document.documentElement.append(box);
      setTimeout(() => box.remove(), 3000);
    }
    return { ...snapshot(), ok: false, message };
  }

  // Clip explicitly to the range. Whitespace between block elements and BRs
  // is a separator even when the source HTML contains no newline characters.
  function read(root, range = null) {
    let text = '';
    const pieces = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (range && !range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let cursor = root;
    let visits = 0;
    while (cursor) {
      if (++visits > 60000 || text.length > maxScan) {
        if (range) throw new Error('size');
        limited = true;
        break;
      }
      if (cursor.nodeType === Node.ELEMENT_NODE) {
        const element = cursor;
        if (masks.has(element) || element === notice || element.matches(excluded) ||
            element.isContentEditable || element.hidden) {
          if (range && !element.hidden) throw new Error('unsupported');
          text += '\u0000';
          // Skip the entire excluded subtree, including user-entered text.
          while (cursor !== root && !walker.nextSibling()) cursor = walker.parentNode();
          if (cursor === root) break;
          cursor = walker.currentNode;
          continue;
        }
        if (element.matches(barriers) && text && !text.endsWith(' ')) text += ' ';
      } else if (cursor.nodeType === Node.TEXT_NODE) {
        const from = cursor === range?.startContainer ? range.startOffset : 0;
        const to = cursor === range?.endContainer ? range.endOffset : cursor.length;
        if (to > from) {
          const value = cursor.data.slice(from, to);
          pieces.push({ node: cursor, pos: text.length, from, size: value.length });
          text += value;
        }
      }
      cursor = walker.nextNode();
    }
    return { text, pieces };
  }

  function partsOf(documentText, start, end) {
    const parts = [];
    for (const piece of documentText.pieces) {
      if (piece.pos >= end) break;
      if (piece.pos + piece.size <= start) continue;
      const node = piece.node;
      let a = piece.from + Math.max(0, start - piece.pos);
      let b = piece.from + Math.min(piece.size, end - piece.pos);
      while (a < b && /\s/u.test(node.data[a])) a++;
      while (b > a && /\s/u.test(node.data[b - 1])) b--;
      if (b <= a) continue;
      const range = document.createRange();
      range.setStart(node, a);
      range.setEnd(node, b);
      const rects = [...range.getClientRects()];
      const fontSize = parseFloat(getComputedStyle(node.parentElement).fontSize) || 16;
      const width = rects.reduce((sum, rect) => sum + rect.width, 0) / fontSize;
      parts.push({ node, a, b, width, value: node.data.slice(a, b) });
    }
    return parts;
  }

  function makeMask(part, prefs) {
    const span = document.createElement('span');
    masks.add(span);
    span.setAttribute('role', 'img');
    span.setAttribute('aria-label', 'Covered');
    // Keep originals in JS memory only. Even disabling CSS reveals no glyphs.
    const width = Math.max(0.6, part.width || Math.min(20, part.value.length * 0.55));
    const style = span.style;
    style.cssText = 'all:initial;display:inline-block;position:relative;box-sizing:border-box;overflow:hidden;vertical-align:-.13em;font-size:inherit;height:1.04em;max-width:100%;user-select:none;pointer-events:none;border-radius:.19em';
    style.width = width + 'em';
    if (prefs.style === 'blur') {
      // Blur a synthetic pattern. A screenshot never contains defocused source text.
      style.background = 'repeating-linear-gradient(90deg,currentColor 0 .24em,transparent .24em .31em,currentColor .31em .7em,transparent .7em .89em)';
      style.color = 'inherit';
      style.opacity = '0.66';
      style.height = '.76em';
      style.verticalAlign = '-.04em';
      style.filter = 'blur(.19em)';
    } else if (prefs.style === 'block') {
      style.background = '#24232a';
      style.boxShadow = 'inset 0 0 0 1px #ffffff42';
    } else {
      style.background = colors[prefs.theme];
      style.boxShadow = 'inset 0 0 0 1px #252327';
      style.color = '#181720';
      style.height = '1.22em';
      style.verticalAlign = '-.2em';
      const inner = document.createElement('span');
      inner.style.cssText = 'all:initial;position:absolute;inset:0;display:grid;place-items:center;white-space:nowrap;font:bold italic .68em/1 Arial,sans-serif;color:inherit';
      inner.textContent = width >= 4 ? labels[prefs.theme] : '•';
      span.append(inner);
    }
    return span;
  }

  // Split in reverse document order to keep earlier offsets stable, even if
  // an order ID occurs several times in one text node.
  function insert(rule, groups) {
    const applied = [];
    try {
      for (const parts of groups.reverse()) {
        const edits = [];
        for (const part of parts.reverse()) {
          const { node, a, b, value } = part;
          if (!node.isConnected || node.data.slice(a, b) !== value) throw new Error('stale');
          const mask = makeMask(part, rule.prefs);
          if (b < node.length) node.splitText(b);
          const fragment = a ? node.splitText(a) : node;
          fragment.replaceWith(mask);
          const edit = { mask, value, parent: mask.parentNode };
          edits.push(edit);
          applied.push(edit);
        }
        rule.matches.push(edits);
      }
    } catch (error) {
      restore(applied);
      rule.matches = rule.matches.filter(group => !applied.includes(group[0]));
      throw error;
    }
  }

  function restore(edits) {
    const restored = [];
    for (const { mask, value, parent } of edits) {
      if (!mask.isConnected || mask.parentNode !== parent) continue;
      const node = document.createTextNode(value);
      mask.replaceWith(node);
      restored.push({ node, value });
    }
    return restored;
  }

  function anchorFor(element) {
    const trail = [];
    while (element && element !== document.body) {
      const parent = element.parentElement;
      if (!parent) break;
      trail.unshift({ element, index: Array.prototype.indexOf.call(parent.children, element) });
      element = parent;
    }
    return trail;
  }

  function locate(trail) {
    let here = document.body;
    for (const step of trail) {
      here = step.element.isConnected ? step.element : here?.children[step.index];
      if (!here || here.tagName !== step.element.tagName) return null;
    }
    return here;
  }

  function fill(rule, changedBlock = practice || document.body) {
    const scope = rule.prefs.repeats ? changedBlock : locate(rule.anchor);
    if (practice && !practice.contains(scope)) return;
    if (!scope?.isConnected || scope.closest(excluded) || scope.isContentEditable) return;
    const available = (rule.prefs.repeats ? maxMatches : 1) - rule.matches.length;
    if (available < 1) {
      if (rule.prefs.repeats) limited = true;
      return;
    }
    const page = read(scope);
    const result = rule.scan ? CovercutDetect.detect(page.text, rule.scan, available) :
      { hits: find(page.text, rule.phrase, available + 1) };
    const hits = result.hits;
    if (result.limited || (rule.prefs.repeats && hits.length > available)) limited = true;
    const groups = hits.slice(0, available).map(([a, b]) => partsOf(page, a, b)).filter(parts => parts.length);
    insert(rule, groups);
  }

  // A page may rewrite only the bold component of a multi-node order ID.
  // Repair the one missing fragment only when its original parent and entire
  // replacement text agree. Never search the page for a tiny fragment.
  function repairFragment(edit) {
    const { parent, value, mask } = edit;
    if (!parent.isConnected || parent.childNodes.length !== 1 || parent.isContentEditable ||
        parent.closest(excluded)) return false;
    const child = parent.firstChild;
    if (child.nodeType !== Node.TEXT_NODE || child.data !== value) return false;
    child.replaceWith(mask);
    return true;
  }

  // Only watch the current document while masks are in use. React-style subtree
  // replacement can remove a match. Keep surviving fragments covered as well.
  function reconcile(changes) {
    const targets = new Set();
    for (const change of changes) {
      const element = change.target.nodeType === Node.ELEMENT_NODE ? change.target : change.target.parentElement;
      if (!element?.isConnected || !document.body?.contains(element) || element.closest(excluded)) continue;
      if (practice && !practice.contains(element)) continue;
      const block = element.closest(barriers) || practice || document.body;
      targets.add(block);
      if (targets.size > 12 || block === document.body) {
        targets.clear();
        targets.add(practice || document.body);
        break;
      }
    }
    if (performance.now() - burstStart > 1000) {
      repairs = 0;
      burstStart = performance.now();
    }
    let replaced = false;
    const rescan = [];
    for (const rule of active) {
      const kept = [];
      for (const group of rule.matches) {
        if (group.length > 1 && repairs < 20 && group.some(edit => edit.mask.isConnected)) {
          for (const edit of group) {
            if (!edit.mask.isConnected && repairFragment(edit)) replaced = true;
          }
        }
        const remaining = group.filter(edit => edit.mask.isConnected);
        if (remaining.length === group.length) kept.push(group);
        else rule.remnants.push(...remaining);
      }
      rule.matches = kept;
      rule.remnants = rule.remnants.filter(edit => edit.mask.isConnected);
      if (!kept.length || rule.prefs.repeats) rescan.push(rule);
    }
    // Break feedback loops on pages which repeatedly undo every DOM edit.
    if (repairs >= 20) {
      limited = true;
      return;
    }
    for (const rule of rescan) {
      const before = rule.matches.length;
      if (rule.prefs.repeats) {
        for (const block of targets) fill(rule, block);
      } else {
        fill(rule);
      }
      if (rule.matches.length > before) replaced = true;
    }
    if (replaced) repairs++;
  }

  function observe() {
    if (active.length) observer.observe(document, { subtree: true, characterData: true, childList: true });
  }
  const observer = new MutationObserver(changes => {
    if (!changes.some(change => change.type === 'characterData' || change.removedNodes.length ||
        [...change.addedNodes].some(node => node !== notice && node.textContent))) return;
    observer.disconnect();
    const before = snapshot();
    try { reconcile(changes); } catch { limited = true; } finally { observe(); }
    const after = snapshot();
    if (after.count !== before.count || after.message !== before.message) {
      // Only status, never the text or a page URL, goes to the toolbar.
      try {
        if (globalThis.chrome?.runtime?.id && location.protocol !== 'chrome-extension:') {
          chrome.runtime.sendMessage({ type: 'coverage', count: after.count, check: !!after.message }).catch(() => {});
        }
      } catch { /* An extension reload can invalidate a previously injected world. */ }
    }
  });

  function cover(prefs, expected) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return fail('Select text on the page first.');
    const range = selection.getRangeAt(0);
    const root = range.commonAncestorContainer;
    const parent = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
    const invalid = 'Choose ordinary webpage text outside fields and existing covers.';
    if (parent.getRootNode() !== document || !document.body?.contains(parent) ||
        parent.closest(excluded) || parent.isContentEditable || masks.has(parent) ||
        document.activeElement?.matches('input,textarea') || document.activeElement?.isContentEditable) return fail(invalid);
    const visible = clean(selection.toString());
    if (expected && visible !== clean(expected)) return fail('Selection changed. Highlight those words again.');
    if (visible.length > maxChars || active.length >= 100) return fail('Choose a shorter selection or start a fresh page.');
    let page;
    try { page = read(root, range); } catch { return fail(invalid); }
    const phrase = clean(page.text);
    if (!phrase || phrase.length > maxChars || phrase.includes('\u0000')) return fail(invalid);
    const parts = partsOf(page, 0, page.text.length);
    if (!parts.length) return fail(invalid);
    if (prefs.repeats && phrase.length < 3) return fail('Select at least three characters for matching copies.');
    const rule = { phrase, anchor: anchorFor(parent), prefs, matches: [], remnants: [] };
    insert(rule, [parts]);
    selection.removeAllRanges();
    active.push(rule);
    undone.length = 0;
    if (prefs.repeats) fill(rule);
    return snapshot();
  }

  function quickCover(action, prefs, input) {
    if (active.length >= 100) return fail('Start a fresh page to add more covers.');
    let scan;
    try { scan = CovercutDetect.options(input); }
    catch (error) { return { ...snapshot(), ok: false, message: error.message }; }
    const page = read(practice || document.body);
    const result = CovercutDetect.detect(page.text, scan, maxMatches);
    const count = result.hits.length;
    const warning = limited || result.limited;
    const total = count + (warning ? '+' : '') + (count === 1 ? ' match' : ' matches');
    if (action === 'scan' || !count) {
      return { ...snapshot(), found: count, limited: warning,
        message: total + (warning ? '. Scan incomplete. Check the page.' : '. Review manually for missed details.') };
    }
    const rule = { scan, prefs: { ...settings(prefs), repeats: true }, matches: [], remnants: [] };
    const groups = result.hits.map(([a,b]) => partsOf(page, a, b)).filter(parts => parts.length);
    if (!groups.length) return fail('No matching text could be covered.');
    insert(rule, groups);
    if (result.limited || groups.length < count) limited = true;
    active.push(rule);
    undone.length = 0;
    window.getSelection()?.removeAllRanges();
    const state = snapshot();
    return { ...state, message: state.message || 'Covered ' + total + '. Check the page for missed details.' };
  }

  function undo() {
    const rule = active.pop();
    if (!rule) return;
    rule.restored = rule.matches.map(restore);
    restore(rule.remnants);
    rule.matches = [];
    rule.remnants = [];
    undone.push(rule);
    if (!active.length) limited = false;
  }

  function run(action, prefs, expected) {
    if (action === 'status') return snapshot();
    if (action === 'lock') {
      if (active.length) locked = !locked;
      notice?.remove();
      return snapshot();
    }
    if (locked) return fail('Unlock the covers in Covercut before editing.');
    observer.disconnect();
    try {
      if (action === 'cover') return cover(settings(prefs), expected);
      if (action === 'scan' || action === 'quick') return quickCover(action, prefs, expected);
      if (action === 'undo') undo();
      if (action === 'redo' && undone.length) {
        const rule = undone.at(-1);
        if (rule.prefs.repeats) {
          fill(rule);
        } else {
          // A phrase may occur twice in the same paragraph. Redo must return
          // to the occurrence the user selected, never the first match.
          const exact = rule.restored[0] || [];
          if (exact.length && exact.every(({ node, value }) =>
              node.isConnected && node.data === value && !node.parentElement.isContentEditable &&
              !node.parentElement.closest(excluded))) {
            const parts = exact.flatMap(({ node }) => partsOf(read(node), 0, node.length));
            insert(rule, [parts]);
          }
        }
        if (!rule.matches.length) return fail('The text moved. Select it again.');
        delete rule.restored;
        active.push(undone.pop());
      }
      if (action === 'clear') {
        limited = false;
        while (active.length) undo();
        undone.length = 0;
      }
      return snapshot();
    } catch {
      limited = true;
      return fail('The page changed. Check your covers and select again.');
    } finally { observe(); }
  }
  globalThis.covercutPage = { run };
})();
