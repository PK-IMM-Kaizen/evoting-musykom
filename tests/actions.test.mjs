import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { createTestDb, skip } from './helpers/db.mjs';
import { fakeJwt, startSupabaseStub } from './helpers/supabase-stub.mjs';
import { request } from './helpers/next-stub.mjs';

// Server Action asli dijalankan terhadap Postgres uji. Semua data fiktif.
describe('Server Action', { skip }, () => {
  let db, api, login, vote, panel, tokens;
  const errors = [];

  before(async () => {
    db = await createTestDb();
    await db.addUsers();
    api = await startSupabaseStub(db);
    process.env.NEXT_PUBLIC_SUPABASE_URL = api.url;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = fakeJwt({ role: 'anon' });
    process.env.SUPABASE_SERVICE_ROLE_KEY = fakeJwt({ role: 'service_role' });
    process.env.VOTE_TOKEN_PEPPER = 'tes-pepper-dummy-0123456789abcdef';
    login = await import('../src/app/(auth)/login/actions.ts');
    vote = await import('../src/app/(vote)/vote/[slug]/actions.ts');
    panel = await import('../src/app/(admin)/admin/elections/actions.ts');
    tokens = await import('../src/lib/security/tokens.ts');
    console.error = (...args) => errors.push(args.join(' '));
  });
  after(async () => {
    await api?.close();
    await db?.close();
  });
  beforeEach(async () => {
    request.cookies.clear();
    request.cookieOptions.clear();
    request.headers = new Headers();
    delete process.env.TRUST_PROXY_IP;
    api.failOn = null;
    api.drop = null;
    errors.length = 0;
    await db.q('delete from private.rate_limit_counters');
  });

  const form = (o) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) if (v !== undefined) f.append(k, v);
    return f;
  };
  const signIn = (email, password = 'contoh-sandi') =>
    login.loginAction({}, form({ email, password }));
  const as = async (role) => {
    request.cookies.clear();
    await assert.rejects(signIn(`${role}@contoh.test`), { redirect: '/dashboard' });
  };
  const logs = (action) =>
    db.q('select * from audit_logs where action = $1 order by created_at', [action]);
  const addToken = async (e, raw = tokens.generateReadableToken()) => {
    await db.q('insert into voter_tokens(election_id, token_hash, token_hint) values($1, $2, $3)', [
      e.id,
      tokens.hashVoterToken(raw),
      raw.slice(-4),
    ]);
    return raw;
  };
  const pick = (e, ...i) => [{ position_id: e.position, candidate_ids: i.map((n) => e.cands[n]) }];

  describe('login', () => {
    test('berhasil: cookie HttpOnly maksimal 12 jam, log memuat pelaku tanpa email', async () => {
      await as('election_admin');
      assert.ok(request.cookies.size > 0);
      for (const o of request.cookieOptions.values()) {
        assert.equal(o.httpOnly, true);
        assert.ok(o.maxAge <= 12 * 3600);
      }
      const log = (await logs('admin_login_success')).at(-1);
      assert.equal(log.actor_id, db.users.election_admin);
      assert.deepEqual(log.metadata, {});
    });

    test('gagal: dibatasi setelah 10 percobaan, termasuk paralel; akun lain tidak terdampak', async () => {
      const res = await Promise.all(
        Array.from({ length: 30 }, () => signIn('auditor@contoh.test', 'salah-sandi'))
      );
      assert.equal(res.filter((r) => r.error === 'Email atau kata sandi salah.').length, 10);
      assert.match((await signIn('auditor@contoh.test')).error, /Terlalu banyak percobaan/);
      assert.equal((await logs('admin_login_rate_limited')).length, 1);
      const failed = await logs('admin_login_failed');
      assert.ok(failed.length >= 10);
      assert.doesNotMatch(JSON.stringify(failed), /contoh\.test|salah-sandi/);
      await as('election_admin');
    });

    test('login berhasil mengembalikan hitungan', async () => {
      for (let i = 0; i < 9; i++) await signIn('super_admin@contoh.test', 'salah-sandi');
      await as('super_admin');
      for (let i = 0; i < 9; i++)
        assert.equal(
          (await signIn('super_admin@contoh.test', 'salah-sandi')).error,
          'Email atau kata sandi salah.'
        );
    });

    test('di belakang proxy: penyerang dari IP lain tidak mengunci pemilik akun; tanpa proxy, header IP diabaikan', async () => {
      process.env.TRUST_PROXY_IP = '1';
      request.headers = new Headers({ 'x-real-ip': '203.0.113.9' });
      for (let i = 0; i < 12; i++) await signIn('election_admin@contoh.test', 'salah-sandi');
      assert.match((await signIn('election_admin@contoh.test')).error, /Terlalu banyak/);
      request.headers = new Headers({ 'x-real-ip': '203.0.113.10' });
      await as('election_admin');

      delete process.env.TRUST_PROXY_IP;
      const results = [];
      for (let i = 0; i < 12; i++) {
        request.headers = new Headers({
          'x-real-ip': `203.0.113.${i}`,
          'x-forwarded-for': `203.0.113.${i}`,
        });
        results.push((await signIn('auditor@contoh.test', 'salah-sandi')).error);
      }
      assert.match(results.at(-1), /Terlalu banyak/);
      const keys = await db.q('select key from private.rate_limit_counters');
      assert.doesNotMatch(JSON.stringify(keys), /203\.0|contoh\.test/);
    });

    test('role voter ditolak tanpa sesi; gangguan layanan tidak membocorkan detail', async () => {
      assert.match((await signIn('voter@contoh.test')).error, /tidak memiliki hak akses/);
      assert.equal(request.cookies.size, 0);
      for (const target of ['rate_limit_hit', '/auth/v1/token', '/rest/v1/profiles']) {
        api.failOn = target;
        assert.equal(
          (await signIn('election_admin@contoh.test')).error,
          'Layanan masuk sedang bermasalah. Coba lagi beberapa saat.',
          target
        );
      }
      assert.ok(errors.length >= 3);
      assert.doesNotMatch(errors.join('\n'), /rahasia internal|contoh\.test/);
    });

    test('logout menghapus cookie dan tercatat', async () => {
      await as('auditor');
      await assert.rejects(login.logoutAction(), { redirect: '/login' });
      assert.equal(request.cookies.size, 0);
      assert.equal((await logs('admin_logout')).at(-1).actor_id, db.users.auditor);
    });
  });

  describe('otorisasi panel', () => {
    test('tanpa sesi, voter, dan auditor ditolak di setiap action; tidak ada yang berubah', async () => {
      const e = await db.addElection({ status: 'draft', tokens: 1 });
      const [tok] = await db.q('select id from voter_tokens where election_id = $1', [e.id]);
      const calls = {
        create: () =>
          panel.createElectionAction(
            {},
            form({
              title: 'Tidak Boleh',
              position_title: 'Ketua',
              min_choices: '1',
              max_choices: '1',
            })
          ),
        update: () =>
          panel.updateElectionScheduleAction(
            e.id,
            {},
            form({ status: 'active', result_visibility: 'live' })
          ),
        candidate: () =>
          panel.addCandidateAction(
            e.id,
            e.position,
            {},
            form({ name: 'X', candidate_number: '9' })
          ),
        tokens: () => panel.generateTokensAction(e.id, {}, form({ count: '5' })),
        revoke: () => panel.revokeTokenAction(e.id, tok.id),
        remove: () => panel.deleteElectionAction(e.id),
      };
      const snapshot = () =>
        db.q(
          `select (select json_agg(x order by id) from elections x) e, (select count(*) from candidates) c, (select json_agg(t order by id) from voter_tokens t) t`
        );
      const beforeRows = await snapshot();
      for (const [name, call] of Object.entries(calls)) {
        request.cookies.clear();
        await assert.rejects(call(), { redirect: '/login' }, `tanpa sesi: ${name}`);
        await as('auditor');
        await assert.rejects(call(), { redirect: '/login?error=unauthorized' }, `auditor: ${name}`);
      }
      // Role diturunkan setelah login: langsung berlaku karena role dibaca dari database.
      await as('election_admin');
      await db.q(`update profiles set role = 'voter' where id = $1`, [db.users.election_admin]);
      for (const [name, call] of Object.entries(calls))
        await assert.rejects(
          call(),
          { redirect: '/login?error=unauthorized' },
          `diturunkan: ${name}`
        );
      await db.q(`update profiles set role = 'election_admin' where id = $1`, [
        db.users.election_admin,
      ]);
      assert.deepEqual(await snapshot(), beforeRows);
    });

    test('kedua role panel bisa membuat pemilihan; error database diterjemahkan', async () => {
      for (const role of ['super_admin', 'election_admin']) {
        await as(role);
        const data = {
          title: `Pemilihan ${role}`,
          position_title: 'Ketua',
          min_choices: '1',
          max_choices: '1',
        };
        await assert.rejects(panel.createElectionAction({}, form(data)), (e) =>
          e.redirect?.startsWith('/admin/elections/')
        );
        const dup = await panel.createElectionAction({}, form(data));
        assert.match(dup.error, /Slug URL sudah dipakai/);
        assert.doesNotMatch(dup.error, /constraint|duplicate/);
      }
    });

    test('arsip: kandidat, token, pencabutan, dan jadwal ditolak di server', async () => {
      const e = await db.addElection({ status: 'active', tokens: 1 });
      const [tok] = await db.q('select id from voter_tokens where election_id = $1', [e.id]);
      await db.q(`update elections set status = 'archived' where id = $1`, [e.id]);
      await as('super_admin');
      for (const r of [
        await panel.addCandidateAction(
          e.id,
          e.position,
          {},
          form({ name: 'X', candidate_number: '9' })
        ),
        await panel.generateTokensAction(e.id, {}, form({ count: '5' })),
        await panel.revokeTokenAction(e.id, tok.id),
        await panel.updateElectionScheduleAction(
          e.id,
          {},
          form({ status: 'active', result_visibility: 'live' })
        ),
      ])
        assert.match(r.error, /arsip/);
      assert.equal(
        (await db.q('select is_revoked from voter_tokens where id = $1', [tok.id]))[0].is_revoked,
        false
      );
    });

    test('jabatan milik pemilihan lain dan ID tidak valid ditolak', async () => {
      const [a, b] = [
        await db.addElection({ status: 'draft' }),
        await db.addElection({ status: 'draft' }),
      ];
      await as('election_admin');
      const cand = () => form({ name: 'X', candidate_number: '9' });
      assert.match(
        (await panel.addCandidateAction(a.id, b.position, {}, cand())).error,
        /Jabatan tidak ditemukan/
      );
      assert.match(
        (await panel.addCandidateAction('../x', a.position, {}, cand())).error,
        /tidak ditemukan/
      );
    });

    test('perubahan status tercatat dengan nilai lama dan baru; nilai asing ditolak', async () => {
      const e = await db.addElection({ status: 'scheduled' });
      await as('election_admin');
      const set = (o) =>
        panel.updateElectionScheduleAction(
          e.id,
          {},
          form({ status: 'active', result_visibility: 'live', ...o })
        );
      assert.match((await set({ status: 'dibuka' })).error, /tidak valid/);
      assert.match((await set({ starts_at: 'besok' })).error, /tidak valid/);
      assert.ok((await set({})).success);
      const log = (await logs('update_election_schedule')).at(-1);
      assert.equal(log.actor_id, db.users.election_admin);
      assert.equal(log.metadata.statusFrom, 'scheduled');
      assert.equal(log.metadata.statusTo, 'active');
      assert.equal(log.metadata.visibilityTo, 'live');
    });

    test('token: kode asli tidak tersimpan, pencabutan tidak mengubah token terpakai, jumlah batch dibatasi', async () => {
      const e = await db.addElection({ max: 1 });
      await as('election_admin');
      const { generatedTokens } = await panel.generateTokensAction(e.id, {}, form({ count: '3' }));
      assert.equal(generatedTokens.length, 3);
      const rows = await db.q(
        'select id, token_hash, token_hint from voter_tokens where election_id = $1',
        [e.id]
      );
      const dump = JSON.stringify([rows, await db.q('select metadata from audit_logs')]);
      for (const t of generatedTokens)
        assert.ok(!dump.includes(t) && !dump.includes(t.replace('-', '')));

      assert.deepEqual(await vote.submitVoteAction(e.id, generatedTokens[0], pick(e, 0)), {
        success: true,
      });
      const [used, free] = [generatedTokens[0], generatedTokens[1]].map(
        (t) => rows.find((r) => r.token_hash === tokens.hashVoterToken(t)).id
      );
      const revokedLogs = (await logs('revoke_voter_token')).length;
      assert.match((await panel.revokeTokenAction(e.id, used)).error, /sudah terpakai/);
      assert.equal(
        (await logs('revoke_voter_token')).length,
        revokedLogs,
        'pencabutan yang gagal tidak dicatat sebagai berhasil'
      );
      assert.deepEqual(await panel.revokeTokenAction(e.id, free), {});
      assert.match(
        (await vote.verifyVoterTokenAction(e.id, generatedTokens[1])).error,
        /dinonaktifkan/
      );

      for (const count of ['0', '501', '1.5', 'abc'])
        assert.match(
          (await panel.generateTokensAction(e.id, {}, form({ count }))).error,
          /1 hingga 500/
        );
      let last;
      for (let i = 0; i < 20; i++)
        last = await panel.generateTokensAction(e.id, {}, form({ count: '1' }));
      assert.match(last.error, /Terlalu banyak operasi/);
    });

    test('kandidat baru ditolak setelah ada suara', async () => {
      const e = await db.addElection({ max: 1 });
      await vote.submitVoteAction(e.id, await addToken(e), pick(e, 0));
      await as('election_admin');
      assert.match(
        (
          await panel.addCandidateAction(
            e.id,
            e.position,
            {},
            form({ name: 'Baru', candidate_number: '9' })
          )
        ).error,
        /sudah ada suara/
      );
    });
  });

  describe('foto kandidat', () => {
    let e,
      n = 100;
    const upload = (bytes, name = 'foto.jpg') =>
      panel.addCandidateAction(
        e.id,
        e.position,
        {},
        form({
          name: 'Kandidat Foto',
          candidate_number: String(++n),
          photo: new File([bytes], name, { type: 'image/jpeg' }),
        })
      );
    before(async () => {
      e = await db.addElection({ status: 'draft' });
    });
    beforeEach(async () => {
      api.storage.clear();
      await as('election_admin');
    });

    test('JPEG di atas 1 MB diterima, ditulis ulang sebagai WebP tanpa EXIF, nama file acak', async () => {
      const noise = Buffer.from(
        Array.from({ length: 1600 * 1200 * 3 }, () => Math.floor(Math.random() * 256))
      );
      const jpeg = await sharp(noise, { raw: { width: 1600, height: 1200, channels: 3 } })
        .withExif({ IFD0: { Copyright: 'RAHASIA-EXIF' } })
        .jpeg({ quality: 80 })
        .toBuffer();
      assert.ok(
        jpeg.length > 1024 * 1024 && jpeg.length < 4 * 1024 * 1024,
        `ukuran ${jpeg.length}`
      );
      assert.ok(jpeg.includes('RAHASIA-EXIF'));
      assert.ok((await upload(jpeg)).success);
      const [[path, stored]] = [...api.storage];
      assert.match(path, new RegExp(`^candidate-photos/elections/${e.id}/[0-9a-f-]{36}\\.webp$`));
      const meta = await sharp(stored).metadata();
      assert.equal(meta.format, 'webp');
      assert.equal(meta.width, 1024);
      assert.equal(meta.exif, undefined);
    });

    test('bukan gambar, SVG, GIF, rusak, dan terlalu besar ditolak tanpa menyimpan apa pun', async () => {
      const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
      const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } })
        .png()
        .toBuffer();
      const total = async () => Number((await db.q('select count(*) n from candidates'))[0].n);
      const start = await total();
      for (const bad of [
        Buffer.from('<script>alert(1)</script>'),
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script/></svg>'),
        gif,
        png.subarray(0, 60),
      ]) {
        assert.match((await upload(bad)).error, /tidak valid/);
      }
      assert.match((await upload(Buffer.alloc(4 * 1024 * 1024 + 1))).error, /maksimal 4 MB/);
      assert.equal(api.storage.size, 0);
      assert.equal(await total(), start);
    });

    test('unggah gagal: kandidat tidak disimpan; simpan gagal: foto dihapus lagi', async () => {
      const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: 'red' } })
        .png()
        .toBuffer();
      api.failOn = '/storage/';
      const failed = await upload(png);
      assert.match(failed.error, /Gagal mengunggah foto/);
      assert.doesNotMatch(failed.error, /rahasia/);
      api.failOn = null;
      n = 0; // nomor urut 1 sudah dipakai
      assert.match((await upload(png)).error, /Nomor urut sudah dipakai/);
      assert.equal(api.storage.size, 0);
      n = 200;
    });
  });

  describe('bilik suara', () => {
    test('satu token yang dikirim 20 kali bersamaan menghasilkan satu suara', async () => {
      const e = await db.addElection({ max: 1 });
      const raw = await addToken(e);
      assert.deepEqual(
        await vote.verifyVoterTokenAction(e.id, raw.toLowerCase().replace('-', ' ')),
        { valid: true }
      );
      const res = await Promise.all(
        Array.from({ length: 20 }, (_, i) => vote.submitVoteAction(e.id, raw, pick(e, i % 3)))
      );
      assert.equal(res.filter((r) => r.success).length, 1);
      assert.ok(res.filter((r) => !r.success).every((r) => r.tokenUsed));
      assert.equal(
        Number((await db.q('select count(*) n from votes where election_id = $1', [e.id]))[0].n),
        1
      );
      assert.match((await vote.verifyVoterTokenAction(e.id, raw)).error, /sudah pernah digunakan/);
    });

    test('banyak token salah: tercatat sekali, dan token sah tetap diterima', async () => {
      const e = await db.addElection({ max: 1 });
      const raw = await addToken(e);
      const res = await Promise.all(
        Array.from({ length: 80 }, () =>
          vote.verifyVoterTokenAction(e.id, tokens.generateReadableToken())
        )
      );
      assert.equal(res.filter((r) => /Terlalu banyak percobaan token/.test(r.error)).length, 20);
      const log = (await logs('token_failures_exceeded')).filter((l) => l.entity_id === e.id);
      assert.equal(log.length, 1);
      assert.deepEqual(log[0].metadata, { limit: 60, windowSeconds: 600 });
      assert.equal((await vote.submitVoteAction(e.id, raw, pick(e, 0))).success, true);
    });

    test('suara tidak meninggalkan catatan per kejadian di audit log', async () => {
      const e = await db.addElection({ max: 1 });
      const total = async () => Number((await db.q('select count(*) n from audit_logs'))[0].n);
      const start = await total();
      await vote.submitVoteAction(e.id, await addToken(e), pick(e, 0));
      assert.equal(await total(), start);
      assert.equal(errors.length, 0);
    });

    test('gangguan: penghitung mati tidak menahan suara; database mati memberi pesan umum dan token tetap utuh', async () => {
      const e = await db.addElection({ max: 1 });
      const raw = await addToken(e);
      api.failOn = 'cast_vote';
      const failed = await vote.submitVoteAction(e.id, raw, pick(e, 0));
      assert.match(failed.error, /Layanan sedang bermasalah/);
      assert.doesNotMatch(errors.join('\n'), new RegExp(`rahasia|${raw}|${e.cands[0]}`));
      api.failOn = 'rate_limit_hit';
      assert.match(
        (await vote.verifyVoterTokenAction(e.id, 'ZZZZZ-ZZZZZ')).error,
        /tidak ditemukan/
      );
      assert.equal((await vote.submitVoteAction(e.id, raw, pick(e, 0))).success, true);
    });

    test('pepper hilang: gagal tertutup dengan pesan umum', async () => {
      const e = await db.addElection({ max: 1 });
      const raw = await addToken(e);
      const pepper = process.env.VOTE_TOKEN_PEPPER;
      delete process.env.VOTE_TOKEN_PEPPER;
      try {
        assert.match(
          (await vote.verifyVoterTokenAction(e.id, raw)).error,
          /Layanan sedang bermasalah/
        );
        assert.match(
          (await vote.submitVoteAction(e.id, raw, pick(e, 0))).error,
          /Layanan sedang bermasalah/
        );
      } finally {
        process.env.VOTE_TOKEN_PEPPER = pepper;
      }
    });

    test('masukan yang bentuknya salah ditolak', async () => {
      const e = await db.addElection();
      const raw = await addToken(e);
      for (const bad of [
        null,
        {},
        [{ position_id: 'x', candidate_ids: [] }],
        [{ position_id: e.position, candidate_ids: ['x'] }],
        pick(e, 0, 0),
        pick(e, 0, 1, 2),
        [],
      ]) {
        assert.equal((await vote.submitVoteAction(e.id, raw, bad)).success, false);
      }
      assert.equal((await vote.verifyVoterTokenAction({ x: 1 }, raw)).valid, false);
      assert.equal((await vote.verifyVoterTokenAction(e.id, 'A'.repeat(65))).valid, false);
      assert.deepEqual(await vote.verifyVoterTokenAction(e.id, raw), { valid: true });
    });
  });

  describe('internet server putus', () => {
    const count = async (e) =>
      (
        await db.q(
          `select (select count(*)::int from votes where election_id = $1) suara,
                  (select count(*)::int from voter_tokens where election_id = $1 and is_used) terpakai`,
          [e.id]
        )
      )[0];

    test('putus sebelum sampai, atau tidak dijawab: token tetap utuh, kirim ulang berhasil', async (t) => {
      const timeout = AbortSignal.timeout;
      const mock = t.mock.method(AbortSignal, 'timeout', () => timeout.call(AbortSignal, 200));
      const e = await db.addElection({ max: 1 });
      for (const drop of ['before', 'hang']) {
        const before = await count(e);
        const raw = await addToken(e);
        api.drop = drop;
        const lost = await vote.submitVoteAction(e.id, raw, pick(e, 0));
        assert.deepEqual([lost.success, lost.uncertain], [false, true], drop);
        assert.deepEqual(await count(e), before);
        api.drop = null;
        assert.deepEqual(await vote.submitVoteAction(e.id, raw, pick(e, 0)), { success: true });
      }
      assert.deepEqual(await count(e), { suara: 2, terpakai: 2 });
      assert.ok(mock.mock.calls.every((c) => c.arguments[0] === 10_000));
    });

    test('putus setelah tersimpan: kirim ulang tidak menggandakan suara', async () => {
      const e = await db.addElection({ max: 1 });
      const raw = await addToken(e);
      api.drop = 'after';
      assert.equal((await vote.submitVoteAction(e.id, raw, pick(e, 0))).uncertain, true);
      api.drop = null;
      const again = await vote.submitVoteAction(e.id, raw, pick(e, 1));
      assert.deepEqual([again.success, again.tokenUsed, again.uncertain], [false, true, false]);
      assert.deepEqual(await count(e), { suara: 1, terpakai: 1 });
    });

    test('halaman melaporkan gangguan, bukan "tidak ditemukan" atau hasil 0', async () => {
      const queries = await import('../src/lib/queries/archives.ts');
      const e = await db.addElection({ visibility: 'live' });
      assert.equal((await queries.getPublicElectionResultsBySlug(e.slug)).election.id, e.id);
      assert.equal(await queries.getPublicElectionDetailBySlug('tidak-ada'), null);
      api.failOn = '/rest/v1/elections';
      await assert.rejects(queries.getPublicElectionDetailBySlug(e.slug));
      await assert.rejects(queries.getPublicHomeData());
      await assert.rejects(queries.getPublicHistoricalElections());
      api.failOn = '/rpc/get_election_results';
      await assert.rejects(queries.getPublicElectionResultsBySlug(e.slug));
    });
  });

  test('check-token-pepper: menjawab cocok atau tidak, tanpa mencetak token dan tanpa memakainya', async () => {
    const e = await db.addElection();
    const raw = await addToken(e);
    const run = (pepper) =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, ['scripts/check-token-pepper.mjs'], {
          env: { ...process.env, VOTE_TOKEN_PEPPER: pepper },
        });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('close', (code) => resolve({ code, out }));
        child.stdin.end(`${raw}\n`);
      });
    const same = await run(process.env.VOTE_TOKEN_PEPPER);
    const other = await run('pepper-lain-dummy-0123456789');
    assert.deepEqual([same.code, other.code], [0, 1], same.out + other.out);
    assert.match(same.out, /^.*COCOK.*belum dipakai/m);
    assert.match(other.out, /TIDAK COCOK/);
    for (const { out } of [same, other]) {
      assert.ok(!out.includes(raw) && !out.includes(tokens.normalizeToken(raw)));
      assert.ok(!out.includes('dummy'));
    }
    const [row] = await db.q('select is_used from voter_tokens where election_id = $1', [e.id]);
    assert.equal(row.is_used, false);
  });

  test('metadata audit hanya memuat kunci yang diizinkan', async () => {
    const { pickMetadata } = await import('../src/lib/security/audit.ts');
    assert.deepEqual(
      pickMetadata('generate_voter_tokens', { count: 2, tokens: ['A'], password: 'x' }),
      { count: 2 }
    );
  });
});
