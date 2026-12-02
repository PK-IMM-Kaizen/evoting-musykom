-- ============================================================================
-- 0001_core_schema.sql
-- Skema inti & arsip aplikasi E-Voting (berdasarkan DATABASE.md).
-- CATATAN: File ini disiapkan untuk review & staging. Jangan jalankan ke
-- Supabase Production sebelum persetujuan Gate 0 dan review keamanan.
-- ============================================================================

-- 1. Profiles (terhubung ke auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'voter'
    CHECK (role IN ('super_admin', 'election_admin', 'auditor', 'voter')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Elections (operasional + arsip historis)
CREATE TABLE IF NOT EXISTS public.elections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'active', 'closed', 'archived')),
  result_visibility text NOT NULL DEFAULT 'after_close'
    CHECK (result_visibility IN ('hidden', 'live', 'after_close')),
  is_legacy_archive boolean NOT NULL DEFAULT false,
  legacy_source_id bigint,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_elections_dates CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_elections_slug ON public.elections (slug);
CREATE INDEX IF NOT EXISTS idx_elections_status_active
  ON public.elections (status) WHERE deleted_at IS NULL;

-- 3. Positions (jabatan per pemilihan)
CREATE TABLE IF NOT EXISTS public.positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  title text NOT NULL,
  min_choices integer NOT NULL DEFAULT 1 CHECK (min_choices >= 1),
  max_choices integer NOT NULL DEFAULT 1 CHECK (max_choices >= min_choices),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_positions_election_order
  ON public.positions (election_id, sort_order);

-- 4. Candidates
CREATE TABLE IF NOT EXISTS public.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE CASCADE,
  candidate_number integer NOT NULL,
  name text NOT NULL,
  photo_path text,
  vision text,
  mission text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_position_number_active
  ON public.candidates (position_id, candidate_number) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_candidates_position
  ON public.candidates (position_id) WHERE deleted_at IS NULL;

-- 5. Archive Result Snapshots (rekapitulasi hasil resmi & arsip historis read-only)
CREATE TABLE IF NOT EXISTS public.archive_result_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE RESTRICT,
  position_id uuid NOT NULL REFERENCES public.positions(id) ON DELETE RESTRICT,
  candidate_id uuid NOT NULL REFERENCES public.candidates(id) ON DELETE RESTRICT,
  final_vote_count integer NOT NULL DEFAULT 0 CHECK (final_vote_count >= 0),
  total_tokens_issued integer NOT NULL DEFAULT 0 CHECK (total_tokens_issued >= 0),
  total_tokens_used integer NOT NULL DEFAULT 0 CHECK (total_tokens_used >= 0),
  snapshotted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_snapshot_election_position_candidate UNIQUE (election_id, position_id, candidate_id)
);

CREATE INDEX IF NOT EXISTS idx_snapshots_election
  ON public.archive_result_snapshots (election_id, position_id);

-- 6. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid REFERENCES public.elections(id) ON DELETE SET NULL,
  title text NOT NULL,
  content text NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Election Documents
CREATE TABLE IF NOT EXISTS public.election_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id uuid NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_path text NOT NULL,
  doc_type text NOT NULL DEFAULT 'lainnya'
    CHECK (doc_type IN ('sk', 'berita_acara', 'laporan', 'lainnya')),
  archived_at timestamptz,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Audit Logs (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);
