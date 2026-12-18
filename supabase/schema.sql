-- =============================================================================
-- ScoutingAI: La Liga Individual Player Statistical Analytics & Predictive Modeling
-- Supabase PostgreSQL Migration Schema
-- Run this script in Supabase Dashboard -> SQL Editor
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Individual La Liga Active Players Dataset (minutes > 0)
-- Idempotent via UNIQUE(season, understat_id)
CREATE TABLE IF NOT EXISTS public.laliga_players (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season TEXT NOT NULL DEFAULT '2024',
    understat_id TEXT NOT NULL,
    player_name TEXT NOT NULL,
    team_title TEXT NOT NULL,
    position_raw TEXT NOT NULL DEFAULT '',
    primary_position TEXT NOT NULL CHECK (primary_position IN ('FW', 'MF', 'DF', 'GK', 'SUB')),
    games INTEGER NOT NULL DEFAULT 0,
    minutes INTEGER NOT NULL DEFAULT 0,
    goals INTEGER NOT NULL DEFAULT 0,
    assists INTEGER NOT NULL DEFAULT 0,
    shots INTEGER NOT NULL DEFAULT 0,
    key_passes INTEGER NOT NULL DEFAULT 0,
    yellow_cards INTEGER NOT NULL DEFAULT 0,
    red_cards INTEGER NOT NULL DEFAULT 0,
    npg INTEGER NOT NULL DEFAULT 0,
    xg NUMERIC(8, 3) NOT NULL DEFAULT 0,
    xa NUMERIC(8, 3) NOT NULL DEFAULT 0,
    npxg NUMERIC(8, 3) NOT NULL DEFAULT 0,
    xg_chain NUMERIC(8, 3) NOT NULL DEFAULT 0,
    xg_buildup NUMERIC(8, 3) NOT NULL DEFAULT 0,
    xg_overperformance NUMERIC(8, 3) NOT NULL DEFAULT 0,
    goals_per_90 NUMERIC(8, 3) NOT NULL DEFAULT 0,
    xg_per_90 NUMERIC(8, 3) NOT NULL DEFAULT 0,
    shots_per_90 NUMERIC(8, 3) NOT NULL DEFAULT 0,
    shot_conversion_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
    source_url TEXT NOT NULL DEFAULT 'https://understat.com/league/La_liga',
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_laliga_players_season_uid UNIQUE (season, understat_id)
);

-- Upgrade databases created before the 'SUB' position existed
ALTER TABLE public.laliga_players DROP CONSTRAINT IF EXISTS laliga_players_primary_position_check;
ALTER TABLE public.laliga_players ADD CONSTRAINT laliga_players_primary_position_check
    CHECK (primary_position IN ('FW', 'MF', 'DF', 'GK', 'SUB'));

CREATE INDEX IF NOT EXISTS idx_laliga_players_season_goals
    ON public.laliga_players (season, goals DESC);

CREATE INDEX IF NOT EXISTS idx_laliga_players_position
    ON public.laliga_players (primary_position);

-- 2. Scrape Audit Logs
CREATE TABLE IF NOT EXISTS public.scrape_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_url TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('success', 'partial', 'fallback', 'error')),
    rows_scraped INTEGER NOT NULL DEFAULT 0,
    missing_cells INTEGER NOT NULL DEFAULT 0,
    validity_pct NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scrape_logs_created_at
    ON public.scrape_logs (created_at DESC);

-- 3. Classification API Audit Logs (POST /api/classify)
CREATE TABLE IF NOT EXISTS public.classification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    input_payload JSONB NOT NULL,
    prediction TEXT NOT NULL,
    p_positive NUMERIC(8, 6) NOT NULL,
    p_negative NUMERIC(8, 6) NOT NULL,
    http_status INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classification_logs_created_at
    ON public.classification_logs (created_at DESC);

-- Enable Row Level Security with public read for dashboard demo.
-- classification_logs holds user input, so only the service role may read it.
ALTER TABLE public.laliga_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read classification_logs" ON public.classification_logs;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'laliga_players' AND policyname = 'Allow public read laliga_players') THEN
        CREATE POLICY "Allow public read laliga_players" ON public.laliga_players FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'scrape_logs' AND policyname = 'Allow public read scrape_logs') THEN
        CREATE POLICY "Allow public read scrape_logs" ON public.scrape_logs FOR SELECT USING (true);
    END IF;
END $$;
