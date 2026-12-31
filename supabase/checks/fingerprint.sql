-- Jalankan dengan TimeZone UTC supaya hasilnya bisa dibandingkan.
-- Sidik jari isi semua tabel, untuk memastikan salinan sama dan migrasi tidak mengubah data. HANYA MEMBACA.
SELECT md5(string_agg(sidik, ',' ORDER BY tabel COLLATE "C")) AS sidik FROM (
  SELECT 'announcements' AS tabel, count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') AS sidik FROM public.announcements t
  UNION ALL SELECT 'archive_result_snapshots', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.archive_result_snapshots t
  UNION ALL SELECT 'audit_logs', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.audit_logs t
  UNION ALL SELECT 'candidates', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.candidates t
  UNION ALL SELECT 'election_documents', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.election_documents t
  UNION ALL SELECT 'elections', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.elections t
  UNION ALL SELECT 'positions', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.positions t
  UNION ALL SELECT 'profiles', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.profiles t
  UNION ALL SELECT 'voter_tokens', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.voter_tokens t
  UNION ALL SELECT 'votes', count(*) || ':' || coalesce(md5(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id)), '') FROM public.votes t
) s;
