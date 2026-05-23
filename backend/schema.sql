-- ARIA Deterministic Cognition Schema

CREATE TABLE IF NOT EXISTS journeys (
    id SERIAL PRIMARY KEY,
    name TEXT,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS investigations (
    id SERIAL PRIMARY KEY,
    topic TEXT,
    status TEXT DEFAULT 'active', -- active, archived, resolved
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    journey_id INTEGER REFERENCES journeys(id)
);

CREATE TABLE IF NOT EXISTS sessions (
    id SERIAL PRIMARY KEY,
    start_time TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    end_time TIMESTAMPTZ,
    investigation_id INTEGER REFERENCES investigations(id)
);

CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    url TEXT NOT NULL,
    title TEXT,
    dwell_time INTEGER, -- in ms
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    session_id INTEGER REFERENCES sessions(id)
);

CREATE TABLE IF NOT EXISTS entities (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    category TEXT, -- person, place, product, event, organization
    metadata JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS entity_mentions (
    id SERIAL PRIMARY KEY,
    entity_id INTEGER REFERENCES entities(id),
    event_id INTEGER REFERENCES events(id),
    investigation_id INTEGER REFERENCES investigations(id),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS entity_relationships (
    id SERIAL PRIMARY KEY,
    entity_a INTEGER REFERENCES entities(id),
    entity_b INTEGER REFERENCES entities(id),
    relationship_type TEXT, -- associated_with, part_of, competitor_of
    strength FLOAT DEFAULT 1.0,
    last_seen TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(entity_a, entity_b, relationship_type)
);

CREATE TABLE IF NOT EXISTS evidence_trails (
    id SERIAL PRIMARY KEY,
    event_id INTEGER REFERENCES events(id),
    content_text TEXT,
    metadata JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS intent_graphs (
    id SERIAL PRIMARY KEY,
    journey_id INTEGER REFERENCES journeys(id),
    inferred_goal TEXT,
    evidence_summary TEXT,
    last_updated TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_history (
    id SERIAL PRIMARY KEY,
    investigation_id INTEGER REFERENCES investigations(id),
    role TEXT NOT NULL, -- 'user' or 'assistant'
    message TEXT NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS investigation_relationships (
    id SERIAL PRIMARY KEY,
    investigation_a INTEGER REFERENCES investigations(id),
    investigation_b INTEGER REFERENCES investigations(id),
    relationship_type TEXT, -- subset_of, superset_of, related_to
    strength FLOAT DEFAULT 1.0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(investigation_a, investigation_b, relationship_type)
);

-- Indices for retrieval performance
CREATE INDEX idx_events_url ON events(url);
CREATE INDEX idx_investigations_topic ON investigations(topic);
CREATE INDEX idx_entities_name ON entities(name);
CREATE INDEX idx_entity_mentions_investigation ON entity_mentions(investigation_id);
