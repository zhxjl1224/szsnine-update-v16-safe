CREATE TABLE public.game_scores (
  user_id uuid PRIMARY KEY,
  best integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.game_scores TO service_role;
ALTER TABLE public.game_scores ENABLE ROW LEVEL SECURITY;
CREATE INDEX game_scores_best_idx ON public.game_scores (best DESC);

CREATE OR REPLACE FUNCTION public.submit_game_score(_score integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); b integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _score < 0 OR _score > 100000 THEN RAISE EXCEPTION 'invalid score'; END IF;
  INSERT INTO game_scores(user_id, best) VALUES (uid, _score)
  ON CONFLICT (user_id) DO UPDATE SET best = GREATEST(game_scores.best, EXCLUDED.best),
    updated_at = CASE WHEN EXCLUDED.best > game_scores.best THEN now() ELSE game_scores.updated_at END
  RETURNING best INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.game_leaderboard()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'top', COALESCE((SELECT jsonb_agg(t) FROM (
      SELECT COALESCE(p.username, '玩家') AS name, g.best
      FROM game_scores g LEFT JOIN profiles p ON p.id = g.user_id
      WHERE g.best > 0 ORDER BY g.best DESC, g.updated_at ASC LIMIT 10) t), '[]'::jsonb),
    'mine', (SELECT best FROM game_scores WHERE user_id = auth.uid()),
    'rank', (SELECT 1 + count(*) FROM game_scores o, game_scores m
             WHERE m.user_id = auth.uid() AND (o.best > m.best OR (o.best = m.best AND o.updated_at < m.updated_at))),
    'total', (SELECT count(*) FROM game_scores WHERE best > 0)
  )
$$;
REVOKE ALL ON FUNCTION public.submit_game_score(integer) FROM public, anon;
REVOKE ALL ON FUNCTION public.game_leaderboard() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.submit_game_score(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.game_leaderboard() TO authenticated;