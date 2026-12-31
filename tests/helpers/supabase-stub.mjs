// Tiruan HTTP Supabase (PostgREST, Auth, Storage) di atas Postgres uji. Hanya mendukung permintaan
// yang dipakai aplikasi. RLS, grant, trigger, dan fungsi tetap dijalankan Postgres asli.
import http from 'node:http';

const ident = (s) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`identifier: ${s}`);
  return `"${s}"`;
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export const fakeJwt = (claims) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.x`;
const claimsOf = (req) => {
  try {
    return JSON.parse(
      Buffer.from(req.headers.authorization.split(' ')[1].split('.')[1], 'base64url')
    );
  } catch {
    return {};
  }
};
const value = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : v);

export async function startSupabaseStub(db, { port = 0, password = 'contoh-sandi' } = {}) {
  const storage = new Map();
  // drop: 'before' = koneksi putus sebelum diproses, 'after' = putus setelah tersimpan, 'hang' = tidak dijawab.
  const state = { failOn: null, drop: null, storage };

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    const send = (status, data, headers = {}) => {
      if (state.drop === 'after') return req.socket.destroy();
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(data === undefined || req.method === 'HEAD' ? '' : JSON.stringify(data));
    };
    const claims = claimsOf(req);
    const userJson = (id, email) => ({
      id,
      email,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    });

    try {
      if (state.drop === 'before') return req.socket.destroy();
      if (state.drop === 'hang') return;
      if (state.failOn && path.includes(state.failOn))
        return send(500, { code: 'XX000', message: 'rahasia internal: tabel x kolom y' });

      if (path === '/auth/v1/token') {
        const { email, password: given } = JSON.parse(body);
        const [u] = await db.q('select id from auth.users where email = $1', [email]);
        if (!u || given !== password)
          return send(400, {
            code: 'invalid_credentials',
            error_code: 'invalid_credentials',
            msg: 'Invalid login credentials',
          });
        const exp = Math.floor(Date.now() / 1000) + 3600;
        return send(200, {
          access_token: fakeJwt({ sub: u.id, role: 'authenticated', email, exp }),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: exp,
          refresh_token: 'r',
          user: userJson(u.id, email),
        });
      }
      if (path === '/auth/v1/user')
        return claims.sub
          ? send(200, userJson(claims.sub, claims.email))
          : send(401, { msg: 'no session' });
      if (path === '/auth/v1/logout') return send(204);

      if (path.startsWith('/storage/v1/object/')) {
        const name = decodeURIComponent(path.slice('/storage/v1/object/'.length));
        if (req.method === 'GET') {
          const file = storage.get(name.replace(/^public\//, ''));
          res.writeHead(file ? 200 : 404, { 'content-type': 'image/webp' });
          return res.end(file);
        }
        if (req.method === 'DELETE') {
          for (const p of JSON.parse(body).prefixes) storage.delete(`${name}/${p}`);
          return send(200, []);
        }
        storage.set(name, body);
        return send(200, { Key: name, Id: 'x' });
      }

      const role = ['service_role', 'authenticated'].includes(claims.role) ? claims.role : 'anon';
      const name = path.slice('/rest/v1/'.length);
      const params = [];
      const ph = (v) => `$${params.push(v)}`;

      if (name.startsWith('rpc/')) {
        const fn = name.slice(4);
        const args = Object.entries(JSON.parse(body.toString() || '{}')).map(
          ([k, v]) => `${ident(k)} => ${ph(value(v))}`
        );
        const { rows } = await db.as(
          role,
          claims.sub,
          `select * from public.${ident(fn)}(${args})`,
          params
        );
        return send(200, fn === 'get_election_results' ? rows : (rows[0]?.[fn] ?? null));
      }

      const table = `public.${ident(name)}`;
      const select = url.searchParams.get('select');
      const cols =
        !select || select === '*'
          ? '*'
          : select
              .split(',')
              .map((s) => ident(s.trim()))
              .join(',');
      const where = [];
      for (const [k, v] of url.searchParams) {
        if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
        const dot = v.indexOf('.');
        const [op, x] = [v.slice(0, dot), v.slice(dot + 1)];
        if (op === 'eq') where.push(`${ident(k)}::text = ${ph(x)}`);
        else if (op === 'neq') where.push(`${ident(k)}::text <> ${ph(x)}`);
        else if (op === 'is' && x === 'null') where.push(`${ident(k)} is null`);
        else if (op === 'in')
          where.push(
            `${ident(k)}::text = any(${ph(
              x
                .slice(1, -1)
                .split(',')
                .map((s) => s.replace(/"/g, ''))
            )})`
          );
        else throw new Error(`operator: ${op}`);
      }
      const W = where.length ? ` where ${where.join(' and ')}` : '';
      const prefer = req.headers.prefer ?? '';
      const returning = prefer.includes('return=representation') ? ` returning ${cols}` : '';
      let sql;
      let total = '*';
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (prefer.includes('count=exact')) {
          total = (
            await db.as(
              role,
              claims.sub,
              `select count(${cols === '*' ? '*' : cols.split(',')[0]}) n from ${table}${W}`,
              params
            )
          ).rows[0].n;
        }
        const order = url.searchParams.get('order');
        const limit = url.searchParams.get('limit');
        sql = `select ${cols} from ${table}${W}`;
        if (order) {
          sql += ` order by ${order.split(',').map((s) => {
            const [k, dir, nulls] = s.split('.');
            return `${ident(k)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls === 'nullslast' ? ' nulls last' : ''}`;
          })}`;
        }
        if (limit) sql += ` limit ${Number(limit)}`;
      } else if (req.method === 'POST') {
        const data = JSON.parse(body);
        const list = Array.isArray(data) ? data : [data];
        const keys = Object.keys(list[0]);
        sql = `insert into ${table}(${keys.map(ident)}) values ${list.map((r) => `(${keys.map((k) => ph(value(r[k])))})`)}${returning}`;
      } else if (req.method === 'PATCH') {
        const set = Object.entries(JSON.parse(body)).map(
          ([k, v]) => `${ident(k)} = ${ph(value(v))}`
        );
        sql = `update ${table} set ${set}${W}${returning}`;
      } else throw new Error(req.method);

      const { rows } = await db.as(role, claims.sub, sql, params);
      if ((req.headers.accept ?? '').includes('vnd.pgrst.object')) {
        return rows.length === 1
          ? send(200, rows[0])
          : send(406, {
              code: 'PGRST116',
              message: 'rows',
              details: `The result contains ${rows.length} rows`,
            });
      }
      return send(req.method === 'POST' ? 201 : 200, rows, {
        'content-range': `0-${rows.length}/${total}`,
      });
    } catch (e) {
      return send(e.code === '42501' ? 403 : 400, { code: e.code ?? 'XX000', message: e.message });
    }
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  state.url = `http://127.0.0.1:${server.address().port}`;
  state.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return state;
}
