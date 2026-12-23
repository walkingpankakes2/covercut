// Small, stored ZIP for local PNG batches. Entry names never include source names.
(() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
    table[n] = c;
  }
  function crc(bytes) {
    let c = 0xffffffff;
    for (const byte of bytes) c = (c >>> 8) ^ table[(c ^ byte) & 255];
    return (c ^ 0xffffffff) >>> 0;
  }
  function fields(...pairs) {
    const out = new DataView(new ArrayBuffer(pairs.reduce((n,[size]) => n + size, 0)));
    let pos = 0;
    for (const [size, value] of pairs) {
      if (size === 2) out.setUint16(pos, value, true);
      else out.setUint32(pos, value, true);
      pos += size;
    }
    return out.buffer;
  }
  globalThis.covercutZip = async blobs => {
    const files = [], index = [];
    let offset = 0, indexLength = 0;
    for (const [i, blob] of blobs.entries()) {
      if (!blob?.size || offset + blob.size > 256000000) throw new Error('Try a smaller batch.');
      const name = new TextEncoder().encode('covercut-' + String(i + 1).padStart(2, '0') + '.png');
      const hash = crc(new Uint8Array(await blob.arrayBuffer()));
      const common = [[2,20],[2,0],[2,0],[2,0],[2,0x5c21],[4,hash],[4,blob.size],[4,blob.size],[2,name.length],[2,0]];
      const local = fields([4,0x04034b50], ...common);
      const entry = fields([4,0x02014b50],[2,20], ...common,[2,0],[2,0],[2,0],[4,0],[4,offset]);
      files.push(local, name, blob);
      index.push(entry, name);
      offset += local.byteLength + name.length + blob.size;
      indexLength += entry.byteLength + name.length;
    }
    const end = fields([4,0x06054b50],[2,0],[2,0],[2,blobs.length],[2,blobs.length],[4,indexLength],[4,offset],[2,0]);
    return new Blob([...files, ...index, end], { type: 'application/zip' });
  };
})();
