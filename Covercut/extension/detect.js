// Fixed patterns only. A typed term is always literal and never becomes executable input.
(() => {
  if (globalThis.CovercutDetect) return;
  const patterns = {
    email: /(?<![\p{L}\p{N}_.%+\-])[\p{L}\p{N}_.%+\-]{1,128}@[\p{L}\p{N}.-]{1,190}\.[\p{L}]{2,63}(?![\p{L}\p{N}])/gu,
    phone: /(?<![\d+])(?:\+|\()?\d(?:[ .()\u00a0\u202f-]{0,3}\d){8,}(?!\d)/g,
    ip: /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/g,
    number: /(?<!\d)\d(?:[ \u00a0\u202f-]?\d){12,}(?!\d)/g
  };
  function options(input) {
    const types = Object.keys(patterns).filter(key => input?.[key] === true);
    const terms = [...new Set((typeof input?.words === 'string' ? input.words : '')
      .slice(0, 1000).split(/\r?\n/).map(s => Covercut.clean(s)).filter(Boolean))];
    if (terms.length > 12 || terms.some(s => s.length < 2 || s.length > 100) || input?.words?.length > 1000) {
      throw new Error('Use up to 12 lines of 2–100 characters each.');
    }
    if (!types.length && !terms.length) throw new Error('Choose a category or type a word to cover.');
    return { types, terms };
  }
  function detect(text, config, limit = 100) {
    const spans = [];
    let limited = false;
    for (const type of config.types) {
      const pattern = patterns[type];
      let count = 0;
      for (const m of text.matchAll(pattern)) {
        if (type === 'ip' && m[0].split('.').some(p => +p > 255)) continue;
        if (type === 'phone' && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(m[0])) continue;
        if (m[0].length > 4096 || ++count > limit) { limited = true; break; }
        spans.push([m.index, m.index + m[0].length]);
      }
    }
    for (const term of config.terms) {
      // Case insensitive while preserving original offsets, including non-ASCII text.
      const source = term.split(' ').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
      const re = new RegExp(source, 'giu');
      let count = 0;
      for (const m of text.matchAll(re)) {
        if (m[0].length > 4096 || ++count > limit) { limited = true; break; }
        spans.push([m.index, m.index + m[0].length]);
      }
    }
    const hits = [];
    for (const [a,b] of spans.sort((x,y) => x[0] - y[0] || y[1] - x[1])) {
      const last = hits.at(-1);
      if (last && last[1] > a) last[1] = Math.max(last[1], b);
      else if (hits.length >= limit) { limited = true; break; }
      else hits.push([a,b]);
    }
    return { hits, limited };
  }
  globalThis.CovercutDetect = Object.freeze({ options, detect });
})();
