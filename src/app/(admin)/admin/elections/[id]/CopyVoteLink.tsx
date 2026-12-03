'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Link2, Printer } from 'lucide-react';

export function CopyVoteLink({ slug, title }: { slug: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [fullUrl, setFullUrl] = useState<string>(`/vote/${slug}`);

  useEffect(() => {
    const url = `${window.location.origin}/vote/${slug}`;
    QRCode.toDataURL(url, {
      width: 480,
      margin: 2,
      color: {
        dark: '#1a1112',
        light: '#ffffff',
      },
    })
      .then((dataUrl) => {
        setFullUrl(url);
        setQrDataUrl(dataUrl);
      })
      .catch(() => {
        // Abaikan jika gagal membuat QR
      });
  }, [slug]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika clipboard API tidak tersedia
    }
  }

  function handlePrintQr() {
    document.body.classList.add('print-qr-mode');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('print-qr-mode');
    }, 300);
  }

  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Link &amp; QR Code Bilik Suara Pemilih
            </p>
          </div>
          <p className="truncate font-mono text-sm font-semibold text-[var(--text-primary)]">
            {fullUrl}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Bagikan link atau cetak QR Code ini di bilik suara agar pemilih langsung menuju halaman
            verifikasi token.
          </p>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Salin Link
                </>
              )}
            </button>

            {qrDataUrl && (
              <>
                <a
                  href={qrDataUrl}
                  download={`qr-bilik-suara-${slug}.png`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh QR (PNG)
                </a>
                <button
                  type="button"
                  onClick={handlePrintQr}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-[var(--brand-primary-fg)] transition-colors hover:bg-[var(--brand-primary-hover)]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak Poster QR
                </button>
              </>
            )}
          </div>
        </div>

        {qrDataUrl && (
          <div className="shrink-0 self-start rounded-xl border border-[var(--border-default)] bg-white p-2.5 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR Code untuk ${title}`}
              className="h-32 w-32 object-contain"
            />
          </div>
        )}
      </div>

      {/* Area khusus cetak poster QR A4 */}
      {qrDataUrl && (
        <div id="qr-print-poster" className="hidden">
          <div className="flex min-h-[85vh] flex-col items-center justify-center border-2 border-dashed border-neutral-300 p-10 text-center text-black">
            <p className="text-sm font-bold uppercase tracking-widest text-[#661718]">
              Bilik Suara Digital
            </p>
            <h2 className="mt-2 text-3xl font-extrabold">{title}</h2>
            <p className="mt-2 text-sm text-neutral-600">
              Pindai QR Code di bawah ini menggunakan kamera ponsel untuk masuk ke bilik suara,
              lalu masukkan token sekali pakai Anda.
            </p>
            <div className="my-8 rounded-2xl border border-neutral-200 bg-white p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt={`Poster QR ${title}`} className="h-72 w-72" />
            </div>
            <p className="font-mono text-sm font-semibold text-neutral-700">{fullUrl}</p>
          </div>
        </div>
      )}
    </div>
  );
}
