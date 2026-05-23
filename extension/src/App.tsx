import { useState, useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import { 
  Sparkles, 
  ArrowUp, Paperclip, ChevronDown, 
  ChevronRight, MousePointer2,
  Sidebar as SidebarIcon, SlidersHorizontal, BarChart2, Tag, Eraser, Cable, MessageSquare,
  Lightbulb, Edit3, X, Network, LayoutGrid, Folder, ArrowUpRight, Brain, ExternalLink,
  CheckCircle2, AlertTriangle
} from 'lucide-react'

const BACKEND_URL = 'http://localhost:3000';

// --- TYPES ---

interface Message {
  role: 'user' | 'assistant';
  message: string;
  timestamp: string;
}

interface SidebarData {
  journeys: any[];
  investigations: any[];
  sessions: any[];
}

interface ContextData {
  topic?: string;
  overlapping: any[];
  evidence: any[];
  relationships: any[];
}

interface AriaSettings {
  model: 'fast' | 'balanced' | 'deep';
  mode: 'auto' | 'recall' | 'research' | 'agent';
  capture: boolean;
  includeSearches: boolean;
  includeLocalFiles: boolean;
}

interface TelemetryData {
  lastEventAt: string | null;
  lastUrl: string | null;
  eventCount: number;
  trackedTabs: number;
  captureHealth: string;
}

interface GraphData {
  nodes: any[];
  edges: any[];
  evidence: any[];
}

type SidebarSection = 'chats' | 'tabs' | 'graphs' | 'links';

const defaultSettings: AriaSettings = {
  model: 'balanced',
  mode: 'auto',
  capture: true,
  includeSearches: true,
  includeLocalFiles: true
};

// --- SUB-COMPONENTS ---

const SlimNav = ({ toggleSidebar, isSidebarOpen, activeTool, onToolSelect }: { toggleSidebar: () => void, isSidebarOpen: boolean, activeTool: string, onToolSelect: (tool: string) => void }) => (
  <div className="w-[60px] h-full flex flex-col items-center py-5 gap-6 bg-[#F2EFE9] border-r border-[#E5E2DC] shrink-0 z-20 font-sans shadow-[inset_-1px_0_0_rgba(0,0,0,0.02)]">
    <div className="flex flex-col gap-6 text-[#77746F]">
      <button 
        onClick={toggleSidebar} 
        className={`p-2 rounded-xl transition-all duration-300 ${isSidebarOpen ? 'bg-white shadow-md text-black ring-1 ring-black/5' : 'hover:bg-black/5 text-gray-500'}`}
      >
        <SidebarIcon size={20} className={!isSidebarOpen ? "rotate-180" : ""} />
      </button>
      {[
        { key: 'controls', icon: SlidersHorizontal, label: 'Controls' },
        { key: 'workspace', icon: LayoutGrid, label: 'Workspace' },
        { key: 'analytics', icon: BarChart2, label: 'Analytics' },
        { key: 'library', icon: Folder, label: 'Library' },
        { key: 'tags', icon: Tag, label: 'Tags' },
        { key: 'clear', icon: Eraser, label: 'Clear draft' },
        { key: 'connectors', icon: Cable, label: 'Connectors' },
      ].map((item) => {
        const Icon = item.icon;
        const active = activeTool === item.key;
        return (
          <button
            key={item.key}
            title={item.label}
            aria-label={item.label}
            onClick={() => onToolSelect(item.key)}
            className={`p-2 rounded-xl transition-all relative ${active ? 'text-black bg-white shadow-sm border border-black/5' : 'hover:bg-black/5'}`}
          >
            <Icon size={20} />
            {active && (
              <div className="absolute top-1.5 right-1.5 w-2 h-2 bg-white rounded-full flex items-center justify-center border border-[#E5E2DC]">
                <div className="w-1 h-1 bg-[#D9654B] rounded-full" />
              </div>
            )}
          </button>
        );
      })}
    </div>
  </div>
);

const TimelineSidebar = ({ isOpen, sidebar, tabs, links, activeInvId, selectedTabIds, onSelect, onToggleTab }: { isOpen: boolean, sidebar: SidebarData, tabs: any[], links: any[], activeInvId?: number, selectedTabIds: number[], onSelect: (id: number) => void, onToggleTab: (id: number) => void }) => {
  const [section, setSection] = useState<SidebarSection>('chats');
  if (!isOpen) return null;

  return (
    <div className="w-[300px] h-full bg-[#F2EFE9] border-r border-[#E5E2DC] flex flex-col shrink-0 font-sans animate-in slide-in-from-left duration-300 shadow-[inset_-1px_0_0_rgba(0,0,0,0.01)]">
      <div className="p-6 flex items-center justify-between border-b border-[#E5E2DC]/50">
        <h2 className="text-[17px] font-bold text-[#2C2B29] tracking-tight">Workspace</h2>
      </div>

      <div className="grid grid-cols-4 gap-1 border-b border-[#E5E2DC]/60 px-4 py-3">
        {(['chats', 'tabs', 'graphs', 'links'] as SidebarSection[]).map(item => (
          <button key={item} onClick={() => setSection(item)} className={`rounded-md px-2 py-1.5 text-[10px] font-bold uppercase tracking-tight ${section === item ? 'bg-white text-[#2C2B29] shadow-sm' : 'text-[#77746F] hover:bg-white/50'}`}>{item}</button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6 custom-scrollbar">
        <div className="relative pt-5">
          {section === 'chats' && (
            <div className="space-y-1.5">
              {sidebar.investigations.map((inv, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => inv.id && onSelect(inv.id)}
                    className={`flex items-start gap-4 py-1 group cursor-pointer transition-all`}
                  >
                    <div className="relative pt-[10px]">
                      {inv.id === activeInvId ? (
                        <div className="w-2 h-2 rounded-full bg-[#E63E6D] ring-[4px] ring-pink-200/40 relative z-10 ml-[1px]"></div>
                      ) : (
                        <div className="w-[5px] h-[5px] rounded-full bg-[#C4C2BC] relative z-10 ml-[2.5px] group-hover:bg-[#A3A09A] transition-colors"></div>
                      )}
                    </div>
                    <div className={`flex-1 text-[13px] leading-snug py-2 px-3 -ml-3 rounded-xl border border-transparent transition-all relative ${inv.id === activeInvId ? 'bg-[#E5E2DC] text-[#2C2B29] font-semibold border-[#DCDAD4] shadow-sm' : 'text-[#77746F] hover:bg-black/5'}`}>
                      <span className="truncate block pr-4">{inv.topic || 'Untitled graph'}</span>
                      {inv.id === activeInvId && (
                        <div className="absolute -bottom-2 right-4 shadow-sm animate-bounce">
                          <MousePointer2 size={16} fill="white" className="text-black rotate-[-15deg]" />
                        </div>
                      )}
                    </div>
                  </div>
              ))}
            </div>
          )}
          {section === 'tabs' && (
            <div className="space-y-2">
              {tabs.length > 0 ? tabs.map((tab) => {
                const selected = selectedTabIds.includes(tab.id);
                return (
                  <div key={tab.id} className={`rounded-lg border p-3 text-[12px] ${selected ? 'border-[#4F7565] bg-[#F0F6F3]' : 'border-[#E5E2DC] bg-white/70'}`}>
                    <button onClick={() => onToggleTab(tab.id)} className="block w-full text-left">
                      <span className="block truncate font-bold text-[#2C2B29]">{selected ? '@ ' : ''}{tab.title || tab.url}</span>
                      <span className="mt-1 block truncate text-[#77746F]">{tab.url}</span>
                    </button>
                    <a href={tab.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-[10px] font-bold uppercase tracking-widest text-[#D9654B]">Open page</a>
                  </div>
                );
              }) : <div className="rounded-lg border border-dashed border-[#D8D4CC] p-3 text-[12px] text-[#77746F]">Reload the Chrome extension to stream live tabs here.</div>}
            </div>
          )}
          {section === 'graphs' && (
            <div className="space-y-2">
              {sidebar.investigations.map(inv => (
                <button key={inv.id} onClick={() => onSelect(inv.id)} className={`block w-full rounded-lg border p-3 text-left text-[12px] ${inv.id === activeInvId ? 'border-[#D9654B] bg-[#FFF5F2]' : 'border-[#E5E2DC] bg-white/70'}`}>
                  <span className="block truncate font-bold text-[#2C2B29]">{inv.topic || 'Untitled graph'}</span>
                  <span className="mt-1 block text-[#A3A09A]">Graph #{inv.id}</span>
                </button>
              ))}
            </div>
          )}
          {section === 'links' && (
            <div className="space-y-2">
              {links.length > 0 ? links.slice(0, 40).map((link, i) => (
                <a key={`${link.url}-${i}`} href={link.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-[#E5E2DC] bg-white/70 p-3 text-[12px] hover:border-[#D9654B]/40">
                  <span className="block truncate font-bold text-[#2C2B29]">{link.title}</span>
                  <span className="mt-1 block truncate text-[#77746F]">{link.url}</span>
                </a>
              )) : <div className="rounded-lg border border-dashed border-[#D8D4CC] p-3 text-[12px] text-[#77746F]">Captured links will appear here.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TabMentionPicker = ({ tabs, selectedTabIds, onToggle }: { tabs: any[], selectedTabIds: number[], onToggle: (id: number) => void }) => (
  <div className="rounded-lg border border-[#E5E2DC] bg-white p-2 shadow-xl">
    <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-widest text-[#A3A09A]">Attach tabs</div>
    <div className="max-h-44 space-y-1 overflow-y-auto">
      {tabs.slice(0, 8).map(tab => (
        <button key={tab.id} onClick={() => onToggle(tab.id)} className={`block w-full rounded-md px-2 py-2 text-left text-[12px] ${selectedTabIds.includes(tab.id) ? 'bg-[#F0F6F3] text-[#4F7565]' : 'hover:bg-[#F7F5F0]'}`}>
          <span className="block truncate font-bold">{tab.title || tab.url}</span>
          <span className="block truncate text-[10px] opacity-70">{tab.url}</span>
        </button>
      ))}
    </div>
  </div>
);

const HomeWorkspace = ({ onSearch, onSelect, sidebar, tabs, selectedTabIds, onToggleTab, settings, onSettingsChange }: { onSearch: (q: string) => void, onSelect: (id: number) => void, sidebar: SidebarData, tabs: any[], selectedTabIds: number[], onToggleTab: (id: number) => void, settings: AriaSettings, onSettingsChange: (patch: Partial<AriaSettings>) => void }) => {
  const [query, setQuery] = useState('');
  const showMentions = query.includes('@') && tabs.length > 0;

  const handleKeyDown = (e: any) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (query.trim()) onSearch(query);
    }
  };

  return (
    <div className="flex-1 h-full bg-[#F2EFE9] flex flex-col relative overflow-hidden font-sans animate-in fade-in duration-700">
      <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10">
        <div className="px-4 py-1.5 bg-[#EAE8E2] border border-[#DCDAD4] text-[#6B6661] text-[11px] font-bold uppercase tracking-[0.25em] rounded-full hover:bg-[#E0DED7] transition-all shadow-sm cursor-pointer active:scale-95">
          Cognitive Continuity Layer
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col items-center pt-32 px-4 md:px-8 pb-20 custom-scrollbar bg-gradient-to-b from-[#F2EFE9] to-[#FCFBF9]">
        <div className="w-full max-w-[720px] flex flex-col items-center">
          <div className="flex items-center gap-5 mb-12 text-center animate-in slide-in-from-top-8 duration-1000">
            <div className="p-4 bg-white rounded-3xl shadow-2xl border border-black/5 ring-1 ring-black/5 animate-pulse">
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#D9654B]">
                <path d="M12 2v20M19.07 4.93l-14.14 14.14M22 12H2M19.07 19.07L4.93 4.93"/>
              </svg>
            </div>
            <h1 className="text-[48px] text-[#2C2B29] tracking-tighter leading-none" style={{ fontFamily: 'Georgia, serif' }}>
              Restore your thoughts
            </h1>
          </div>

          <div className="w-full bg-[#FCFBF9] border border-[#E9E7E2] shadow-[0_8px_30px_rgba(0,0,0,0.04)] rounded-[1.5rem] p-4 mb-16 transition-all focus-within:shadow-[0_12px_40px_rgba(0,0,0,0.08)] focus-within:border-[#D9654B]/20 flex flex-col scale-105">
            {selectedTabIds.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {tabs.filter(tab => selectedTabIds.includes(tab.id)).map(tab => (
                  <button key={tab.id} onClick={() => onToggleTab(tab.id)} className="rounded-md border border-[#4F7565]/30 bg-[#F0F6F3] px-2 py-1 text-[11px] font-bold text-[#4F7565]">@{tab.title || tab.url}</button>
                ))}
              </div>
            )}
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="What context should we restore today?"
              className="w-full bg-transparent resize-none outline-none text-[#2C2B29] placeholder:text-[#B5B2AB] font-medium text-[17px] min-h-[80px] px-2 pt-2 leading-relaxed"
            />
            {showMentions && <div className="mb-3"><TabMentionPicker tabs={tabs} selectedTabIds={selectedTabIds} onToggle={onToggleTab} /></div>}
            <div className="flex items-center justify-between mt-4 px-2 border-t border-[#F2EFE9] pt-4">
              <div className="flex items-center gap-5 text-[12px] font-bold text-[#77746F] uppercase tracking-wider">
                <button onClick={() => onSettingsChange({ model: settings.model === 'fast' ? 'balanced' : settings.model === 'balanced' ? 'deep' : 'fast' })} className="flex items-center gap-2 hover:text-[#D9654B] transition-colors group">
                   <div className="w-1.5 h-1.5 rounded-full bg-[#A3A09A] group-hover:bg-[#D9654B]"></div>
                   {settings.model === 'fast' ? 'Fast' : settings.model === 'deep' ? 'Deep' : 'Balanced'}
                </button>
                <button onClick={() => onSettingsChange({ mode: settings.mode === 'auto' ? 'recall' : settings.mode === 'recall' ? 'research' : settings.mode === 'research' ? 'agent' : 'auto' })} className="flex items-center gap-2 hover:text-[#D9654B] transition-colors group">
                  <Sparkles size={14} className="group-hover:rotate-12 transition-transform" /> 
                  {settings.mode}
                </button>
              </div>
              <div className="flex items-center gap-4">
                <button className="text-[#A3A09A] hover:text-[#2C2B29] transition-all hover:rotate-6"><Paperclip size={20} /></button>
                <button 
                  onClick={() => query.trim() && onSearch(query)}
                  disabled={!query.trim()}
                  className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all shadow-md active:scale-90 ${
                    query.trim() ? 'bg-[#D9654B] text-white hover:bg-[#C25841] rotate-0' : 'bg-[#E5E2DC] text-[#A3A09A]'
                  }`}
                >
                  <ArrowUp size={18} strokeWidth={3} />
                </button>
              </div>
            </div>
          </div>

          <div className="w-full animate-in slide-in-from-bottom-4 duration-1000 delay-300">
            <div className="flex items-center gap-2 text-[13px] font-bold text-[#55524C] mb-6 px-3 uppercase tracking-[0.2em]">
              <MessageSquare size={16} className="text-[#D9654B] opacity-50" /> Previous Continuities <ChevronDown size={14} className="opacity-40" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {sidebar.investigations.slice(0, 6).map((inv) => (
                <div 
                  key={inv.id}
                  onClick={() => onSelect(inv.id)}
                  className="bg-[#FCFBF9] border border-[#E9E7E2] p-5 rounded-[1.5rem] hover:shadow-xl cursor-pointer transition-all hover:border-[#D9654B]/30 flex flex-col h-[130px] justify-between group shadow-sm hover:-translate-y-1 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-10 transition-opacity">
                    <Brain size={40} className="text-[#D9654B]" />
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-[15px] text-[#2C2B29] font-semibold leading-[1.4] line-clamp-3 group-hover:text-[#D9654B] transition-colors">{inv.topic}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#A3A09A] font-bold uppercase tracking-widest">Restore Memory</span>
                    <ArrowUpRight size={14} className="text-[#D9654B] opacity-0 group-hover:opacity-100 transition-all translate-y-1 group-hover:translate-y-0" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const KnowledgeGraph = ({ context }: { context: ContextData }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const entities = (context.relationships || []).slice(0, 9);
  const overlaps = (context.overlapping || []).slice(0, 4);
  const center = isExpanded ? { x: 400, y: 300 } : { x: 150, y: 128 };
  const radius = isExpanded ? (entities.length > 5 ? 200 : 160) : (entities.length > 5 ? 92 : 76);
  const nodes = entities.map((entity: any, index: number) => {
    const angle = (Math.PI * 2 * index) / Math.max(entities.length, 1) - Math.PI / 2;
    return {
      ...entity,
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius
    };
  });

  if (entities.length === 0) {
    return (
      <div className="h-[260px] rounded-lg border border-dashed border-[#D8D4CC] bg-white/45 flex flex-col items-center justify-center text-center px-8">
        <Network size={28} className="text-[#D9654B] mb-3" />
        <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-[#77746F]">Graph waiting for evidence</p>
        <p className="text-[12px] text-[#A3A09A] mt-2 leading-relaxed">Run a search or browse a few pages. ARIA will connect entities here as soon as the backend ingests them.</p>
      </div>
    );
  }

  const GraphView = () => (
    <div className={`relative rounded-lg border border-[#E5E2DC] bg-[#FCFBF9] shadow-sm transition-all ${isExpanded ? 'fixed inset-4 z-[100] shadow-2xl flex flex-col' : 'overflow-hidden'}`}>
      <button 
        onClick={() => setIsExpanded(!isExpanded)} 
        className="absolute top-3 right-3 p-1.5 bg-white border border-[#E5E2DC] rounded-md text-[#77746F] hover:text-[#2C2B29] z-10"
        title={isExpanded ? "Collapse graph" : "Expand graph"}
      >
        {isExpanded ? <X size={16} /> : <ExternalLink size={16} />}
      </button>
      <svg viewBox={isExpanded ? "0 0 800 600" : "0 0 300 260"} className={`w-full ${isExpanded ? 'flex-1 min-h-0' : 'h-[260px]'}`} role="img" aria-label="Knowledge graph">
        <defs>
          <filter id="nodeShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#000" floodOpacity="0.08" />
          </filter>
        </defs>
        {nodes.map((node, i) => (
          <line key={`edge-${i}`} x1={center.x} y1={center.y} x2={node.x} y2={node.y} stroke="#D8D4CC" strokeWidth={isExpanded ? "2" : "1.4"} />
        ))}
        {nodes.map((node, i) => nodes.slice(i + 1).map((other, j) => (
          <line key={`mesh-${i}-${j}`} x1={node.x} y1={node.y} x2={other.x} y2={other.y} stroke="#EAE7E1" strokeWidth={isExpanded ? "1" : "0.7"} opacity="0.55" />
        )))}
        <circle cx={center.x} cy={center.y} r={isExpanded ? "60" : "34"} fill="#2C2B29" filter="url(#nodeShadow)" />
        <text x={center.x} y={center.y - (isExpanded ? 5 : 3)} textAnchor="middle" fill="white" fontSize={isExpanded ? "18" : "10"} fontWeight="700">ARIA</text>
        <text x={center.x} y={center.y + (isExpanded ? 20 : 12)} textAnchor="middle" fill="#F0DED6" fontSize={isExpanded ? "14" : "8"}>thread</text>
        {nodes.map((node, i) => (
          <g key={`${node.name}-${i}`} transform={`translate(${node.x}, ${node.y})`} filter="url(#nodeShadow)">
            <circle r={isExpanded ? "45" : "23"} fill={i % 3 === 0 ? '#D9654B' : i % 3 === 1 ? '#4F7565' : '#6B5C8A'} />
            <text y="-2" textAnchor="middle" fill="white" fontSize={isExpanded ? "14" : "8.5"} fontWeight="700">
              {String(node.name).split(' ')[0].slice(0, 10)}
            </text>
            <text y={isExpanded ? "18" : "10"} textAnchor="middle" fill="rgba(255,255,255,0.78)" fontSize={isExpanded ? "11" : "6.5"}>
              {String(node.category || 'entity').slice(0, 12)}
            </text>
          </g>
        ))}
      </svg>
      {overlaps.length > 0 && !isExpanded && (
        <div className="px-4 pb-4 -mt-1 space-y-2">
          {overlaps.map((item: any, i: number) => (
            <div key={i} className="flex items-center justify-between text-[11px] bg-white border border-[#E9E7E2] rounded-md px-3 py-2">
              <span className="truncate text-[#55524C]">{item.topic}</span>
              <span className="font-bold text-[#D9654B]">{item.shared_count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      {isExpanded && <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[90]" onClick={() => setIsExpanded(false)} />}
      <GraphView />
    </>
  );
};

const GraphInspector = ({ graph, onSaveNote, onSearchMemory }: { graph: GraphData, onSaveNote: (note: string) => void, onSearchMemory: (query: string) => void }) => {
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  return (
    <section className="space-y-3">
      <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">Graph Inspector</h4>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold">{graph.nodes.length}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Nodes</span></div>
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold">{graph.edges.length}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Edges</span></div>
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold">{graph.evidence.length}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Proofs</span></div>
      </div>
      <div className="flex gap-2">
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search graph memory" className="min-w-0 flex-1 rounded-lg border border-[#E5E2DC] bg-white px-3 py-2 text-[12px] outline-none" />
        <button onClick={() => query.trim() && onSearchMemory(query)} className="rounded-lg bg-[#2C2B29] px-3 py-2 text-[12px] font-bold text-white">Search</button>
      </div>
      <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Save this insight to the active graph" className="min-h-[76px] w-full resize-none rounded-lg border border-[#E5E2DC] bg-white px-3 py-2 text-[12px] outline-none" />
      <button onClick={() => note.trim() && (onSaveNote(note), setNote(''))} className="w-full rounded-lg border border-[#D9654B]/30 bg-[#FFF5F2] px-3 py-2 text-[12px] font-bold text-[#D9654B]">Save to graph</button>
      <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
        {graph.edges.slice(0, 8).map((edge, i) => (
          <div key={i} className="rounded-lg border border-[#E5E2DC] bg-white p-2 text-[11px] text-[#55524C]">
            <span className="font-bold">{edge.source}</span> <span aria-hidden="true">-&gt;</span> <span className="font-bold">{edge.target}</span>
            <span className="ml-2 text-[#A3A09A]">{edge.relationship_type}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

const ToolPanel = ({ activeTool, settings, telemetry, tabs, onSettingsChange, onNewSearch }: {
  activeTool: string;
  settings: AriaSettings;
  telemetry: TelemetryData;
  tabs: any[];
  onSettingsChange: (patch: Partial<AriaSettings>) => void;
  onNewSearch: () => void;
}) => {
  const Toggle = ({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) => (
    <button onClick={onClick} className="flex w-full items-center justify-between rounded-lg border border-[#E5E2DC] bg-white px-3 py-2 text-[12px] font-semibold text-[#55524C]">
      <span>{label}</span>
      <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${checked ? 'bg-[#4F7565]' : 'bg-[#D8D4CC]'}`}>
        <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );

  if (activeTool === 'controls') {
    return (
      <section className="space-y-4">
        <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">Controls</h4>
        <div className="grid grid-cols-3 gap-2">
          {(['fast', 'balanced', 'deep'] as const).map(model => (
            <button key={model} onClick={() => onSettingsChange({ model })} className={`rounded-lg border px-2 py-2 text-[11px] font-bold capitalize ${settings.model === model ? 'border-[#D9654B] bg-[#FFF5F2] text-[#D9654B]' : 'border-[#E5E2DC] bg-white text-[#77746F]'}`}>{model}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['auto', 'recall', 'research', 'agent'] as const).map(mode => (
            <button key={mode} onClick={() => onSettingsChange({ mode })} className={`rounded-lg border px-2 py-2 text-[11px] font-bold capitalize ${settings.mode === mode ? 'border-[#4F7565] bg-[#F0F6F3] text-[#4F7565]' : 'border-[#E5E2DC] bg-white text-[#77746F]'}`}>{mode}</button>
          ))}
        </div>
      </section>
    );
  }

  if (activeTool === 'connectors') {
    return (
      <section className="space-y-3">
        <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">Connectors</h4>
        <Toggle label="Capture browser trail" checked={settings.capture} onClick={() => onSettingsChange({ capture: !settings.capture })} />
        <Toggle label="Track search queries" checked={settings.includeSearches} onClick={() => onSettingsChange({ includeSearches: !settings.includeSearches })} />
        <Toggle label="Include local files" checked={settings.includeLocalFiles} onClick={() => onSettingsChange({ includeLocalFiles: !settings.includeLocalFiles })} />
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3 text-[12px] text-[#55524C]">
          <div className="flex items-center justify-between font-bold"><span>Backend</span><span className="text-[#4F7565]">{telemetry.captureHealth || 'waiting'}</span></div>
          <div className="mt-2 text-[#77746F]">{telemetry.eventCount || 0} captured events, {telemetry.trackedTabs || 0} tracked tabs</div>
        </div>
      </section>
    );
  }

  if (activeTool === 'library') {
    return (
      <section className="space-y-3">
        <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">Open Tabs</h4>
        {tabs.slice(0, 6).map(tab => (
          <a key={tab.id} href={tab.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-[#E5E2DC] bg-white p-3 text-[12px] hover:border-[#D9654B]/40">
            <span className="block truncate font-bold text-[#2C2B29]">{tab.title || tab.url}</span>
            <span className="mt-1 block truncate text-[#A3A09A]">{tab.url}</span>
          </a>
        ))}
      </section>
    );
  }

  if (activeTool === 'clear') {
    return (
      <section className="space-y-3">
        <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">New Chat</h4>
        <button onClick={onNewSearch} className="w-full rounded-lg bg-[#2C2B29] px-3 py-3 text-[12px] font-bold text-white shadow-sm">Start clean thread</button>
        <p className="text-[12px] leading-relaxed text-[#77746F]">This clears the active draft and returns to the restore screen. Stored investigations remain in Timeline.</p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">{activeTool === 'analytics' ? 'Analytics' : activeTool === 'tags' ? 'Tags' : 'Workspace'}</h4>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold text-[#2C2B29]">{telemetry.eventCount || 0}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Events</span></div>
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold text-[#2C2B29]">{telemetry.trackedTabs || 0}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Tabs</span></div>
        <div className="rounded-lg border border-[#E5E2DC] bg-white p-3"><span className="block text-[18px] font-bold text-[#2C2B29]">{settings.mode}</span><span className="text-[9px] uppercase tracking-widest text-[#A3A09A]">Mode</span></div>
      </div>
    </section>
  );
};

const AutomationPanel = ({ onRun }: { onRun: (goal: string) => void }) => {
  const [goal, setGoal] = useState('');
  return (
    <section className="space-y-3">
      <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em]">Automation</h4>
      <textarea value={goal} onChange={e => setGoal(e.target.value)} placeholder="Book a flight, compare trains, draft an email..." className="min-h-[72px] w-full resize-none rounded-lg border border-[#E5E2DC] bg-white px-3 py-2 text-[12px] outline-none" />
      <button onClick={() => goal.trim() && onRun(goal)} className="w-full rounded-lg bg-[#2C2B29] px-3 py-2 text-[12px] font-bold text-white">Plan task</button>
    </section>
  );
};

const AgentExecutionView = ({ activeQuery, messages, isSearching, onNewSearch, onSearch, context, continuity, errorMessage, activeTool, settings, telemetry, tabs, graph, onSettingsChange, onSaveNote, onSearchMemory, onRunAutomation }: { 
  activeQuery: string, 
  messages: Message[], 
  isSearching: boolean, 
  onNewSearch: () => void,
  onSearch: (q: string, tabIds?: number[]) => void,
  context: ContextData,
  continuity: any,
  errorMessage?: string,
  activeTool: string,
  settings: AriaSettings,
  telemetry: TelemetryData,
  tabs: any[],
  graph: GraphData,
  onSettingsChange: (patch: Partial<AriaSettings>) => void,
  onSaveNote: (note: string) => void,
  onSearchMemory: (query: string) => void,
  onRunAutomation: (goal: string) => void
}) => {
  const [isThoughtOpen, setIsThoughtOpen] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [localSelectedTabIds, setLocalSelectedTabIds] = useState<number[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const showMentions = chatInput.includes('@') && tabs.length > 0;
  const toggleLocalTab = (id: number) => setLocalSelectedTabIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isSearching]);

  const handleKeyDown = (e: any) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (chatInput.trim()) {
        onSearch(chatInput);
        setChatInput('');
      }
    }
  };

  return (
    <div className="flex-1 h-full bg-[#FCFBF9] flex flex-row relative overflow-hidden font-sans animate-in fade-in duration-300">
      <div className="flex-1 flex flex-col relative h-full min-w-0 bg-[#FCFBF9]">
        <div className="px-8 py-5 flex items-center justify-between bg-[#FCFBF9]/80 backdrop-blur-md border-b border-[#E9E7E2] z-20">
          <div className="flex items-center gap-3">
             <button onClick={onNewSearch} className="p-2 hover:bg-black/5 rounded-xl transition-all">
                <ChevronRight size={20} className="rotate-180 text-[#77746F]" />
             </button>
             <div>
                <h2 className="text-[15px] font-bold text-[#2C2B29] tracking-tight truncate max-w-[400px]">{context.topic || continuity?.topic || "New Conversation"}</h2>
                <div className="flex items-center gap-1.5">
                   <div className="w-1 h-1 bg-green-500 rounded-full"></div>
                   <span className="text-[10px] font-bold uppercase tracking-widest text-[#A3A09A]">Active Thread</span>
                </div>
             </div>
          </div>
          <div className="flex items-center gap-2 text-[#77746F]">
            <button className="hover:bg-black/5 p-2 rounded-xl transition-all"><Edit3 size={18} /></button>
            <button onClick={onNewSearch} className="hover:bg-black/5 p-2 rounded-xl transition-all text-[#D9654B]"><X size={20} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 md:px-12 lg:px-24 pt-10 pb-48 custom-scrollbar bg-[#FCFBF9]">
          <div className="max-w-3xl mx-auto w-full space-y-12">
            {errorMessage && (
              <div className="flex items-start gap-3 bg-[#FFF5F2] border border-[#F1C8BB] rounded-lg p-4 text-[#7A3B2D] shadow-sm">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="text-[13px] font-bold uppercase tracking-[0.16em]">Request needs attention</p>
                  <p className="text-[14px] mt-1 leading-relaxed">{errorMessage}</p>
                </div>
              </div>
            )}
            
            {continuity && messages.length === 0 && !isSearching && (
              <div className="bg-[#F2EFE9]/40 border border-[#E9E7E2] rounded-[2rem] p-10 space-y-6 shadow-sm animate-in zoom-in-95 duration-1000 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-[0.03]">
                  <Sparkles size={120} className="text-[#D9654B]" />
                </div>
                <div className="flex items-center gap-3 text-[#D9654B] relative z-10">
                  <div className="w-8 h-8 rounded-full bg-[#D9654B]/10 flex items-center justify-center text-[#D9654B]">
                    <Sparkles size={18} />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.25em]">Restored State</span>
                </div>
                <div className="prose prose-sm max-w-none text-[#44423E] leading-[1.8] text-[17px] font-light relative z-10">
                  <ReactMarkdown>{continuity.reconstruction}</ReactMarkdown>
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2 duration-500`}>
                <div className={`${
                  msg.role === 'user' 
                  ? 'bg-[#EAE8E2] text-[#2C2B29] rounded-[1.5rem] rounded-tr-sm shadow-sm border border-black/5' 
                  : 'text-[#2C2B29] w-full'
                } px-6 py-4 max-w-[85%] text-[16px] leading-relaxed relative`}>
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-3 mb-4 text-[#A3A09A]">
                      <div className="w-7 h-7 rounded-lg bg-[#D9654B] flex items-center justify-center text-white shadow-md shadow-[#D9654B]/20 font-bold text-[10px]">A</div>
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Cognitive Layer</span>
                    </div>
                  )}
                  <div className="prose prose-sm max-w-none prose-slate text-[#2C2B29] leading-[1.7]">
                    <ReactMarkdown>{msg.message}</ReactMarkdown>
                  </div>
                </div>
              </div>
            ))}

            {(isSearching) && (
              <div className="flex flex-col gap-6 max-w-[90%] animate-in fade-in duration-700">
                <button onClick={() => setIsThoughtOpen(!isThoughtOpen)} className="flex items-center gap-3 text-[#77746F] hover:text-[#2C2B29] text-[13px] font-bold uppercase tracking-widest transition-all">
                  <div className="p-2 bg-white rounded-lg shadow-sm border border-black/5 ring-1 ring-black/5">
                    <Lightbulb size={16} className="animate-pulse text-[#D9654B]" />
                  </div>
                  Thinking...
                  <ChevronRight size={14} className={`transition-transform duration-200 ${isThoughtOpen ? 'rotate-90' : ''}`} />
                </button>
                {isThoughtOpen && (
                  <div className="pl-5 space-y-6 border-l-2 border-[#E9E7E2] ml-4 animate-in slide-in-from-top-2 duration-500">
                    <div className="text-[13px] text-[#2C2B29] font-medium flex items-center gap-3">
                       <div className="w-2 h-2 rounded-full bg-[#D9654B] animate-ping"></div>
                       Traversing Knowledge Graph...
                    </div>
                    <div className="text-[13px] text-[#77746F] flex items-center gap-3 opacity-60">
                       <div className="w-1.5 h-1.5 rounded-full bg-[#A3A09A]"></div>
                       Analyzing temporal associations for: <span className="font-mono text-[#D9654B] italic ml-1">{activeQuery.slice(0, 30)}...</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="absolute bottom-0 w-full bg-gradient-to-t from-[#FCFBF9] via-[#FCFBF9] to-transparent pt-12 pb-10 px-6 md:px-12 lg:px-20 pointer-events-none z-30">
          <div className="max-w-3xl w-full mx-auto pointer-events-auto shadow-2xl rounded-[1.5rem]">
            <div className="bg-white border border-[#E9E7E2] shadow-xl rounded-[1.25rem] p-3.5 flex flex-col focus-within:shadow-[0_4px_30px_rgba(0,0,0,0.08)] transition-all">
              <textarea
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='Extend the investigation...'
                className="w-full bg-transparent resize-none outline-none text-[#2C2B29] placeholder:text-[#B5B2AB] font-medium text-[15px] min-h-[44px] px-1"
              />
              {localSelectedTabIds.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {tabs.filter(tab => localSelectedTabIds.includes(tab.id)).map(tab => (
                    <button key={tab.id} onClick={() => toggleLocalTab(tab.id)} className="rounded-md border border-[#4F7565]/30 bg-[#F0F6F3] px-2 py-1 text-[11px] font-bold text-[#4F7565]">@{tab.title || tab.url}</button>
                  ))}
                </div>
              )}
              {showMentions && <div className="mb-2"><TabMentionPicker tabs={tabs} selectedTabIds={localSelectedTabIds} onToggle={toggleLocalTab} /></div>}
              <div className="flex items-center justify-between mt-1 px-1">
                <div className="flex items-center gap-3.5 text-[#A3A09A]">
                  <button onClick={() => onSettingsChange({ mode: 'agent' })} className="hover:text-[#2C2B29] transition-colors" title="Agent mode"><Paperclip size={18} /></button>
                  <div className="w-[1px] h-3.5 bg-[#E9E7E2]"></div>
                  <button onClick={() => onSettingsChange({ mode: settings.mode === 'auto' ? 'recall' : settings.mode === 'recall' ? 'research' : settings.mode === 'research' ? 'agent' : 'auto' })} className="text-[11px] font-bold hover:text-[#2C2B29] transition-colors uppercase tracking-widest">{settings.mode}</button>
                </div>
                <button 
                  onClick={() => chatInput.trim() && (onSearch(chatInput, localSelectedTabIds), setLocalSelectedTabIds([]), setChatInput(''))}
                  disabled={!chatInput.trim()}
                  className={`w-[30px] h-[30px] rounded-full flex items-center justify-center transition-all shadow-sm ${chatInput.trim() ? 'bg-[#D9654B] text-white hover:bg-[#C25841]' : 'bg-[#E5E2DC] text-[#A3A09A]'}`}
                >
                  <ArrowUp size={16} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside className="w-80 border-l border-[#E5E2DC] bg-[#F2EFE9] flex flex-col shrink-0 animate-in slide-in-from-right duration-500 shadow-[inset_1px_0_0_rgba(0,0,0,0.01)]">
        <div className="p-6 border-b border-[#E5E2DC]">
           <div className="flex items-center space-x-2 text-[#D9654B] mb-1 font-bold italic text-[11px] uppercase tracking-widest">
             <Network className="w-4 h-4" />
             Knowledge Map
           </div>
           <p className="text-[14px] font-medium text-[#2C2B29] truncate">{context.topic || "Research Graph"}</p>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-10 custom-scrollbar">
          <ToolPanel
            activeTool={activeTool}
            settings={settings}
            telemetry={telemetry}
            tabs={tabs}
            onSettingsChange={onSettingsChange}
            onNewSearch={onNewSearch}
          />

          <GraphInspector graph={graph} onSaveNote={onSaveNote} onSearchMemory={onSearchMemory} />
          <AutomationPanel onRun={onRunAutomation} />

          <section>
            <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em] mb-4">Live Graph</h4>
            <KnowledgeGraph context={context} />
          </section>

          <section>
            <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em] mb-4">Salient Entities</h4>
            <div className="flex flex-wrap gap-2">
              {context.relationships.length > 0 ? context.relationships.map((ent: any, i: number) => (
                <div key={i} className="px-2.5 py-1 bg-white border border-[#E9E7E2] rounded-lg text-[11px] text-[#55524C] hover:border-[#D9654B]/30 transition-colors shadow-sm cursor-default">
                  {ent.name}
                </div>
              )) : <p className="text-[10px] text-[#A3A09A] italic">Extracting graph...</p>}
            </div>
          </section>

          <section>
            <h4 className="text-[9px] font-bold text-[#A3A09A] uppercase tracking-[0.2em] mb-4">Evidence Trails</h4>
            <div className="space-y-1 text-xs">
              {context.evidence.slice(0, 10).map((ev: any, i: number) => (
                <a key={i} href={ev.url} target="_blank" rel="noreferrer" className="flex items-center justify-between p-2.5 rounded-xl hover:bg-white/50 transition-all group border border-transparent hover:border-[#E5E2DC] shadow-sm">
                  <span className="text-[12px] text-[#77746F] truncate pr-4 group-hover:text-[#2C2B29]">{ev.title}</span>
                  <ExternalLink className="w-3 h-3 text-[#A3A09A] opacity-0 group-hover:opacity-100 transition-opacity" />
                </a>
              ))}
            </div>
          </section>
        </div>

        <div className="p-6 border-t border-[#E5E2DC] text-center">
          <div className="inline-flex items-center space-x-2 px-3 py-1 bg-white/50 border border-[#E5E2DC] rounded-full shadow-sm">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-sm"></div>
            <span className="text-[9px] font-bold text-[#77746F] uppercase tracking-widest">Live Sync</span>
          </div>
        </div>
      </aside>
    </div>
  );
};

// --- MAIN APP COMPONENT ---

export default function App() {
  const [currentView, setCurrentView] = useState<'home' | 'agent'>('home');
  const [activeQuery, setActiveQuery] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [continuity, setContinuity] = useState<any>(null)
  const [sidebar, setSidebar] = useState<SidebarData>({ journeys: [], investigations: [], sessions: [] })
  const [context, setContext] = useState<ContextData>({ topic: '', overlapping: [], evidence: [], relationships: [] })
  const [isSearching, setIsSearching] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [selectedInvId, setSelectedInvId] = useState<number | undefined>();
  const [activeTool, setActiveTool] = useState('workspace');
  const [toolNotice, setToolNotice] = useState('Workspace view is active.');
  const [errorMessage, setErrorMessage] = useState('');
  const [settings, setSettings] = useState<AriaSettings>(defaultSettings);
  const [telemetry, setTelemetry] = useState<TelemetryData>({ lastEventAt: null, lastUrl: null, eventCount: 0, trackedTabs: 0, captureHealth: 'waiting' });
  const [tabs, setTabs] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [graph, setGraph] = useState<GraphData>({ nodes: [], edges: [], evidence: [] });
  const [selectedTabIds, setSelectedTabIds] = useState<number[]>([]);
  const toggleSelectedTab = (id: number) => setSelectedTabIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);

  const persistSettings = async (patch: Partial<AriaSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setToolNotice(`Updated ${Object.keys(patch).join(', ')}.`);
    try {
      const res = await fetch(`${BACKEND_URL}/api/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      const data = await res.json();
      setSettings({ ...defaultSettings, ...data });
    } catch (e) {
      console.error('Settings update failed', e);
      setErrorMessage('Settings changed locally, but backend sync failed.');
    }
  };

  // Fetch Metadata (Sidebar & Map)
  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [sideRes, ctxRes] = await Promise.all([
          fetch(`${BACKEND_URL}/api/sidebar`),
          fetch(`${BACKEND_URL}/api/context${selectedInvId ? `?id=${selectedInvId}` : ''}`)
        ]);
        const [sideData, ctxData] = await Promise.all([sideRes.json(), ctxRes.json()]);
        if (sideData && !sideData.error) setSidebar(sideData);
        if (ctxData && !ctxData.message) setContext(ctxData);
      } catch (e) {
        console.error('Metadata polling failed', e);
      }
    };
    fetchMetadata();
    const interval = setInterval(fetchMetadata, 10000);
    return () => clearInterval(interval);
  }, [selectedInvId]);

  useEffect(() => {
    const fetchGraph = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/graph${selectedInvId ? `?id=${selectedInvId}` : ''}`);
        const data = await res.json();
        setGraph({ nodes: data.nodes || [], edges: data.edges || [], evidence: data.evidence || [] });
      } catch (e) {
        console.error('Graph fetch failed', e);
      }
    };
    fetchGraph();
    const interval = setInterval(fetchGraph, 8000);
    return () => clearInterval(interval);
  }, [selectedInvId]);

  useEffect(() => {
    const fetchRuntimeState = async () => {
      try {
        const [settingsRes, telemetryRes, tabsRes, linksRes] = await Promise.all([
          fetch(`${BACKEND_URL}/api/settings`),
          fetch(`${BACKEND_URL}/api/telemetry`),
          fetch(`${BACKEND_URL}/api/tabs`),
          fetch(`${BACKEND_URL}/api/links`)
        ]);
        const [settingsData, telemetryData, tabsData, linksData] = await Promise.all([settingsRes.json(), telemetryRes.json(), tabsRes.json(), linksRes.json()]);
        setSettings({ ...defaultSettings, ...settingsData });
        setTelemetry({
          lastEventAt: telemetryData.lastEventAt || null,
          lastUrl: telemetryData.lastUrl || null,
          eventCount: telemetryData.eventCount || 0,
          trackedTabs: telemetryData.trackedTabs || 0,
          captureHealth: telemetryData.captureHealth || 'waiting'
        });
        if (Array.isArray(tabsData)) setTabs(tabsData);
        if (Array.isArray(linksData)) setLinks(linksData);
      } catch (e) {
        console.error('Runtime state polling failed', e);
      }
    };
    fetchRuntimeState();
    const interval = setInterval(fetchRuntimeState, 5000);
    return () => clearInterval(interval);
  }, []);

  // Fetch Continuity & History
  useEffect(() => {
    const fetchContinuity = async () => {
      try {
        const [contRes, histRes] = await Promise.all([
          fetch(`${BACKEND_URL}/api/continuity`),
          fetch(`${BACKEND_URL}/api/history${selectedInvId ? `?id=${selectedInvId}` : ''}`)
        ]);
        const [contData, histData] = await Promise.all([contRes.json(), histRes.json()]);
        if (contData && contData.topic) setContinuity(contData);
        if (Array.isArray(histData)) {
          setMessages(histData);
        }
      } catch (e) {
        console.error('Continuity polling failed', e);
      }
    };
    fetchContinuity();
    const interval = setInterval(fetchContinuity, 45000);
    return () => clearInterval(interval);
  }, [selectedInvId, currentView]);

  const handleSearch = async (q: string, tabIds: number[] = selectedTabIds) => {
    // If we are searching from the home screen, it's a NEW chat
    const isNew = currentView === 'home';
    
    setActiveQuery(q);
    setCurrentView('agent');
    setIsSearching(true);

    try {
      setErrorMessage('');
      const params = new URLSearchParams({
        q,
        model: settings.model,
        mode: settings.mode
      });
      if (isNew) params.set('newChat', 'true');
      else if (selectedInvId) params.set('id', String(selectedInvId));
      if (tabIds.length > 0) params.set('tabs', tabIds.join(','));
      const res = await fetch(`${BACKEND_URL}/api/search?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}. Make sure ARIA backend is running on ${BACKEND_URL}.`);
      }
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (data.action && data.action.type === 'OPEN_URL') {
        window.open(data.action.url, '_blank');
      }
      
      // Lock onto the new investigation ID if returned
      if (data.investigationId) {
        setSelectedInvId(data.investigationId);
      }

      const histRes = await fetch(`${BACKEND_URL}/api/history${data.investigationId ? `?id=${data.investigationId}` : (selectedInvId ? `?id=${selectedInvId}` : '')}`);
      const histData = await histRes.json();
      if (Array.isArray(histData)) setMessages(histData);
      setSelectedTabIds([]);
    } catch (e) {
      console.error('Search failed', e);
      setErrorMessage(e instanceof Error ? e.message : 'Search failed. Check the backend connection and try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectInvestigation = (id: number) => {
    setSelectedInvId(id);
    setCurrentView('agent');
  };

  const handleNewChat = () => {
    setCurrentView('home');
    setSelectedInvId(undefined);
    setMessages([]);
    setActiveQuery('');
  };

  const handleSaveNote = async (note: string) => {
    if (!selectedInvId) {
      setErrorMessage('Open an investigation before saving to graph.');
      return;
    }
    await fetch(`${BACKEND_URL}/api/graph/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ investigationId: selectedInvId, note, title: 'Saved from chat' })
    });
    setToolNotice('Saved note to active graph.');
  };

  const handleMemorySearch = async (query: string) => {
    const res = await fetch(`${BACKEND_URL}/api/memory/search?q=${encodeURIComponent(query)}${selectedInvId ? `&id=${selectedInvId}` : ''}`);
    const results = await res.json();
    const summary = Array.isArray(results) && results.length
      ? results.slice(0, 5).map((r: any, i: number) => `${i + 1}. [${r.title}](${r.url})\n${r.snippet || ''}`).join('\n\n')
      : 'No matching graph memory found.';
    setMessages(prev => [...prev, { role: 'assistant', message: `### Graph search: ${query}\n\n${summary}`, timestamp: new Date().toISOString() }]);
    setCurrentView('agent');
  };

  const handleAutomation = async (goal: string) => {
    const res = await fetch(`${BACKEND_URL}/api/automation/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal })
    });
    const plan = await res.json();
    const message = `### Automation plan\n\n${plan.steps.map((step: any, i: number) => `${i + 1}. ${step.url ? `[${step.label}](${step.url})` : step.label} (${step.risk})`).join('\n')}\n\nI will stop before any payment, booking, passenger-data submission, or email send.`;
    setMessages(prev => [...prev, { role: 'assistant', message, timestamp: new Date().toISOString() }]);
    const firstUrl = plan.steps.find((step: any) => step.url)?.url;
    if (firstUrl) window.open(firstUrl, '_blank');
    setCurrentView('agent');
  };

  const handleToolSelect = (tool: string) => {
    setActiveTool(tool);
    const labels: Record<string, string> = {
      controls: 'Controls ready. Model, synthesis and graph settings are reachable from the active thread.',
      workspace: 'Workspace view is active.',
      analytics: 'Analytics selected. The right panel now shows graph density, evidence and entity state.',
      library: 'Library selected. Use Timeline to reopen saved investigations.',
      tags: 'Tags selected. Entity chips in the graph panel are the active tags.',
      clear: 'Draft cleared. Current investigation history is preserved.',
      connectors: 'Connectors selected. Backend sync status is shown in the graph panel.'
    };
    setToolNotice(labels[tool] || 'Tool selected.');
  };

  return (
    <div className="flex h-screen w-full bg-[#FCFBF9] overflow-hidden text-sans antialiased select-text">
      <SlimNav toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} activeTool={activeTool} onToolSelect={handleToolSelect} />
      <TimelineSidebar isOpen={isSidebarOpen} sidebar={sidebar} tabs={tabs} links={links} activeInvId={selectedInvId} selectedTabIds={selectedTabIds} onToggleTab={toggleSelectedTab} onSelect={handleSelectInvestigation} />
      
      {currentView === 'home' ? (
        <HomeWorkspace onSearch={handleSearch} onSelect={handleSelectInvestigation} sidebar={sidebar} tabs={tabs} selectedTabIds={selectedTabIds} onToggleTab={toggleSelectedTab} settings={settings} onSettingsChange={persistSettings} />
      ) : (
        <AgentExecutionView 
          activeQuery={activeQuery} 
          messages={messages} 
          isSearching={isSearching} 
          onNewSearch={handleNewChat}
          onSearch={handleSearch}
          context={context}
          continuity={continuity}
          errorMessage={errorMessage}
          activeTool={activeTool}
          settings={settings}
          telemetry={telemetry}
          tabs={tabs}
          graph={graph}
          onSettingsChange={persistSettings}
          onSaveNote={handleSaveNote}
          onSearchMemory={handleMemorySearch}
          onRunAutomation={handleAutomation}
        />
      )}

      <div className="fixed left-20 bottom-4 z-50 flex items-center gap-2 rounded-lg border border-[#E5E2DC] bg-white/90 px-3 py-2 text-[11px] font-semibold text-[#55524C] shadow-lg backdrop-blur-md">
        <CheckCircle2 size={14} className="text-[#4F7565]" />
        <span>{toolNotice}</span>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #E2DFD9; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #C4C2BC; }
        
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
        body { font-family: 'Inter', sans-serif; background: #FCFBF9; }
      `}</style>
    </div>
  );
}
