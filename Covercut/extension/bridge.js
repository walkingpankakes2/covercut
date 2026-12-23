// Shared by the popup and the event-driven worker. Pin the second injection to
// the same document. A navigation between calls must not target a new page.
globalThis.runCovercut = async function runCovercut(tabId, operation, options = {}) {
  const { frameId = 0, expected = '', prefs } = options;
  const settings = prefs || await chrome.storage.local.get(Covercut.defaults);
  let result;
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      files: ['shared.js', 'detect.js', 'page.js']
    });
    if (!frame?.documentId) throw new Error('Missing document');
    const [reply] = await chrome.scripting.executeScript({
      target: { tabId, documentIds: [frame.documentId] },
      func: (action, preferences, selection) => globalThis.covercutPage.run(action, preferences, selection),
      args: [operation, Covercut.settings(settings), expected]
    });
    result = reply?.result;
  } catch {
    // Browser settings, store pages and cross-origin frames can reject injection.
  }
  result ||= { ok: false, unavailable: true, message: 'Open a regular webpage. This page or frame is restricted.' };
  const warning = !result.ok || result.missing || result.limited;
  if (frameId === 0 || warning) {
    await Promise.allSettled([
      chrome.action.setBadgeBackgroundColor({ tabId, color: warning ? '#b93810' : '#272331' }),
      chrome.action.setBadgeText({ tabId, text: warning ? '!' : (result.count ? String(result.count) : '') }),
      chrome.action.setTitle({ tabId, title: warning ? result.message : 'Covercut' })
    ]);
  }
  return result;
};
