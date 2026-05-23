import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { 
  ingestEvent, 
  getReconstructedContinuity, 
  searchContext, 
  getChatHistory,
  getSidebarData,
  getContextData,
  getGraphData,
  searchMemory,
  saveNoteToGraph
} from './services/cognition.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

const browserTabs = new Map<number, any>();
const telemetryState = {
  lastEventAt: null as string | null,
  lastUrl: null as string | null,
  eventCount: 0,
  captureHealth: 'waiting'
};

const settings = {
  model: 'balanced',
  mode: 'auto',
  capture: true,
  includeSearches: true,
  includeLocalFiles: true
};

app.use(cors());
app.use(express.json());

// Request Timing Middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 100) {
      console.log(`[ARIA Perf] ${req.method} ${req.url} - ${duration}ms`);
    }
  });
  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'ARIA Backend' });
});

app.post('/api/events', async (req, res) => {
  try {
    telemetryState.lastEventAt = new Date().toISOString();
    telemetryState.lastUrl = req.body?.url || null;
    telemetryState.eventCount += 1;
    telemetryState.captureHealth = 'live';
    const result = await ingestEvent(req.body);
    res.json(result);
  } catch (error) {
    console.error('Error ingesting event:', error);
    res.status(500).json({ error: 'Failed to ingest event' });
  }
});

app.post('/api/browser/state', (req, res) => {
  const tabs = Array.isArray(req.body?.tabs) ? req.body.tabs : [];
  for (const tab of tabs) {
    if (typeof tab.id === 'number') {
      browserTabs.set(tab.id, { ...tab, seen_at: new Date().toISOString() });
    }
  }
  res.json({ ok: true, tabs: browserTabs.size });
});

app.get('/api/tabs', (_req, res) => {
  res.json(Array.from(browserTabs.values()).sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active))));
});

app.get('/api/links', async (_req, res) => {
  try {
    const graph = await getGraphData();
    const links = graph.evidence
      .filter((item: any) => item.url && /^(https?|file):/i.test(item.url))
      .map((item: any) => ({
        title: item.title || item.url,
        url: item.url,
        timestamp: item.timestamp,
        type: item.metadata?.event_type || 'page'
      }));
    res.json(links);
  } catch (error) {
    console.error('Error fetching links:', error);
    res.status(500).json({ error: 'Failed to fetch links' });
  }
});

app.post('/api/tabs/open', (req, res) => {
  const url = req.body?.url;
  if (!url || !/^(https?|file):/i.test(url)) return res.status(400).json({ error: 'Valid URL required' });
  res.json({ action: { type: 'OPEN_URL', url } });
});

app.get('/api/telemetry', (_req, res) => {
  res.json({
    ...telemetryState,
    trackedTabs: browserTabs.size,
    settings
  });
});

app.get('/api/settings', (_req, res) => {
  res.json(settings);
});

app.post('/api/settings', (req, res) => {
  Object.assign(settings, {
    ...(typeof req.body?.model === 'string' ? { model: req.body.model } : {}),
    ...(typeof req.body?.mode === 'string' ? { mode: req.body.mode } : {}),
    ...(typeof req.body?.capture === 'boolean' ? { capture: req.body.capture } : {}),
    ...(typeof req.body?.includeSearches === 'boolean' ? { includeSearches: req.body.includeSearches } : {}),
    ...(typeof req.body?.includeLocalFiles === 'boolean' ? { includeLocalFiles: req.body.includeLocalFiles } : {})
  });
  res.json(settings);
});

app.get('/api/continuity', async (req, res) => {
  try {
    const continuity = await getReconstructedContinuity();
    res.json(continuity || { message: 'No active continuity detected' });
  } catch (error) {
    console.error('Error fetching continuity:', error);
    res.status(500).json({ error: 'Failed to fetch continuity' });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const invId = req.query.id ? parseInt(req.query.id as string) : undefined;
    const history = await getChatHistory(invId);
    res.json(history);
  } catch (error) {
    console.error('Error fetching history:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

app.get('/api/sidebar', async (req, res) => {
  try {
    const data = await getSidebarData();
    res.json(data);
  } catch (error) {
    console.error('Error fetching sidebar:', error);
    res.status(500).json({ error: 'Failed to fetch sidebar' });
  }
});

app.get('/api/context', async (req, res) => {
  try {
    const invId = req.query.id ? parseInt(req.query.id as string) : undefined;
    const data = await getContextData(invId);
    res.json(data || { message: 'No active context' });
  } catch (error) {
    console.error('Error fetching context:', error);
    res.status(500).json({ error: 'Failed to fetch context' });
  }
});

app.get('/api/graph', async (req, res) => {
  try {
    const invId = req.query.id ? parseInt(req.query.id as string) : undefined;
    res.json(await getGraphData(invId));
  } catch (error) {
    console.error('Error fetching graph:', error);
    res.status(500).json({ error: 'Failed to fetch graph' });
  }
});

app.post('/api/graph/save', async (req, res) => {
  try {
    const invId = parseInt(req.body?.investigationId);
    if (!invId) return res.status(400).json({ error: 'investigationId required' });
    res.json(await saveNoteToGraph(invId, String(req.body?.note || ''), req.body?.title || 'Saved note'));
  } catch (error) {
    console.error('Error saving graph note:', error);
    res.status(500).json({ error: 'Failed to save note to graph' });
  }
});

app.get('/api/memory/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    const invId = req.query.id ? parseInt(req.query.id as string) : undefined;
    if (!query) return res.status(400).json({ error: 'q required' });
    res.json(await searchMemory(query, invId));
  } catch (error) {
    console.error('Error searching memory:', error);
    res.status(500).json({ error: 'Memory search failed' });
  }
});

app.post('/api/automation/plan', (req, res) => {
  const goal = String(req.body?.goal || '').trim();
  if (!goal) return res.status(400).json({ error: 'goal required' });
  const lower = goal.toLowerCase();
  const steps = [];
  
  // Basic NLP for extraction
  const extractOrigin = goal.match(/from ([\w\s]+?)(?: to| on| for)/i)?.[1]?.trim() || '';
  const extractDest = goal.match(/to ([\w\s]+?)(?: from| on| for)/i)?.[1]?.trim() || '';
  
  if (/(flight|train|hotel|book|ticket|travel)/.test(lower)) {
    steps.push({ label: 'Analyze travel parameters and dates', url: null, risk: 'low' });
    if (extractOrigin && extractDest) {
      steps.push({ label: `Search live options: ${extractOrigin} to ${extractDest}`, url: `https://www.google.com/travel/flights?q=${encodeURIComponent(extractOrigin + ' to ' + extractDest)}`, risk: 'low' });
    } else {
      steps.push({ label: 'Search live travel options', url: `https://www.google.com/travel/flights?q=${encodeURIComponent(goal)}`, risk: 'low' });
    }
    steps.push({ label: 'Compare price, duration, and cancellation rules across top carriers', url: `https://www.google.com/search?q=${encodeURIComponent(goal + ' compare options')}`, risk: 'low' });
    steps.push({ label: 'Synthesize best itinerary in workspace', url: null, risk: 'low' });
    steps.push({ label: 'Proceed to checkout page', url: null, risk: 'requires_confirmation' });
  } else if (/(movie|cinema|showtime|film)/.test(lower)) {
    steps.push({ label: 'Find local theaters and showtimes', url: `https://www.google.com/search?q=${encodeURIComponent(goal + ' showtimes near me')}`, risk: 'low' });
    steps.push({ label: 'Check seat availability and pricing', url: null, risk: 'low' });
    steps.push({ label: 'Navigate to ticketing partner (Fandango/AMC)', url: null, risk: 'requires_confirmation' });
  } else if (/(write|draft|compose|essay|blog|post)/.test(lower)) {
    steps.push({ label: 'Gather context from active Knowledge Graph', url: null, risk: 'low' });
    steps.push({ label: 'Outline structure and key points', url: null, risk: 'low' });
    steps.push({ label: 'Draft content in Google Docs', url: 'https://docs.google.com/document/create', risk: 'account_access' });
    steps.push({ label: 'Auto-fill drafted text', url: null, risk: 'requires_confirmation' });
  } else if (/(mail|email|gmail|send)/.test(lower)) {
    steps.push({ label: 'Open Gmail compose window', url: 'https://mail.google.com/mail/u/0/#compose', risk: 'account_access' });
    steps.push({ label: 'Draft the message using conversation context', url: null, risk: 'low' });
    steps.push({ label: 'Stop before sending', url: null, risk: 'requires_confirmation' });
  } else {
    steps.push({ label: 'Search the web for the task context', url: `https://www.google.com/search?q=${encodeURIComponent(goal)}`, risk: 'low' });
    steps.push({ label: 'Collect evidence into the active graph', url: null, risk: 'low' });
    steps.push({ label: 'Formulate execution strategy', url: null, risk: 'low' });
    steps.push({ label: 'Ask for confirmation before external side effects', url: null, risk: 'requires_confirmation' });
  }
  res.json({ goal, steps });
});

app.get('/api/search', async (req, res) => {
  try {
    const query = req.query.q as string;
    const isNewChat = req.query.newChat === 'true';
    const invId = req.query.id ? parseInt(req.query.id as string) : undefined;
    const model = (req.query.model as any) || settings.model;
    const mode = (req.query.mode as any) || settings.mode;
    const selectedTabIds = String(req.query.tabs || '')
      .split(',')
      .map(id => parseInt(id))
      .filter(Boolean);
    const selectedTabs = selectedTabIds.map(id => browserTabs.get(id)).filter(Boolean);
    if (!query) return res.status(400).json({ error: 'Query required' });
    const results = await searchContext(query, isNewChat, invId, { model, mode, selectedTabs });
    res.json(results);
  } catch (error) {
    console.error('Error during search:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

app.listen(port, () => {
  console.log(`ARIA Backend running on port ${port}`);
});
