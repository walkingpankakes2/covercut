// Also loaded in the isolated world on demand. No original text leaves that world.
(() => {
  if (globalThis.Covercut) return;

  const styles = ['blur', 'block', 'sticker'];
  const labels = ['PRIVATE', 'HIDDEN', 'NOPE!', 'SECRET'];
  const colors = ['#d3baff', '#ffc949', '#ff805b', '#a7e4c9'];
  const defaults = { style: 'blur', theme: 0, repeats: false };
  const clean = text => text.replace(/\s+/gu, ' ').trim();

  function settings(value = {}) {
    return {
      style: styles.includes(value?.style) ? value.style : defaults.style,
      theme: Number.isInteger(value?.theme) && colors[value.theme] ? value.theme : 0,
      repeats: value?.repeats === true
    };
  }

  // Convert literal matches back to offsets in the original UTF-16 DOM text.
  // Formatting whitespace may differ across copies of an order.
  function find(text, phrase, limit) {
    const needle = clean(phrase);
    if (!needle || limit < 1) return [];
    const words = needle.split(' ').map(word => word.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(words.join('\\s+'), 'gu');
    const hits = [];
    for (const match of text.matchAll(pattern)) {
      hits.push([match.index, match.index + match[0].length]);
      if (hits.length >= limit) break;
    }
    return hits;
  }

  globalThis.Covercut = Object.freeze({ settings, defaults, styles, colors, labels, clean, find });
})();
