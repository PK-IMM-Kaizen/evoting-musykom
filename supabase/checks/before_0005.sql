-- Pemeriksaan sebelum menerapkan 0005. HANYA MEMBACA: satu SELECT, tanpa token, nama, atau pilihan.
-- Jalankan di Supabase SQL Editor. Bila muncul error "does not exist", migrasi 0001-0004 belum lengkap.
WITH t AS (
  SELECT e.id, e.status, e.is_legacy_archive, e.deleted_at,
    (SELECT count(*) FROM public.voter_tokens v
      WHERE v.election_id = e.id AND NOT v.is_used AND NOT v.is_revoked) AS sisa,
    (SELECT count(*) FROM public.voter_tokens v WHERE v.election_id = e.id AND v.is_used) AS terpakai,
    (SELECT count(*) FROM public.votes v WHERE v.election_id = e.id) AS suara
  FROM public.elections e
)
SELECT urutan, pemeriksaan, hasil FROM (
  SELECT 1 AS urutan, 'Migrasi 0005 sudah diterapkan' AS pemeriksaan,
    CASE WHEN to_regprocedure('public.rate_limit_hit(text,integer)') IS NULL THEN 'BELUM' ELSE 'SUDAH' END AS hasil
  UNION ALL SELECT 2, 'Tabel aplikasi (harus 10)', count(*)::text
    FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('profiles', 'elections', 'positions', 'candidates',
      'archive_result_snapshots', 'announcements', 'election_documents', 'audit_logs', 'voter_tokens', 'votes')
  UNION ALL SELECT 3, 'Tabel tanpa RLS (harus 0)', count(*)::text
    FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity
  UNION ALL SELECT 4, 'Pemilihan per status', coalesce(string_agg(status || '=' || n, ', ' ORDER BY status), 'tidak ada')
    FROM (SELECT status, count(*) AS n FROM t WHERE deleted_at IS NULL GROUP BY status) s
  UNION ALL SELECT 5, 'Pemilihan aktif (harus 0 saat migrasi)', count(*)::text
    FROM t WHERE status = 'active' AND deleted_at IS NULL
  UNION ALL SELECT 6, 'Arsip historis', count(*)::text FROM t WHERE is_legacy_archive
  UNION ALL SELECT 7, 'Token belum dipakai di pemilihan yang belum ditutup (terdampak bila pepper berbeda)',
    coalesce(sum(sisa), 0)::text FROM t WHERE status IN ('draft', 'scheduled', 'active') AND deleted_at IS NULL
  UNION ALL SELECT 8, 'Total token terpakai / baris suara', coalesce(sum(terpakai), 0) || ' / ' || coalesce(sum(suara), 0) FROM t
  UNION ALL SELECT 9, 'Pemilihan dengan suara tanpa token terpakai, atau sebaliknya (harus 0)', count(*)::text
    FROM t WHERE (suara = 0) <> (terpakai = 0)
  UNION ALL SELECT 10, 'Token terpakai sekaligus dicabut (harus 0)', count(*)::text
    FROM public.voter_tokens WHERE is_used AND is_revoked
  UNION ALL SELECT 11, 'Akun per role', coalesce(string_agg(role || '=' || n, ', ' ORDER BY role), 'tidak ada')
    FROM (SELECT role, count(*) AS n FROM public.profiles GROUP BY role) p
  UNION ALL SELECT 12, 'Trigger di luar migrasi 0001-0005 (periksa bila ada)', coalesce(string_agg(tgname, ', ' ORDER BY tgname), 'tidak ada')
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace = 'public'::regnamespace)
      AND tgname NOT IN ('trg_audit_logs_immutable', 'trg_elections_legacy_immutable', 'trg_votes_immutable', 'trg_votes_no_truncate',
        'trg_audit_logs_no_truncate', 'trg_snapshots_immutable', 'trg_positions_guard', 'trg_candidates_guard',
        'trg_voter_tokens_guard', 'trg_elections_unlink_tokens', 'trg_profiles_audit_role')
) x ORDER BY urutan;
