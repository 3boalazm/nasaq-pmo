'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { fetchObjectives } from '@/lib/services/pmoServices';
import type { StrategicObjective } from '@/lib/types';

const PAGE_TITLE = { ar: 'الاستراتيجية والأهداف', en: 'Strategy & Objectives' };

type PageState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; objectives: StrategicObjective[] };

const STATUS_LABELS: Record<string, { ar: string; color: string; bg: string }> = {
  active:    { ar: 'نشط',    color: '#059669', bg: '#d1fae5' },
  draft:     { ar: 'مسودة',  color: '#9ca3af', bg: '#f3f4f6' },
  review:    { ar: 'مراجعة', color: '#d97706', bg: '#fef3c7' },
  achieved:  { ar: 'محقق',  color: '#2563eb', bg: '#dbeafe' },
  cancelled: { ar: 'ملغي',  color: '#dc2626', bg: '#fee2e2' },
};

const OBJ_COLORS = ['#2d5aff', '#059669', '#8b5cf6', '#c9983a', '#10b981'];

export default function StrategyPage() {
  const { profile, locale } = useAuth();
  const [state, setState] = useState<PageState>({ status: 'loading' });

  useEffect(() => {
    if (!profile?.orgId) return;
    setState({ status: 'loading' });
    fetchObjectives(profile.orgId)
      .then(objectives => {
        setState(objectives.length === 0
          ? { status: 'empty' }
          : { status: 'data', objectives });
      })
      .catch(err => setState({ status: 'error', message: err?.message ?? 'Error' }));
  }, [profile?.orgId]);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {state.status === 'loading' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {[1, 2, 3, 4].map(i => (
              <div key={i} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 22, height: 160 }} />
            ))}
          </div>
        )}

        {state.status === 'empty' && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--color-text-muted)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              {locale === 'ar' ? 'لا توجد أهداف استراتيجية بعد' : 'No strategic objectives yet'}
            </div>
            <div style={{ fontSize: 13 }}>
              {locale === 'ar' ? 'أضف أهدافك الاستراتيجية لتبدأ' : 'Add your strategic objectives to get started'}
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 12, padding: '16px 20px', color: '#991b1b' }}>
            <strong>{locale === 'ar' ? 'خطأ: ' : 'Error: '}</strong>{state.message}
          </div>
        )}

        {state.status === 'data' && (() => {
          const { objectives } = state;
          const totalWeight = objectives.reduce((s, o) => s + o.weight, 0);

          return (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>
                    {locale === 'ar' ? 'الأهداف الاستراتيجية' : 'Strategic Objectives'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 3 }}>
                    {objectives.length} {locale === 'ar' ? 'أهداف' : 'objectives'} ·{' '}
                    {locale === 'ar' ? 'مجموع الأوزان:' : 'Total weight:'} {(totalWeight * 100).toFixed(0)}%
                  </div>
                </div>
                <button style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 14px', background: 'var(--color-navy)', color: '#fff', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit' }}>
                  + {locale === 'ar' ? 'إضافة هدف' : 'Add Objective'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                {objectives.map((obj, idx) => {
                  const color = OBJ_COLORS[idx % OBJ_COLORS.length];
                  const st = STATUS_LABELS[obj.status] ?? STATUS_LABELS.active;
                  return (
                    <div key={obj.id} style={{
                      background: 'var(--color-bg-card)', border: '1px solid var(--color-border)',
                      borderRadius: 14, padding: 20, borderRight: `3px solid ${color}`,
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div>
                          <div style={{ fontSize: 10, fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-text-muted)' }}>{obj.ref}</div>
                          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
                            {locale === 'ar' ? obj.name.ar : obj.name.en}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 3 }}>
                            {locale === 'ar' ? obj.kpi.ar : obj.kpi.en}
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                          <span style={{ background: `${color}18`, color, borderRadius: 99, padding: '2px 9px', fontSize: 10, fontWeight: 700 }}>
                            {locale === 'ar' ? 'وزن:' : 'Weight:'} {(obj.weight * 100).toFixed(0)}%
                          </span>
                          <span style={{ background: st.bg, color: st.color, borderRadius: 99, padding: '2px 9px', fontSize: 10, fontWeight: 600 }}>
                            {st.ar}
                          </span>
                        </div>
                      </div>
                      {obj.target2030 && (
                        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 10 }}>
                          {locale === 'ar' ? 'مستهدف 2030:' : 'Target 2030:'} <strong style={{ color }}>{obj.target2030}</strong>
                        </div>
                      )}
                      <div style={{ height: 5, background: '#f0f4f8', borderRadius: 3 }}>
                        <div style={{ height: '100%', width: `${(obj.weight / Math.max(totalWeight, 1)) * 100}%`, background: color, borderRadius: 3 }} />
                      </div>
                      {obj.description && (
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 10, lineHeight: 1.6 }}>
                          {locale === 'ar' ? obj.description.ar : obj.description.en}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Weight distribution bar */}
              <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
                  {locale === 'ar' ? 'توزيع الأوزان الاستراتيجية' : 'Strategic Weight Distribution'}
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2, marginBottom: 12 }}>
                  {objectives.map((o, i) => (
                    <div key={o.id} style={{ width: `${(o.weight / Math.max(totalWeight, 1)) * 100}%`, background: OBJ_COLORS[i % OBJ_COLORS.length], borderRadius: 4, minWidth: 2 }} />
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '6px 16px', flexWrap: 'wrap' }}>
                  {objectives.map((o, i) => (
                    <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: OBJ_COLORS[i % OBJ_COLORS.length] }} />
                      <span>{locale === 'ar' ? o.name.ar : o.name.en}</span>
                      <strong style={{ color: OBJ_COLORS[i % OBJ_COLORS.length] }}>{(o.weight * 100).toFixed(0)}%</strong>
                    </div>
                  ))}
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </AppShell>
  );
}
