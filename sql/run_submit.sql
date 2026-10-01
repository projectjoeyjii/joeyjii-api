-- Run submission support
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS xp integer NOT NULL DEFAULT 0;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS user_id integer;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS score integer;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS survive_time real;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS character_id integer;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS spirit_id integer;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS coin_earned integer DEFAULT 0;
ALTER TABLE public.runs ADD COLUMN IF NOT EXISTS created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_runs_user_created ON public.runs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_runs_score ON public.runs(score DESC);

-- Required only if leaderboard is still using the GDD columns.
ALTER TABLE public.leaderboard ADD COLUMN IF NOT EXISTS user_id integer;
ALTER TABLE public.leaderboard ADD COLUMN IF NOT EXISTS score integer;
ALTER TABLE public.leaderboard ADD COLUMN IF NOT EXISTS survive_time real;
ALTER TABLE public.leaderboard ADD COLUMN IF NOT EXISTS character_id integer;
ALTER TABLE public.leaderboard ADD COLUMN IF NOT EXISTS created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_leaderboard_score ON public.leaderboard(score DESC);
