'use client';

import { useState, useRef, useEffect, useCallback, type MouseEvent } from 'react';
import Image from 'next/image';
import { Bike, Car, Maximize2, Moon, RotateCcw, Sun, X } from 'lucide-react';

interface VehicleStudioStageProps {
  imageUrl: string | null;
  alt: string;
  title: string;
  subtitle?: string;
  /** 'open' blends directly onto the hero card (cars/LCV); 'framed' renders an enclosed studio bay (motorcycles). */
  variant?: 'open' | 'framed';
  /** Default backdrop inside the full-bleed studio ('auto' follows active page theme). */
  defaultBackdrop?: 'auto' | 'dark' | 'light';
  fallbackKind?: 'car' | 'bike';
  /** Corner hint placement inside the stage ('top-right' keeps bottom clear for 3D button). */
  hintPosition?: 'top-right' | 'bottom-right';
  imageSizes?: string;
}

type StudioBackdrop = 'dark' | 'light';

export default function VehicleStudioStage({
  imageUrl,
  alt,
  title,
  subtitle,
  variant = 'open',
  defaultBackdrop = 'auto',
  fallbackKind = 'car',
  hintPosition = 'top-right',
  imageSizes = '(max-width: 900px) 100vw, 520px',
}: VehicleStudioStageProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const [loadedSize, setLoadedSize] = useState<{ url: string; w: number; h: number } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [backdrop, setBackdrop] = useState<StudioBackdrop>('dark');
  const [zoom, setZoom] = useState(1);
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });

  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const imgBroken = Boolean(imageUrl && brokenUrl === imageUrl);
  const naturalSize = imageUrl && loadedSize?.url === imageUrl ? loadedSize : null;

  // Smart max zoom: prevent over-magnifying low-res (~370x200) catalog PNGs
  const isHighRes = naturalSize ? naturalSize.w >= 640 : true;
  const maxZoom = isHighRes ? 2.15 : 1.4;
  const clickZoomTarget = isHighRes ? 1.65 : 1.35;

  const resolveInitialBackdrop = useCallback((): StudioBackdrop => {
    if (defaultBackdrop === 'dark' || defaultBackdrop === 'light') {
      return defaultBackdrop;
    }
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }
    return 'dark';
  }, [defaultBackdrop]);

  const openLightbox = () => {
    if (!imageUrl || imgBroken) return;
    setBackdrop(resolveInitialBackdrop());
    setZoom(1);
    setOrigin({ x: 50, y: 50 });
    setLightboxOpen(true);
    requestAnimationFrame(() => {
      const dlg = dialogRef.current;
      if (dlg && !dlg.open) {
        dlg.showModal();
      }
    });
  };

  const closeLightbox = useCallback(() => {
    const dlg = dialogRef.current;
    if (dlg && dlg.open) {
      dlg.close();
    }
    setLightboxOpen(false);
    setZoom(1);
    setOrigin({ x: 50, y: 50 });
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const handleReset = useCallback(() => {
    setZoom(1);
    setOrigin({ x: 50, y: 50 });
  }, []);

  // Non-passive wheel zoom inside open studio
  useEffect(() => {
    if (!lightboxOpen) return;
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const x = Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.min(90, Math.max(10, ((e.clientY - rect.top) / rect.height) * 100));
      setOrigin({ x, y });
      setZoom((prev) => {
        const delta = e.deltaY < 0 ? 0.22 : -0.22;
        const next = Math.min(maxZoom, Math.max(1, Number((prev + delta).toFixed(2))));
        if (next === 1) setOrigin({ x: 50, y: 50 });
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [lightboxOpen, maxZoom]);

  const handleVehicleClick = (e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (zoom > 1) {
      handleReset();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(86, Math.max(14, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(86, Math.max(14, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
    setZoom(clickZoomTarget);
  };

  const handleCanvasMove = (e: MouseEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(90, Math.max(10, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  // Generous full-bleed sizing while keeping legacy 370px assets sharp
  const studioImageMaxWidth = naturalSize
    ? isHighRes
      ? Math.min(1120, Math.max(820, naturalSize.w))
      : Math.min(680, Math.max(460, Math.round(naturalSize.w * 1.75)))
    : 1020;

  if (!imageUrl || imgBroken) {
    return (
      <div className={`vss vss--${variant} vss--empty`} aria-hidden="true">
        {fallbackKind === 'bike' ? (
          <Bike size={64} strokeWidth={1.1} opacity={0.35} />
        ) : (
          <Car size={72} strokeWidth={1} opacity={0.25} />
        )}
      </div>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`vss vss--${variant}`}
        onClick={openLightbox}
        aria-haspopup="dialog"
        aria-label={`${alt} görselini tam ekran incele`}
      >
        <span className="vss__spot" aria-hidden="true" />
        <span className="vss__shadow" aria-hidden="true" />
        <span className="vss__media">
          <Image
            src={imageUrl}
            alt={alt}
            fill
            priority
            sizes={imageSizes}
            className="vss__img"
            unoptimized
            onLoad={(e) => {
              const img = e.currentTarget;
              if (imageUrl && img.naturalWidth > 0 && img.naturalHeight > 0) {
                setLoadedSize({ url: imageUrl, w: img.naturalWidth, h: img.naturalHeight });
              }
            }}
            onError={() => {
              if (imageUrl) setBrokenUrl(imageUrl);
            }}
          />
        </span>
        <span className={`vss__cue vss__cue--${hintPosition}`} aria-hidden="true">
          <Maximize2 size={13} strokeWidth={2} />
        </span>
      </button>

      <dialog
        ref={dialogRef}
        className={`vss-studio vss-studio--${backdrop}`}
        aria-labelledby="vss-studio-title"
        onClose={() => {
          setLightboxOpen(false);
          setZoom(1);
          setOrigin({ x: 50, y: 50 });
          triggerRef.current?.focus({ preventScroll: true });
        }}
      >
        {lightboxOpen && (
          <div
            ref={canvasRef}
            className={`vss-studio__canvas${zoom > 1 ? ' vss-studio__canvas--zoomed' : ''}`}
            onClick={closeLightbox}
            onMouseMove={handleCanvasMove}
          >
            {/* Floating minimal corner header — no box, no bar */}
            <div className="vss-studio__meta" onClick={(e) => e.stopPropagation()}>
              <h2 id="vss-studio-title" className="vss-studio__title">
                {title}
              </h2>
              {subtitle && <p className="vss-studio__sub">{subtitle}</p>}
            </div>

            {/* Quiet borderless corner controls */}
            <div className="vss-studio__actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="vss-studio__icon-btn"
                onClick={() => setBackdrop((b) => (b === 'dark' ? 'light' : 'dark'))}
                aria-label={backdrop === 'dark' ? 'Açık stüdyo zeminine geç' : 'Koyu stüdyo zeminine geç'}
                title={backdrop === 'dark' ? 'Açık zemin' : 'Koyu zemin'}
              >
                {backdrop === 'dark' ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
              </button>
              <button
                type="button"
                className="vss-studio__icon-btn"
                onClick={closeLightbox}
                aria-label="Tam ekran görünümü kapat"
                title="Kapat (ESC)"
              >
                <X size={20} strokeWidth={1.8} />
              </button>
            </div>

            {/* Seamless cyclorama studio light & ground contact shadow */}
            <span className="vss-studio__floor" aria-hidden="true" />
            <span
              className="vss-studio__shadow"
              aria-hidden="true"
              style={{ opacity: zoom > 1 ? 0.28 : 1 }}
            />

            {/* Hero vehicle artifact */}
            <div
              className="vss-studio__frame"
              onClick={handleVehicleClick}
              role="button"
              tabIndex={0}
              aria-label={zoom > 1 ? 'Yakınlaştırmayı sıfırla' : 'Görseli yakınlaştır'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (zoom > 1) handleReset();
                  else setZoom(clickZoomTarget);
                }
              }}
              style={{
                maxWidth: `${studioImageMaxWidth}px`,
                transformOrigin: `${origin.x}% ${origin.y}%`,
                transform: `scale(${zoom})`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt={alt}
                className="vss-studio__img"
                decoding="async"
                draggable={false}
              />
            </div>

            {/* Only appears when actively zoomed */}
            {zoom > 1 && (
              <button
                type="button"
                className="vss-studio__zoom-reset"
                onClick={(e) => {
                  e.stopPropagation();
                  handleReset();
                }}
              >
                <span>{Math.round(zoom * 100)}%</span>
                <RotateCcw size={12} strokeWidth={2.2} />
                <span>Sıfırla</span>
              </button>
            )}
          </div>
        )}
      </dialog>

      <style jsx global>{`
        /* ── Interactive Showroom Vehicle Stage ── */
        .vss {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          border: none;
          background: transparent;
          color: inherit;
          cursor: pointer;
          outline: none;
          isolation: isolate;
          -webkit-tap-highlight-color: transparent;
        }
        .vss--empty {
          cursor: default;
        }
        .vss--framed {
          border-radius: inherit;
          overflow: hidden;
        }
        .vss:focus-visible {
          outline: 2px solid var(--accent-success, #10b981);
          outline-offset: 6px;
          border-radius: 16px;
        }

        /* Subtle studio overhead light */
        .vss__spot {
          position: absolute;
          inset: -6% -4%;
          pointer-events: none;
          z-index: 0;
          border-radius: 22px;
          background: radial-gradient(
            ellipse 70% 56% at 50% 44%,
            rgba(255, 255, 255, 0.055) 0%,
            rgba(255, 255, 255, 0.015) 45%,
            transparent 74%
          );
          opacity: 0.65;
          transition: opacity 360ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .vss--framed .vss__spot {
          inset: 0;
          border-radius: 0;
          background: radial-gradient(
            ellipse 74% 58% at 50% 38%,
            rgba(255, 255, 255, 0.72) 0%,
            rgba(241, 245, 249, 0.15) 54%,
            transparent 78%
          );
          opacity: 0.55;
        }
        [data-theme='light'] .vss--open .vss__spot {
          background: radial-gradient(
            ellipse 72% 58% at 50% 48%,
            rgba(255, 255, 255, 0.65) 0%,
            transparent 72%
          );
          opacity: 0.6;
        }
        .vss:hover .vss__spot,
        .vss:focus-visible .vss__spot {
          opacity: 1;
        }

        /* Grounded contact shadow beneath wheels */
        .vss__shadow {
          position: absolute;
          left: 50%;
          bottom: 5%;
          width: 74%;
          height: 18%;
          z-index: 0;
          pointer-events: none;
          border-radius: 50%;
          background: radial-gradient(
            ellipse at center,
            rgba(0, 0, 0, 0.62) 0%,
            rgba(0, 0, 0, 0.26) 46%,
            transparent 74%
          );
          filter: blur(9px);
          transform: translateX(-50%) scale(1);
          opacity: 0.9;
          transition:
            transform 340ms cubic-bezier(0.22, 1, 0.36, 1),
            opacity 340ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .vss--framed .vss__shadow {
          bottom: 7%;
          width: 64%;
          height: 13%;
          background: radial-gradient(
            ellipse at center,
            rgba(15, 23, 42, 0.24) 0%,
            rgba(15, 23, 42, 0.08) 52%,
            transparent 75%
          );
          filter: blur(8px);
        }
        [data-theme='light'] .vss--open .vss__shadow {
          background: radial-gradient(
            ellipse at center,
            rgba(20, 20, 18, 0.22) 0%,
            rgba(20, 20, 18, 0.07) 50%,
            transparent 75%
          );
        }

        .vss__media {
          position: absolute;
          inset: 0;
          display: block;
          z-index: 1;
        }

        .vss__img {
          object-fit: contain;
          transform: scale(1) translate3d(0, 0, 0);
          filter: drop-shadow(0 12px 16px rgba(0, 0, 0, 0.34));
          transition:
            transform 300ms cubic-bezier(0.22, 1, 0.36, 1),
            filter 300ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .vss--framed .vss__img {
          padding: 22px;
          filter: drop-shadow(0 10px 14px rgba(15, 23, 42, 0.14));
        }
        [data-theme='light'] .vss--open .vss__img {
          filter: drop-shadow(0 10px 14px rgba(20, 20, 18, 0.14));
        }

        /* Hover / focus-visible: confident showroom zoom + lift */
        .vss:hover .vss__img,
        .vss:focus-visible .vss__img {
          transform: scale(1.075) translate3d(0, -5px, 0);
          filter: drop-shadow(0 22px 26px rgba(0, 0, 0, 0.44));
          transition:
            transform 460ms cubic-bezier(0.16, 1, 0.3, 1),
            filter 460ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .vss--framed:hover .vss__img,
        .vss--framed:focus-visible .vss__img {
          transform: scale(1.065) translate3d(0, -4px, 0);
          filter: drop-shadow(0 18px 22px rgba(15, 23, 42, 0.2));
        }
        [data-theme='light'] .vss--open:hover .vss__img,
        [data-theme='light'] .vss--open:focus-visible .vss__img {
          filter: drop-shadow(0 18px 22px rgba(20, 20, 18, 0.2));
        }

        .vss:active .vss__img {
          transform: scale(1.04) translate3d(0, -2px, 0);
          transition-duration: 100ms;
        }

        .vss:hover .vss__shadow,
        .vss:focus-visible .vss__shadow {
          transform: translateX(-50%) scaleX(1.06) scaleY(0.9);
          opacity: 0.68;
          transition:
            transform 460ms cubic-bezier(0.16, 1, 0.3, 1),
            opacity 460ms cubic-bezier(0.16, 1, 0.3, 1);
        }

        /* Whisper-quiet icon-only expand cue (zero text badge clutter) */
        .vss__cue {
          position: absolute;
          z-index: 2;
          width: 30px;
          height: 30px;
          border-radius: 99px;
          display: grid;
          place-items: center;
          pointer-events: none;
          color: rgba(244, 244, 246, 0.85);
          background: rgba(255, 255, 255, 0.08);
          opacity: 0;
          transform: scale(0.92);
          transition:
            opacity 200ms cubic-bezier(0.16, 1, 0.3, 1),
            transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .vss__cue--top-right {
          top: 4px;
          right: 4px;
        }
        .vss__cue--bottom-right {
          bottom: 12px;
          right: 12px;
        }
        .vss--framed .vss__cue,
        [data-theme='light'] .vss--open .vss__cue {
          color: #141412;
          background: rgba(20, 20, 18, 0.07);
        }
        .vss:hover .vss__cue,
        .vss:focus-visible .vss__cue {
          opacity: 1;
          transform: scale(1);
        }

        @media (hover: none), (pointer: coarse) {
          .vss__cue {
            opacity: 0.72;
            transform: scale(1);
          }
        }

        /* ── Full-Bleed Automotive Cyclorama Studio (No modal chrome) ── */
        .vss-studio {
          position: fixed;
          inset: 0;
          margin: 0;
          padding: 0;
          width: 100vw;
          height: 100dvh;
          max-width: none;
          max-height: none;
          border: none;
          border-radius: 0;
          overflow: hidden;
          font-variant-numeric: tabular-nums;
          animation: vss-studio-fade 220ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .vss-studio::backdrop {
          background: transparent;
        }
        .vss-studio--dark {
          background: #0a0b0d;
          color: #f4f4f6;
        }
        .vss-studio--light {
          background: #f5f4f0;
          color: #141412;
        }

        @keyframes vss-studio-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes vss-studio-glide {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(8px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }

        .vss-studio__canvas {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(4.5rem, 9vh, 6rem) clamp(1.25rem, 5vw, 4rem);
          overflow: hidden;
          user-select: none;
        }

        /* Floating editorial title — no card, no divider */
        .vss-studio__meta {
          position: absolute;
          top: clamp(1.25rem, 3vw, 2rem);
          left: clamp(1.25rem, 3.5vw, 2.5rem);
          z-index: 3;
          max-width: calc(100vw - 8.5rem);
          pointer-events: auto;
        }
        .vss-studio__title {
          margin: 0;
          font-size: clamp(1rem, 1.5vw, 1.2rem);
          font-weight: 700;
          letter-spacing: -0.02em;
          line-height: 1.2;
          color: inherit;
        }
        .vss-studio__sub {
          margin: 3px 0 0;
          font-size: 0.8rem;
          color: rgba(244, 244, 246, 0.56);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vss-studio--light .vss-studio__sub {
          color: #62615b;
        }

        /* Whisper-quiet top-right icon controls — borderless */
        .vss-studio__actions {
          position: absolute;
          top: clamp(1rem, 2.6vw, 1.75rem);
          right: clamp(1rem, 3vw, 2.25rem);
          z-index: 3;
          display: flex;
          align-items: center;
          gap: 0.25rem;
        }
        .vss-studio__icon-btn {
          width: 44px;
          height: 44px;
          border-radius: 99px;
          border: none;
          background: transparent;
          color: rgba(244, 244, 246, 0.72);
          display: grid;
          place-items: center;
          cursor: pointer;
          transition: background-color 150ms ease-out, color 150ms ease-out;
        }
        .vss-studio__icon-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
        }
        .vss-studio__icon-btn:focus-visible {
          outline: 2px solid var(--accent-success, #10b981);
          outline-offset: 2px;
        }
        .vss-studio--light .vss-studio__icon-btn {
          color: rgba(20, 20, 18, 0.68);
        }
        .vss-studio--light .vss-studio__icon-btn:hover {
          background: rgba(20, 20, 18, 0.07);
          color: #141412;
        }
        /* Keep corner controls readable when a bright/dark zoomed vehicle passes behind them */
        .vss-studio__canvas--zoomed .vss-studio__icon-btn {
          background: rgba(14, 15, 18, 0.72);
          color: #f4f4f6;
        }
        .vss-studio__canvas--zoomed .vss-studio__icon-btn:hover {
          background: rgba(14, 15, 18, 0.9);
          color: #ffffff;
        }
        .vss-studio--light .vss-studio__canvas--zoomed .vss-studio__icon-btn {
          background: rgba(245, 244, 240, 0.86);
          color: #141412;
        }
        .vss-studio--light .vss-studio__canvas--zoomed .vss-studio__icon-btn:hover {
          background: #ffffff;
          color: #141412;
        }

        /* Subtle photographic cyclorama floor light */
        .vss-studio__floor {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: radial-gradient(
            ellipse 58% 46% at 50% 54%,
            rgba(255, 255, 255, 0.05) 0%,
            rgba(255, 255, 255, 0.012) 48%,
            transparent 76%
          );
        }
        .vss-studio--light .vss-studio__floor {
          background: radial-gradient(
            ellipse 64% 52% at 50% 50%,
            #ffffff 0%,
            rgba(255, 255, 255, 0.55) 54%,
            transparent 82%
          );
        }

        /* Realistic contact shadow beneath tires */
        .vss-studio__shadow {
          position: absolute;
          left: 50%;
          bottom: clamp(14%, 17vh, 21%);
          width: min(680px, 64vw);
          height: 52px;
          transform: translateX(-50%);
          border-radius: 50%;
          pointer-events: none;
          background: radial-gradient(
            ellipse at center,
            rgba(0, 0, 0, 0.68) 0%,
            rgba(0, 0, 0, 0.24) 48%,
            transparent 74%
          );
          filter: blur(16px);
          transition: opacity 260ms ease-out;
        }
        .vss-studio--light .vss-studio__shadow {
          background: radial-gradient(
            ellipse at center,
            rgba(20, 20, 18, 0.18) 0%,
            rgba(20, 20, 18, 0.05) 50%,
            transparent 76%
          );
        }

        .vss-studio__frame {
          position: relative;
          z-index: 1;
          width: fit-content;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          outline: none;
          transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1);
          animation: vss-studio-glide 320ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .vss-studio__img {
          display: block;
          width: auto;
          max-width: min(88vw, 100%);
          max-height: min(68dvh, 620px);
          object-fit: contain;
          filter: drop-shadow(0 24px 36px rgba(0, 0, 0, 0.52));
        }
        .vss-studio--light .vss-studio__img {
          filter: drop-shadow(0 18px 28px rgba(20, 20, 18, 0.14));
        }

        /* Floating reset pill — strictly hidden unless zoomed > 1x; solid contrast over white/black bodywork */
        .vss-studio__zoom-reset {
          position: absolute;
          left: 50%;
          bottom: clamp(1.25rem, 3.5vh, 2rem);
          transform: translateX(-50%);
          z-index: 3;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 15px;
          border-radius: 99px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(14, 15, 18, 0.88);
          color: #f4f4f6;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
          transition: background-color 150ms ease-out;
        }
        .vss-studio__zoom-reset:hover {
          background: rgba(24, 26, 30, 0.96);
        }
        .vss-studio--light .vss-studio__zoom-reset {
          border-color: rgba(20, 20, 18, 0.12);
          background: rgba(20, 20, 18, 0.88);
          color: #ffffff;
        }
        .vss-studio--light .vss-studio__zoom-reset:hover {
          background: #141412;
        }

        @media (prefers-reduced-motion: reduce) {
          .vss__img,
          .vss__shadow,
          .vss__spot,
          .vss__cue,
          .vss-studio__frame {
            transition: opacity 160ms ease-out !important;
          }
          .vss:hover .vss__img,
          .vss:focus-visible .vss__img,
          .vss:active .vss__img {
            transform: none !important;
          }
          .vss:hover .vss__shadow,
          .vss:focus-visible .vss__shadow {
            transform: translateX(-50%) !important;
          }
          .vss-studio,
          .vss-studio__frame {
            animation: none !important;
          }
        }
      `}</style>
    </>
  );
}
