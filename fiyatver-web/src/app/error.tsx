'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled error:', error);
  }, [error]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      gap: '1.5rem',
      padding: '2rem',
      textAlign: 'center',
    }}>
      <div style={{
        fontSize: '4rem',
        fontWeight: 800,
        opacity: 0.15,
        lineHeight: 1,
      }}>
        Hata
      </div>
      <p style={{
        color: 'var(--fg-secondary, #888)',
        fontSize: '1rem',
        maxWidth: '400px',
      }}>
        Bir şeyler ters gitti. Lütfen sayfayı yenileyin veya daha sonra tekrar deneyin.
      </p>
      <button
        onClick={reset}
        style={{
          padding: '0.75rem 2rem',
          borderRadius: '12px',
          border: '1px solid var(--border-subtle, rgba(255,255,255,0.1))',
          background: 'var(--fg-primary, #fff)',
          color: 'var(--bg-main, #000)',
          fontWeight: 700,
          fontSize: '0.9rem',
          cursor: 'pointer',
        }}
      >
        Tekrar Dene
      </button>
    </div>
  );
}
