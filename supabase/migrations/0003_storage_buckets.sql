-- ============================================================================
-- 0003_storage_buckets.sql
-- Konfigurasi bucket Supabase Storage untuk foto kandidat & dokumen arsip.
-- CATATAN: Jalankan setelah 0001 dan 0002 di Supabase SQL Editor / CLI.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'candidate-photos',
  'candidate-photos',
  true,
  5242880,
  ARRAY['image/webp', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'election-documents',
  'election-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'text/csv']
)
ON CONFLICT (id) DO NOTHING;

-- Kebijakan baca publik untuk foto kandidat
CREATE POLICY "candidate_photos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'candidate-photos');

-- Kebijakan unggah hanya untuk admin terautentikasi
CREATE POLICY "candidate_photos_admin_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'candidate-photos'
    AND public.current_user_role() IN ('super_admin', 'election_admin')
  );

-- Dokumen arsip hanya dapat dibaca oleh admin & auditor
CREATE POLICY "election_documents_admin_read" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'election-documents'
    AND public.current_user_role() IN ('super_admin', 'election_admin', 'auditor')
  );
