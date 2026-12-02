/**
 * Skrip Import Arsip Historis Terkurasi (migration-staging/staging -> Supabase)
 *
 * Penggunaan:
 *   node scripts/import-legacy-archive.mjs --dry-run   (validasi lokal tanpa menulis ke Supabase)
 *   node scripts/import-legacy-archive.mjs             (eksekusi import ke Supabase)
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT_DIR = process.cwd();
const STAGING_DIR = path.join(ROOT_DIR, 'migration-staging', 'staging');
const UPLOADS_DIR = path.join(ROOT_DIR, 'public', 'uploads');
const isDryRun = process.argv.includes('--dry-run');

function loadEnvLocal() {
  const envPath = path.join(ROOT_DIR, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function readJson(fileName) {
  const fullPath = path.join(STAGING_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`File staging tidak ditemukan: ${fullPath}`);
  }
  const raw = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

async function main() {
  loadEnvLocal();

  const manifest = readJson('migration_manifest.json');
  if (manifest.validation?.overall_status !== 'PASSED') {
    throw new Error('Status validasi migration_manifest.json bukan PASSED. Import dibatalkan.');
  }
  if (manifest.validation?.plaintext_token_detected || manifest.validation?.credential_hash_detected) {
    throw new Error('Terdeteksi data sensitif pada staging. Import dibatalkan.');
  }

  const election = readJson('election.json');
  const positions = readJson('positions.json');
  const candidates = readJson('candidates.json');
  const results = readJson('results.json');

  // Validasi foto lokal di public/uploads
  for (const cand of candidates) {
    const fileName = cand.photo_audit?.file_name || path.basename(cand.legacy_photo_url || '');
    const photoPath = path.join(UPLOADS_DIR, fileName);
    if (!fs.existsSync(photoPath)) {
      throw new Error(`File foto tidak ditemukan di public/uploads: ${fileName}`);
    }
  }

  // Validasi konsistensi suara
  const sumVotes = results.candidate_results.reduce((acc, r) => acc + r.final_vote_count, 0);
  if (sumVotes !== results.total_aggregate_votes) {
    throw new Error(`Total suara (${sumVotes}) tidak cocok dengan manifest (${results.total_aggregate_votes}).`);
  }

  console.log('Validasi staging & foto lokal: LULUS');
  console.log(`- Pemilihan : ${election.title} (Poll ID ${election.legacy_poll_id})`);
  console.log(`- Jabatan   : ${positions.length}`);
  console.log(`- Kandidat  : ${candidates.length} (24/24 foto tersedia)`);
  console.log(`- Partisipasi: ${results.participation.total_tokens_used}/${results.participation.total_tokens_issued} token`);
  console.log(`- Total Suara: ${sumVotes}`);

  if (isDryRun) {
    console.log('\n[DRY-RUN] Selesai tanpa menulis ke Supabase.');
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.includes('your-project-ref.supabase.co') ||
    serviceRoleKey === 'your-supabase-service-role-key'
  ) {
    throw new Error(
      'Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY yang valid di .env.local terlebih dahulu.'
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Cek idempotensi berdasarkan legacy_source_id
  const { data: existing, error: existErr } = await supabase
    .from('elections')
    .select('id')
    .eq('legacy_source_id', election.legacy_poll_id)
    .maybeSingle();

  if (existErr) throw existErr;
  if (existing) {
    console.log(`Pemilihan legacy_source_id=${election.legacy_poll_id} sudah ada (id=${existing.id}). Import dilewati (idempoten).`);
    return;
  }

  // 1. Insert election (archived & is_legacy_archive = true)
  const { data: insertedElection, error: elecErr } = await supabase
    .from('elections')
    .insert({
      title: election.title,
      slug: election.slug,
      description: election.description,
      status: 'archived',
      result_visibility: 'after_close',
      is_legacy_archive: true,
      legacy_source_id: election.legacy_poll_id,
      starts_at: election.starts_at_inferred,
      ends_at: election.ends_at,
      archived_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (elecErr) throw elecErr;
  const electionId = insertedElection.id;

  // 2. Insert positions
  const positionMap = new Map();
  for (const pos of positions) {
    const { data: insertedPos, error: posErr } = await supabase
      .from('positions')
      .insert({
        election_id: electionId,
        title: pos.title,
        min_choices: pos.min_choices,
        max_choices: pos.max_choices,
        sort_order: pos.sort_order,
      })
      .select('id')
      .single();

    if (posErr) throw posErr;
    positionMap.set(pos.legacy_position_id, insertedPos.id);
  }

  // Opsional: gunakan sharp untuk kompresi WebP jika terpasang
  let sharpMod = null;
  try {
    sharpMod = (await import('sharp')).default;
  } catch {
    console.log('Catatan: paket sharp tidak terpasang, mengunggah foto asli (PNG).');
  }

  // 3. Upload foto & insert candidates
  const candidateMap = new Map();
  for (const cand of candidates) {
    const positionId = positionMap.get(cand.legacy_position_id);
    const fileName = cand.photo_audit?.file_name || path.basename(cand.legacy_photo_url);
    const localFile = path.join(UPLOADS_DIR, fileName);
    let fileBuffer = fs.readFileSync(localFile);
    let contentType = 'image/png';
    let targetExt = 'png';

    if (sharpMod) {
      fileBuffer = await sharpMod(fileBuffer)
        .resize({ width: 1024, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      contentType = 'image/webp';
      targetExt = 'webp';
    }

    const storagePath = `legacy/${electionId}/cand-${cand.candidate_number}.${targetExt}`;
    const { error: uploadErr } = await supabase.storage
      .from('candidate-photos')
      .upload(storagePath, fileBuffer, { contentType, upsert: true });

    if (uploadErr) throw uploadErr;

    const { data: insertedCand, error: candErr } = await supabase
      .from('candidates')
      .insert({
        position_id: positionId,
        candidate_number: cand.candidate_number,
        name: cand.name,
        photo_path: storagePath,
        vision: cand.vision,
        mission: cand.mission,
      })
      .select('id')
      .single();

    if (candErr) throw candErr;
    candidateMap.set(cand.legacy_option_id, { id: insertedCand.id, positionId });
  }

  // 4. Insert archive_result_snapshots
  const snapshotRows = results.candidate_results.map((res) => {
    const mapped = candidateMap.get(res.legacy_option_id);
    return {
      election_id: electionId,
      position_id: mapped.positionId,
      candidate_id: mapped.id,
      final_vote_count: res.final_vote_count,
      total_tokens_issued: results.participation.total_tokens_issued,
      total_tokens_used: results.participation.total_tokens_used,
    };
  });

  const { error: snapErr } = await supabase.from('archive_result_snapshots').insert(snapshotRows);
  if (snapErr) throw snapErr;

  console.log(`\nImport selesai! Election ID Supabase: ${electionId}`);
}

main().catch((err) => {
  console.error('Import gagal:', err.message);
  process.exit(1);
});
