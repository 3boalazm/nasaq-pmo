'use client';

/**
 * ClassificationSnapshot â€” Sprint 1L
 *
 * A self-contained dashboard section that shows project counts
 * broken down by classification type:
 *   âš™ï¸  Client Engagement
 *   ðŸ“  Portfolio Projects
 *   ðŸ”§  Internal Initiatives
 *
 * Uses getProjects() + getProjectClassification() â€” no new Firestore schema.
 * Handles loading / empty / error states safely.
 * Does NOT mutate any Firestore records.
 * Backward-compatible: old projects without classification field are derived
 * from projectContext via getProjectClassification().
 */

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getProjects } from '@/lib/services/projectService';
import {
  getProjectClassification,
  isClientEngagementProject,
  isPortfolioProject,
  isInternalInitiativeProject,
} from '@/lib/utils/projectClassification';
import type { Project } from '@/lib/types';

// â”€â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface ClassificationCounts {
  clientEngagement: number;
  portfolio:        number;
  internal:         number;
  total:            number;
  activeByClass: {
    clientEngagement: number;
    portfolio:        number;
    internal:         number;
  };
  sourceBreakdown: {
    manual: number;
    import: number;
    seed:   number;
    other:  number;
  };
}

interface Props {
  orgId: string;
  isAr:  boolean;
}

// â”€â”€â”€ Card config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const CARDS = [
  {
    key:       'clientEngagement' as const,
    icon:      'âš™ï¸',
    ar:        'ØªÙ†ÙÙŠØ° Ø¬Ù‡Ø§Øª',
    en:        'Client Engagement',
    bg:        '#fffbeb',
    border:    '#fcd34d',
    color:     '#92400e',
    accentTop: '#f59e0b',
    href:      '/projects',
  },
  {
    key:       'portfolio' as const,
    icon:      'ðŸ“',
    ar:        'Ù…Ø­ÙØ¸Ø© Ù…Ø´Ø§Ø±ÙŠØ¹',
    en:        'Portfolio Projects',
    bg:        '#eff6ff',
    border:    '#93c5fd',
    color:     '#1d4ed8',
    accentTop: '#3b82f6',
    href:      '/projects',
  },
  {
    key:       'internal' as const,
    icon:      'ðŸ”§',
    ar:        'Ù…Ø¨Ø§Ø¯Ø±Ø§Øª Ø¯Ø§Ø®Ù„ÙŠØ©',
    en:        'Internal Initiatives',
    bg:        '#f0fdf4',
    border:    '#86efac',
    color:     '#15803d',
    accentTop: '#22c55e',
    href:      '/projects',
  },
] as const;

// â”€â”€â”€ Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export default function ClassificationSnapshot({ orgId, isAr }: Props) {
  const router = useRouter();

  const [counts,  setCounts]  = useState<ClassificationCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);

    getProjects(orgId)
      .then((projects: Project[]) => {
        if (cancelled) return;

        // Active (non-cancelled) projects only for classification counts
        const active = projects.filter(p => p.status !== 'cancelled');

        const engagement = active.filter(p => isClientEngagementProject(p));
        const portfolio  = active.filter(p => isPortfolioProject(p));
        const internal   = active.filter(p => isInternalInitiativeProject(p));

        // Source breakdown (manual / import / seed / other)
        const manual = active.filter(p => p.source === 'manual').length;
        const imp    = active.filter(p => p.source === 'import').length;
        const seed   = active.filter(p => p.source === 'seed').length;
        const other  = active.length - manual - imp - seed;

        setCounts({
          clientEngagement: engagement.length,
          portfolio:        portfolio.length,
          internal:         internal.length,
          total:            active.length,
          activeByClass: {
            clientEngagement: engagement.filter(p => p.status === 'active').length,
            portfolio:        portfolio.filter(p => p.status === 'active').length,
            internal:         internal.filter(p => p.status === 'active').length,
          },
          sourceBreakdown: { manual, import: imp, seed, other },
        });
      })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [orgId]);

  // â”€â”€ Loading â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (loading) {
    return (
      <div style={{ marginBottom: 24 }}>
        <SectionHead isAr={isAr} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(172px, 1fr))', gap: 12 }}>
          {CARDS.map(c => (
            <div key={c.key} style={{
              background: '#f8fafc', border: '1px solid #e2e8f0',
              borderRadius: 12, padding: '16px 18px', height: 96,
              borderTop: `3px solid #e2e8f0`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>
                {isAr ? 'Ø¬Ø§Ø±Ù Ø§Ù„ØªØ­Ù…ÙŠÙ„â€¦' : 'Loadingâ€¦'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // â”€â”€ Error (non-blocking) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (error || !counts) {
    return (
      <div style={{ marginBottom: 24 }}>
        <SectionHead isAr={isAr} />
        <div style={{
          padding: '12px 16px', background: '#f9fafb', border: '1px solid #e5e7eb',
          borderRadius: 10, fontSize: 12, color: '#9ca3af',
        }}>
          {isAr
            ? 'ØªØ¹Ø°Ù‘Ø± Ø­Ø³Ø§Ø¨ Ø§Ù„ØªØµÙ†ÙŠÙØ§Øª â€” ÙŠÙ…ÙƒÙ† Ø§Ù„Ù…Ø­Ø§ÙˆÙ„Ø© Ù„Ø§Ø­Ù‚Ø§Ù‹.'
            : 'Could not load classification counts â€” please try later.'}
        </div>
      </div>
    );
  }

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  return (
    <div style={{ marginBottom: 24 }}>
      <SectionHead isAr={isAr} total={counts.total} />

      {/* Classification cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(172px, 1fr))', gap: 12 }}>
        {CARDS.map(c => {
          const count  = counts[c.key];
          const active = counts.activeByClass[c.key];
          return (
            <button
              key={c.key}
              onClick={() => router.push(c.href)}
              style={{
                background:    c.bg,
                border:        `1px solid ${c.border}`,
                borderTop:     `3px solid ${c.accentTop}`,
                borderRadius:  12, padding: '16px 18px',
                cursor:        'pointer', textAlign: 'start',
                display:       'flex', flexDirection: 'column', gap: 5,
                transition:    'box-shadow .15s, transform .15s',
                width:         '100%',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.boxShadow = '0 4px 16px rgba(15,31,61,.12)';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: 18 }}>{c.icon}</span>
                {count === 0 && (
                  <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 8, background: '#f1f5f9', color: '#94a3b8', fontWeight: 600 }}>
                    {isAr ? 'ÙØ§Ø±Øº' : 'Empty'}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: c.color, lineHeight: 1, marginTop: 2 }}>
                {count}
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: c.color }}>
                {isAr ? c.ar : c.en}
              </div>
              {count > 0 && (
                <div style={{ fontSize: 11, color: `${c.color}99` }}>
                  {active} {isAr ? 'Ù†Ø´Ø·' : 'active'}
                </div>
              )}
            </button>
          );
        })}

        {/* Source breakdown card */}
        <SourceBreakdownCard counts={counts} isAr={isAr} />
      </div>
    </div>
  );
}

// â”€â”€â”€ Section Header â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function SectionHead({ isAr, total }: { isAr: boolean; total?: number }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
        {isAr ? 'ðŸ“‚ ØªØµÙ†ÙŠÙ Ø§Ù„Ù…Ø´Ø§Ø±ÙŠØ¹' : 'ðŸ“‚ Project Classification'}
      </h2>
      {total !== undefined && (
        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#94a3b8' }}>
          {isAr
            ? `${total} Ù…Ø´Ø±ÙˆØ¹ Ù†Ø´Ø· â€” Ù…ØµÙ†ÙŽÙ‘Ù Ø­Ø³Ø¨ Ø§Ù„Ù†ÙˆØ¹`
            : `${total} active project${total !== 1 ? 's' : ''} â€” classified by type`}
        </p>
      )}
    </div>
  );
}

// â”€â”€â”€ Source Breakdown Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function SourceBreakdownCard({ counts, isAr }: { counts: ClassificationCounts; isAr: boolean }) {
  const { manual, import: imp, seed, other } = counts.sourceBreakdown;
  const total = counts.total;

  const rows = [
    { labelAr: 'ÙŠØ¯ÙˆÙŠ',       labelEn: 'Manual',   count: manual, color: '#6366f1' },
    { labelAr: 'Ù…Ø³ØªÙˆØ±Ø¯',     labelEn: 'Imported',  count: imp,    color: '#0ea5e9' },
    { labelAr: 'Ø¨ÙŠØ§Ù†Ø§Øª Ø£ÙˆÙ„ÙŠØ©',labelEn: 'Seed',     count: seed,   color: '#8b5cf6' },
    { labelAr: 'Ø£Ø®Ø±Ù‰',       labelEn: 'Other',     count: other,  color: '#94a3b8' },
  ].filter(r => r.count > 0);

  return (
    <div style={{
      background:   'var(--color-bg-card, #fff)',
      border:       '1px solid var(--color-border, #e2e8f0)',
      borderTop:    '3px solid #94a3b8',
      borderRadius: 12, padding: '16px 18px',
      display:      'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 16 }}>ðŸ”—</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-navy)' }}>
          {isAr ? 'Ù…ØµØ¯Ø± Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª' : 'Data Source'}
        </span>
      </div>

      {total === 0 ? (
        <span style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
          {isAr ? 'Ù„Ø§ ØªÙˆØ¬Ø¯ Ù…Ø´Ø§Ø±ÙŠØ¹ Ø¨Ø¹Ø¯' : 'No projects yet'}
        </span>
      ) : rows.length === 0 ? (
        <span style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
          {isAr ? 'ØºÙŠØ± Ù…Ø­Ø¯Ø¯' : 'Unspecified'}
        </span>
      ) : (
        rows.map(r => (
          <div key={r.labelEn} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: r.color, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#374151', flex: 1 }}>
              {isAr ? r.labelAr : r.labelEn}
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: r.color }}>{r.count}</span>
            <span style={{ fontSize: 10, color: '#94a3b8' }}>
              ({total > 0 ? Math.round((r.count / total) * 100) : 0}%)
            </span>
          </div>
        ))
      )}
    </div>
  );
}

