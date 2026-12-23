'use strict';
let previousMedia;
let animationId;
let frameOwner;
let frameId;
let stillTimer;

function saveFile(blob, name) {
  if (!blob?.size) {
    message('The browser produced an empty file. Try a shorter or smaller clip.');
    return;
  }
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = URL.createObjectURL(blob);
  const link = $('save');
  link.href = resultUrl;
  link.download = name;
  message('Your file is ready.', true);
  link.click();
}

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function syncPlayer() {
  if (media.type !== 'video') return;
  const video = media.source;
  $('seek').max = video.duration;
  $('seek').value = video.currentTime;
  $('clock').textContent = clock(video.currentTime) + ' / ' + clock(video.duration);
  $('play').replaceChildren(icon(video.paused ? 'play' : 'pause'));
  $('play').setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
}

function dimensionsOK(source) {
  const w = source.videoWidth || source.naturalWidth;
  const h = source.videoHeight || source.naturalHeight;
  return w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 36000000;
}

function stopFrames() {
  cancelAnimationFrame(animationId);
  if (frameOwner && frameId != null) frameOwner.cancelVideoFrameCallback(frameId);
  frameOwner = frameId = null;
  clearInterval(stillTimer);
}

function showFrame(timestamp) {
  const video = media.source;
  if (video.readyState < 2) return;
  if (video.videoWidth !== canvas.width || video.videoHeight !== canvas.height) {
    const warning = 'The source changed size. Check the framing before recording again.';
    if (recording) finish(warning);
    else if (media.type === 'live') endSharing(warning);
    else {
      video.pause();
      message(warning);
    }
    return;
  }
  draw(timestamp);
  if (selected >= 0) outline();
  if (media.type === 'video') {
    $('seek').value = video.currentTime;
    $('clock').textContent = clock(video.currentTime) + ' / ' + clock(video.duration);
  }
  if (recording && !recording.finishing) {
    $('status').textContent = media.type === 'live' ?
      'Recording • ' + clock((performance.now() - recording.started) / 1000) :
      'Exporting • ' + Math.floor(video.currentTime / video.duration * 100) + '% · Keep Studio visible.';
  }
}

function startFrames() {
  stopFrames();
  const target = media;
  function animate(_time, metadata) {
    if (media !== target || target.source.paused || recording?.finishing) return;
    // Use the presented frame's timestamp for animated covers when supported.
    showFrame(target.type === 'video' ? metadata?.mediaTime : undefined);
    if (media !== target || recording?.finishing) return;
    if (target.source.requestVideoFrameCallback) {
      frameOwner = target.source;
      frameId = frameOwner.requestVideoFrameCallback(animate);
    } else animationId = requestAnimationFrame(animate);
  }
  animate();
  // Video frames may pause in a background tab. Never send the raw input stream.
  if (media === target) stillTimer = setInterval(() => {
    if (document.hidden && media === target && !recording?.finishing) showFrame();
  }, 250);
}

function dispose(target) {
  target.stream?.getTracks().forEach(track => track.stop());
  if (target.source instanceof HTMLVideoElement) {
    target.source.pause();
    target.source.srcObject = null;
    target.source.removeAttribute('src');
    target.source.load();
  }
  target.audio?.context.close().catch(() => {});
  if (target.url) URL.revokeObjectURL(target.url);
}

function waitEvent(element, name, begin) {
  return new Promise((resolve, reject) => {
    const abort = new AbortController();
    const timeout = setTimeout(fail, 15000);
    function done() {
      clearTimeout(timeout);
      abort.abort();
    }
    function fail() {
      done();
      reject(new Error('Could not read the file. Try a PNG, JPEG, MP4 or WebM.'));
    }
    element.addEventListener(name, () => { done(); resolve(); }, { once: true, signal: abort.signal });
    element.addEventListener('error', fail, { once: true, signal: abort.signal });
    begin();
  });
}

function idle() {
  return !recording && media.type !== 'live' && !loading && !drag;
}

async function openFile(file) {
  if (!file || !idle() || document.querySelector('dialog[open]')) return;
  if (!/^(image\/(png|jpeg|webp|avif)|video\/[\w.+-]+)$/i.test(file.type) && !/\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name)) {
    message('Choose a PNG, JPEG, WebP, AVIF or a browser-readable video.');
    return;
  }
  loading = true;
  controls();
  const video = file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name);
  const source = video ? document.createElement('video') : new Image();
  const next = { source, type: video ? 'video' : 'image', name: file.name || 'screenshot.png',
    items: [], undo: [], redo: [], locked: false, url: URL.createObjectURL(file) };
  try {
    await waitEvent(source, video ? 'loadeddata' : 'load', () => { source.src = next.url; });
    if (!dimensionsOK(source)) throw new Error('Try a smaller image or video, up to 36 megapixels.');
    if (video) {
      // Unfinalized WebM recordings can report an infinite duration.
      if (source.duration === Infinity) {
        await waitEvent(source, 'seeked', () => { source.currentTime = 1e9; });
        await waitEvent(source, 'seeked', () => { source.currentTime = 0; });
      }
      if (!Number.isFinite(source.duration) || !source.duration) throw new Error('The video has no usable duration.');
      source.onplay = () => { if (media === next) { syncPlayer(); startFrames(); } };
      source.onpause = () => { if (media === next) { stopFrames(); syncPlayer(); } };
      source.onseeked = () => { if (media === next) { showFrame(); syncPlayer(); } };
      source.onended = () => {
        if (media === next && recording) finish();
      };
      source.onerror = () => {
        if (media === next && recording) finish('Could not finish the video. Check the source file.', true);
      };
    }
    const last = media;
    stopFrames();
    installMedia(next);
    dispose(last);
    syncPlayer();
    message();
  } catch (error) {
    if (media !== next) dispose(next);
    message(error.message);
  } finally {
    loading = false;
    controls();
    outline();
  }
}

$('import').onclick = () => $('file').click();
$('file').onchange = event => {
  openFile(event.target.files[0]);
  event.target.value = '';
};
document.addEventListener('paste', event => {
  const file = event.clipboardData.files[0];
  if (file && !event.target.matches('input') && idle()) {
    event.preventDefault();
    openFile(file);
  }
});
document.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  if (idle()) $('stage').classList.add('over');
});
document.addEventListener('dragleave', () => $('stage').classList.remove('over'));
document.addEventListener('drop', event => {
  event.preventDefault();
  $('stage').classList.remove('over');
  openFile(event.dataTransfer.files[0]);
});
$('play').onclick = () => {
  if (!idle() || media.type !== 'video') return;
  const video = media.source;
  if (video.paused) video.play().catch(() => message('Could not start playback.'));
  else video.pause();
};
$('seek').oninput = () => {
  if (idle() && media.type === 'video') media.source.currentTime = Number($('seek').value);
};

function endSharing(reason = '') {
  if (media.type !== 'live' || recording) return;
  const live = media;
  stopFrames();
  installMedia(previousMedia);
  previousMedia = null;
  dispose(live);
  syncPlayer();
  if (reason) message(reason);
}

$('end').onclick = () => { endSharing(); message(); };
$('live').onclick = async () => {
  if (!idle()) return;
  if (!navigator.mediaDevices?.getDisplayMedia || !canvas.captureStream || !window.MediaRecorder) {
    return message('Live recording requires desktop Chrome or Edge with screen sharing enabled.');
  }
  loading = true;
  controls();
  const source = document.createElement('video');
  const next = { type: 'live', name: 'Shared screen', source, items: [], undo: [], redo: [], locked: false };
  try {
    next.stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30, max: 30 } }, audio: true,
      selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude'
    });
    source.muted = true;
    source.playsInline = true;
    source.srcObject = next.stream;
    await source.play();
    const [track] = next.stream.getVideoTracks();
    if (!dimensionsOK(source) || track.readyState !== 'live') throw new Error('Screen sharing ended before the preview was ready.');
    const stopped = () => {
      if (media !== next) return;
      if (recording) finish('Sharing ended.');
      else endSharing('Sharing ended.');
    };
    track.onended = stopped;
    source.onerror = stopped;
    previousMedia = media;
    if (media.type === 'video') media.source.pause();
    installMedia(next);
    startFrames();
    message('Live preview. Drag over private details before you start recording.');
  } catch (error) {
    if (media === next) endSharing();
    else dispose(next);
    message(error.name === 'NotAllowedError' ? 'Sharing was cancelled or blocked.' : error.message);
  } finally {
    loading = false;
    controls();
  }
};

async function audioTracks(live) {
  if (live) return $('audio').checked ? media.stream.getAudioTracks() : [];
  if (!$('sound').checked) return [];
  if (!media.audio) {
    const context = new AudioContext();
    const audio = context.createMediaElementSource(media.source);
    const out = context.createMediaStreamDestination();
    audio.connect(out);
    audio.connect(context.destination);
    media.audio = { context, out };
  }
  const { context } = media.audio;
  if (context.state !== 'running') {
    let timer;
    try {
      await Promise.race([
        context.resume(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Audio playback was blocked. Click Export video to retry.')), 4000);
        })
      ]);
    } finally { clearTimeout(timer); }
  }
  return media.audio.out.stream.getAudioTracks();
}

function complete(job) {
  if (recording !== job) return;
  const live = media.type === 'live';
  job.stream?.getTracks().forEach(track => track.stop());
  stopFrames();
  $('dismiss').hidden = false;
  recording = null;
  if (live) endSharing();
  else {
    media.source.pause();
    media.source.currentTime = job.position;
    syncPlayer();
    controls();
    outline();
  }
  if (job.cancel || !job.chunks.length) {
    message(job.reason || 'No video was produced. Try a longer recording.');
    return;
  }
  const mime = job.recorder.mimeType || job.chunks[0].type;
  saveFile(new Blob(job.chunks, { type: mime }), 'covercut-' + (live ? 'recording' : 'video') +
    (mime.includes('mp4') ? '.mp4' : '.webm'));
  if (job.reason) message(job.reason + ' Your partial recording is ready.', true);
}

function finish(reason = '', cancel = false) {
  const job = recording;
  if (!job || job.finishing) return;
  job.finishing = true;
  job.reason = reason;
  job.cancel = cancel;
  stopFrames();
  if (job.recorder?.state === 'recording') job.recorder.stop();
  else if (!job.recorder || !job.started) complete(job);
}

async function record() {
  if (recording || loading || drag) return;
  const live = media.type === 'live';
  if (live && !media.items.length) return message('Add at least one cover before recording.');
  const video = media.source;
  const job = { position: video.currentTime, chunks: [] };
  recording = job;
  selected = -1;
  controls();
  outline();
  $('dismiss').hidden = true;
  message(live ? 'Starting recording…' : 'Preparing video…');
  try {
    if (!window.MediaRecorder || !canvas.captureStream) throw new Error('This browser does not support video export.');
    if (!live) video.pause();
    const tracks = await audioTracks(live);
    if (job !== recording) return;
    if (!live && (video.currentTime || video.seeking)) {
      await waitEvent(video, 'seeked', () => { video.currentTime = 0; });
    }
    if (recording !== job) return;
    if (video.videoWidth !== canvas.width || video.videoHeight !== canvas.height) throw new Error('Check the new source size.');
    draw();
    job.stream = canvas.captureStream(30);
    for (const track of tracks) job.stream.addTrack(track.clone());
    const formats = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    const mimeType = formats.find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(job.stream, mimeType ? { mimeType } : {});
    job.recorder = recorder;
    job.bytes = 0;
    recorder.ondataavailable = event => {
      if (!event.data.size || job.cancel) return;
      job.chunks.push(event.data);
      job.bytes += event.data.size;
      if (job.bytes >= 512 * 1024 * 1024 && !job.finishing) {
        finish('Reached the 512 MiB recording buffer limit.');
      }
    };
    recorder.onerror = () => {
      job.cancel = true;
      job.reason = 'Video encoding failed. Try a smaller capture.';
      finish(job.reason, true);
    };
    recorder.onstop = () => complete(job);
    recorder.start(1000);
    job.started = performance.now();
    draw();
    if (!live) await video.play();
  } catch (error) {
    if (recording === job) finish(error.message, true);
  }
}

$('record').onclick = record;
$('stop').onclick = () => media.type === 'live' ? finish() : finish('Export cancelled.', true);
$('export').onclick = () => {
  if (!idle() || !media.items.length) return;
  if (media.type === 'video') return record();
  draw();
  canvas.toBlob(blob => saveFile(blob, 'covercut-image.png'), 'image/png');
};
window.addEventListener('beforeunload', event => {
  if (!recording) return;
  event.preventDefault();
  event.returnValue = true;
});
