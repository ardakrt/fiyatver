"use client";

import { useEffect, useMemo, useState } from "react";

interface EyeBallProps {
  size?: number;
  pupilSize?: number;
  maxDistance?: number;
  eyeColor?: string;
  pupilColor?: string;
  isBlinking?: boolean;
  forceLookX?: number;
  forceLookY?: number;
  lookX?: number;
  lookY?: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const EyeBall = ({
  size = 20,
  pupilSize = 8,
  maxDistance = 6,
  eyeColor = "white",
  pupilColor = "#1C1C1E",
  isBlinking = false,
  forceLookX,
  forceLookY,
  lookX = 0,
  lookY = 0,
}: EyeBallProps) => {
  const offsetX = forceLookX ?? clamp(lookX * maxDistance, -maxDistance, maxDistance);
  const offsetY = forceLookY ?? clamp(lookY * maxDistance, -maxDistance, maxDistance);

  return (
    <div
      style={{
        width: size,
        height: isBlinking ? 2 : size,
        borderRadius: "50%",
        backgroundColor: eyeColor,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        transition: "height 0.12s ease",
        flexShrink: 0,
      }}
    >
      {!isBlinking && (
        <div
          style={{
            width: pupilSize,
            height: pupilSize,
            borderRadius: "50%",
            backgroundColor: pupilColor,
            transform: `translate(${offsetX}px, ${offsetY}px)`,
            transition: "transform 0.12s ease-out",
          }}
        />
      )}
    </div>
  );
};

interface AnimatedCharactersProps {
  isTyping?: boolean;
  isPasswordVisible?: boolean;
  hasPassword?: boolean;
}

type CharacterMotion = {
  hx: number;
  hy: number;
  rot: number;
};

const getCharacterMotion = (x: number, y: number, xWeight: number, yWeight: number, rotationWeight: number): CharacterMotion => ({
  hx: clamp(x * xWeight, -12, 12),
  hy: clamp(y * yWeight, -8, 8),
  rot: clamp(-x * rotationWeight, -8, 8),
});

export function AnimatedCharacters({
  isTyping = false,
  isPasswordVisible = false,
  hasPassword = false,
}: AnimatedCharactersProps) {
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [bearBlink, setBearBlink] = useState(false);
  const [dogBlink, setDogBlink] = useState(false);
  const [catBlink, setCatBlink] = useState(false);
  const [penguinBlink, setPenguinBlink] = useState(false);
  const [lookAtEachOther, setLookAtEachOther] = useState(false);
  const [bearPeeking, setBearPeeking] = useState(false);

  useEffect(() => {
    let rafId = 0;
    let nextX = 0;
    let nextY = 0;

    const handlePointerMove = (event: MouseEvent) => {
      nextX = window.innerWidth === 0 ? 0 : (event.clientX / window.innerWidth - 0.5) * 2;
      nextY = window.innerHeight === 0 ? 0 : (event.clientY / window.innerHeight - 0.5) * 2;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setPointer({
          x: clamp(nextX, -1, 1),
          y: clamp(nextY, -1, 1),
        });
      });
    };

    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const activeTimers = new Set<number>();

    const trackTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        activeTimers.delete(id);
        if (!cancelled) fn();
      }, ms);
      activeTimers.add(id);
      return id;
    };

    const scheduleBlink = (setter: (value: boolean) => void) => {
      trackTimeout(() => {
        setter(true);
        trackTimeout(() => {
          setter(false);
          scheduleBlink(setter);
        }, 150);
      }, Math.random() * 4000 + 2500);
    };

    scheduleBlink(setBearBlink);
    scheduleBlink(setDogBlink);
    scheduleBlink(setCatBlink);
    scheduleBlink(setPenguinBlink);

    return () => {
      cancelled = true;
      activeTimers.forEach((id) => window.clearTimeout(id));
      activeTimers.clear();
    };
  }, []);

  useEffect(() => {
    if (!isTyping) {
      const timeoutId = window.setTimeout(() => setLookAtEachOther(false), 0);
      return () => window.clearTimeout(timeoutId);
    }

    const activateTimeoutId = window.setTimeout(() => setLookAtEachOther(true), 0);
    const timeoutId = window.setTimeout(() => setLookAtEachOther(false), 900);
    return () => {
      window.clearTimeout(activateTimeoutId);
      window.clearTimeout(timeoutId);
    };
  }, [isTyping]);

  useEffect(() => {
    if (!(hasPassword && isPasswordVisible)) {
      const timeoutId = window.setTimeout(() => setBearPeeking(false), 0);
      return () => window.clearTimeout(timeoutId);
    }

    let resetTimerId: number | null = null;
    const timeoutId = window.setTimeout(() => {
      setBearPeeking(true);
      resetTimerId = window.setTimeout(() => setBearPeeking(false), 750);
    }, Math.random() * 3000 + 2000);

    return () => {
      window.clearTimeout(timeoutId);
      if (resetTimerId !== null) window.clearTimeout(resetTimerId);
    };
  }, [hasPassword, isPasswordVisible]);

  const bearMotion = useMemo(() => getCharacterMotion(pointer.x, pointer.y, 10, 6, 6), [pointer]);
  const dogMotion = useMemo(() => getCharacterMotion(pointer.x + 0.18, pointer.y, 9, 6, 5), [pointer]);
  const penguinMotion = useMemo(() => getCharacterMotion(pointer.x - 0.2, pointer.y + 0.1, 8, 5, 4), [pointer]);
  const catMotion = useMemo(() => getCharacterMotion(pointer.x + 0.24, pointer.y - 0.05, 11, 6, 6), [pointer]);

  const isHiding = hasPassword && !isPasswordVisible;

  const bearEyeX = isPasswordVisible ? (bearPeeking ? 3 : -3) : lookAtEachOther ? 4 : undefined;
  const bearEyeY = isPasswordVisible ? (bearPeeking ? 4 : -3) : lookAtEachOther ? 3 : undefined;
  const dogEyeX = isPasswordVisible ? -3 : lookAtEachOther ? -5 : undefined;
  const dogEyeY = isPasswordVisible ? -3 : lookAtEachOther ? 2 : undefined;
  const penguinEyeX = isPasswordVisible ? -3 : lookAtEachOther ? 4 : undefined;
  const penguinEyeY = isPasswordVisible ? -3 : lookAtEachOther ? 2 : undefined;
  const catEyeX = isPasswordVisible ? -4 : lookAtEachOther ? -4 : undefined;
  const catEyeY = isPasswordVisible ? -3 : lookAtEachOther ? 2 : undefined;

  return (
    <div style={{ width: 530, height: 400, position: "relative" }}>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 52,
          width: 178,
          height: isHiding ? 420 : 350,
          zIndex: 1,
          transformOrigin: "bottom center",
          transform: isPasswordVisible
            ? "rotate(0deg)"
            : isHiding
              ? `rotate(${bearMotion.rot - 11}deg) translateX(32px)`
              : `rotate(${bearMotion.rot}deg)`,
          transition: "transform 0.7s ease, height 0.7s ease",
        }}
      >
        <div style={{ position: "absolute", top: -20, left: 20, width: 40, height: 40, borderRadius: "50%", backgroundColor: "#6B4226" }} />
        <div style={{ position: "absolute", top: -20, right: 20, width: 40, height: 40, borderRadius: "50%", backgroundColor: "#6B4226" }} />
        <div style={{ position: "absolute", top: -15, left: 26, width: 28, height: 28, borderRadius: "50%", backgroundColor: "#9E6A40" }} />
        <div style={{ position: "absolute", top: -15, right: 26, width: 28, height: 28, borderRadius: "50%", backgroundColor: "#9E6A40" }} />
        <div style={{ width: "100%", height: "100%", background: "linear-gradient(175deg, #7A5030 0%, #8B5E3C 40%, #7A5030 100%)", borderRadius: "35% 35% 22% 22%" }} />
        <div style={{ position: "absolute", bottom: "13%", left: "50%", transform: "translateX(-50%)", width: 85, height: 100, background: "radial-gradient(ellipse at center, #D4AA78 0%, #C49A6C 100%)", borderRadius: "50%" }} />
        <div style={{ position: "absolute", display: "flex", gap: 16, left: isPasswordVisible ? 32 : lookAtEachOther ? 58 : 44 + bearMotion.hx, top: isPasswordVisible ? 32 : lookAtEachOther ? 58 : 30 + bearMotion.hy, transition: "left 0.7s ease, top 0.7s ease" }}>
          <EyeBall isBlinking={bearBlink} forceLookX={bearEyeX} forceLookY={bearEyeY} lookX={pointer.x} lookY={pointer.y} size={21} pupilSize={8} maxDistance={5} />
          <EyeBall isBlinking={bearBlink} forceLookX={bearEyeX} forceLookY={bearEyeY} lookX={pointer.x} lookY={pointer.y} size={21} pupilSize={8} maxDistance={5} />
        </div>
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: isPasswordVisible ? 64 : 62 + bearMotion.hy, width: 26, height: 15, backgroundColor: "#3D2314", borderRadius: "50%", transition: "top 0.7s ease" }} />
      </div>

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 216,
          width: 148,
          height: 278,
          zIndex: 2,
          transformOrigin: "bottom center",
          transform: isPasswordVisible
            ? "rotate(0deg)"
            : isHiding
              ? `rotate(${dogMotion.rot * 1.5 + 9}deg) translateX(16px)`
              : `rotate(${dogMotion.rot}deg)`,
          transition: "transform 0.7s ease",
        }}
      >
        <div style={{ position: "absolute", top: 22, left: -22, width: 44, height: 110, background: "linear-gradient(180deg, #7A4820 0%, #8B5A2A 50%, #6A3A18 100%)", borderRadius: "50% 20% 40% 50%", zIndex: 0 }} />
        <div style={{ position: "absolute", top: 28, left: -14, width: 28, height: 85, background: "linear-gradient(180deg, #A06030 0%, #8B4A20 100%)", borderRadius: "50% 20% 40% 50%", zIndex: 0, opacity: 0.7 }} />
        <div style={{ position: "absolute", top: 22, right: -22, width: 44, height: 110, background: "linear-gradient(180deg, #7A4820 0%, #8B5A2A 50%, #6A3A18 100%)", borderRadius: "20% 50% 50% 40%", zIndex: 0 }} />
        <div style={{ position: "absolute", top: 28, right: -14, width: 28, height: 85, background: "linear-gradient(180deg, #A06030 0%, #8B4A20 100%)", borderRadius: "20% 50% 50% 40%", zIndex: 0, opacity: 0.7 }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(175deg, #C8922A 0%, #D4A840 35%, #C89030 65%, #B87A20 100%)", borderRadius: "44% 44% 28% 28%", zIndex: 1 }} />
        <div style={{ position: "absolute", bottom: "10%", left: "50%", transform: "translateX(-50%)", width: "60%", height: "55%", background: "radial-gradient(ellipse at center, #F0D898 0%, #D8B868 100%)", borderRadius: "40% 40% 30% 30%", zIndex: 2 }} />
        <div style={{ position: "absolute", display: "flex", gap: 30, zIndex: 3, left: isPasswordVisible ? 28 : lookAtEachOther ? 36 : 32 + dogMotion.hx, top: isPasswordVisible ? 22 : lookAtEachOther ? 18 : 20 + dogMotion.hy, transition: "left 0.7s ease, top 0.7s ease" }}>
          <div style={{ width: 8, height: 6, backgroundColor: "#7A4810", borderRadius: "50%", opacity: 0.85 }} />
          <div style={{ width: 8, height: 6, backgroundColor: "#7A4810", borderRadius: "50%", opacity: 0.85 }} />
        </div>
        <div style={{ position: "absolute", display: "flex", gap: 14, zIndex: 3, left: isPasswordVisible ? 24 : lookAtEachOther ? 32 : 28 + dogMotion.hx, top: isPasswordVisible ? 32 : lookAtEachOther ? 28 : 30 + dogMotion.hy, transition: "left 0.7s ease, top 0.7s ease" }}>
          <EyeBall isBlinking={dogBlink} forceLookX={dogEyeX} forceLookY={dogEyeY} lookX={pointer.x} lookY={pointer.y} size={22} pupilSize={8} maxDistance={5} />
          <EyeBall isBlinking={dogBlink} forceLookX={dogEyeX} forceLookY={dogEyeY} lookX={pointer.x} lookY={pointer.y} size={22} pupilSize={8} maxDistance={5} />
        </div>
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", zIndex: 3, top: isPasswordVisible ? 66 : 64 + dogMotion.hy, width: 30, height: 20, background: "radial-gradient(ellipse at 40% 35%, #3A2010 0%, #1A0A00 100%)", borderRadius: "50%", boxShadow: "inset 0 2px 4px rgba(0,0,0,0.4)", transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-10px)", zIndex: 4, top: isPasswordVisible ? 68 : 66 + dogMotion.hy, width: 8, height: 5, backgroundColor: "rgba(255,255,255,0.3)", borderRadius: "50%", transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", zIndex: 3, top: isPasswordVisible ? 84 : 82 + dogMotion.hy, display: "flex", gap: 0, transition: "top 0.7s ease" }}>
          <div style={{ width: 14, height: 8, borderRadius: "0 0 0 60%", border: "2px solid #7A4810", borderTop: "none", borderRight: "none" }} />
          <div style={{ width: 14, height: 8, borderRadius: "0 0 60% 0", border: "2px solid #7A4810", borderTop: "none", borderLeft: "none" }} />
        </div>
        {!isHiding && <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", zIndex: 3, top: isPasswordVisible ? 90 : 88 + dogMotion.hy, width: 20, height: 14, background: "linear-gradient(180deg, #FF8090 0%, #E06070 100%)", borderRadius: "0 0 50% 50%", transition: "top 0.7s ease" }} />}
      </div>

      <div style={{ position: "absolute", bottom: 0, left: 0, width: 155, height: 215, zIndex: 3, transformOrigin: "bottom center", transform: isPasswordVisible ? "rotate(0deg)" : `rotate(${penguinMotion.rot}deg)`, transition: "transform 0.7s ease" }}>
        <div style={{ width: "100%", height: "100%", background: "linear-gradient(170deg, #12122A 0%, #1A1A2E 50%, #12122A 100%)", borderRadius: "42% 42% 35% 35%" }} />
        <div style={{ position: "absolute", bottom: "14%", left: "50%", transform: "translateX(-50%)", width: 82, height: 112, background: "radial-gradient(ellipse at center, #F5F5F5 70%, #DDDDD0 100%)", borderRadius: "50%" }} />
        <div style={{ position: "absolute", bottom: -10, left: 26, width: 32, height: 14, backgroundColor: "#FF8C00", borderRadius: "50% 50% 40% 40%" }} />
        <div style={{ position: "absolute", bottom: -10, right: 26, width: 32, height: 14, backgroundColor: "#FF8C00", borderRadius: "50% 50% 40% 40%" }} />
        <div style={{ position: "absolute", display: "flex", gap: 16, left: isPasswordVisible ? 34 : lookAtEachOther ? 54 : 44 + penguinMotion.hx, top: isPasswordVisible ? 28 : lookAtEachOther ? 22 : 28 + penguinMotion.hy, transition: "left 0.7s ease, top 0.7s ease" }}>
          <EyeBall isBlinking={penguinBlink} forceLookX={penguinEyeX} forceLookY={penguinEyeY} lookX={pointer.x} lookY={pointer.y} size={17} pupilSize={7} maxDistance={4} />
          <EyeBall isBlinking={penguinBlink} forceLookX={penguinEyeX} forceLookY={penguinEyeY} lookX={pointer.x} lookY={pointer.y} size={17} pupilSize={7} maxDistance={4} />
        </div>
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: isPasswordVisible ? 56 : 55 + penguinMotion.hy, width: 22, height: 11, backgroundColor: "#FF8C00", borderRadius: "30% 30% 50% 50%", transition: "top 0.7s ease" }} />
      </div>

      <div style={{ position: "absolute", bottom: 0, left: 342, width: 165, height: 252, zIndex: 4, transformOrigin: "bottom center", transform: isPasswordVisible ? "rotate(0deg)" : `rotate(${catMotion.rot}deg)`, transition: "transform 0.7s ease" }}>
        <div style={{ position: "absolute", top: -32, left: 14, width: 0, height: 0, borderLeft: "22px solid transparent", borderRight: "22px solid transparent", borderBottom: "36px solid #C8A070" }} />
        <div style={{ position: "absolute", top: -32, right: 14, width: 0, height: 0, borderLeft: "22px solid transparent", borderRight: "22px solid transparent", borderBottom: "36px solid #C8A070" }} />
        <div style={{ position: "absolute", top: -25, left: 20, width: 0, height: 0, borderLeft: "15px solid transparent", borderRight: "15px solid transparent", borderBottom: "26px solid #E8A0A0" }} />
        <div style={{ position: "absolute", top: -25, right: 20, width: 0, height: 0, borderLeft: "15px solid transparent", borderRight: "15px solid transparent", borderBottom: "26px solid #E8A0A0" }} />
        <div style={{ width: "100%", height: "100%", background: "linear-gradient(175deg, #C8A070 0%, #E0B880 30%, #D4AC78 70%, #C0986A 100%)", borderRadius: "36% 36% 24% 24%" }} />
        <div style={{ position: "absolute", bottom: "9%", left: "50%", transform: "translateX(-50%)", width: 82, height: 100, background: "radial-gradient(ellipse at center, #F0DABA 70%, #E0CAAA 100%)", borderRadius: "50%" }} />
        <div style={{ position: "absolute", top: isPasswordVisible ? 10 : 8 + catMotion.hy, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 3, transition: "top 0.7s ease" }}>
          <div style={{ width: 3, height: 12, backgroundColor: "#A07840", borderRadius: 2, transform: "rotate(-8deg)" }} />
          <div style={{ width: 3, height: 14, backgroundColor: "#A07840", borderRadius: 2 }} />
          <div style={{ width: 3, height: 12, backgroundColor: "#A07840", borderRadius: 2, transform: "rotate(8deg)" }} />
        </div>
        <div style={{ position: "absolute", left: -8, top: isPasswordVisible ? 62 : 60 + catMotion.hy, width: 52, height: 32, background: "radial-gradient(ellipse at 60% 50%, #D4AC78 0%, transparent 80%)", borderRadius: "40% 20% 50% 20%", opacity: 0.7, transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", right: -8, top: isPasswordVisible ? 62 : 60 + catMotion.hy, width: 52, height: 32, background: "radial-gradient(ellipse at 40% 50%, #D4AC78 0%, transparent 80%)", borderRadius: "20% 40% 20% 50%", opacity: 0.7, transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", display: "flex", gap: 20, left: isPasswordVisible ? 26 : lookAtEachOther ? 44 : 40 + catMotion.hx, top: isPasswordVisible ? 32 : lookAtEachOther ? 26 : 30 + catMotion.hy, transition: "left 0.7s ease, top 0.7s ease" }}>
          <EyeBall isBlinking={catBlink} forceLookX={catEyeX} forceLookY={catEyeY} lookX={pointer.x} lookY={pointer.y} size={22} pupilSize={8} maxDistance={5} />
          <EyeBall isBlinking={catBlink} forceLookX={catEyeX} forceLookY={catEyeY} lookX={pointer.x} lookY={pointer.y} size={22} pupilSize={8} maxDistance={5} />
        </div>
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: isPasswordVisible ? 64 : 62 + catMotion.hy, width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderTop: "8px solid #E06090", transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: isPasswordVisible ? 72 : 70 + catMotion.hy, width: 2, height: 6, backgroundColor: "#A07040", borderRadius: 1, transition: "top 0.7s ease" }} />
        <div style={{ position: "absolute", left: "50%", top: isPasswordVisible ? 77 : 75 + catMotion.hy, display: "flex", gap: 0, transform: "translateX(-50%)", transition: "top 0.7s ease" }}>
          <div style={{ width: 14, height: 8, borderRadius: "0 0 0 60%", border: "2px solid #A07040", borderTop: "none", borderRight: "none" }} />
          <div style={{ width: 14, height: 8, borderRadius: "0 0 60% 0", border: "2px solid #A07040", borderTop: "none", borderLeft: "none" }} />
        </div>
        {!isHiding && (
          <>
            <div style={{ position: "absolute", left: -28, top: isPasswordVisible ? 66 : 65 + catMotion.hy, width: 35, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transform: "rotate(-5deg)", transition: "top 0.7s ease" }} />
            <div style={{ position: "absolute", left: -24, top: isPasswordVisible ? 72 : 71 + catMotion.hy, width: 32, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transition: "top 0.7s ease" }} />
            <div style={{ position: "absolute", left: -20, top: isPasswordVisible ? 78 : 77 + catMotion.hy, width: 28, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transform: "rotate(5deg)", transition: "top 0.7s ease" }} />
            <div style={{ position: "absolute", right: -28, top: isPasswordVisible ? 66 : 65 + catMotion.hy, width: 35, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transform: "rotate(5deg)", transition: "top 0.7s ease" }} />
            <div style={{ position: "absolute", right: -24, top: isPasswordVisible ? 72 : 71 + catMotion.hy, width: 32, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transition: "top 0.7s ease" }} />
            <div style={{ position: "absolute", right: -20, top: isPasswordVisible ? 78 : 77 + catMotion.hy, width: 28, height: 1.5, backgroundColor: "#8A6840", borderRadius: 2, transform: "rotate(-5deg)", transition: "top 0.7s ease" }} />
          </>
        )}
      </div>
    </div>
  );
}
