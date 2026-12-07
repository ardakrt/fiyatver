'use client';

import { useRef, useState } from 'react';
import { Box, ExternalLink, X } from 'lucide-react';

const SOURCE = 'https://sketchfab.com/3d-models/fiat-tipo-sedan-2021-f591ec941c2f471c92a7dbe9a3c0c2bd';

export default function Egea3D() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function showViewer() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
  }

  function closeViewer() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center">
        <button
          ref={trigger}
          type="button"
          aria-haspopup="dialog"
          className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-sm font-semibold text-[var(--fg-primary)] hover:bg-[var(--bg-glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
          onClick={showViewer}
        >
          <Box aria-hidden="true" size={16} />
          3D İncele
        </button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="egea-3d-title"
        aria-describedby="egea-3d-guide"
        className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%_-_1.25rem)] max-w-[1150px] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0 text-[var(--fg-primary)] backdrop:bg-black/75"
        onClose={closeViewer}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <header className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
          <div>
            <h2 id="egea-3d-title" className="text-lg font-bold leading-tight sm:text-xl">Fiat Egea Sedan · 3D</h2>
            <p id="egea-3d-guide" className="mt-1 text-xs leading-relaxed text-[var(--fg-secondary)] sm:text-sm">
              <span className="sm:hidden">Döndürmek için sürükleyin, yakınlaşmak için iki parmağınızı açın.</span>
              <span className="hidden sm:inline">Döndürmek için sürükleyin, yakınlaşmak için fare tekerleğini kullanın.</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="3D görünümü kapat"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-[var(--bg-glass-strong)] focus-visible:outline-2 focus-visible:outline-emerald-500"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden="true" size={19} />
          </button>
        </header>

        {open && <iframe
          className="block aspect-video w-full bg-neutral-900 sm:aspect-auto sm:h-[min(64dvh,640px)]"
          src="/3d/fiat/egea-sedan"
          title="Fiat Tipo Sedan 2021 3D modeli"
          allow="autoplay 'self' https://sketchfab.com; fullscreen 'self' https://sketchfab.com"
          allowFullScreen
        />}

        <footer className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-2 text-xs text-[var(--fg-secondary)] sm:px-5 sm:text-sm">
          <span>3D model · SQUIR3D</span>
          <a
            className="inline-flex min-h-10 items-center gap-1.5 hover:text-[var(--fg-primary)] focus-visible:outline-2 focus-visible:outline-emerald-500"
            href={SOURCE}
            target="_blank"
            rel="noopener noreferrer"
          >
            Sketchfab’da aç <ExternalLink aria-hidden="true" size={13} />
          </a>
        </footer>
      </dialog>
    </>
  );
}

