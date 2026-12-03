'use client';

import { useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

export function FullscreenToggle() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    function onChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Abaikan jika browser memblokir fullscreen
    }
  }

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      aria-label={isFullscreen ? 'Keluar dari mode layar penuh' : 'Aktifkan mode layar penuh'}
      title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
    >
      {isFullscreen ? (
        <>
          <Minimize2 className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Normal</span>
        </>
      ) : (
        <>
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Layar Penuh</span>
        </>
      )}
    </button>
  );
}
