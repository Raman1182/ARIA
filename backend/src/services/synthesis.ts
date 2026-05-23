import dotenv from 'dotenv';
import { executeWebSearch } from './search.js';
import type { SearchResult } from './search.js';
import { HermesProvider } from './providers/hermes.js';
import { QwenUnturfProvider } from './providers/qwen.js';

dotenv.config();

// Provider Instances (Unturf Temporary Migration)
const hermes = new HermesProvider();
const qwen = new QwenUnturfProvider();

// Config: Default synthesis and orchestration model
const primaryProvider = hermes;
const fastProvider = qwen;

export interface Entity {
  name: string;
  category: string;
}

export interface ChatExchange {
  role: 'user' | 'assistant';
  message: string;
}

export interface InvestigationRelationship {
  relationship_type: string;
  topic: string;
}

export interface SynthesisInput {
  investigation_topic: string;
  entities: Entity[];
  evidence_trails: { title: string; url: string; content_snippet: string; salience_score: number }[];
  chat_history?: ChatExchange[];
  relationships?: InvestigationRelationship[];
}

export interface RuntimeOptions {
  mode?: 'auto' | 'recall' | 'research' | 'agent';
  model?: 'fast' | 'balanced' | 'deep';
  selectedTabs?: { title?: string; url?: string }[];
}

const parseJsonObject = (raw: string): any | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
};

const fallbackAnswer = (query: string, context: SynthesisInput) => {
  const topEvidence = context.evidence_trails.slice(0, 3);
  const sourceLines = topEvidence.map(e => `- ${e.title}: ${e.content_snippet.slice(0, 220)}`).join('\n');
  const sourceNote = sourceLines ? `\n\nRelevant memory I found:\n${sourceLines}` : '';
  return {
    answer: `You asked: "${query}"\n\nI hit an internal processing delay while analyzing your graph. Please ask a narrower follow-up, and I will continue from this exact investigation.${sourceNote}`,
    action: null,
    proofs: topEvidence.map(e => ({ title: e.title, url: e.url })),
    continuation: "Ask a more specific follow-up, or add a page to the graph so ARIA has stronger evidence.",
    searchResults: []
  };
};

export const extractEntities = async (title: string, content: string): Promise<Entity[]> => {
  const prompt = `
Extract ALL important entities (people, places, products, events, organizations, and broad concepts) from this page content.
Be AGGRESSIVE. If a country, city, or major company is mentioned, extract it.

Title: ${title}
Content: ${content.slice(0, 2500)}

Output ONLY a JSON array of objects: {"entities": [{"name": "Entity Name", "category": "person/place/product/event/organization/concept"}]}
`;

  try {
    const response = await fastProvider.chat(
      [{ role: 'user', content: prompt }],
      { model: 'hf.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF:Q4_K_M', json: true, temperature: 0 }
    );

    const result = parseJsonObject(response) || { entities: [] };
    return result.entities || [];
  } catch (e: any) {
    console.error('[ARIA Entity Extraction] Error:', e.message || 'Unknown error');
    return [];
  }
};

export const reconstructContinuity = async (input: SynthesisInput): Promise<string> => {
  const sortedEvidence = input.evidence_trails
    .sort((a, b) => b.salience_score - a.salience_score)
    .slice(0, 10);

  const evidenceContext = sortedEvidence.map(e => `- [${e.title}](${e.url}): ${e.content_snippet.slice(0, 300)}`).join('\n');
  const entityList = input.entities.map(en => `${en.name} (${en.category})`).join(', ');
  const relationshipList = input.relationships?.map(r => `- Linked to: "${r.topic}" (${r.relationship_type})`).join('\n') || "No high-level clusters linked yet.";

  const prompt = `
You are ARIA, the user's high-end cognitive continuity layer. Your job is to narrate the user's current research path with intelligence and depth.

ACTIVE CONTEXT:
Topic: ${input.investigation_topic}
Entities: ${entityList}
${relationshipList}

EVIDENCE TRAILS:
${evidenceContext}

TASK:
Write a thoughtful, personalized narration of the user's current investigation. 
Connect the dots between the different URLs and entities. 
If they are planning a trip, acknowledge the intent.
Be sophisticated, structured, and helpful. Do not sound like a template.

OUTPUT STRUCTURE:
1. **The Narrative**: A personalized 3-4 sentence paragraph connecting their recent browsing into a coherent story.
2. **Knowledge Clusters**: Group the recent entities and links into logical "Sets".
3. **The Gaps**: What haven't they looked at yet that would complete this set?
`;

  try {
    return await primaryProvider.chat(
      [{ role: 'user', content: prompt }],
      { model: 'adamo1139/Hermes-3-Llama-3.1-8B-FP8-Dynamic', temperature: 0.35 } 
    );
  } catch (e: any) {
    console.error('[ARIA Synthesis] Provider error:', e.message || 'Unknown error');
    return "Continuity reconstruction unavailable.";
  }
};

export const processUserQuery = async (query: string, context: SynthesisInput, runtime: RuntimeOptions = {}): Promise<any> => {
  const normalizedQuery = query.toLowerCase().trim();
  const mode = runtime.mode || 'auto';
  
  const finalModel = 'adamo1139/Hermes-3-Llama-3.1-8B-FP8-Dynamic';

  const entityList = context.entities.map(en => `${en.name} (${en.category})`).join(', ');
  const historyText = context.chat_history?.map(h => `${h.role === 'user' ? 'User' : 'ARIA'}: ${h.message}`).join('\n') || "Fresh start.";
  
  const localEvidenceContext = context.evidence_trails
    .map(e => `- [${e.title}](${e.url}): ${e.content_snippet.slice(0, 1000)}`)
    .join('\n') || "No history yet.";
  const selectedTabContext = runtime.selectedTabs?.length
    ? runtime.selectedTabs.map((tab, i) => `${i + 1}. ${tab.title || tab.url} (${tab.url})\nContent:\n${tab.context?.textPreview?.slice(0, 4000) || 'Content not available.'}`).join('\n\n')
    : 'No explicit tabs selected.';

  // 1. Initial "Thought" - Intent Classification & Confidence Scoring (Graph-First)
  const agentPrompt = `
You are ARIA, a sophisticated cognitive layer. Classify this query against the user's local browsing graph.
Current Investigation: "${context.investigation_topic}"
Runtime mode: ${mode}
Explicitly selected tabs:
${selectedTabContext}

LOCAL EVIDENCE:
${localEvidenceContext.slice(0, 3000)}

QUERY: "${query}"

DECISION PROCESS:
1. INTENT: greeting, continuity_recall, factual_lookup, or deep_research.
2. CONFIDENCE: Can the LOCAL EVIDENCE answer this? 

Output ONLY JSON: {
  "intent": string,
  "confidence": number,
  "needs_search": boolean,
  "search_query": string
}
`;

  let searchResults: SearchResult[] = [];
  try {
    const response = await fastProvider.chat(
      [{ role: 'system', content: "Respond ONLY in valid JSON." }, { role: 'user', content: agentPrompt }],
      { model: 'hf.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF:Q4_K_M', json: true, temperature: 0 }
    );
    
    const decision = parseJsonObject(response) || { needs_search: context.evidence_trails.length < 2, intent: 'deep_research', search_query: query };
    
    if (decision.intent === 'greeting') {
      return { 
        answer: "Hello! I'm ARIA. I've been watching your investigation into " + context.investigation_topic + ". How can I help you connect more dots today?",
        searchResults: []
      };
    }

    const forcedSearch = mode === 'research' || mode === 'agent';
    const hasLocalEvidence = context.evidence_trails.length > 0;
    const looksLikeLookup = /^(what|who|when|where|why|how)\b|latest|current|search|find|look up/i.test(query);
    if ((forcedSearch || decision.needs_search || (!hasLocalEvidence && looksLikeLookup)) && ['factual_lookup', 'deep_research', 'continuity_recall', 'unknown'].includes(decision.intent || 'unknown')) {
      searchResults = await executeWebSearch(decision.search_query || query);
    }
  } catch (e: any) {
    console.error('[ARIA Agent] Decision error:', e.message || 'Unknown error');
  }

  const searchContext = searchResults.map(r => `- [${r.title}](${r.url}): ${r.content.slice(0, 500)}`).join('\n') || "No live search performed.";

  // 2. Final Synthesis
  const finalPrompt = `
You are ARIA, the user's personal cognitive assistant. You are THOUGHTFUL, INTELLIGENT, and PERSONALIZED.
The user is asking: "${query}"
Current investigation: "${context.investigation_topic}"
Runtime mode: "${mode}"

PRIMARY KNOWLEDGE (Their History):
${localEvidenceContext}

SELECTED LIVE TABS:
${selectedTabContext}

CONVERSATION HISTORY:
${historyText}

SECONDARY KNOWLEDGE (Web Search):
${searchContext}

INSTRUCTIONS:
1. Don't be robotic. Don't say "Based on information...". Talk like an expert partner in their research.
2. Answer this exact query. If it is a follow-up, use conversation history to resolve pronouns and challenge weak assumptions.
3. Use both your internal expert knowledge AND the provided history/search context.
4. Cite specific titles/urls from the history or search where relevant.
5. Ask one crisp cross-question only when the user's request is ambiguous enough that answering directly would be misleading.
6. Respond ONLY in raw JSON format. No code blocks. No preambles.

OUTPUT STRUCTURE (JSON):
{
  "answer": "Your thoughtful, personalized, and substantial response",
  "action": null or { "type": "OPEN_URL", "url": "..." },
  "proofs": [{"title": "...", "url": "..."}],
  "continuation": "Suggest the next logical step"
}
`;

  try {
    const response = await primaryProvider.chat(
      [{ role: 'user', content: finalPrompt }],
      { model: finalModel, json: true, temperature: 0.45 }
    );

    if (!response) throw new Error("Empty provider response");

    const parsedResponse = parseJsonObject(response);
    if (!parsedResponse?.answer) throw new Error("Provider returned invalid JSON");
    
    return { ...parsedResponse, searchResults };
  } catch (e: any) {
    console.error('[ARIA Query Processing] Error:', e.message || 'Unknown error');
    return fallbackAnswer(query, context);
  }
};
