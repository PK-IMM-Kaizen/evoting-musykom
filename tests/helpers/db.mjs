// Database uji sementara di Postgres LOKAL. Peran dan skema auth/storage meniru Supabase.
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

export const TEST_URL = process.env.TEST_DATABASE_URL;
if (!TEST_URL && process.env.CI) throw new Error('TEST_DATABASE_URL wajib diisi di CI.');
if (TEST_URL && !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(TEST_URL).hostname)) {
  throw new Error(
    'TEST_DATABASE_URL harus menunjuk Postgres lokal. Jangan memakai database Supabase.'
  );
}
export const skip = TEST_URL ? false : 'TEST_DATABASE_URL tidak diisi';

const BOOTSTRAP = `
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role;
  -- Di Supabase, migrasi dijalankan role "postgres" yang BUKAN superuser. evoting_owner menirunya.
  grant all on schema public to evoting_owner;
  grant usage on schema auth, storage to evoting_owner;
  grant references, select on auth.users to evoting_owner;
  alter table storage.buckets owner to evoting_owner;
  alter table storage.objects owner to evoting_owner;
  alter default privileges for role evoting_owner in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges for role evoting_owner in schema public grant execute on functions to anon, authenticated, service_role;
`;

export async function createTestDb({ upTo = '9999' } = {}) {
  const name = `evoting_test_${randomBytes(6).toString('hex')}`;
  const root = new pg.Client(TEST_URL);
  await root.connect();
  for (const role of [
    'anon nologin',
    'authenticated nologin',
    'service_role nologin bypassrls',
    'evoting_owner nologin bypassrls',
  ]) {
    await root.query(`create role ${role}`).catch((e) => {
      if (!['42710', '23505'].includes(e.code)) throw e;
    });
  }
  await root.query(`create database ${name}`);
  const url = new URL(TEST_URL);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.href, max: 25 });
  await pool.query(BOOTSTRAP);
  await pool.query(`grant create on database ${name} to evoting_owner`);

  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const runAsOwner = async (sql) => {
    const c = await pool.connect();
    try {
      await c.query('set role evoting_owner');
      const res = await c.query(sql);
      await c.query('reset role');
      c.release();
      return res;
    } catch (e) {
      c.release(true);
      throw e;
    }
  };
  const migrate = async (from, to) => {
    for (const f of files) {
      if (f > from && f <= `${to}~`) await runAsOwner(readFileSync(new URL(f, dir), 'utf8'));
    }
  };
  await migrate('', upTo);

  const q = async (sql, params) => (await pool.query(sql, params)).rows;
  /** Menjalankan SQL sebagai role Supabase tertentu, seperti PostgREST. */
  const as = async (role, uid, sql, params) => {
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
      await c.query(`set local role ${role}`);
      const res = await c.query(sql, params);
      await c.query('commit');
      return res;
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  };
  const close = async () => {
    await pool.end();
    // pool.end() selesai sebelum server menutup semua koneksi, jadi tunggu, jangan diputus paksa.
    for (let i = 0; ; i++) {
      try {
        await root.query(`drop database ${name}`);
        break;
      } catch (e) {
        if (e.code !== '55006' || i >= 100) throw e;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    await root.end();
  };

  const users = {};
  const addUsers = async () => {
    for (const role of ['super_admin', 'election_admin', 'auditor', 'voter']) {
      const [u] = await q('insert into auth.users(email) values($1) returning id', [
        `${role}@contoh.test`,
      ]);
      await q('insert into profiles(id, full_name, role) values($1, $2, $2)', [u.id, role]);
      users[role] = u.id;
    }
  };
  let seq = 0;
  /** Pemilihan fiktif dengan satu jabatan; token bernama <slug>-t0, <slug>-t1, dan seterusnya. */
  const addElection = async ({
    status = 'active',
    visibility = 'after_close',
    min = 1,
    max = 2,
    candidates = 3,
    tokens = 0,
    starts = '-1 hour',
    ends = '1 hour',
  } = {}) => {
    const slug = `uji-${++seq}`;
    const [e] = await q(
      `insert into elections(title, slug, status, result_visibility, starts_at, ends_at)
       values($1, $1, 'draft', $2, now() + $3::interval, now() + $4::interval) returning id`,
      [slug, visibility, starts, ends]
    );
    const [p] = await q(
      `insert into positions(election_id, title, min_choices, max_choices) values($1, 'Formatur', $2, $3) returning id`,
      [e.id, min, max]
    );
    const cands = [];
    for (let i = 1; i <= candidates; i++) {
      const [c] = await q(
        `insert into candidates(position_id, candidate_number, name) values($1, $2, $3) returning id`,
        [p.id, i, `Kandidat Contoh ${i}`]
      );
      cands.push(c.id);
    }
    const hashes = Array.from({ length: tokens }, (_, i) => `${slug}-t${i}`);
    if (tokens) {
      await q(
        `insert into voter_tokens(election_id, token_hash, token_hint) select $1, unnest($2::text[]), 'XXXX'`,
        [e.id, hashes]
      );
    }
    await q('update elections set status = $2 where id = $1', [e.id, status]);
    const vote = (hash, ids, position = p.id) =>
      as('service_role', null, 'select cast_vote($1, $2, $3::jsonb)', [
        e.id,
        hash,
        JSON.stringify([{ position_id: position, candidate_ids: ids }]),
      ]);
    return { id: e.id, slug, position: p.id, cands, hashes, vote };
  };
  return { pool, q, as, runAsOwner, close, users, addUsers, addElection, migrate };
}
