-- ============================================================================
-- 0004_voting_tokens_and_rpc.sql
-- Tabel voter_tokens (token acak sekali pakai dalam bentuk hash SHA-256),
-- tabel votes (kotak suara anonim tanpa identitas/token), kebijakan RLS,
-- serta fungsi atomik cast_vote() dan get_election_results().
-- ============================================================================

-- 1. Kebijakan tulis admin untuk positions & candidates (blokir jika pemilihan archived)
DROP POLICY IF EXISTS "positions_admin_write" ON public.positions;
CREATE POLICY "positions_admin_write" ON public.positions
  FOR ALL USING (
    public.current_user_role() IN ('super_admin', 'election_admin')
    AND EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = election_id AND e.status <> 'archived' AND e.is_legacy_archive = false
    )
  )
  WITH CHECK (
    public.current_user_role() IN ('super_admin', 'election_admin')
    AND EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = election_id AND e.status <> 'archived' AND e.is_legacy_archive = false
    )
  );

DROP POLICY IF EXISTS "candidates_admin_write" ON public.candidates;
CREATE POLICY "candidates_admin_write" ON public.candidates
  FOR ALL USING (
    public.current_user_role() IN ('super_admin', 'election_admin')
    AND EXISTS (
      SELECT 1 FROM public.positions pos
      JOIN public.elections e ON e.id = pos.election_id
      WHERE pos.id = position_id AND e.status <> 'archived' AND e.is_legacy_archive = false
    )
  )
  WITH CHECK (
    public.current_user_role() IN ('super_admin', 'election_admin')
    AND EXISTS (
      SELECT 1 FROM public.positions pos
      JOIN public.elections e ON e.id = pos.election_id
      WHERE pos.id = position_id AND e.status <> 'archived' AND e.is_legacy_archive = false
    )
  );

-- 2. Tabel voter_tokens (hanya menyimpan hash SHA-256 + hint, bukan token mentah)
CREATE TABLE IF NOT EXISTS public.voter_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  token_hint text NOT NULL,
  is_used boolean NOT NULL DEFAULT false,
  is_revoked boolean NOT NULL DEFAULT false,
  used_at timestamptz,
  anonymized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voter_tokens_lookup
  ON public.voter_tokens (election_id, token_hash);
CREATE INDEX IF NOT EXISTS idx_voter_tokens_stats
  ON public.voter_tokens (election_id, is_used, is_revoked);

ALTER TABLE public.voter_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "voter_tokens_admin_auditor_select" ON public.voter_tokens
  FOR SELECT USING (
    public.current_user_role() IN ('super_admin', 'election_admin', 'auditor')
  );

-- 3. Tabel votes (DILARANG keras memiliki token_id / user_id / voter_id)
CREATE TABLE IF NOT EXISTS public.votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE RESTRICT,
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE RESTRICT,
  candidate_id uuid NOT NULL REFERENCES public.candidates(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT date_trunc('minute', now())
);

CREATE INDEX IF NOT EXISTS idx_votes_tally
  ON public.votes (election_id, position_id, candidate_id);

ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
-- Tidak ada policy SELECT/INSERT/UPDATE/DELETE langsung untuk klien pada tabel votes.
-- Seluruh akses melalui fungsi SECURITY DEFINER cast_vote() dan get_election_results().

-- 4. Fungsi atomik cast_vote()
CREATE OR REPLACE FUNCTION public.cast_vote(
  p_election_id uuid,
  p_token_hash text,
  p_selections jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_election RECORD;
  v_token RECORD;
  v_pos RECORD;
  v_sel jsonb;
  v_cand_id uuid;
  v_cand_ids uuid[];
  v_unique_count int;
  v_valid_cand_count int;
  v_expected_positions int;
  v_submitted_positions int;
BEGIN
  -- 1. Kunci & validasi pemilihan
  SELECT id, status, starts_at, ends_at, deleted_at
  INTO v_election
  FROM public.elections
  WHERE id = p_election_id
  FOR SHARE;

  IF NOT FOUND OR v_election.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Pemilihan tidak ditemukan.';
  END IF;

  IF v_election.status <> 'active' THEN
    RAISE EXCEPTION 'Pemilihan saat ini tidak berstatus aktif.';
  END IF;

  IF v_election.starts_at IS NOT NULL AND now() < v_election.starts_at THEN
    RAISE EXCEPTION 'Waktu pemilihan belum dimulai.';
  END IF;

  IF v_election.ends_at IS NOT NULL AND now() > v_election.ends_at THEN
    RAISE EXCEPTION 'Waktu pemilihan telah berakhir.';
  END IF;

  -- 2. Kunci baris token dengan FOR UPDATE untuk mencegah race condition (suara ganda)
  SELECT id, is_used, is_revoked
  INTO v_token
  FROM public.voter_tokens
  WHERE election_id = p_election_id AND token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token tidak valid untuk pemilihan ini.';
  END IF;

  IF v_token.is_revoked THEN
    RAISE EXCEPTION 'Token ini telah dinonaktifkan oleh panitia.';
  END IF;

  IF v_token.is_used THEN
    RAISE EXCEPTION 'Token ini sudah pernah digunakan untuk memilih.';
  END IF;

  -- 3. Validasi seluruh jabatan wajib diisi sesuai min_choices / max_choices
  SELECT COUNT(*) INTO v_expected_positions
  FROM public.positions WHERE election_id = p_election_id;

  IF p_selections IS NULL OR jsonb_typeof(p_selections) <> 'array' THEN
    RAISE EXCEPTION 'Format pilihan suara tidak valid.';
  END IF;

  v_submitted_positions := jsonb_array_length(p_selections);
  IF v_submitted_positions <> v_expected_positions THEN
    RAISE EXCEPTION 'Jumlah jabatan yang dipilih tidak sesuai.';
  END IF;

  FOR v_pos IN
    SELECT id, min_choices, max_choices
    FROM public.positions
    WHERE election_id = p_election_id
  LOOP
    SELECT elem INTO v_sel
    FROM jsonb_array_elements(p_selections) AS elem
    WHERE (elem->>'position_id')::uuid = v_pos.id
    LIMIT 1;

    IF v_sel IS NULL OR jsonb_typeof(v_sel->'candidate_ids') <> 'array' THEN
      RAISE EXCEPTION 'Pilihan untuk salah satu jabatan tidak lengkap.';
    END IF;

    SELECT ARRAY(
      SELECT (val)::uuid FROM jsonb_array_elements_text(v_sel->'candidate_ids') AS val
    ) INTO v_cand_ids;

    SELECT COUNT(DISTINCT x) INTO v_unique_count FROM unnest(v_cand_ids) AS x;
    IF v_unique_count <> COALESCE(array_length(v_cand_ids, 1), 0) THEN
      RAISE EXCEPTION 'Terdapat duplikasi kandidat dalam satu jabatan.';
    END IF;

    IF v_unique_count < v_pos.min_choices OR v_unique_count > v_pos.max_choices THEN
      RAISE EXCEPTION 'Jumlah pilihan kandidat tidak memenuhi batas jabatan.';
    END IF;

    SELECT COUNT(*) INTO v_valid_cand_count
    FROM public.candidates
    WHERE id = ANY(v_cand_ids)
      AND position_id = v_pos.id
      AND deleted_at IS NULL;

    IF v_valid_cand_count <> v_unique_count THEN
      RAISE EXCEPTION 'Terdapat kandidat yang tidak valid untuk jabatan ini.';
    END IF;

    -- 4. Sisipkan surat suara anonim (tanpa token_id)
    FOREACH v_cand_id IN ARRAY v_cand_ids
    LOOP
      INSERT INTO public.votes (election_id, position_id, candidate_id)
      VALUES (p_election_id, v_pos.id, v_cand_id);
    END LOOP;
  END LOOP;

  -- 5. Hanguskan token secara atomik
  UPDATE public.voter_tokens
  SET is_used = true, used_at = now()
  WHERE id = v_token.id;

  RETURN jsonb_build_object(
    'success', true,
    'recorded_at', date_trunc('minute', now())
  );
END;
$$;

-- 5. Fungsi agregasi hasil pemilihan (live dari votes atau dari archive_result_snapshots)
CREATE OR REPLACE FUNCTION public.get_election_results(p_election_id uuid)
RETURNS TABLE (
  position_id uuid,
  candidate_id uuid,
  vote_count bigint,
  total_tokens_issued bigint,
  total_tokens_used bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_election RECORD;
  v_has_snapshot boolean;
  v_issued bigint;
  v_used bigint;
BEGIN
  SELECT id, status, result_visibility, deleted_at
  INTO v_election
  FROM public.elections
  WHERE id = p_election_id;

  IF NOT FOUND OR v_election.deleted_at IS NOT NULL THEN
    RETURN;
  END IF;

  -- Cek otorisasi visibilitas jika bukan admin/auditor
  IF public.current_user_role() IS DISTINCT FROM 'super_admin'
     AND public.current_user_role() IS DISTINCT FROM 'election_admin'
     AND public.current_user_role() IS DISTINCT FROM 'auditor' THEN
    IF v_election.result_visibility = 'hidden' THEN
      RETURN;
    END IF;
    IF v_election.result_visibility = 'after_close'
       AND v_election.status NOT IN ('closed', 'archived') THEN
      RETURN;
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.archive_result_snapshots s WHERE s.election_id = p_election_id
  ) INTO v_has_snapshot;

  IF v_election.status = 'archived' AND v_has_snapshot THEN
    RETURN QUERY
    SELECT s.position_id, s.candidate_id, s.final_vote_count::bigint,
           s.total_tokens_issued::bigint, s.total_tokens_used::bigint
    FROM public.archive_result_snapshots s
    WHERE s.election_id = p_election_id;
    RETURN;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE is_revoked = false),
    COUNT(*) FILTER (WHERE is_used = true)
  INTO v_issued, v_used
  FROM public.voter_tokens
  WHERE election_id = p_election_id;

  RETURN QUERY
  SELECT
    pos.id AS position_id,
    c.id AS candidate_id,
    COUNT(v.id)::bigint AS vote_count,
    COALESCE(v_issued, 0)::bigint,
    COALESCE(v_used, 0)::bigint
  FROM public.positions pos
  JOIN public.candidates c ON c.position_id = pos.id AND c.deleted_at IS NULL
  LEFT JOIN public.votes v ON v.candidate_id = c.id AND v.election_id = p_election_id
  WHERE pos.election_id = p_election_id
  GROUP BY pos.id, c.id;
END;
$$;
