// ARIA Cognition Service - Deep Continuity & Total Ingestion
import { Pool } from 'pg';
import { reconstructContinuity, extractEntities, processUserQuery } from './synthesis.js';
import type { RuntimeOptions } from './synthesis.js';

const pool = new Pool();

export const ingestEvent = async (eventData: any) => {
  const { url, title, dwell_time, content, investigation_id, force_new_session, event_type, referrer, search_query, tab_id } = eventData;

  // 1. Session Detection (Temporal Continuity)
  const lastEvent = await pool.query('SELECT * FROM events ORDER BY timestamp DESC LIMIT 1');
  let sessionId: number;

  if (!force_new_session && lastEvent.rows.length > 0 && 
      (Date.now() - new Date(lastEvent.rows[0].timestamp).getTime() < 45 * 60 * 1000)) {
    sessionId = lastEvent.rows[0].session_id;
  } else {
    const newSession = await pool.query('INSERT INTO sessions (start_time) VALUES (NOW()) RETURNING id');
    sessionId = newSession.rows[0].id;
  }

  // 2. Entity Extraction & Knowledge Graph Building
  const entities = await extractEntities(title, content?.textPreview || "");
  
  const entityIds: number[] = [];
  for (const entity of entities) {
    const entityRes = await pool.query(
      'INSERT INTO entities (name, category) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category RETURNING id',
      [entity.name, entity.category]
    );
    entityIds.push(entityRes.rows[0].id);
  }

  // 3. Rigorous Investigation Detection & Hierarchy Mapping
  let investigationId: number | null = investigation_id || null;
  
  if (!investigationId && entityIds.length > 0) {
    const candidateInvRes = await pool.query(`
      SELECT 
        em.investigation_id, 
        COUNT(DISTINCT em.entity_id) as shared_entities,
        (SELECT COUNT(DISTINCT entity_id) FROM entity_mentions WHERE investigation_id = em.investigation_id) as total_inv_entities
      FROM entity_mentions em
      WHERE em.entity_id = ANY($1)
      GROUP BY em.investigation_id
      ORDER BY shared_entities DESC
      LIMIT 5
    `, [entityIds]);

    if (candidateInvRes.rows.length > 0) {
      const bestCandidate = candidateInvRes.rows[0];
      const sharedCount = parseInt(bestCandidate.shared_entities);
      const invTotalCount = parseInt(bestCandidate.total_inv_entities);
      const currentTotalCount = entityIds.length;

      const overlapWithCurrent = sharedCount / currentTotalCount;
      const overlapWithInv = sharedCount / invTotalCount;

      if (overlapWithCurrent > 0.2 || overlapWithInv > 0.2 || (sharedCount >= 2)) {
        investigationId = bestCandidate.investigation_id;
      }
    }
  }

  if (!investigationId) {
    const journeyRes = await pool.query('INSERT INTO journeys (name) VALUES ($1) RETURNING id', [`Journey: ${title.slice(0, 30)}`]);
    const journeyId = journeyRes.rows[0].id;
    const invRes = await pool.query(
      'INSERT INTO investigations (topic, journey_id) VALUES ($1, $2) RETURNING id',
      [title.slice(0, 60), journeyId]
    );
    investigationId = invRes.rows[0].id;

    if (entityIds.length > 0) {
      const candidateInvRes = await pool.query(`
        SELECT em.investigation_id, COUNT(DISTINCT em.entity_id) as shared_entities,
        (SELECT COUNT(DISTINCT entity_id) FROM entity_mentions WHERE investigation_id = em.investigation_id) as total_inv_entities
        FROM entity_mentions em
        WHERE em.entity_id = ANY($1) AND em.investigation_id != $2
        GROUP BY em.investigation_id
      `, [entityIds, investigationId]);

      for (const candidate of candidateInvRes.rows) {
        const cShared = parseInt(candidate.shared_entities);
        const cTotal = parseInt(candidate.total_inv_entities);
        const currentTotal = entityIds.length;

        if (cShared / currentTotal > 0.4) {
          await pool.query('INSERT INTO investigation_relationships (investigation_a, investigation_b, relationship_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [investigationId, candidate.investigation_id, 'subset_of']);
        } else if (cShared / cTotal > 0.4) {
          await pool.query('INSERT INTO investigation_relationships (investigation_a, investigation_b, relationship_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [investigationId, candidate.investigation_id, 'superset_of']);
        } else if (cShared >= 1) {
          await pool.query('INSERT INTO investigation_relationships (investigation_a, investigation_b, relationship_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [investigationId, candidate.investigation_id, 'related_to']);
        }
      }
    }
  }

  await pool.query('UPDATE sessions SET investigation_id = $1 WHERE id = $2', [investigationId, sessionId]);

  // 4. Persistence & Relationship Mapping
  const eventRes = await pool.query(
    'INSERT INTO events (url, title, dwell_time, session_id) VALUES ($1, $2, $3, $4) RETURNING id',
    [url, title, dwell_time, sessionId]
  );
  const eventId = eventRes.rows[0].id;

  for (const entityId of entityIds) {
    await pool.query(
      'INSERT INTO entity_mentions (entity_id, event_id, investigation_id) VALUES ($1, $2, $3)',
      [entityId, eventId, investigationId]
    );
  }

  for (let i = 0; i < entityIds.length; i++) {
    for (let j = i + 1; j < entityIds.length; j++) {
      await pool.query(`
        INSERT INTO entity_relationships (entity_a, entity_b, relationship_type)
        VALUES ($1, $2, 'associated_with')
        ON CONFLICT (entity_a, entity_b, relationship_type)
        DO UPDATE SET strength = entity_relationships.strength + 0.1, last_seen = NOW()
      `, [entityIds[i], entityIds[j]]);
    }
  }

  // Cross-page train of thought
  const recentEntitiesRes = await pool.query(`
    SELECT DISTINCT em.entity_id
    FROM entity_mentions em
    JOIN events e ON em.event_id = e.id
    WHERE e.session_id = $1
      AND e.id != $2
      AND e.timestamp > NOW() - INTERVAL '15 minutes'
  `, [sessionId, eventId]);

  const recentEntityIds = recentEntitiesRes.rows.map(r => r.entity_id);
  for (const currentId of entityIds) {
    for (const recentId of recentEntityIds) {
      if (currentId === recentId) continue;
      await pool.query(`
        INSERT INTO entity_relationships (entity_a, entity_b, relationship_type)
        VALUES ($1, $2, 'temporal_association')
        ON CONFLICT (entity_a, entity_b, relationship_type)
        DO UPDATE SET strength = entity_relationships.strength + 0.05, last_seen = NOW()
      `, [currentId, recentId]);
    }
  }

  const revisitCountRes = await pool.query('SELECT COUNT(*) FROM events WHERE url = $1', [url]);
  const revisits = parseInt(revisitCountRes.rows[0].count);
  const salience = (Math.log10(dwell_time + 1) * (1 + revisits * 0.5));

  if (content) {
    await pool.query(
      'INSERT INTO evidence_trails (event_id, content_text, metadata) VALUES ($1, $2, $3)',
      [eventId, content.textPreview, JSON.stringify({ salience, entities: entities.map(e => e.name), event_type, referrer, search_query, tab_id })]
    );
  }

  if (investigationId) synthesisCache.delete(`inv_${investigationId}`);

  return { eventId, sessionId, investigationId, entities: entities.map(e => e.name) };
};

const synthesisCache = new Map<string, { reconstruction: string, lastEventId: number }>();

const createInvestigationForQuery = async (query: string) => {
  const normalized = query.replace(/\s+/g, ' ').trim();
  const topic = normalized.length > 72 ? `${normalized.slice(0, 69)}...` : normalized;
  const journeyRes = await pool.query('INSERT INTO journeys (name) VALUES ($1) RETURNING id', [`Conversation: ${topic}`]);
  const invRes = await pool.query(
    'INSERT INTO investigations (topic, journey_id) VALUES ($1, $2) RETURNING id, topic',
    [topic || 'New ARIA conversation', journeyRes.rows[0].id]
  );
  return invRes.rows[0] as { id: number; topic: string };
};

const loadInvestigationContext = async (investigationId: number) => {
  const topicRes = await pool.query('SELECT topic FROM investigations WHERE id = $1', [investigationId]);
  if (!topicRes.rows[0]) return null;

  const [entitiesRes, evidenceRes, historyRes] = await Promise.all([
    pool.query(`
      SELECT DISTINCT en.name, en.category FROM entities en
      JOIN entity_mentions em ON em.entity_id = en.id
      WHERE em.investigation_id = $1
    `, [investigationId]),
    pool.query(`
      SELECT e.title, e.url, et.content_text, COALESCE((et.metadata->>'salience')::float, 1.0) as salience
      FROM events e
      JOIN evidence_trails et ON e.id = et.event_id
      JOIN sessions s ON e.session_id = s.id
      WHERE s.investigation_id = $1
      ORDER BY e.timestamp DESC
      LIMIT 12
    `, [investigationId]),
    pool.query(`
      SELECT role, message FROM chat_history
      WHERE investigation_id = $1 ORDER BY timestamp ASC LIMIT 16
    `, [investigationId])
  ]);

  return {
    topic: topicRes.rows[0].topic as string,
    entities: entitiesRes.rows,
    evidence: evidenceRes.rows.map(r => ({
      title: r.title,
      url: r.url,
      content_snippet: r.content_text,
      salience_score: r.salience
    })),
    history: historyRes.rows
  };
};

const stopWords = new Set(['what', 'who', 'when', 'where', 'why', 'how', 'the', 'and', 'for', 'from', 'that', 'this', 'with', 'about', 'tell', 'me', 'is', 'are', 'was', 'were', 'have', 'been', 'does', 'seem']);

const keywordsFor = (text: string) =>
  text.toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(token => token.length > 2 && !stopWords.has(token));

const rankEvidenceForQuery = (query: string, rows: any[]) => {
  const queryTokens = new Set(keywordsFor(query));
  if (queryTokens.size === 0) return rows.map(row => ({ ...row, relevance: 0 }));
  return rows
    .map(row => {
      const haystack = `${row.title || ''} ${row.url || ''} ${row.content_snippet || ''}`.toLowerCase();
      let relevance = 0;
      for (const token of queryTokens) {
        if (haystack.includes(token)) relevance += 1;
      }
      return { ...row, relevance };
    })
    .sort((a, b) => b.relevance - a.relevance);
};

export const getReconstructedContinuity = async () => {
  const activeInv = await pool.query(`
    SELECT i.id, i.topic, i.journey_id, MAX(e.id) as latest_event_id
    FROM investigations i
    JOIN sessions s ON s.investigation_id = i.id
    JOIN events e ON e.session_id = s.id
    WHERE i.status = 'active'
    GROUP BY i.id, i.topic, i.journey_id
    ORDER BY MAX(e.timestamp) DESC
    LIMIT 1
  `);

  if (activeInv.rows.length === 0) return null;
  const investigationId = activeInv.rows[0].id;
  const latestEventId = parseInt(activeInv.rows[0].latest_event_id);

  const cached = synthesisCache.get(`inv_${investigationId}`);
  if (cached && cached.lastEventId === latestEventId) {
    const entitiesRes = await pool.query(`
      SELECT DISTINCT en.name, en.category
      FROM entities en
      JOIN entity_mentions em ON em.entity_id = en.id
      WHERE em.investigation_id = $1
    `, [investigationId]);
    return {
      topic: activeInv.rows[0].topic,
      reconstruction: cached.reconstruction,
      graph: { entities: entitiesRes.rows }
    };
  }

  const entitiesRes = await pool.query(`
    SELECT DISTINCT en.name, en.category
    FROM entities en
    JOIN entity_mentions em ON em.entity_id = en.id
    WHERE em.investigation_id = $1 
       OR em.investigation_id IN (
         SELECT investigation_b FROM investigation_relationships WHERE investigation_a = $1
         UNION
         SELECT investigation_a FROM investigation_relationships WHERE investigation_b = $1
       )
  `, [investigationId]);

  const evidenceRes = await pool.query(`
    SELECT e.title, e.url, et.content_text, (et.metadata->>'salience')::float as salience
    FROM events e
    JOIN evidence_trails et ON e.id = et.event_id
    JOIN sessions s ON e.session_id = s.id
    WHERE s.investigation_id = $1
       OR s.investigation_id IN (
         SELECT investigation_b FROM investigation_relationships WHERE investigation_a = $1
         UNION
         SELECT investigation_a FROM investigation_relationships WHERE investigation_b = $1
       )
    ORDER BY salience DESC
    LIMIT 10
  `, [investigationId]);

  const relationshipsRes = await pool.query(`
    SELECT r.relationship_type, i.topic
    FROM investigation_relationships r
    JOIN investigations i ON (r.investigation_b = i.id AND r.investigation_a = $1)
                          OR (r.investigation_a = i.id AND r.investigation_b = $1)
    WHERE r.investigation_a = $1 OR r.investigation_b = $1
  `, [investigationId]);

  const reconstruction = await reconstructContinuity({
    investigation_topic: activeInv.rows[0].topic,
    entities: entitiesRes.rows,
    relationships: relationshipsRes.rows,
    evidence_trails: evidenceRes.rows.map(r => ({
      title: r.title,
      url: r.url,
      content_snippet: r.content_text,
      salience_score: r.salience
    }))
  });

  synthesisCache.set(`inv_${investigationId}`, { reconstruction, lastEventId: latestEventId });

  return {
    topic: activeInv.rows[0].topic,
    reconstruction: reconstruction,
    graph: { entities: entitiesRes.rows }
  };
};

export const searchContext = async (query: string, isNewChat: boolean = false, requestedInvestigationId?: number, runtime: RuntimeOptions = {}) => {
  let targetInvestigationId = requestedInvestigationId;
  let active = !isNewChat && !targetInvestigationId ? await getReconstructedContinuity() : null;
  
  let evidence: any[] = [];
  let history: any[] = [];
  let entities: any[] = active?.graph.entities || [];
  let topic = active?.topic || query;

  if (isNewChat) {
    const created = await createInvestigationForQuery(query);
    targetInvestigationId = created.id;
    topic = created.topic;
  }

  if (targetInvestigationId) {
    const loaded = await loadInvestigationContext(targetInvestigationId);
    if (loaded) {
      topic = loaded.topic;
      entities = loaded.entities;
      evidence = loaded.evidence;
      history = loaded.history;
    }
  } else if (active) {
    const invIdRes = await pool.query('SELECT id FROM investigations WHERE topic = $1 LIMIT 1', [active.topic]);
    const invId = invIdRes.rows[0]?.id;
    targetInvestigationId = invId;

    if (invId) {
      const evidenceRes = await pool.query(`
        SELECT e.title, e.url, et.content_text, (et.metadata->>'salience')::float as salience
        FROM events e
        JOIN evidence_trails et ON e.id = et.event_id
        JOIN sessions s ON e.session_id = s.id
        WHERE s.investigation_id = $1
           OR s.investigation_id IN (
             SELECT investigation_b FROM investigation_relationships WHERE investigation_a = $1
             UNION
             SELECT investigation_a FROM investigation_relationships WHERE investigation_b = $1
           )
        ORDER BY salience DESC
        LIMIT 12
      `, [invId]);
      evidence = evidenceRes.rows.map(r => ({
        title: r.title,
        url: r.url,
        content_snippet: r.content_text,
        salience_score: r.salience
      }));

      const historyRes = await pool.query(`
        SELECT role, message FROM chat_history 
        WHERE investigation_id = $1 ORDER BY timestamp ASC LIMIT 10
      `, [invId]);
      history = historyRes.rows;
    }
  }

  const rankedEvidence = rankEvidenceForQuery(query, evidence);
  const relevantEvidence = rankedEvidence.filter(e => e.relevance > 0);
  evidence = relevantEvidence.length > 0 || runtime.mode === 'recall' ? rankedEvidence.slice(0, 12) : [];

  if (runtime.mode === 'recall' && evidence.length < 5) {
    const globalRes = await pool.query(`
      SELECT e.title, e.url, et.content_text
      FROM events e
      JOIN evidence_trails et ON e.id = et.event_id
      ORDER BY e.timestamp DESC LIMIT 15
    `);
    const globalEvidence = globalRes.rows.map(r => ({
      title: r.title,
      url: r.url,
        content_snippet: r.content_text,
        salience_score: 1.0
      }));
    const existingUrls = new Set(evidence.map(e => e.url));
    for (const g of rankEvidenceForQuery(query, globalEvidence).filter(e => e.relevance > 0)) {
      if (!existingUrls.has(g.url)) evidence.push(g);
    }
  }

  const response = await processUserQuery(query, {
    investigation_topic: topic || "New Search",
    entities,
    evidence_trails: evidence,
    chat_history: history
  }, runtime);

  const graphProofs = evidence.filter(e => (e.relevance || 0) > 0).slice(0, 5).map(e => ({ title: e.title, url: e.url, source: 'graph' }));
  const webProofs = (response.searchResults || []).slice(0, 5).map((e: any) => ({ title: e.title, url: e.url, source: 'web' }));
  const proofs = [...graphProofs, ...webProofs]
    .filter((proof, index, arr) => proof?.url && arr.findIndex(p => p.url === proof.url) === index)
    .slice(0, 8);
  const sourcesBlock = proofs.length
    ? `\n\n### Sources\n${proofs.map((p, i) => `${i + 1}. ${p.source === 'web' ? 'Web' : 'Graph'}: [${p.title}](${p.url})`).join('\n')}`
    : `\n\n### Sources\nNo stored graph or web source was available for this answer.`;
  response.proofs = proofs;
  if (proofs.length === 0 && /^(what|who|when|where|why|how)\b|latest|current|search|find|look up/i.test(query)) {
    response.answer = `I do not have a verified source for "${query}" yet. I will not cite unrelated graph memory or pretend an unverified model answer is evidence. Try research mode or attach a relevant tab with @ so I can ground the answer.`;
  }
  response.answer = `${response.answer}${sourcesBlock}`;

  // TOTAL INGESTION: Treat the query itself as an event so it becomes part of the graph knowledge
  await ingestEvent({
    url: 'aria://user-query',
    title: `User Query: ${query}`,
    dwell_time: 10000,
    content: { textPreview: `The user asked: ${query}. AI responded: ${response.answer}` },
    investigation_id: targetInvestigationId,
    force_new_session: isNewChat
  });

  if (response.searchResults && response.searchResults.length > 0) {
    for (const res of response.searchResults) {
      await ingestEvent({
        url: res.url,
        title: res.title,
        dwell_time: 30000,
        content: { textPreview: res.content },
        investigation_id: targetInvestigationId
      });
    }
  }

  if (targetInvestigationId && response.answer) {
    await pool.query('INSERT INTO chat_history (investigation_id, role, message) VALUES ($1, $2, $3)', [targetInvestigationId, 'user', query]);
    await pool.query('INSERT INTO chat_history (investigation_id, role, message) VALUES ($1, $2, $3)', [targetInvestigationId, 'assistant', response.answer]);
  }

  return {
    query,
    investigationId: targetInvestigationId,
    ...response
  };
};

export const getGraphData = async (investigationId?: number) => {
  let targetId = investigationId;
  if (!targetId) {
    const active = await getReconstructedContinuity();
    if (!active) return { nodes: [], edges: [], evidence: [] };
    const invIdRes = await pool.query('SELECT id FROM investigations WHERE topic = $1 LIMIT 1', [active.topic]);
    targetId = invIdRes.rows[0]?.id;
  }
  if (!targetId) return { nodes: [], edges: [], evidence: [] };

  const nodesRes = await pool.query(`
    SELECT DISTINCT en.id, en.name, en.category, COUNT(em.id)::int as mentions
    FROM entities en
    JOIN entity_mentions em ON em.entity_id = en.id
    WHERE em.investigation_id = $1
    GROUP BY en.id
    ORDER BY mentions DESC, en.name ASC
  `, [targetId]);

  const edgesRes = await pool.query(`
    SELECT er.entity_a, er.entity_b, ea.name as source, eb.name as target, er.relationship_type, er.strength
    FROM entity_relationships er
    JOIN entities ea ON ea.id = er.entity_a
    JOIN entities eb ON eb.id = er.entity_b
    WHERE er.entity_a IN (SELECT entity_id FROM entity_mentions WHERE investigation_id = $1)
      AND er.entity_b IN (SELECT entity_id FROM entity_mentions WHERE investigation_id = $1)
    ORDER BY er.strength DESC
    LIMIT 120
  `, [targetId]);

  const evidenceRes = await pool.query(`
    SELECT e.id, e.title, e.url, e.timestamp, et.content_text, et.metadata
    FROM events e
    LEFT JOIN evidence_trails et ON et.event_id = e.id
    JOIN sessions s ON s.id = e.session_id
    WHERE s.investigation_id = $1
    ORDER BY e.timestamp DESC
    LIMIT 80
  `, [targetId]);

  return {
    investigationId: targetId,
    nodes: nodesRes.rows,
    edges: edgesRes.rows,
    evidence: evidenceRes.rows
  };
};

export const searchMemory = async (query: string, investigationId?: number) => {
  const params: any[] = [`%${query}%`];
  let scope = '';
  if (investigationId) {
    params.push(investigationId);
    scope = 'AND s.investigation_id = $2';
  }

  const results = await pool.query(`
    SELECT e.title, e.url, e.timestamp, i.id as investigation_id, i.topic,
           LEFT(COALESCE(et.content_text, ''), 500) as snippet
    FROM events e
    JOIN sessions s ON s.id = e.session_id
    JOIN investigations i ON i.id = s.investigation_id
    LEFT JOIN evidence_trails et ON et.event_id = e.id
    WHERE (e.title ILIKE $1 OR e.url ILIKE $1 OR et.content_text ILIKE $1) ${scope}
    ORDER BY e.timestamp DESC
    LIMIT 30
  `, params);
  return results.rows;
};

export const saveNoteToGraph = async (investigationId: number, note: string, title = 'Saved note') => {
  if (!note.trim()) throw new Error('Note required');
  return ingestEvent({
    url: 'aria://saved-note',
    title,
    dwell_time: 15000,
    event_type: 'saved_note',
    investigation_id: investigationId,
    content: { textPreview: note.slice(0, 7000) }
  });
};

export const getChatHistory = async (investigationId?: number) => {
  let targetId = investigationId;
  if (!targetId) {
    const active = await getReconstructedContinuity();
    if (!active) return [];
    const invIdRes = await pool.query('SELECT id FROM investigations WHERE topic = $1 LIMIT 1', [active.topic]);
    targetId = invIdRes.rows[0]?.id;
  }
  if (!targetId) return [];
  const historyRes = await pool.query(`
    SELECT role, message, timestamp FROM chat_history 
    WHERE investigation_id = $1 ORDER BY timestamp ASC
  `, [targetId]);
  return historyRes.rows;
};

export const getSidebarData = async () => {
  const journeys = await pool.query('SELECT * FROM journeys ORDER BY created_at DESC LIMIT 10');
  const investigations = await pool.query('SELECT id, topic, journey_id, created_at FROM investigations ORDER BY created_at DESC LIMIT 20');
  const sessions = await pool.query(`
    SELECT s.id, s.start_time, i.topic as investigation_topic, i.id as investigation_id
    FROM sessions s
    LEFT JOIN investigations i ON s.investigation_id = i.id
    ORDER BY s.start_time DESC LIMIT 15
  `);
  return {
    journeys: journeys.rows,
    investigations: investigations.rows,
    sessions: sessions.rows
  };
};

export const getContextData = async (investigationId?: number) => {
  let targetId = investigationId;
  if (!targetId) {
    const active = await getReconstructedContinuity();
    if (!active) return null;
    const invIdRes = await pool.query('SELECT id FROM investigations WHERE topic = $1 LIMIT 1', [active.topic]);
    targetId = invIdRes.rows[0]?.id;
  }
  if (!targetId) return null;

  const overlappingRes = await pool.query(`
    SELECT i.topic, COUNT(DISTINCT em.entity_id) as shared_count
    FROM entity_mentions em JOIN investigations i ON em.investigation_id = i.id
    WHERE em.entity_id IN (SELECT entity_id FROM entity_mentions WHERE investigation_id = $1)
      AND i.id != $1 GROUP BY i.id ORDER BY shared_count DESC LIMIT 5
  `, [targetId]);

  const evidenceRes = await pool.query(`
    SELECT e.title, e.url, e.timestamp FROM events e
    JOIN sessions s ON e.session_id = s.id
    WHERE s.investigation_id = $1 ORDER BY e.timestamp DESC LIMIT 10
  `, [targetId]);

  const entitiesRes = await pool.query(`
    SELECT DISTINCT en.name, en.category FROM entities en
    JOIN entity_mentions em ON em.entity_id = en.id
    WHERE em.investigation_id = $1
  `, [targetId]);

  const topicRes = await pool.query('SELECT topic FROM investigations WHERE id = $1', [targetId]);
  return {
    topic: topicRes.rows[0]?.topic,
    overlapping: overlappingRes.rows,
    evidence: evidenceRes.rows,
    relationships: entitiesRes.rows
  };
};
