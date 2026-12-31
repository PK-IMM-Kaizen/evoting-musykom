// Menjalankan Server Action di luar Next: alias "@/", import tanpa ekstensi, dan modul next/*.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const request = { cookies: new Map(), cookieOptions: new Map(), headers: new Headers() };
globalThis.__request = request;

const STUBS = {
  'next/headers': `
    const r = globalThis.__request;
    export const headers = async () => r.headers;
    export const cookies = async () => ({
      getAll: () => [...r.cookies].map(([name, value]) => ({ name, value })),
      set: (name, value, options) => {
        r.cookieOptions.set(name, options);
        if (options?.maxAge === 0) r.cookies.delete(name); else r.cookies.set(name, value);
      },
    });`,
  'next/cache': 'export const revalidatePath = () => {};',
  'next/navigation':
    'export const redirect = (url) => { throw Object.assign(new Error("redirect " + url), { redirect: url }); };',
};
const SRC = new URL('../../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (STUBS[specifier]) {
      return {
        url: `data:text/javascript,${encodeURIComponent(STUBS[specifier])}`,
        shortCircuit: true,
      };
    }
    const local = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), SRC)
      : specifier.startsWith('.') && context.parentURL?.startsWith(SRC.href)
        ? new URL(specifier, context.parentURL)
        : null;
    if (local && existsSync(fileURLToPath(`${local.href}.ts`)))
      return next(`${local.href}.ts`, context);
    return next(specifier, context);
  },
});
