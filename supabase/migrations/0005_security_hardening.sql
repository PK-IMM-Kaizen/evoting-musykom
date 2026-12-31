-- ============================================================================
-- 0005_security_hardening.sql
-- Pengetatan hak akses, integritas suara, kerahasiaan pilihan, dan rate limit.
-- Terapkan SEBELUM men-deploy kode aplikasi versi ini. Kode versi sebelumnya tetap
-- berjalan setelah migrasi ini. Tidak mengubah atau menghapus baris yang sudah ada.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Hak akses tabel: klien (anon/authenticated) hanya boleh membaca.
--    Semua penulisan lewat Server Action (service_role) atau fungsi database,
--    sehingga pemeriksaan aplikasi dan audit log tidak bisa dilewati lewat REST.
-- ---------------------------------------------------------------------------
REVOKE ALL ON
  public.profiles, public.elections, public.positions, public.candidates,
  public.archive_result_snapshots, public.announcements, public.election_documents,
  public.audit_logs, public.voter_tokens, public.votes
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
  public.elections, public.positions, public.candidates,
  public.archive_result_snapshots, public.announcements
TO anon, authenticated;
GRANT SELECT ON public.profiles, public.audit_logs TO authenticated;

-- token_hash, used_at, dan anonymized_at tidak terbaca oleh akun panel mana pun.
GRANT SELECT (id, election_id, token_hint, is_used, is_revoked, created_at)
  ON public.voter_tokens TO authenticated;

-- Suara hanya ditulis cast_vote() dan hanya dibaca get_election_results().
REVOKE ALL ON public.votes FROM service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs, public.archive_result_snapshots FROM service_role;

ALTER FUNCTION public.current_user_role() SET search_path = '';

-- ---------------------------------------------------------------------------
-- 2. Trigger integritas (berlaku untuk semua role, termasuk service_role)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Data % bersifat permanen dan tidak dapat diubah atau dihapus.', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_votes_immutable ON public.votes;
CREATE TRIGGER trg_votes_immutable BEFORE UPDATE OR DELETE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();
DROP TRIGGER IF EXISTS trg_votes_no_truncate ON public.votes;
CREATE TRIGGER trg_votes_no_truncate BEFORE TRUNCATE ON public.votes
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_mutation();
DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_no_truncate BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_mutation();
DROP TRIGGER IF EXISTS trg_snapshots_immutable ON public.archive_result_snapshots;
CREATE TRIGGER trg_snapshots_immutable BEFORE UPDATE OR DELETE ON public.archive_result_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.reject_mutation();

-- Pemilihan: arsip historis dan arsip biasa terkunci; soft delete arsip biasa tetap boleh.
CREATE OR REPLACE FUNCTION public.prevent_legacy_archive_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_free text[] := ARRAY['deleted_at', 'updated_at', 'created_by'];
BEGIN
  IF OLD.is_legacy_archive THEN
    RAISE EXCEPTION 'Data arsip historis (is_legacy_archive = true) bersifat read-only.';
  END IF;
  -- Sebelumnya DELETE diam-diam tidak menghapus apa pun; sekarang ditolak dengan jelas.
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Pemilihan tidak dapat dihapus permanen. Gunakan deleted_at.';
  END IF;
  IF OLD.status = 'archived' AND (to_jsonb(NEW) - v_free) IS DISTINCT FROM (to_jsonb(OLD) - v_free) THEN
    RAISE EXCEPTION 'Pemilihan berstatus arsip bersifat read-only dan tidak dapat diubah.';
  END IF;
  RETURN NEW;
END;
$$;

-- Jabatan dan kandidat terkunci setelah arsip atau setelah ada suara masuk, supaya semua
-- pemilih menerima surat suara yang sama. Arsip historis terkunci setelah snapshot-nya ada
-- (skrip impor mengisi jabatan dan kandidat sebelum snapshot).
CREATE OR REPLACE FUNCTION public.assert_ballot_editable(p_election_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_election record;
BEGIN
  -- Bentrok dengan FOR SHARE di cast_vote(): tidak ada suara yang masuk di sela pemeriksaan.
  SELECT status, is_legacy_archive INTO v_election
  FROM public.elections WHERE id = p_election_id FOR NO KEY UPDATE;

  IF v_election.is_legacy_archive THEN
    IF EXISTS (SELECT 1 FROM public.archive_result_snapshots s WHERE s.election_id = p_election_id) THEN
      RAISE EXCEPTION 'Data arsip historis (is_legacy_archive = true) bersifat read-only.';
    END IF;
  ELSIF v_election.status = 'archived' THEN
    RAISE EXCEPTION 'Pemilihan berstatus arsip bersifat read-only dan tidak dapat diubah.';
  ELSIF EXISTS (SELECT 1 FROM public.votes v WHERE v.election_id = p_election_id) THEN
    RAISE EXCEPTION 'Jabatan dan kandidat tidak dapat diubah karena sudah ada suara yang masuk.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_positions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN PERFORM public.assert_ballot_editable(OLD.election_id); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  PERFORM public.assert_ballot_editable(NEW.election_id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_candidates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM public.assert_ballot_editable((SELECT election_id FROM public.positions WHERE id = OLD.position_id));
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  PERFORM public.assert_ballot_editable((SELECT election_id FROM public.positions WHERE id = NEW.position_id));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_positions_guard ON public.positions;
CREATE TRIGGER trg_positions_guard
  BEFORE INSERT OR DELETE OR UPDATE OF election_id, title, min_choices, max_choices ON public.positions
  FOR EACH ROW EXECUTE FUNCTION public.guard_positions();
DROP TRIGGER IF EXISTS trg_candidates_guard ON public.candidates;
CREATE TRIGGER trg_candidates_guard
  BEFORE INSERT OR DELETE OR UPDATE OF position_id, candidate_number, name, deleted_at ON public.candidates
  FOR EACH ROW EXECUTE FUNCTION public.guard_candidates();

-- Token: status terpakai/dicabut hanya maju, identitas token tidak bisa diganti.
CREATE OR REPLACE FUNCTION public.guard_voter_tokens()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM public.elections e
    WHERE e.id = NEW.election_id AND e.status <> 'archived' AND NOT e.is_legacy_archive AND e.deleted_at IS NULL
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Token tidak dapat dibuat untuk pemilihan yang diarsipkan atau dihapus.';
    END IF;
    IF NEW.is_used OR NEW.is_revoked THEN
      RAISE EXCEPTION 'Token baru harus berstatus belum dipakai.';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_used THEN RAISE EXCEPTION 'Token yang sudah dipakai tidak dapat dihapus.'; END IF;
    RETURN OLD;
  END IF;
  IF NEW.id <> OLD.id OR NEW.election_id <> OLD.election_id OR NEW.token_hash <> OLD.token_hash
     OR (OLD.is_used AND NOT NEW.is_used)
     OR (OLD.is_revoked AND NOT NEW.is_revoked)
     OR (NEW.is_used AND NEW.is_revoked) THEN
    RAISE EXCEPTION 'Perubahan status token tidak diizinkan.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_voter_tokens_guard ON public.voter_tokens;
CREATE TRIGGER trg_voter_tokens_guard BEFORE INSERT OR UPDATE OR DELETE ON public.voter_tokens
  FOR EACH ROW EXECUTE FUNCTION public.guard_voter_tokens();

-- ---------------------------------------------------------------------------
-- 3. Kerahasiaan pilihan: kurangi jejak yang bisa memasangkan token dengan suara
-- ---------------------------------------------------------------------------
-- Presisi hari, bukan menit: pada pemilihan kecil hanya ada satu pemilih per menit.
ALTER TABLE public.votes ALTER COLUMN created_at SET DEFAULT date_trunc('day', now());

-- cast_vote() menulis token dan suara dalam satu transaksi, jadi keduanya berbagi xmin dan
-- urutan fisik. Saat pemilihan ditutup, baris token terpakai ditulis ulang dalam urutan acak
-- oleh satu transaksi. Ini MENGURANGI, bukan menghilangkan: WAL, backup, dan akses langsung ke
-- database selama pemilihan berjalan tetap di luar perlindungan ini.
CREATE OR REPLACE FUNCTION public.unlink_used_tokens()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  FOR v_id IN
    SELECT id FROM public.voter_tokens WHERE election_id = NEW.id AND is_used ORDER BY random()
  LOOP
    UPDATE public.voter_tokens
    SET anonymized_at = date_trunc('day', now()), used_at = date_trunc('day', used_at)
    WHERE id = v_id;
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_elections_unlink_tokens ON public.elections;
CREATE TRIGGER trg_elections_unlink_tokens AFTER UPDATE OF status ON public.elections
  FOR EACH ROW
  WHEN (NEW.status IN ('closed', 'archived') AND OLD.status NOT IN ('closed', 'archived'))
  EXECUTE FUNCTION public.unlink_used_tokens();

-- ---------------------------------------------------------------------------
-- 4. cast_vote(): hanya service_role; waktu pemakaian token presisi hari
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cast_vote(
  p_election_id uuid,
  p_token_hash text,
  p_selections jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_election record;
  v_token record;
  v_pos record;
  v_sel jsonb;
  v_cand_ids uuid[];
  v_unique_count int;
  v_valid_cand_count int;
  v_expected_positions int;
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
  -- clock_timestamp(), bukan now(): transaksi bisa menunggu kunci sampai melewati batas waktu.
  IF v_election.starts_at IS NOT NULL AND clock_timestamp() < v_election.starts_at THEN
    RAISE EXCEPTION 'Waktu pemilihan belum dimulai.';
  END IF;
  IF v_election.ends_at IS NOT NULL AND clock_timestamp() > v_election.ends_at THEN
    RAISE EXCEPTION 'Waktu pemilihan telah berakhir.';
  END IF;

  -- 2. Kunci baris token (FOR UPDATE) untuk mencegah suara ganda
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

  -- 3. Validasi pilihan
  IF p_selections IS NULL OR jsonb_typeof(p_selections) <> 'array' THEN
    RAISE EXCEPTION 'Format pilihan suara tidak valid.';
  END IF;

  SELECT count(*) INTO v_expected_positions
  FROM public.positions WHERE election_id = p_election_id;

  IF v_expected_positions = 0 THEN
    RAISE EXCEPTION 'Pemilihan ini belum memiliki jabatan.';
  END IF;
  IF jsonb_array_length(p_selections) <> v_expected_positions THEN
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

    IF v_sel IS NULL OR jsonb_typeof(v_sel->'candidate_ids') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Pilihan untuk salah satu jabatan tidak lengkap.';
    END IF;

    v_cand_ids := ARRAY(
      SELECT val::uuid FROM jsonb_array_elements_text(v_sel->'candidate_ids') AS val
    );

    SELECT count(DISTINCT x) INTO v_unique_count FROM unnest(v_cand_ids) AS x;
    IF v_unique_count <> cardinality(v_cand_ids) THEN
      RAISE EXCEPTION 'Terdapat duplikasi kandidat dalam satu jabatan.';
    END IF;
    IF v_unique_count < v_pos.min_choices OR v_unique_count > v_pos.max_choices THEN
      RAISE EXCEPTION 'Jumlah pilihan kandidat tidak memenuhi batas jabatan.';
    END IF;

    SELECT count(*) INTO v_valid_cand_count
    FROM public.candidates
    WHERE id = ANY(v_cand_ids) AND position_id = v_pos.id AND deleted_at IS NULL;

    IF v_valid_cand_count <> v_unique_count THEN
      RAISE EXCEPTION 'Terdapat kandidat yang tidak valid untuk jabatan ini.';
    END IF;

    -- 4. Simpan surat suara tanpa token
    INSERT INTO public.votes (election_id, position_id, candidate_id)
    SELECT p_election_id, v_pos.id, x FROM unnest(v_cand_ids) AS x;
  END LOOP;

  -- 5. Hanguskan token dalam transaksi yang sama
  UPDATE public.voter_tokens
  SET is_used = true, used_at = date_trunc('day', now())
  WHERE id = v_token.id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. get_election_results(): aturan visibilitas berlaku untuk semua akun.
--    Sebelumnya role panel bisa membaca hasil tertutup dan hasil sementara lewat REST,
--    padahal aplikasi menutupnya. Hak khusus panitia menunggu keputusan produk.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_election_results(p_election_id uuid)
RETURNS TABLE (
  position_id uuid,
  candidate_id uuid,
  vote_count bigint,
  total_tokens_issued bigint,
  total_tokens_used bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_election record;
  v_issued bigint;
  v_used bigint;
BEGIN
  SELECT e.status, e.result_visibility INTO v_election
  FROM public.elections e
  WHERE e.id = p_election_id AND e.deleted_at IS NULL AND e.status <> 'draft';

  IF NOT FOUND
     OR v_election.result_visibility = 'hidden'
     OR (v_election.result_visibility = 'after_close' AND v_election.status NOT IN ('closed', 'archived')) THEN
    RETURN;
  END IF;

  IF v_election.status = 'archived'
     AND EXISTS (SELECT 1 FROM public.archive_result_snapshots s WHERE s.election_id = p_election_id) THEN
    RETURN QUERY
    SELECT s.position_id, s.candidate_id, s.final_vote_count::bigint,
           s.total_tokens_issued::bigint, s.total_tokens_used::bigint
    FROM public.archive_result_snapshots s
    WHERE s.election_id = p_election_id;
    RETURN;
  END IF;

  SELECT count(*) FILTER (WHERE NOT t.is_revoked), count(*) FILTER (WHERE t.is_used)
  INTO v_issued, v_used
  FROM public.voter_tokens t
  WHERE t.election_id = p_election_id;

  RETURN QUERY
  SELECT pos.id, c.id, count(v.id)::bigint, v_issued, v_used
  FROM public.positions pos
  JOIN public.candidates c ON c.position_id = pos.id AND c.deleted_at IS NULL
  LEFT JOIN public.votes v ON v.candidate_id = c.id AND v.election_id = p_election_id
  WHERE pos.election_id = p_election_id
  GROUP BY pos.id, c.id;
END;
$$;

DROP POLICY IF EXISTS "snapshots_select_by_visibility" ON public.archive_result_snapshots;
CREATE POLICY "snapshots_select_by_visibility" ON public.archive_result_snapshots
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = election_id
        AND e.deleted_at IS NULL
        AND e.status IN ('closed', 'archived')
        AND e.result_visibility IN ('live', 'after_close')
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Rate limit bersama lintas instance (kunci berisi HMAC, bukan IP/email mentah)
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS private.rate_limit_counters (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL
);
ALTER TABLE private.rate_limit_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.rate_limit_counters FROM PUBLIC, anon, authenticated;

-- Menambah satu hit dan mengembalikan jumlahnya di jendela berjalan. Upsert mengunci baris,
-- jadi permintaan paralel dihitung satu per satu.
CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_key text, p_window_seconds integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hits integer;
  v_cutoff timestamptz;
BEGIN
  IF p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 200
     OR p_window_seconds IS NULL OR p_window_seconds NOT BETWEEN 1 AND 86400 THEN
    RAISE EXCEPTION 'rate_limit_hit: argumen tidak valid';
  END IF;
  v_cutoff := now() - make_interval(secs => p_window_seconds);

  INSERT INTO private.rate_limit_counters AS c (key, window_start, hits)
  VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE
    SET window_start = CASE WHEN c.window_start <= v_cutoff THEN now() ELSE c.window_start END,
        hits = CASE WHEN c.window_start <= v_cutoff THEN 1 ELSE c.hits + 1 END
  RETURNING c.hits INTO v_hits;

  -- Sekitar 1 dari 100 panggilan membersihkan kunci basi.
  IF random() < 0.01 THEN
    DELETE FROM private.rate_limit_counters WHERE window_start < now() - interval '1 day';
  END IF;
  RETURN v_hits;
END;
$$;

CREATE OR REPLACE FUNCTION public.rate_limit_reset(p_key text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM private.rate_limit_counters WHERE key = p_key;
$$;

-- ---------------------------------------------------------------------------
-- 7. Audit perubahan role (role diubah lewat dashboard Supabase atau skrip, bukan aplikasi)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_profile_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role = OLD.role THEN RETURN NULL; END IF;
  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    (SELECT p.id FROM public.profiles p WHERE p.id = auth.uid()),
    coalesce(public.current_user_role(), 'database'),
    'profile_role_changed', 'profile', NEW.id,
    jsonb_build_object('from', CASE WHEN TG_OP = 'UPDATE' THEN OLD.role END, 'to', NEW.role)
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_audit_role ON public.profiles;
CREATE TRIGGER trg_profiles_audit_role AFTER INSERT OR UPDATE OF role ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_profile_role();

-- ---------------------------------------------------------------------------
-- 8. Hak EXECUTE: Postgres memberi EXECUTE ke PUBLIC secara bawaan
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.cast_vote(uuid, text, jsonb),
  public.rate_limit_hit(text, integer),
  public.rate_limit_reset(text),
  public.assert_ballot_editable(uuid),
  public.reject_mutation(), public.guard_positions(), public.guard_candidates(),
  public.guard_voter_tokens(), public.unlink_used_tokens(), public.audit_profile_role()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.cast_vote(uuid, text, jsonb),
  public.rate_limit_hit(text, integer),
  public.rate_limit_reset(text)
TO service_role;

-- ---------------------------------------------------------------------------
-- 9. Storage: unggah hanya lewat server. URL publik bucket tetap bekerja tanpa policy SELECT;
--    policy itu hanya membuka daftar seluruh file.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "candidate_photos_public_read" ON storage.objects;
DROP POLICY IF EXISTS "candidate_photos_admin_insert" ON storage.objects;

COMMIT;
