import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTestDb, skip } from './helpers/db.mjs';

const count = async (db, sql, params) => Number((await db.q(sql, params))[0].n);

describe('database', { skip }, () => {
  let db;
  before(async () => {
    db = await createTestDb();
    await db.addUsers();
  });
  after(() => db?.close());
  const votesOf = (e) => count(db, 'select count(*) n from votes where election_id = $1', [e.id]);

  describe('cast_vote', () => {
    test('100 pengiriman paralel dengan satu token menghasilkan tepat satu suara', async () => {
      const e = await db.addElection({ tokens: 1, max: 1 });
      const res = await Promise.allSettled(
        Array.from({ length: 100 }, (_, i) => e.vote(e.hashes[0], [e.cands[i % 3]]))
      );
      assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1);
      for (const r of res.filter((r) => r.status === 'rejected'))
        assert.match(r.reason.message, /sudah pernah digunakan/);
      assert.equal(await votesOf(e), 1);
    });

    test('200 token berbeda secara paralel semuanya tercatat', async () => {
      const e = await db.addElection({ tokens: 200, max: 1, visibility: 'live' });
      await Promise.all(e.hashes.map((h, i) => e.vote(h, [e.cands[i % 3]])));
      assert.equal(await votesOf(e), 200);
      const rows = await db.q('select * from get_election_results($1)', [e.id]);
      assert.equal(
        rows.reduce((n, r) => n + Number(r.vote_count), 0),
        200
      );
      assert.equal(Number(rows[0].total_tokens_used), 200);
    });

    test('suara yang bersamaan dengan pencabutan token: tidak pernah keduanya', async () => {
      const e = await db.addElection({ tokens: 40, max: 1 });
      await Promise.allSettled(
        e.hashes.flatMap((h) => [
          e.vote(h, [e.cands[0]]),
          db.as(
            'service_role',
            null,
            'update voter_tokens set is_revoked = true where token_hash = $1 and not is_used',
            [h]
          ),
        ])
      );
      assert.equal(
        await count(
          db,
          'select count(*) n from voter_tokens where election_id = $1 and is_used and is_revoked',
          [e.id]
        ),
        0
      );
      assert.equal(
        await votesOf(e),
        await count(db, 'select count(*) n from voter_tokens where election_id = $1 and is_used', [
          e.id,
        ])
      );
    });

    test('suara yang bersamaan dengan penutupan: jumlah suara sama dengan token terpakai', async () => {
      const e = await db.addElection({ tokens: 60, max: 1 });
      const votes = e.hashes.map((h) => e.vote(h, [e.cands[0]]));
      const closing = db.as(
        'service_role',
        null,
        `update elections set status = 'closed' where id = $1`,
        [e.id]
      );
      await Promise.allSettled(votes);
      await closing;
      const total = await votesOf(e);
      assert.equal(
        total,
        await count(db, 'select count(*) n from voter_tokens where election_id = $1 and is_used', [
          e.id,
        ])
      );
      await assert.rejects(e.vote(e.hashes[0], [e.cands[0]]), /tidak berstatus aktif/);
      assert.equal(await votesOf(e), total);
    });

    test('pilihan tidak sah dibatalkan seluruhnya dan token tetap bisa dipakai', async () => {
      const e = await db.addElection({ tokens: 1 });
      const other = await db.addElection();
      const [h] = e.hashes;
      await assert.rejects(e.vote(h, []), /tidak memenuhi batas/);
      await assert.rejects(e.vote(h, e.cands), /tidak memenuhi batas/);
      await assert.rejects(e.vote(h, [e.cands[0], e.cands[0]]), /duplikasi/);
      await assert.rejects(e.vote(h, [e.cands[0], other.cands[0]]), /tidak valid untuk jabatan/);
      await assert.rejects(e.vote(h, [e.cands[0]], other.position), /tidak lengkap/);
      for (const bad of ['null', '{}', '[]', '[{}]', `[{"position_id":"${e.position}"}]`]) {
        await assert.rejects(
          db.as('service_role', null, 'select cast_vote($1, $2, $3::jsonb)', [e.id, h, bad])
        );
      }
      assert.equal(await votesOf(e), 0);
      await e.vote(h, [e.cands[0], e.cands[1]]);
      assert.equal(await votesOf(e), 2);
    });

    test('jabatan kedua yang gagal membatalkan suara jabatan pertama', async () => {
      const e = await db.addElection({ status: 'draft', tokens: 1 });
      const [p2] = await db.q(
        `insert into positions(election_id, title, sort_order) values($1, 'Ketua', 2) returning id`,
        [e.id]
      );
      await db.q(`update elections set status = 'active' where id = $1`, [e.id]);
      await assert.rejects(
        db.as('service_role', null, 'select cast_vote($1, $2, $3::jsonb)', [
          e.id,
          e.hashes[0],
          JSON.stringify([
            { position_id: e.position, candidate_ids: [e.cands[0]] },
            { position_id: p2.id, candidate_ids: [e.cands[1]] },
          ]),
        ]),
        /tidak valid untuk jabatan/
      );
      assert.equal(await votesOf(e), 0);
      assert.equal(
        await count(db, 'select count(*) n from voter_tokens where election_id = $1 and is_used', [
          e.id,
        ]),
        0
      );
    });

    test('token dicabut, token pemilihan lain, status, dan jadwal ditolak', async () => {
      const e = await db.addElection({ tokens: 2 });
      const other = await db.addElection({ tokens: 1 });
      await db.q('update voter_tokens set is_revoked = true where token_hash = $1', [e.hashes[0]]);
      await assert.rejects(e.vote(e.hashes[0], [e.cands[0]]), /dinonaktifkan/);
      await assert.rejects(e.vote(other.hashes[0], [e.cands[0]]), /Token tidak valid/);
      const cases = [
        [{ status: 'scheduled' }, /tidak berstatus aktif/],
        [{ status: 'closed' }, /tidak berstatus aktif/],
        [{ starts: '1 hour', ends: '2 hours' }, /belum dimulai/],
        [{ starts: '-2 hours', ends: '-1 second' }, /telah berakhir/],
      ];
      for (const [opt, message] of cases) {
        const x = await db.addElection({ tokens: 1, ...opt });
        await assert.rejects(x.vote(x.hashes[0], [x.cands[0]]), message);
      }
      await db.q('update elections set deleted_at = now() where id = $1', [e.id]);
      await assert.rejects(e.vote(e.hashes[1], [e.cands[0]]), /tidak ditemukan/);
    });

    test('pemilihan tanpa jabatan tidak menghanguskan token', async () => {
      const [e] = await db.q(
        `insert into elections(title, slug, status) values('Kosong', 'kosong', 'active') returning id`
      );
      await db.q(
        `insert into voter_tokens(election_id, token_hash, token_hint) values($1, 'kosong-t', 'XXXX')`,
        [e.id]
      );
      await assert.rejects(
        db.as('service_role', null, `select cast_vote($1, 'kosong-t', '[]')`, [e.id]),
        /belum memiliki jabatan/
      );
    });
  });

  describe('hak akses klien', () => {
    const roles = [
      ['anon'],
      ['authenticated', 'voter'],
      ['authenticated', 'auditor'],
      ['authenticated', 'election_admin'],
      ['authenticated', 'super_admin'],
    ];
    const denied = { code: '42501' };

    test('tidak ada role klien yang bisa memanggil cast_vote atau rate limit', async () => {
      const e = await db.addElection({ tokens: 1 });
      for (const [role, user] of roles) {
        await assert.rejects(
          db.as(role, db.users[user], 'select cast_vote($1, $2, $3)', [e.id, e.hashes[0], '[]']),
          denied
        );
        await assert.rejects(db.as(role, db.users[user], `select rate_limit_hit('x', 60)`), denied);
        await assert.rejects(db.as(role, db.users[user], `select rate_limit_reset('x')`), denied);
      }
    });

    test('token_hash dan votes tidak terbaca, dan tidak ada tabel yang bisa ditulis', async () => {
      await db.addElection({ tokens: 1 });
      for (const [role, user] of roles) {
        const run = (sql) => db.as(role, db.users[user], sql);
        await assert.rejects(run('select token_hash from voter_tokens'), denied);
        await assert.rejects(run('select used_at from voter_tokens'), denied);
        await assert.rejects(run('select * from votes'), denied);
        for (const t of [
          'profiles',
          'elections',
          'positions',
          'candidates',
          'voter_tokens',
          'votes',
          'audit_logs',
          'archive_result_snapshots',
          'announcements',
          'election_documents',
        ]) {
          await assert.rejects(
            run(`update ${t} set id = id`),
            denied,
            `${user ?? role} update ${t}`
          );
          await assert.rejects(run(`delete from ${t}`), denied, `${user ?? role} delete ${t}`);
          await assert.rejects(
            run(`insert into ${t} default values`),
            denied,
            `${user ?? role} insert ${t}`
          );
        }
      }
    });

    test('RLS: token hanya untuk role panel, log untuk super_admin dan auditor, draf tersembunyi', async () => {
      const draft = await db.addElection({ status: 'draft' });
      const see = async (role, user, sql) => (await db.as(role, db.users[user], sql)).rowCount > 0;
      const expected = {
        voter: [false, false, false],
        auditor: [true, true, true],
        election_admin: [true, false, true],
        super_admin: [true, true, true],
      };
      for (const [user, [tokens, logs, drafts]] of Object.entries(expected)) {
        assert.equal(
          await see('authenticated', user, 'select id, token_hint from voter_tokens limit 1'),
          tokens,
          `${user} token`
        );
        assert.equal(
          await see('authenticated', user, 'select * from audit_logs limit 1'),
          logs,
          `${user} log`
        );
        assert.equal(
          await see('authenticated', user, `select id from elections where id = '${draft.id}'`),
          drafts,
          `${user} draf`
        );
      }
      assert.equal(
        await see('anon', undefined, `select id from elections where id = '${draft.id}'`),
        false
      );
      assert.equal(await see('anon', undefined, 'select id from candidates limit 1'), true);
    });

    test('semua tabel public memakai RLS dan semua SECURITY DEFINER mengunci search_path', async () => {
      assert.deepEqual(
        await db.q(
          `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`
        ),
        []
      );
      assert.deepEqual(
        await db.q(
          `select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and not coalesce(proconfig, '{}') @> array['search_path=""']`
        ),
        []
      );
      const open = await db.q(
        `select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and has_function_privilege('anon', oid, 'execute') order by 1`
      );
      assert.deepEqual(
        open.map((r) => r.proname),
        ['current_user_role', 'get_election_results']
      );
    });
  });

  describe('hasil', () => {
    test('visibilitas berlaku sama untuk semua role', async () => {
      const cases = [
        ['hidden', 'active', 0],
        ['hidden', 'closed', 0],
        ['hidden', 'archived', 0],
        ['after_close', 'active', 0],
        ['after_close', 'closed', 3],
        ['after_close', 'archived', 3],
        ['live', 'active', 3],
        ['live', 'draft', 0],
      ];
      for (const [visibility, status, rows] of cases) {
        const e = await db.addElection({ visibility, status });
        for (const [role, user] of [
          ['anon'],
          ['authenticated', 'auditor'],
          ['authenticated', 'election_admin'],
          ['authenticated', 'super_admin'],
          ['service_role'],
        ]) {
          const res = await db.as(role, db.users[user], 'select * from get_election_results($1)', [
            e.id,
          ]);
          assert.equal(res.rowCount, rows, `${visibility}/${status}/${user ?? role}`);
        }
      }
    });

    test('snapshot tertutup tidak terbaca role panel', async () => {
      const [e] = await db.q(
        `insert into elections(title, slug, status, result_visibility, is_legacy_archive) values('L', 'lama-tutup', 'archived', 'hidden', true) returning id`
      );
      const [p] = await db.q(
        `insert into positions(election_id, title) values($1, 'K') returning id`,
        [e.id]
      );
      const [c] = await db.q(
        `insert into candidates(position_id, candidate_number, name) values($1, 1, 'K') returning id`,
        [p.id]
      );
      await db.q(
        `insert into archive_result_snapshots(election_id, position_id, candidate_id, final_vote_count) values($1, $2, $3, 5)`,
        [e.id, p.id, c.id]
      );
      const res = await db.as(
        'authenticated',
        db.users.election_admin,
        'select * from archive_result_snapshots where election_id = $1',
        [e.id]
      );
      assert.equal(res.rowCount, 0);
    });
  });

  describe('integritas terhadap service_role dan pemilik database', () => {
    test('suara, log, dan snapshot tidak bisa diubah, dihapus, atau dikosongkan', async () => {
      const e = await db.addElection({ tokens: 1 });
      await e.vote(e.hashes[0], [e.cands[0]]);
      await assert.rejects(
        db.as('service_role', null, 'update votes set candidate_id = candidate_id'),
        { code: '42501' }
      );
      await assert.rejects(
        db.as(
          'service_role',
          null,
          'insert into votes(election_id, position_id, candidate_id) values($1, $2, $3)',
          [e.id, e.position, e.cands[1]]
        ),
        { code: '42501' }
      );
      await assert.rejects(db.as('service_role', null, 'delete from audit_logs'), {
        code: '42501',
      });
      for (const sql of [
        'update votes set candidate_id = candidate_id',
        'delete from votes',
        'truncate votes',
        'truncate audit_logs',
        'delete from archive_result_snapshots',
      ]) {
        await assert.rejects(db.q(sql), /permanen/, sql);
      }
      await assert.rejects(db.q('update audit_logs set action = action'), /append-only/);
    });

    test('token terpakai atau dicabut tidak bisa dipulihkan', async () => {
      const e = await db.addElection({ tokens: 3 });
      await e.vote(e.hashes[0], [e.cands[0]]);
      const set = (sql, h) =>
        db.as('service_role', null, `update voter_tokens set ${sql} where token_hash = $1`, [h]);
      await set('is_revoked = true', e.hashes[1]);
      await assert.rejects(set('is_used = false', e.hashes[0]), /tidak diizinkan/);
      await assert.rejects(set('is_revoked = true', e.hashes[0]), /tidak diizinkan/);
      await assert.rejects(set('is_revoked = false', e.hashes[1]), /tidak diizinkan/);
      await assert.rejects(set(`token_hash = 'baru'`, e.hashes[2]), /tidak diizinkan/);
      await assert.rejects(
        db.as('service_role', null, 'delete from voter_tokens where token_hash = $1', [
          e.hashes[0],
        ]),
        /tidak dapat dihapus/
      );
    });

    test('kandidat dan jabatan terkunci setelah suara pertama', async () => {
      const e = await db.addElection({ tokens: 1 });
      const add = (n) =>
        db.as(
          'service_role',
          null,
          `insert into candidates(position_id, candidate_number, name) values($1, $2, 'Baru')`,
          [e.position, n]
        );
      await add(10);
      await e.vote(e.hashes[0], [e.cands[0]]);
      await assert.rejects(add(11), /sudah ada suara/);
      await assert.rejects(
        db.q(`update candidates set name = 'Ganti' where id = $1`, [e.cands[0]]),
        /sudah ada suara/
      );
      await assert.rejects(
        db.q('update candidates set deleted_at = now() where id = $1', [e.cands[1]]),
        /sudah ada suara/
      );
      await assert.rejects(
        db.q('delete from candidates where id = $1', [e.cands[1]]),
        /sudah ada suara/
      );
      await assert.rejects(
        db.q('update positions set max_choices = 3 where id = $1', [e.position]),
        /sudah ada suara/
      );
      await db.q(`update candidates set vision = 'Perbaikan ketikan' where id = $1`, [e.cands[0]]);
    });

    test('arsip terkunci: isi, kandidat, dan token; soft delete tetap bisa', async () => {
      const e = await db.addElection({ status: 'archived' });
      await assert.rejects(
        db.q(`update elections set status = 'active' where id = $1`, [e.id]),
        /arsip/
      );
      await assert.rejects(
        db.q(`update elections set result_visibility = 'live' where id = $1`, [e.id]),
        /arsip/
      );
      await assert.rejects(
        db.q(`insert into candidates(position_id, candidate_number, name) values($1, 9, 'X')`, [
          e.position,
        ]),
        /arsip/
      );
      await assert.rejects(
        db.q(
          `insert into voter_tokens(election_id, token_hash, token_hint) values($1, 'arsip-t', 'X')`,
          [e.id]
        ),
        /diarsipkan/
      );
      await assert.rejects(
        db.q('delete from elections where id = $1', [e.id]),
        /tidak dapat dihapus permanen/
      );
      await db.q('update elections set deleted_at = now() where id = $1', [e.id]);
    });

    test('arsip historis: impor berjalan, lalu terkunci setelah snapshot ada', async () => {
      const [e] = await db.q(
        `insert into elections(title, slug, status, is_legacy_archive) values('Lama', 'lama', 'archived', true) returning id`
      );
      const [p] = await db.q(
        `insert into positions(election_id, title) values($1, 'K') returning id`,
        [e.id]
      );
      const addCand = (n) =>
        db.as(
          'service_role',
          null,
          `insert into candidates(position_id, candidate_number, name) values($1, $2, 'K') returning id`,
          [p.id, n]
        );
      const c = (await addCand(1)).rows[0];
      await db.as(
        'service_role',
        null,
        `insert into archive_result_snapshots(election_id, position_id, candidate_id, final_vote_count) values($1, $2, $3, 5)`,
        [e.id, p.id, c.id]
      );
      await assert.rejects(addCand(2), /arsip historis/);
      await assert.rejects(
        db.q('update elections set deleted_at = now() where id = $1', [e.id]),
        /arsip historis/
      );
    });

    test('constraint: slug, nomor urut, jadwal, batas pilihan', async () => {
      const e = await db.addElection();
      await assert.rejects(db.q(`insert into elections(title, slug) values('X', $1)`, [e.slug]), {
        code: '23505',
      });
      await assert.rejects(
        db.q(`insert into candidates(position_id, candidate_number, name) values($1, 1, 'X')`, [
          e.position,
        ]),
        { code: '23505' }
      );
      await assert.rejects(
        db.q(
          `insert into elections(title, slug, starts_at, ends_at) values('X', 'x', now(), now() - interval '1 hour')`
        ),
        { code: '23514' }
      );
      await assert.rejects(
        db.q(
          `insert into positions(election_id, title, min_choices, max_choices) values($1, 'X', 2, 1)`,
          [e.id]
        ),
        { code: '23514' }
      );
    });
  });

  describe('kerahasiaan pilihan', () => {
    test('waktu suara dan pemakaian token hanya sampai hari', async () => {
      const e = await db.addElection({ tokens: 1 });
      await e.vote(e.hashes[0], [e.cands[0]]);
      const [r] = await db.q(
        `select v.created_at = date_trunc('day', v.created_at) v, t.used_at = date_trunc('day', t.used_at) t
         from votes v join voter_tokens t using (election_id) where v.election_id = $1`,
        [e.id]
      );
      assert.deepEqual(r, { v: true, t: true });
    });

    test('penutupan memutus xmin dan urutan fisik token terhadap suara di tabel aktif', async () => {
      const e = await db.addElection({ tokens: 200, max: 1 });
      for (const h of [...e.hashes].sort(() => Math.random() - 0.5)) await e.vote(h, [e.cands[0]]);
      const linked = () =>
        count(
          db,
          'select count(*) n from voter_tokens t join votes v on v.xmin = t.xmin where t.election_id = $1',
          [e.id]
        );
      const correlation = async () =>
        Number(
          (
            await db.q(
              `with t as (select row_number() over (order by ctid) r, row_number() over (order by xmin::text::bigint, ctid) o, token_hash from voter_tokens where election_id = $1)
         select abs(corr(t.r, b.r)) c from t join urutan b using (token_hash)`,
              [e.id]
            )
          )[0].c
        );
      await db.q(
        `create table urutan as select token_hash, row_number() over (order by xmin::text::bigint) r from voter_tokens where election_id = $1`,
        [e.id]
      );
      assert.equal(await linked(), 200, 'sebelum ditutup, transaksi yang sama masih terlihat');
      await db.q(`update elections set status = 'closed' where id = $1`, [e.id]);
      assert.equal(await linked(), 0);
      assert.ok((await correlation()) < 0.4, 'urutan fisik token tidak mengikuti urutan memilih');
      await db.q('drop table urutan');
    });
  });

  test('rate_limit_hit menghitung permintaan paralel satu per satu dan jendela berakhir', async () => {
    const hit = (key, sec) =>
      db
        .as('service_role', null, 'select rate_limit_hit($1, $2) n', [key, sec])
        .then((r) => r.rows[0].n);
    const hits = await Promise.all(Array.from({ length: 50 }, () => hit('paralel', 60)));
    assert.deepEqual(
      hits.sort((a, b) => a - b),
      Array.from({ length: 50 }, (_, i) => i + 1)
    );
    await db.q(
      `update private.rate_limit_counters set window_start = now() - interval '61 seconds' where key = 'paralel'`
    );
    assert.equal(await hit('paralel', 60), 1);
    await assert.rejects(hit('', 60), /argumen tidak valid/);
    await assert.rejects(hit('x', 0), /argumen tidak valid/);
  });

  test('perubahan role tercatat', async () => {
    await db.q(`update profiles set role = 'auditor' where id = $1`, [db.users.voter]);
    const [log] = await db.q(
      `select actor_role, metadata from audit_logs where action = 'profile_role_changed' and entity_id = $1 and metadata->>'to' = 'auditor'`,
      [db.users.voter]
    );
    assert.deepEqual(log, { actor_role: 'database', metadata: { from: 'voter', to: 'auditor' } });
    await db.q(`update profiles set role = 'voter' where id = $1`, [db.users.voter]);
  });
});

test(
  '0005 bisa diterapkan pada database yang sudah berisi data dan tidak mengubah barisnya',
  { skip },
  async () => {
    const db = await createTestDb({ upTo: '0004' });
    try {
      const e = await db.addElection({ tokens: 2 });
      await e.vote(e.hashes[0], [e.cands[0]]);
      const dump = () =>
        db.q(
          `select (select json_agg(v) from votes v) v, (select json_agg(t order by id) from voter_tokens t) t, (select json_agg(x) from elections x) e`
        );
      const beforeRows = await dump();
      const check = readFileSync(
        new URL('../supabase/checks/before_0005.sql', import.meta.url),
        'utf8'
      );
      const runCheck = async () => {
        const res = await db.runAsOwner(`begin read only; ${check}; commit`);
        return Object.fromEntries(res[1].rows.map((r) => [r.urutan, r.hasil]));
      };
      const found = await runCheck();
      assert.deepEqual(
        [found[1], found[2], found[3], found[5], found[7], found[8], found[9], found[12]],
        ['BELUM', '10', '0', '1', '1', '1 / 1', '0', 'tidak ada']
      );
      await db.migrate('0004~', '0005');
      const after = await runCheck();
      assert.deepEqual([after[1], after[12]], ['SUDAH', 'tidak ada']);
      assert.deepEqual(await dump(), beforeRows);
      await e.vote(e.hashes[1], [e.cands[1]]);
      await assert.rejects(e.vote(e.hashes[0], [e.cands[1]]), /sudah pernah digunakan/);
    } finally {
      await db.close();
    }
  }
);
