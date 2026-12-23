// Cover geometry uses source pixels, independent of monitor scale or editor zoom.
(() => {
  function rect({ x, y, w, h }) { return { x, y, w, h }; }
  function at(item, time) {
    const points = item.keys;
    if (!points?.length) return rect(item);
    const next = points.findIndex(key => key.t >= time);
    if (next < 0) return rect(points.at(-1));
    if (next === 0) return rect(points[0]);
    const a = points[next - 1], b = points[next];
    const fraction = (time - a.t) / (b.t - a.t);
    return Object.fromEntries(['x','y','w','h'].map(k => [k, a[k] + (b[k] - a[k]) * fraction]));
  }
  function setPoint(item, time, box) {
    const t = Math.round(time * 1000) / 1000;
    item.keys = (item.keys || []).filter(key => key.t !== t);
    item.keys.push({ t, ...rect(box) });
    item.keys.sort((a,b) => a.t - b.t);
  }
  function layout(items, width, height) {
    // Deliberately omit filenames, labels, media, colors and metadata.
    return { format: 'Covercut/1', width, height, boxes: items.map(rect) };
  }
  function readLayout(data, width, height) {
    if (data?.format !== 'Covercut/1' || !Array.isArray(data.boxes) ||
        data.boxes.length < 1 || data.boxes.length > 200) throw new Error('Choose a Covercut layout with 1–200 boxes.');
    if (data.width !== width || data.height !== height) throw new Error('Layout size differs from this file. Use the same dimensions.');
    return data.boxes.map(box => {
      if (!box || ![box.x,box.y,box.w,box.h].every(Number.isFinite) || box.w < 1 || box.h < 1 ||
          box.x < 0 || box.y < 0 || box.x + box.w > width + 1e-6 || box.y + box.h > height + 1e-6) {
        throw new Error('Invalid box in layout. No changes were made.');
      }
      return rect(box);
    });
  }
  globalThis.CoverGeometry = Object.freeze({ rect, at, setPoint, layout, readLayout });
})();
