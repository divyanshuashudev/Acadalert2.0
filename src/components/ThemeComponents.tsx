import React from 'react';

export const PALETTE = {
  cyan: '#00F5D4',
  violet: '#8B5CF6',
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
  return (
    <div className="cinematic-hero">
      <div className="hero-eyebrow">
        <span className="pulse-dot" />
        <span>{eyebrow}</span>
      </div>
      <h1 className="hero-title">{title}</h1>
      <div className="hero-subtitle">{subtitle}</div>
    </div>
  );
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
  return (
    <div
      className="kpi-card"
      style={{ '--accent': accent } as React.CSSProperties}
    >
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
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
