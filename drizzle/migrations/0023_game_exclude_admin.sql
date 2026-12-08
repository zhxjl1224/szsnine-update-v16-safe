CREATE OR REPLACE FUNCTION public.submit_game_score(_score integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); b integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _score < 0 OR _score > 100000 THEN RAISE EXCEPTION 'invalid score'; END IF;
  IF public.has_role(uid, 'admin') THEN RETURN 0; END IF;
  INSERT INTO game_scores(user_id, best) VALUES (uid, _score)
  ON CONFLICT (user_id) DO UPDATE SET best = GREATEST(game_scores.best, EXCLUDED.best),
    updated_at = CASE WHEN EXCLUDED.best > game_scores.best THEN now() ELSE game_scores.updated_at END
  RETURNING best INTO b;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.game_leaderboard()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (
    SELECT g.* FROM game_scores g
    WHERE g.best > 0 AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = g.user_id AND r.role = 'admin')
  )
  SELECT jsonb_build_object(
    'top', COALESCE((SELECT jsonb_agg(t) FROM (
      SELECT COALESCE(p.username, '玩家') AS name, s.best
      FROM s LEFT JOIN profiles p ON p.id = s.user_id
      ORDER BY s.best DESC, s.updated_at ASC LIMIT 10) t), '[]'::jsonb),
    'mine', (SELECT best FROM s WHERE user_id = auth.uid()),
    'rank', (SELECT 1 + count(*) FROM s o, s m
             WHERE m.user_id = auth.uid() AND (o.best > m.best OR (o.best = m.best AND o.updated_at < m.updated_at)))
  )
$$;