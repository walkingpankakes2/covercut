// Shared outline icons. All paths are part of the local package.
(() => {
  const paths = {
    copy: 'M9 8h11v13H9zM5 16H3V3h11v2',
    layers: 'M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
    pixel: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
    minus: 'M5 12h14',
    fit: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M8 8h8v8H8z',
    key: 'M12 3l9 9-9 9-9-9Z',
    batch: 'M7 3h14v14H7zM3 7v14h14M14 7v6M11 10h6',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    moon: 'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
    sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
    blur: 'M12 3a9 9 0 1 0 0 18M12 3h.1M16 4h.1M20 8h.1M21 12h.1M20 16h.1M16 20h.1M12 21h.1M12 7h.1M16 9h.1M12 12h.1M16 15h.1M12 17h.1M8 7v10M5 10v4',
    block: 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 9h10M7 12h10M7 15h10',
    sticker: 'M19 3H5Q3 3 3 5v14q0 2 2 2h9l7-7V5q0-2-2-2Zm-5 18v-5q0-2 2-2h5M8 8h.1M15 8h.1M8 12q2 2 4 1',
    lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
    unlock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0M12 14v3',
    undo: 'M4 10h10a6 6 0 0 1 0 12h-2M9 5l-5 5 5 5',
    redo: 'M20 10H10a6 6 0 0 0 0 12h2M15 5l5 5-5 5',
    help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.3 9a2.8 2.8 0 1 1 4.2 2.4Q12 12 12 14M12 17h.01',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    select: 'M4 9V4h5m6 0h5v5M4 15v5h5m2-9 10 4-4 2-2 4-4-10Z',
    studio: 'M5 4h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 21h6m-5-13 5 3-5 3Z',
    record: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 3-3 6 6M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    download: 'M4 15v4q0 1 1 1h14q1 0 1-1v-4M7 10l5 5 5-5M12 3v12',
    plus: 'M4 12h16M12 4v16',
    close: 'M6 6l12 12M6 18 18 6',
    play: 'M7 4v16l13-8Z',
    pause: 'M8 5v14M16 5v14',
    stop: 'M5 5h14v14H5Z',
    move: 'M12 3v18M3 12h18M9 6l3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3',
    check: 'M4 12l5 5L20 6',
    shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8.5 12l2.5 2.5 5-5',
    link: 'M9 15l6-6M6 11l-2 2a5 5 0 0 0 7 7l2-2M18 13l2-2a5 5 0 0 0-7-7l-2 2',
    time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2'
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }
  for (const element of document.querySelectorAll('[data-icon]')) element.prepend(icon(element.dataset.icon));
  globalThis.icon = icon;
})();
