import React, { useEffect, useRef, useState } from 'react';

export const PALETTE = {
  cyan: '#22D3EE',
  violet: '#A78BFA',
  blue: '#38BDF8',
  amber: '#F59E0B',
  coral: '#F43F5E',
  emerald: '#10B981',
  slate: '#94A3B8',
};

export function HeroBanner({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  const cleanEyebrow = eyebrow.replace(/\s*[•·]\s*/g, ' · ');
  return (
    <header className="cinematic-hero">
      <div className="hero-eyebrow">
        <span>{cleanEyebrow}</span>
      </div>
      <h1 className="hero-title">{title}</h1>
      <p className="hero-subtitle">{subtitle}</p>
    </header>
  );
}

function useAnimatedValue(rawValue: string): string {
  const match = rawValue.trim().match(/^(-?\d+(?:\.\d+)?)(.*)$/);
  const numericTarget = match ? Number(match[1]) : null;
  const decimals = match && match[1].includes('.') ? match[1].split('.')[1].length : 0;
  const suffix = match ? match[2] : '';

  const [displayNum, setDisplayNum] = useState<number>(numericTarget ?? 0);
  const currentRef = useRef<number>(numericTarget ?? 0);

  useEffect(() => {
    if (numericTarget === null || !Number.isFinite(numericTarget)) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      currentRef.current = numericTarget;
      setDisplayNum(numericTarget);
      return;
    }

    const startVal = currentRef.current;
    const diff = numericTarget - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplayNum(numericTarget);
      return;
    }

    let rafId = 0;
    const duration = 380;
    const startTs = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplayNum(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = numericTarget;
        setDisplayNum(numericTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [numericTarget]);

  if (numericTarget === null) return rawValue;
  return `${displayNum.toFixed(decimals)}${suffix}`;
}

export function KpiCard({
  label,
  value,
  subtext,
  accent = PALETTE.cyan,
}: {
  label: string;
  value: string;
  subtext: string;
  accent?: string;
}) {
  const animatedValue = useAnimatedValue(value);

  return (
    <div
      className="kpi-card"
      style={{ '--accent': accent } as React.CSSProperties}
    >
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{animatedValue}</div>
      <div className="kpi-sub">{subtext}</div>
    </div>
  );
}

export function RiskPill({ tier }: { tier: 'High' | 'Medium' | 'Low' | string }) {
  const t = (tier || 'Low').toLowerCase();
  const cls =
    t === 'high' ? 'pill-high' : t === 'medium' ? 'pill-medium' : 'pill-low';
  return <span className={`pill ${cls}`}>{tier} Risk</span>;
}
