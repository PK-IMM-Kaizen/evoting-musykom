-- ============================================================================
-- 0002_rls_and_immutability.sql
-- Kebijakan Row Level Security (RLS) dan trigger imutabilitas arsip & audit log.
-- CATATAN: File ini disiapkan untuk review & staging. Jangan jalankan ke
-- Supabase Production sebelum persetujuan Gate 0 dan review keamanan.
-- ============================================================================

-- Helper role check
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Aktifkan RLS pada seluruh tabel inti
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.archive_result_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "profiles_select_own_or_super_admin" ON public.profiles
  FOR SELECT USING (
    id = auth.uid() OR public.current_user_role() = 'super_admin'
  );

CREATE POLICY "profiles_update_own_name" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Elections (publik membaca non-draft & tidak terhapus; admin membaca semua)
CREATE POLICY "elections_select_public_or_admin" ON public.elections
  FOR SELECT USING (
    (status <> 'draft' AND deleted_at IS NULL)
    OR public.current_user_role() IN ('super_admin', 'election_admin', 'auditor')
  );

CREATE POLICY "elections_admin_write_non_archived" ON public.elections
  FOR ALL USING (
    public.current_user_role() IN ('super_admin', 'election_admin')
    AND status <> 'archived'
    AND is_legacy_archive = false
  )
  WITH CHECK (
    public.current_user_role() IN ('super_admin', 'election_admin')
  );

-- Positions & Candidates (mengikuti akses election)
CREATE POLICY "positions_select_public_or_admin" ON public.positions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = election_id
        AND ((e.status <> 'draft' AND e.deleted_at IS NULL)
          OR public.current_user_role() IN ('super_admin', 'election_admin', 'auditor'))
    )
  );

CREATE POLICY "candidates_select_public_or_admin" ON public.candidates
  FOR SELECT USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.positions pos
      JOIN public.elections e ON e.id = pos.election_id
      WHERE pos.id = position_id
        AND ((e.status <> 'draft' AND e.deleted_at IS NULL)
          OR public.current_user_role() IN ('super_admin', 'election_admin', 'auditor'))
    )
  );

-- Archive Result Snapshots (read-only sesuai result_visibility atau admin/auditor)
CREATE POLICY "snapshots_select_by_visibility" ON public.archive_result_snapshots
  FOR SELECT USING (
    public.current_user_role() IN ('super_admin', 'election_admin', 'auditor')
    OR EXISTS (
      SELECT 1 FROM public.elections e
      WHERE e.id = election_id
        AND e.deleted_at IS NULL
        AND e.status IN ('closed', 'archived')
        AND e.result_visibility IN ('live', 'after_close')
    )
  );

-- Announcements
CREATE POLICY "announcements_select_published_or_admin" ON public.announcements
  FOR SELECT USING (
    (is_published = true AND deleted_at IS NULL)
    OR public.current_user_role() IN ('super_admin', 'election_admin', 'auditor')
  );

-- Audit Logs (hanya Super Admin & Auditor yang dapat membaca; append-only)
CREATE POLICY "audit_logs_select_admin_auditor" ON public.audit_logs
  FOR SELECT USING (
    public.current_user_role() IN ('super_admin', 'auditor')
  );

-- Trigger imutabilitas Audit Logs
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs bersifat append-only dan tidak dapat diubah atau dihapus.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Trigger imutabilitas Arsip Historis (is_legacy_archive = true)
CREATE OR REPLACE FUNCTION public.prevent_legacy_archive_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_legacy_archive = true THEN
    RAISE EXCEPTION 'Data arsip historis (is_legacy_archive = true) bersifat read-only.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_elections_legacy_immutable ON public.elections;
CREATE TRIGGER trg_elections_legacy_immutable
  BEFORE UPDATE OR DELETE ON public.elections
  FOR EACH ROW EXECUTE FUNCTION public.prevent_legacy_archive_mutation();
