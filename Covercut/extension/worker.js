importScripts('shared.js', 'bridge.js');

const menuNames = {
  blur: 'Blur selected text with Covercut',
  block: 'Block selected text with Covercut',
  sticker: 'Add a Covercut sticker'
};
const pages = ['https://*/*', 'http://*/*'];

chrome.runtime.onInstalled.addListener(async () => {
  const prefs = Covercut.settings(await chrome.storage.local.get(Covercut.defaults));
  chrome.contextMenus.removeAll(() => {
    // Keep a single selection action. Never echo selected words into the menu.
    chrome.contextMenus.create({
      id: 'cover', title: menuNames[prefs.style], contexts: ['selection'], documentUrlPatterns: pages
    });
    chrome.contextMenus.create({
      id: 'undo', title: 'Undo last Covercut cover', contexts: ['page'], documentUrlPatterns: pages
    });
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.style) {
    const style = Covercut.settings({ style: changes.style.newValue }).style;
    chrome.contextMenus.update('cover', { title: menuNames[style] });
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!Number.isInteger(tab?.id) || !['cover', 'undo'].includes(info.menuItemId)) return;
  return runCovercut(tab.id, info.menuItemId, {
    frameId: info.frameId ?? 0,
    expected: info.selectionText || ''
  });
});

chrome.commands.onCommand.addListener((name, tab) => {
  if (Number.isInteger(tab?.id) && ['cover', 'undo'].includes(name)) return runCovercut(tab.id, name);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !Number.isInteger(tabId) ||
      message?.type !== 'coverage' || !Number.isInteger(message.count)) return;
  void Promise.allSettled([
    chrome.action.setBadgeBackgroundColor({ tabId, color: message.check ? '#b93810' : '#272331' }),
    chrome.action.setBadgeText({ tabId, text: message.check ? '!' : String(message.count || '') }),
    chrome.action.setTitle({ tabId, title: message.check ? 'Check your covers before recording.' : 'Covercut' })
  ]);
});
