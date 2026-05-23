// ARIA Background Script - per-tab browser telemetry and continuity capture

const BACKEND_URL = 'http://localhost:3000';
const MIN_DWELL_MS = 1200;

type PageContext = {
  title?: string;
  excerpt?: string;
  textPreview?: string;
  byline?: string;
  siteName?: string;
  timestamp?: number;
  links?: { text: string; href: string }[];
};

type TabState = {
  tabId: number;
  url: string;
  title?: string;
  startedAt: number;
  referrer?: string;
  context?: PageContext;
  source?: string;
};

const tabs = new Map<number, TabState>();

function isTrackableUrl(url?: string) {
  if (!url) return false;
  return /^(https?|file):/i.test(url);
}

function extractSearchQuery(url: string) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host.includes('google.') && parsed.pathname === '/search') return parsed.searchParams.get('q');
    if (host === 'duckduckgo.com') return parsed.searchParams.get('q');
    if (host.includes('bing.com') && parsed.pathname.startsWith('/search')) return parsed.searchParams.get('q');
    if (host.includes('perplexity.ai')) return parsed.searchParams.get('q') || parsed.pathname.split('/').filter(Boolean).pop();
  } catch {
    return null;
  }
  return null;
}

async function postJson(path: string, body: unknown) {
  try {
    await fetch(`${BACKEND_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    console.error(`[ARIA] Failed to POST ${path}`, e);
  }
}

async function flushTab(tabId: number, reason: string) {
  const state = tabs.get(tabId);
  if (!state || !isTrackableUrl(state.url)) return;

  const dwellTime = Math.max(Date.now() - state.startedAt, 0);
  const searchQuery = extractSearchQuery(state.url);
  const eventType = searchQuery ? 'search' : reason === 'link_click' ? 'link_click' : 'page_view';

  if (dwellTime < MIN_DWELL_MS && eventType === 'page_view') return;

  await postJson('/api/events', {
    url: state.url,
    title: state.context?.title || state.title || state.url,
    dwell_time: dwellTime,
    event_type: eventType,
    referrer: state.referrer,
    search_query: searchQuery,
    tab_id: tabId,
    content: {
      ...state.context,
      textPreview: [
        searchQuery ? `Search query: ${searchQuery}` : '',
        state.context?.textPreview || '',
        state.context?.links?.length ? `Visible links: ${state.context.links.map(link => `${link.text} -> ${link.href}`).join(' | ')}` : ''
      ].filter(Boolean).join('\n\n').slice(0, 7000)
    }
  });
}

async function syncTabs() {
  const openTabs = await chrome.tabs.query({});
  await postJson('/api/browser/state', {
    tabs: openTabs
      .filter(tab => isTrackableUrl(tab.url))
      .map(tab => {
        const state = tabs.get(tab.id!);
        return {
          id: tab.id,
          url: tab.url,
          title: tab.title,
          active: tab.active,
          windowId: tab.windowId,
          favIconUrl: tab.favIconUrl,
          context: state?.context
        };
      })
  });
}

async function startTab(tab: chrome.tabs.Tab, source = 'navigation', referrer?: string) {
  if (!tab.id || !isTrackableUrl(tab.url)) return;

  await flushTab(tab.id, source);
  tabs.set(tab.id, {
    tabId: tab.id,
    url: tab.url!,
    title: tab.title,
    startedAt: Date.now(),
    referrer,
    context: undefined,
    source
  });
  await syncTabs();
}

chrome.runtime.onInstalled.addListener(syncTabs);
chrome.runtime.onStartup.addListener(syncTabs);

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  await startTab(tab, 'activation');
});

chrome.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    await startTab(tab, 'navigation');
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await flushTab(tabId, 'closed');
  tabs.delete(tabId);
  await syncTabs();
});

chrome.webNavigation.onCommitted.addListener(async (details) => {
  if (details.frameId !== 0 || !isTrackableUrl(details.url)) return;
  const current = tabs.get(details.tabId);
  const tab = await chrome.tabs.get(details.tabId);
  await startTab({ ...tab, url: details.url }, 'navigation', current?.url);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (!tabId) return;

  if (message.type === 'SEMANTIC_CONTEXT') {
    const existing = tabs.get(tabId);
    if (existing) {
      tabs.set(tabId, { ...existing, context: message.data });
    }
  }

  if (message.type === 'LINK_CLICK') {
    const existing = tabs.get(tabId);
    if (existing) {
      tabs.set(tabId, {
        ...existing,
        context: {
          ...existing.context,
          textPreview: `${existing.context?.textPreview || ''}\n\nClicked link: ${message.data?.text || message.data?.href || 'unknown'} -> ${message.data?.href || ''}`.trim()
        }
      });
      void flushTab(tabId, 'link_click');
    }
  }
});

setInterval(syncTabs, 15000);
