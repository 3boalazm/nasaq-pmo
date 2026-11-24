'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useLang, type Lang } from '@/lib/hooks/useLang';
import RoadmapTimelineHeader from '@/components/roadmap/RoadmapTimelineHeader';
import RoadmapItemRow, { type RoadmapItem } from '@/components/roadmap/RoadmapItemRow';
import RoadmapStatusBadge, { STATUS_META, STATUS_BAR_COLOR } from '@/components/roadmap/RoadmapStatusBadge';

/* ─── Page title ─────────────────────────────────────────────────── */
const PAGE_TITLE = { ar: 'الخارطة الزمنية', en: 'Project Roadmap' };

/* ─── Quarters ───────────────────────────────────────────────────── */
const QUARTERS = [
  'Q1 2025','Q2 2025','Q3 2025','Q4 2025',
  'Q1 2026','Q2 2026','Q3 2026','Q4 2026',
];

/* Approximate current quarter index */
const now         = new Date();
const currentYear = now.getFullYear();
const currentQ    = Math.floor(now.getMonth() / 3) + 1;
const CURRENT_QTR_IDX = QUARTERS.findIndex(
  q => q === `Q${currentQ} ${currentYear}`
);

/* ─── Demo data ──────────────────────────────────────────────────── */
const PROJECTS: RoadmapItem[] = [
  { id:'P01', name:'منصة الخدمات الرقمية الموحدة', start:0, end:5, status:'active',    color:'#3b82f6', completion:72  },
  { id:'P02', name:'نظام إدارة الهوية الرقمية',    start:1, end:4, status:'active',    color:'#8b5cf6', completion:45  },
  { id:'P03', name:'بوابة الحوكمة الإلكترونية',    start:0, end:2, status:'completed', color:'#10b981', completion:100 },
  { id:'P04', name:'تحليل البيانات الحكومية',       start:2, end:6, status:'delayed',   color:'#ef4444', completion:30  },
  { id:'P05', name:'نظام إدارة الموارد البشرية',   start:1, end:3, status:'on_hold',   color:'#f59e0b', completion:60  },
  { id:'P06', name:'تكامل الأنظمة المالية',        start:3, end:7, status:'planned',   color:'#9ca3af', completion:20  },
];

/* ─── Bilingual copy ─────────────────────────────────────────────── */
const copy = {
  ar: {
    viewGantt:    '📊 جانت',
    viewList:     '📋 قائمة',
    colProject:   'المشروع',
    thId:         'المعرف',
    thProject:    'المشروع',
    thStart:      'البداية',
    thEnd:        'النهاية',
    thDuration:   'المدة (أرباع)',
    thStatus:     'الحالة',
    thCompletion: 'الإنجاز',
    totalProj:    (n: number) => `${n} مشاريع`,
    activeProj:   (n: number) => `${n} نشط`,
    completedProj:(n: number) => `${n} مكتمل`,
    delayedProj:  (n: number) => `${n} متأخر`,
    emptyState:   'لا توجد مشاريع لعرضها',
    legend:       'الدلالات',
    timeline:     '2025 — 2026',
  },
  en: {
    viewGantt:    '📊 Gantt',
    viewList:     '📋 List',
    colProject:   'Project',
    thId:         'ID',
    thProject:    'Project',
    thStart:      'Start',
    thEnd:        'End',
    thDuration:   'Duration (Qtrs)',
    thStatus:     'Status',
    thCompletion: 'Completion',
    totalProj:    (n: number) => `${n} projects`,
    activeProj:   (n: number) => `${n} active`,
    completedProj:(n: number) => `${n} completed`,
    delayedProj:  (n: number) => `${n} delayed`,
    emptyState:   'No projects to display',
    legend:       'Legend',
    timeline:     '2025 — 2026',
  },
} as const;


/* ─── Stat card ──────────────────────────────────────────────────── */
function StatChip({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div style={{
      display:     'flex',
      alignItems:  'center',
      gap:         8,
      padding:     '6px 14px',
      borderRadius: 99,
      background:  `${color}12`,
      border:      `1px solid ${color}30`,
    }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ fontSize: 12, fontWeight: 700, color }}>
        {value}
      </span>
      <span style={{ fontSize: 12, color: 'var(--color-text-muted, #9ca3af)', fontWeight: 500 }}>
        {label}
      </span>
    </div>
  );
}

/* ─── Page ───────────────────────────────────────────────────────── */
const NAME_COL_W = 260;

export default function RoadmapPage() {
  const [view, setView] = useState<'gantt' | 'list'>('gantt');
  const lang = useLang();

  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const t   = copy[lang];

  /* Stats */
  const activeCount    = PROJECTS.filter(p => p.status === 'active').length;
  const completedCount = PROJECTS.filter(p => p.status === 'completed').length;
  const delayedCount   = PROJECTS.filter(p => p.status === 'delayed').length;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>

        {/* ── Top bar ── */}
        <div style={{
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
          flexWrap:       'wrap',
          gap:            12,
        }}>

          {/* Stats chips */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            <StatChip label={t.totalProj(PROJECTS.length).replace(/\d+\s*/, '')} value={PROJECTS.length}   color="#6366f1" />
            <StatChip label={t.activeProj(activeCount).replace(/\d+\s*/, '')}    value={activeCount}       color="#3b82f6" />
            <StatChip label={t.completedProj(completedCount).replace(/\d+\s*/, '')} value={completedCount} color="#10b981" />
            {delayedCount > 0 && (
              <StatChip label={t.delayedProj(delayedCount).replace(/\d+\s*/, '')} value={delayedCount}    color="#ef4444" />
            )}
            <span style={{
              fontSize:   12,
              fontWeight: 600,
              color:      'var(--color-text-muted, #9ca3af)',
              alignSelf:  'center',
              padding:    '0 4px',
            }}>
              · {t.timeline}
            </span>
          </div>

          {/* View toggle */}
          <div style={{
            display:      'flex',
            gap:          4,
            background:   'var(--color-background-secondary, #f8fafc)',
            border:       '1px solid var(--color-border, #e5e7eb)',
            borderRadius: 10,
            padding:      4,
          }}>
            {(['gantt', 'list'] as const).map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{
                  padding:      '6px 16px',
                  borderRadius: 7,
                  border:       'none',
                  cursor:       'pointer',
                  fontSize:     13,
                  fontWeight:   600,
                  transition:   'all 0.15s',
                  background:   view === v ? '#fff' : 'transparent',
                  color:        view === v ? '#1d4ed8' : 'var(--color-text-muted, #6b7280)',
                  boxShadow:    view === v ? '0 1px 4px rgba(0,0,0,0.10)' : 'none',
                }}
              >
                {v === 'gantt' ? t.viewGantt : t.viewList}
              </button>
            ))}
          </div>
        </div>

        {/* ── Gantt view ── */}
        {view === 'gantt' && (
          <div style={{
            background:   '#fff',
            border:       '1px solid var(--color-border, #e5e7eb)',
            borderRadius: 16,
            boxShadow:    '0 1px 8px rgba(0,0,0,0.06)',
            overflow:     'hidden',
          }}>

            {/* Card header */}
            <div style={{
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'space-between',
              padding:        '16px 20px 12px',
              borderBottom:   '1px solid var(--color-border, #f0f0f0)',
            }}>
              <span style={{ fontSize:14, fontWeight:700, color:'var(--color-text-primary, #111)' }}>
                {PAGE_TITLE[lang]}
              </span>
              <span style={{ fontSize:12, color:'var(--color-text-muted)', fontWeight:500 }}>
                {QUARTERS[0]} → {QUARTERS[QUARTERS.length - 1]}
              </span>
            </div>

            {/* Scrollable timeline */}
            <div style={{ overflowX:'auto', padding:'12px 16px 20px' }}>
              <div style={{ minWidth: NAME_COL_W + QUARTERS.length * 88 }}>

                <RoadmapTimelineHeader
                  quarters={QUARTERS}
                  lang={lang}
                  colLabel={t.colProject}
                  nameColW={NAME_COL_W}
                  currentQIdx={CURRENT_QTR_IDX}
                />

                {/* Rows */}
                <div style={{ marginTop:4 }}>
                  {PROJECTS.length === 0 ? (
                    <div style={{
                      textAlign: 'center', padding: '60px 20px',
                      color: 'var(--color-text-muted)', fontSize: 14,
                    }}>
                      {t.emptyState}
                    </div>
                  ) : PROJECTS.map((p, i) => (
                    <RoadmapItemRow
                      key={p.id}
                      item={p}
                      quarters={QUARTERS}
                      lang={lang}
                      nameColW={NAME_COL_W}
                      rowIndex={i}
                    />
                  ))}
                </div>

                {/* Legend */}
                <div style={{
                  display:       'flex',
                  flexWrap:      'wrap',
                  gap:           8,
                  marginTop:     20,
                  paddingTop:    16,
                  borderTop:     '1px solid var(--color-border, #f0f0f0)',
                  alignItems:    'center',
                }}>
                  <span style={{ fontSize:11, fontWeight:600, color:'var(--color-text-muted)', marginInlineEnd:4 }}>
                    {t.legend}
                  </span>
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <div key={k} style={{ display:'flex', alignItems:'center', gap:5, fontSize:11 }}>
                      <span style={{
                        width:8, height:8, borderRadius:3,
                        background: STATUS_BAR_COLOR[k] + '50',
                        border: `1.5px solid ${STATUS_BAR_COLOR[k]}80`,
                        flexShrink: 0,
                      }} />
                      <span style={{ color:'var(--color-text-secondary, #4b5563)', fontWeight:500 }}>
                        {lang === 'ar' ? v.ar : v.en}
                      </span>
                    </div>
                  ))}
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ── List view ── */}
        {view === 'list' && (
          <div style={{
            background:   '#fff',
            border:       '1px solid var(--color-border, #e5e7eb)',
            borderRadius: 16,
            boxShadow:    '0 1px 8px rgba(0,0,0,0.06)',
            overflow:     'hidden',
          }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ borderBottom:'2px solid var(--color-border, #f0f0f0)' }}>
                  {[t.thId, t.thProject, t.thStart, t.thEnd, t.thDuration, t.thStatus, t.thCompletion].map((h, i) => (
                    <th key={i} style={{
                      padding:    '13px 16px',
                      fontSize:   11,
                      fontWeight: 700,
                      color:      'var(--color-text-muted, #6b7280)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      textAlign:  i === 4 ? 'center' : lang === 'ar' ? 'right' : 'left',
                      background: 'var(--color-background-secondary, #f9fafb)',
                      whiteSpace: 'nowrap',
                    }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PROJECTS.map((p, i) => {
                  const barCol = STATUS_BAR_COLOR[p.status] ?? '#9ca3af';
                  const isLast = i === PROJECTS.length - 1;
                  return (
                    <tr key={p.id} style={{
                      borderBottom: isLast ? 'none' : '1px solid var(--color-border, #f0f0f0)',
                      transition:   'background 0.12s',
                    }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(59,130,246,0.03)')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                      {/* ID */}
                      <td style={{ padding:'12px 16px', whiteSpace:'nowrap' }}>
                        <span style={{
                          fontFamily: 'monospace',
                          fontSize:   12,
                          fontWeight: 700,
                          color:      'var(--color-text-muted, #9ca3af)',
                          background: 'var(--color-background-secondary, #f5f5f5)',
                          padding:    '2px 7px',
                          borderRadius: 5,
                        }}>
                          {p.id}
                        </span>
                      </td>

                      {/* Name */}
                      <td style={{ padding:'12px 16px', maxWidth: 280 }}>
                        <div style={{
                          fontSize:     13,
                          fontWeight:   600,
                          color:        'var(--color-text-primary, #111)',
                          overflow:     'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace:   'nowrap',
                          textAlign:    lang === 'ar' ? 'right' : 'left',
                        }}>
                          {p.name}
                        </div>
                      </td>

                      {/* Start */}
                      <td style={{ padding:'12px 16px', fontSize:13, color:'var(--color-text-secondary)', whiteSpace:'nowrap', textAlign: lang === 'ar' ? 'right' : 'left' }}>
                        {QUARTERS[p.start]}
                      </td>

                      {/* End */}
                      <td style={{ padding:'12px 16px', fontSize:13, color:'var(--color-text-secondary)', whiteSpace:'nowrap', textAlign: lang === 'ar' ? 'right' : 'left' }}>
                        {QUARTERS[p.end]}
                      </td>

                      {/* Duration */}
                      <td style={{ padding:'12px 16px', textAlign:'center' }}>
                        <span style={{
                          fontSize:   13,
                          fontWeight: 700,
                          color:      'var(--color-text-primary)',
                          background: 'var(--color-background-secondary, #f5f5f5)',
                          padding:    '3px 10px',
                          borderRadius: 6,
                          display:    'inline-block',
                        }}>
                          {p.end - p.start + 1}
                        </span>
                      </td>

                      {/* Status */}
                      <td style={{ padding:'12px 16px', whiteSpace:'nowrap', textAlign: lang === 'ar' ? 'right' : 'left' }}>
                        <RoadmapStatusBadge status={p.status} lang={lang} />
                      </td>

                      {/* Completion */}
                      <td style={{ padding:'12px 16px', minWidth:130 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:10, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }}>
                          <div style={{
                            flex:         1,
                            height:       6,
                            background:   `${barCol}25`,
                            borderRadius: 99,
                            overflow:     'hidden',
                          }}>
                            <div style={{
                              width:        `${p.completion}%`,
                              height:       '100%',
                              borderRadius: 99,
                              background:   `linear-gradient(90deg, ${barCol}, ${barCol}cc)`,
                              transition:   'width 0.4s ease',
                            }} />
                          </div>
                          <span style={{
                            fontSize:   12,
                            fontWeight: 800,
                            color:      barCol,
                            minWidth:   32,
                            textAlign:  'right',
                          }}>
                            {p.completion}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </div>
    </AppShell>
  );
}
