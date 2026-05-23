// ARIA Content Script - semantic page, search, and click evidence extraction
import { Readability } from '@mozilla/readability';

function visibleText(value: string | null | undefined) {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function extractSearchQuery() {
  const url = new URL(window.location.href);
  const host = url.hostname.replace(/^www\./, '');
  if (host.includes('google.') && url.pathname === '/search') return url.searchParams.get('q');
  if (host === 'duckduckgo.com') return url.searchParams.get('q');
  if (host.includes('bing.com') && url.pathname.startsWith('/search')) return url.searchParams.get('q');
  const searchBox = document.querySelector<HTMLInputElement>('textarea[name="q"], input[name="q"], input[type="search"]');
  return visibleText(searchBox?.value);
}

function extractLinks() {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
    .map(link => ({
      text: visibleText(link.innerText || link.getAttribute('aria-label') || link.title),
      href: link.href
    }))
    .filter(link => link.href && link.text)
    .slice(0, 40);
}

function extractSemanticContext() {
  const documentClone = document.cloneNode(true) as Document;
  const reader = new Readability(documentClone);
  const article = reader.parse();
  const searchQuery = extractSearchQuery();
  const bodyText = visibleText(document.body?.innerText).slice(0, 6000);

  chrome.runtime.sendMessage({
    type: 'SEMANTIC_CONTEXT',
    data: {
      title: article?.title || document.title,
      excerpt: article?.excerpt,
      textPreview: [
        searchQuery ? `Search query: ${searchQuery}` : '',
        article?.textContent || bodyText
      ].filter(Boolean).join('\n\n').slice(0, 7000),
      byline: article?.byline,
      siteName: article?.siteName || window.location.hostname,
      searchQuery,
      links: extractLinks(),
      timestamp: Date.now()
    }
  });
}

document.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!link) return;
  chrome.runtime.sendMessage({
    type: 'LINK_CLICK',
    data: {
      href: link.href,
      text: visibleText(link.innerText || link.getAttribute('aria-label') || link.title),
      timestamp: Date.now()
    }
  });
}, true);

setTimeout(extractSemanticContext, 800);
setTimeout(extractSemanticContext, 3000);

function injectAriaSurface() {
  if (document.getElementById('aria-web-surface')) return;

  const root = document.createElement('div');
  root.id = 'aria-web-surface';
  root.innerHTML = `
    <style>
      #aria-web-surface, #aria-web-surface * { box-sizing: border-box; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      #aria-rail { position: fixed; right: 0; top: 0; bottom: 0; width: 68px; z-index: 2147483646; background: #FCFBF9; border-left: 1px solid #E9E7E2; display: flex; flex-direction: column; align-items: center; gap: 20px; padding-top: 24px; color: #77746F; box-shadow: -4px 0 24px rgba(0,0,0,0.02); }
      .aria-rail-btn { width: 44px; height: 44px; border: 0; border-radius: 12px; background: transparent; color: #A3A09A; display: grid; place-items: center; cursor: pointer; transition: all 0.2s ease; }
      .aria-rail-btn:hover { background: #F2EFE9; color: #55524C; }
      .aria-rail-btn.active { background: #2C2B29; color: #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,.15); }
      .aria-rail-ico { width: 20px; height: 20px; position: relative; display: block; }
      .ico-panel:before,.ico-panel:after { content:""; position:absolute; inset:2px; border:2px solid currentColor; border-radius:3px; } .ico-panel:after{ left:8px; border-left:2px solid currentColor; border-top:0; border-right:0; border-bottom:0; border-radius:0; }
      .ico-sliders:before { content:""; position:absolute; left:3px; right:3px; top:4px; height:2px; background:currentColor; box-shadow:0 5px 0 currentColor,0 10px 0 currentColor; } .ico-grid { display:grid; grid-template-columns:repeat(2,8px); gap:2px; padding:1px; } .ico-grid:before,.ico-grid:after { content:""; border:2px solid currentColor; border-radius:2px; width:8px; height:8px; display:block; } .ico-bar:before{content:""; position:absolute; left:3px; bottom:2px; width:3px; height:10px; background:currentColor; box-shadow:6px -6px 0 currentColor,12px -3px 0 currentColor;} .ico-tag:before{content:""; position:absolute; inset:3px; border:2px solid currentColor; transform:rotate(-35deg); border-radius:3px;} .ico-eraser:before{content:""; position:absolute; inset:4px 2px; border:2px solid currentColor; transform:rotate(-38deg); border-radius:3px;} .ico-cable:before{content:""; position:absolute; inset:3px; border-left:2px solid currentColor; border-right:2px solid currentColor; border-radius:6px;}
      #aria-panel { position: fixed; right: 80px; top: 16px; bottom: 16px; width: 420px; z-index: 2147483645; background: #FFFFFF; border: 1px solid #E9E7E2; box-shadow: -8px 8px 40px rgba(0,0,0,.08); border-radius: 24px; color: #2C2B29; display: none; flex-direction: column; overflow: hidden; animation: slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
      @keyframes slideIn { from { transform: translateX(20px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      #aria-panel.open { display: flex; }
      #aria-panel-head { flex: 0 0 72px; display:flex; align-items:center; justify-content:space-between; padding:0 24px; border-bottom:1px solid #F2EFE9; background: #FCFBF9; }
      #aria-panel-title { font-weight: 800; font-size: 16px; letter-spacing: -0.02em; } #aria-panel-sub { font-size: 12px; color:#A3A09A; margin-top:2px; font-weight: 500; }
      #aria-panel-body { flex: 1; overflow-y:auto; padding:24px; display:flex; flex-direction:column; gap:20px; }
      .aria-tabs { display:flex; gap:6px; padding: 4px; background: #F2EFE9; border-radius: 10px; } .aria-tab { flex: 1; border: none; background:transparent; border-radius:6px; padding:8px 0; font-size:12px; font-weight: 600; color:#77746F; cursor:pointer; transition: all 0.2s; } .aria-tab.active{background:#FFFFFF;color:#2C2B29;box-shadow: 0 2px 8px rgba(0,0,0,.04);}
      .aria-section h3 { font-size:13px; margin:0 0 12px; font-weight:700; text-transform: uppercase; letter-spacing: 0.05em; color: #A3A09A; } .aria-section p { margin:0 0 12px; color:#55524C; font-size:14px; line-height:1.6; }
      .aria-link { display:block; padding:12px 16px; border:1px solid #E9E7E2; border-radius: 12px; text-decoration:none; color:#2C2B29; font-size:13px; font-weight: 500; transition: border-color 0.2s; margin-bottom: 8px; } .aria-link:hover { border-color: #D9654B; } .aria-link small{display:block;color:#A3A09A; margin-top:4px; font-weight: 400; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
      #aria-chat-log { display:flex; flex-direction: column; gap:16px; } .aria-msg { font-size:14px; line-height:1.5; max-width:90%; padding: 14px 18px; } .aria-user { align-self:flex-end; background:#2C2B29; color:#FFFFFF; border-radius:18px 18px 4px 18px; } .aria-assistant { align-self:flex-start; background:#F2EFE9; color:#2C2B29; border-radius:18px 18px 18px 4px; border: 1px solid #E9E7E2; }
      #aria-input-wrap { flex: 0 0 auto; margin:0 20px 20px; background:#FFFFFF; border:1px solid #E9E7E2; border-radius:20px; padding:10px 14px; display:flex; gap:12px; align-items:flex-end; box-shadow:0 4px 24px rgba(0,0,0,.04); transition: border-color 0.2s, box-shadow 0.2s; }
      #aria-input-wrap:focus-within { border-color: #D9654B; box-shadow: 0 8px 32px rgba(217,101,75,.08); }
      #aria-input { flex:1; min-height:40px; max-height:120px; resize:none; border:0; outline:0; font-size:14px; background:transparent; color:#2C2B29; line-height:1.5; padding-top: 10px; } #aria-input::placeholder { color: #A3A09A; }
      #aria-send { width:36px; height:36px; border:0; border-radius:18px; background:#D9654B; color:white; cursor:pointer; font-weight: bold; transition: transform 0.1s; display: grid; place-items: center; } #aria-send:active { transform: scale(0.92); }
      
      #aria-spotlight { position: fixed; left: 50%; top: 20vh; transform: translateX(-50%); width: 680px; z-index: 2147483647; background: #FCFBF9; border: 1px solid #E9E7E2; border-radius: 24px; box-shadow: 0 24px 80px rgba(0,0,0,.15), 0 0 0 1px rgba(0,0,0,.02); padding: 18px 24px; display: none; align-items:center; gap:16px; animation: popIn 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
      @keyframes popIn { from { transform: translate(-50%, -10px) scale(0.98); opacity: 0; } to { transform: translate(-50%, 0) scale(1); opacity: 1; } }
      #aria-spotlight.open { display:flex; } 
      #aria-spotlight-icon { width: 32px; height: 32px; background: #D9654B; border-radius: 10px; display: grid; place-items: center; color: white; font-weight: 800; font-size: 14px; flex-shrink: 0; box-shadow: 0 4px 12px rgba(217,101,75,.2); }
      #aria-spotlight input { flex:1; border:0; outline:0; background:transparent; font-size:22px; font-weight: 500; color:#2C2B29; letter-spacing: -0.01em; }
      #aria-spotlight input::placeholder { color: #A3A09A; font-weight: 400; }
      #aria-spotlight-hint { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #A3A09A; background: #F2EFE9; padding: 6px 10px; border-radius: 8px; flex-shrink: 0; }
    </style>
    <div id="aria-rail">
      <button class="aria-rail-btn active" data-open="panel" title="ARIA"><span class="aria-rail-ico ico-panel"></span></button>
      <button class="aria-rail-btn" data-mode="context" title="Context"><span class="aria-rail-ico ico-sliders"></span></button>
      <button class="aria-rail-btn" data-mode="links" title="Links"><span class="aria-rail-ico ico-grid"></span></button>
      <button class="aria-rail-btn" data-mode="graph" title="Graph"><span class="aria-rail-ico ico-bar"></span></button>
      <button class="aria-rail-btn" data-mode="agent" title="Agent"><span class="aria-rail-ico ico-cable"></span></button>
    </div>
    <div id="aria-spotlight">
      <div id="aria-spotlight-icon">A</div>
      <input id="aria-spotlight-input" placeholder="Ask ARIA about this page..." autocomplete="off" spellcheck="false" />
      <div id="aria-spotlight-hint">ESC to close</div>
    </div>
    <aside id="aria-panel" class="open">
      <div id="aria-panel-head"><div><div id="aria-panel-title">ARIA Cognitive Layer</div><div id="aria-panel-sub">${visibleText(document.title) || location.hostname}</div></div><button id="aria-close" class="aria-tab" style="width: auto; padding: 6px 12px;">Close</button></div>
      <div id="aria-panel-body">
        <div class="aria-tabs"><button class="aria-tab active" data-view="context">Context</button><button class="aria-tab" data-view="chat">Chat</button><button class="aria-tab" data-view="links">Links</button></div>
        <div id="aria-view"></div>
      </div>
      <div id="aria-input-wrap"><textarea id="aria-input" placeholder="Ask a question or request a task..."></textarea><button id="aria-send">↑</button></div>
    </aside>`;
  document.documentElement.appendChild(root);

  const panel = root.querySelector('#aria-panel') as HTMLElement;
  const view = root.querySelector('#aria-view') as HTMLElement;
  const input = root.querySelector('#aria-input') as HTMLTextAreaElement;
  const spotlight = root.querySelector('#aria-spotlight') as HTMLElement;
  const spotlightInput = root.querySelector('#aria-spotlight-input') as HTMLInputElement;
  const links = extractLinks();
  const renderContext = () => {
    view.innerHTML = `<div class="aria-section"><h3>Current Understanding</h3><p><strong>Page</strong><br>${visibleText(document.title) || location.href}</p><p><strong>Search</strong><br>${extractSearchQuery() || 'No search query detected on this page.'}</p><p><strong>Captured links</strong><br>${links.length} visible links available.</p></div>`;
  };
  const renderLinks = () => {
    view.innerHTML = `<div class="aria-section"><h3>Links</h3>${links.slice(0, 24).map(link => `<a class="aria-link" href="${link.href}" target="_blank" rel="noreferrer">${link.text}<small>${link.href}</small></a>`).join('') || '<p>No links found.</p>'}</div>`;
  };
  const renderChat = () => {
    view.innerHTML = `<div id="aria-chat-log"><div class="aria-msg aria-assistant">Hi, I can summarize this page, extract links, compare it with selected tabs in the main ARIA app, or plan a browser task.</div></div>`;
  };
  const setView = (name: string) => {
    root.querySelectorAll('.aria-tab[data-view]').forEach(btn => btn.classList.toggle('active', (btn as HTMLElement).dataset.view === name));
    if (name === 'links') renderLinks();
    else if (name === 'chat') renderChat();
    else renderContext();
  };
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setView('chat');
    const log = root.querySelector('#aria-chat-log') as HTMLElement;
    log.insertAdjacentHTML('beforeend', `<div class="aria-msg aria-user">${text}</div>`);
    input.value = '';
    const q = `${text}\n\nCurrent page: ${document.title}\n${location.href}\n\nPage text:\n${visibleText(document.body.innerText).slice(0, 3000)}`;
    try {
      const res = await fetch(`http://localhost:3000/api/search?q=${encodeURIComponent(q)}&mode=agent&model=balanced`);
      const data = await res.json();
      log.insertAdjacentHTML('beforeend', `<div class="aria-msg aria-assistant">${String(data.answer || data.error || 'No answer').replace(/\n/g, '<br>')}</div>`);
    } catch {
      log.insertAdjacentHTML('beforeend', `<div class="aria-msg aria-assistant">ARIA backend is not reachable on localhost:3000.</div>`);
    }
  };

  root.querySelector('[data-open="panel"]')?.addEventListener('click', () => panel.classList.toggle('open'));
  root.querySelector('#aria-close')?.addEventListener('click', () => panel.classList.remove('open'));
  root.querySelectorAll('.aria-tab[data-view]').forEach(btn => btn.addEventListener('click', () => setView((btn as HTMLElement).dataset.view || 'context')));
  root.querySelector('[data-mode="links"]')?.addEventListener('click', () => { panel.classList.add('open'); setView('links'); });
  root.querySelector('[data-mode="context"]')?.addEventListener('click', () => { panel.classList.add('open'); setView('context'); });
  root.querySelector('[data-mode="agent"]')?.addEventListener('click', () => { spotlight.classList.toggle('open'); spotlightInput.focus(); });
  root.querySelector('#aria-send')?.addEventListener('click', () => ask(input.value));
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(input.value); } });
  spotlightInput.addEventListener('keydown', event => { if (event.key === 'Enter') { ask(spotlightInput.value); spotlightInput.value = ''; spotlight.classList.remove('open'); } });
  window.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); spotlight.classList.toggle('open'); spotlightInput.focus(); } });
  renderContext();
}

if (!location.href.startsWith('chrome://') && !location.href.includes('localhost:5173')) {
  injectAriaSurface();
}
