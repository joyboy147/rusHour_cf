const extensionApi = globalThis.browser ?? globalThis.chrome;

// Chrome serializes this function before running it in the Codeforces tab.
export function readAccountHandle() {
  if (location.origin !== "https://codeforces.com") return null;
  const links = document.querySelectorAll("#header .lang-chooser a[href]");
  for (const link of links) {
    const url = new URL(link.href);
    if (url.origin !== location.origin) continue;
    const match = url.pathname.match(/^\/profile\/([a-z0-9_.-]{1,24})\/?$/i);
    if (match) return match[1];
  }
  return null;
}

export async function findAccountHandle() {
  const tabs = await extensionApi.tabs.query({ url: "https://codeforces.com/*" });
  tabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
  for (const tab of tabs) {
    if (tab.id == null || tab.discarded) continue;
    try {
      const [injection] = await extensionApi.scripting.executeScript({
        target: { tabId: tab.id },
        func: readAccountHandle
      });
      if (injection?.result) return injection.result;
    } catch {
      // The tab may have closed or navigated before Chrome ran the script.
    }
  }
  return null;
}
