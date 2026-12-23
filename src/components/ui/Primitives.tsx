import React, { useState } from 'react';
import { Info, AlertTriangle, CheckCircle2, XCircle, ImageOff } from 'lucide-react';
import type { KPIValue } from '../../types/aquametrics';

export function AquaMetricsLogo({ inverted = false, compact = false }: { inverted?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 24 : 28}
        height={compact ? 24 : 28}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="6" fill={inverted ? '#248A78' : '#102A36'} />
        <path
          d="M7 18.5C9.5 16 12 16 14.5 18.5C17 21 19.5 21 22 18.5C23.2 17.3 24.1 16.8 25 16.5"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M7 12.5L11.5 10L16 13.5L21 8.5L25 11.5"
          stroke="#9EE0D3"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="11.5" cy="10" r="1.4" fill="#9EE0D3" />
        <circle cx="21" cy="8.5" r="1.4" fill="#9EE0D3" />
      </svg>
      <span
        className={`font-display font-semibold tracking-tight ${
          compact ? 'text-base' : 'text-[17px]'
        } ${inverted ? 'text-white' : 'text-[#102A36]'}`}
      >
        AquaMetrics
      </span>
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section
      className={`bg-white border border-[#DCE5E5] rounded-lg flex flex-col ${className}`}
    >
      {(title || action) && (
        <header className="px-5 py-4 border-b border-[#E6EEEE] flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h3 className="font-display text-[15px] font-semibold text-[#102A36] leading-snug">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-[12.5px] text-[#5B727D] mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={noPadding ? 'flex-1' : 'p-5 flex-1'}>{children}</div>
    </section>
  );
}

export function KpiCard({
  kpi,
  secondaryNote,
  tone = 'neutral',
}: {
  kpi: KPIValue;
  secondaryNote?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'critical';
}) {
  const [showDef, setShowDef] = useState(false);

  const toneText =
    tone === 'positive'
      ? 'text-[#1A7A5E]'
      : tone === 'warning'
        ? 'text-[#B45309]'
        : tone === 'critical'
          ? 'text-[#B91C1C]'
          : 'text-[#102A36]';

  return (
    <div className="bg-white border border-[#DCE5E5] rounded-lg p-4 flex flex-col justify-between relative hover:border-[#B9CBCB] transition-colors">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[#516873] leading-snug">
          {kpi.label}
        </span>
        <button
          type="button"
          onClick={() => setShowDef((v) => !v)}
          aria-label={`Definition for ${kpi.label}`}
          className="text-[#78909B] hover:text-[#164E56] p-0.5 rounded focus-visible:outline-2 focus-visible:outline-[#248A78] shrink-0"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5 min-w-0">
        {kpi.available ? (
          <>
            <span
              className={`font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-none truncate ${toneText}`}
            >
              {kpi.formatted}
            </span>
            {kpi.unit !== 'KES' && kpi.unit !== '%' && kpi.unit !== 'ratio' && (
              <span className="font-mono text-[11px] text-[#647B86] shrink-0">{kpi.unit}</span>
            )}
          </>
        ) : (
          <span className="font-mono text-[14px] font-medium text-[#78909B]">Not available</span>
        )}
      </div>

      {(secondaryNote || kpi.caveat) && (
        <p className="mt-2.5 text-[11.5px] text-[#647B86] leading-snug line-clamp-2">
          {secondaryNote ?? kpi.caveat}
        </p>
      )}

      {showDef && (
        <div className="mt-3 pt-2.5 border-t border-[#E6EEEE] text-[11.5px] text-[#435B66] leading-relaxed">
          <span className="font-semibold text-[#102A36]">Calculation: </span>
          {kpi.definition}
        </div>
      )}
    </div>
  );
}

export function StatusText({
  level,
  label,
}: {
  level: 'nominal' | 'warning' | 'critical' | 'neutral';
  label: string;
}) {
  if (level === 'nominal') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1A7A5E] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  if (level === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B45309] whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  if (level === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#B91C1C] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  return <span className="text-[12px] font-medium text-[#5B727D] whitespace-nowrap">{label}</span>;
}

export function EmptyDataState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-10 h-10 rounded-lg border border-[#DCE5E5] bg-[#F5F8F8] flex items-center justify-center text-[#5B727D] mb-3">
        <Info className="w-5 h-5" />
      </div>
      <h4 className="font-display text-[15px] font-semibold text-[#102A36]">{title}</h4>
      <p className="text-[13px] text-[#5B727D] mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-[13px] font-medium text-white bg-[#164E56] hover:bg-[#102A36] rounded-md transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
  loading?: 'eager' | 'lazy';
  decoding?: 'sync' | 'async' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#102A36] via-[#164E56] to-[#248A78] flex flex-col items-center justify-center text-white/85 p-6 text-center ${className}`}
      >
        <ImageOff className="w-7 h-7 mb-2 opacity-75" />
        <span className="font-display text-sm font-medium">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function SectionIntro({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
      <div>
        <h2 className="font-display text-[20px] font-semibold text-[#102A36] tracking-tight">
          {title}
        </h2>
        <p className="text-[13.5px] text-[#5B727D] mt-0.5 max-w-3xl leading-relaxed">
          {description}
        </p>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}
