'use client';

/**
 * Strategy & objectives — UI v2. Refs 2 (ruler bars: progress on a tick
 * ruler) and 14 (ring pills as objective indices). See docs/ui-v2/references.md.
 */

import React from 'react';
import { Plus, Target, Scale, Gauge as GaugeIcon, Trophy, Flag } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import { fetchObjectives } from '@/lib/services/pmoServices';
import type { StrategicObjective } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, StatusChip, Stagger, Rise, KpiCard, RingPill, RulerBar,
  StackedBar, Legend, ProgressRow, EmptyState, ErrorState, PageSkeleton,
  GOAL_STATUS, C, tx, fmtNum, useLoad, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'الاستراتيجية والأهداف', en: 'Strategy & objectives' };

const OBJ_COLORS = [C.brand, C.info, C.violet, C.warn, C.ok];

const PERSPECTIVE: Record<string, { ar: string; en: string }> = {
  financial: { ar: 'المنظور المالي', en: 'Financial' },
  customer:  { ar: 'منظور المستفيد', en: 'Customer' },
  internal:  { ar: 'العمليات الداخلية', en: 'Internal process' },
  learning:  { ar: 'التعلم والنمو', en: 'Learning & growth' },
};

export default function StrategyPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId ? () => fetchObjectives(profile.orgId) : null, [profile?.orgId]);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {state.status === 'loading' && <PageSkeleton />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <StrategyView objectives={state.data} lang={lang} />}
    </AppShell>
  );
}

function StrategyView({ objectives, lang }: { objectives: StrategicObjective[]; lang: Lang }) {
  const isAr = lang === 'ar';
  const totalWeight = objectives.reduce((s, o) => s + o.weight, 0);
  const progressOf = (o: StrategicObjective) => Math.max(0, Math.min(100, o.progressPercentage ?? 0));
  const avgProgress = objectives.length ? Math.round(objectives.reduce((s, o) => s + progressOf(o), 0) / objectives.length) : 0;
  const achieved = objectives.filter(o => o.status === 'achieved').length;
  const heaviest = objectives.reduce<StrategicObjective | null>((m, o) => (!m || o.weight > m.weight ? o : m), null);

  const header = (
    <PageHeader
      title={isAr ? 'الأهداف الاستراتيجية' : 'Strategic objectives'}
      subtitle={objectives.length
        ? (isAr
          ? `${fmtNum(objectives.length, lang)} أهداف · مجموع الأوزان ${fmtNum(Math.round(totalWeight * 100), lang)}%`
          : `${objectives.length} objectives · total weight ${(totalWeight * 100).toFixed(0)}%`)
        : (isAr ? 'الأهداف التي تقيس عليها المنظمة أثر مشاريعها.' : 'The objectives the organization measures its projects against.')}
      actions={<Button icon={<Plus className="size-4" />}>{isAr ? 'إضافة هدف' : 'Add objective'}</Button>}
    />
  );

  if (objectives.length === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState lang={lang} icon={<Target className="size-6" />}
            title={isAr ? 'لا توجد أهداف استراتيجية بعد' : 'No strategic objectives yet'}
            body={isAr ? 'أضف أهدافك الاستراتيجية لتبدأ في ربط المشاريع بها وقياس أثرها.' : 'Add your strategic objectives to start linking projects and measuring their impact.'} />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}

      {/* KPIs */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? 'الأهداف' : 'Objectives'} value={objectives.length} icon={<Target className="size-4" />}
          hint={heaviest ? (isAr ? `الأعلى وزنًا: ${tx(heaviest.name, lang)}` : `Heaviest: ${tx(heaviest.name, lang)}`) : undefined} />
        <KpiCard label={isAr ? 'مجموع الأوزان' : 'Total weight'} value={Math.round(totalWeight * 100)} unit="%" icon={<Scale className="size-4" />}
          hint={Math.round(totalWeight * 100) === 100 ? (isAr ? 'التوزيع مكتمل' : 'Fully allocated') : (isAr ? 'المجموع لا يساوي ١٠٠%' : 'Does not add up to 100%')} />
        <KpiCard label={isAr ? 'متوسط التقدم' : 'Average progress'} value={avgProgress} unit="%" icon={<GaugeIcon className="size-4" />} />
        <KpiCard label={isAr ? 'أهداف متحققة' : 'Achieved'} value={achieved} icon={<Trophy className="size-4" />} />
      </Stagger>

      {/* Indices (ref 14) */}
      <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-5">
        {objectives.map(o => (
          <Rise key={o.id}>
            <RingPill value={progressOf(o)} title={tx(o.name, lang)} sub={tx(o.kpi, lang)} dark={o.id === heaviest?.id} />
          </Rise>
        ))}
      </Stagger>

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
        {/* Progress rulers (ref 2) */}
        <Rise className="xl:col-span-7">
          <Card className="h-full">
            <CardHead title={isAr ? 'التقدم نحو المستهدف' : 'Progress to target'} subtitle={isAr ? 'نسبة الإنجاز لكل هدف على مسطرة من ٠ إلى ١٠٠%' : 'Completion of each objective on a 0–100% ruler'} />
            <div className="space-y-5">
              {objectives.map(o => (
                <RulerBar key={o.id} label={tx(o.name, lang)} value={progressOf(o)}
                  right={o.target2030 ? `${Math.round(progressOf(o))}% · ${isAr ? 'مستهدف ٢٠٣٠' : '2030'}: ${o.target2030}` : undefined} />
              ))}
            </div>
          </Card>
        </Rise>

        {/* Weight distribution */}
        <Rise className="xl:col-span-5">
          <Card tone="night" className="h-full">
            <CardHead title={isAr ? 'توزيع الأوزان الاستراتيجية' : 'Strategic weight distribution'} subtitle={isAr ? 'حصة كل هدف من الوزن الكلي' : 'Each objective’s share of the total weight'} />
            <StackedBar segments={objectives.map((o, i) => ({ value: o.weight, color: OBJ_COLORS[i % OBJ_COLORS.length], label: tx(o.name, lang) }))} />
            <Legend className="mt-5 text-white/80 [&_.text-ink]:text-white" items={objectives.map((o, i) => ({
              label: tx(o.name, lang), color: OBJ_COLORS[i % OBJ_COLORS.length], value: `${(o.weight * 100).toFixed(0)}%`,
            }))} />
          </Card>
        </Rise>
      </Stagger>

      {/* Objective cards */}
      <Stagger className="grid md:grid-cols-2 gap-4">
        {objectives.map((obj, idx) => {
          const color = OBJ_COLORS[idx % OBJ_COLORS.length];
          return (
            <Rise key={obj.id}>
              <Card className="h-full">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="num text-[11px] text-ink-3">{obj.ref}</div>
                    <h3 className="text-[15px] font-semibold mt-1 leading-snug">{tx(obj.name, lang)}</h3>
                    <div className="text-[12px] text-ink-3 mt-1">{tx(obj.kpi, lang)}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <Chip tone="brand" size="xs">{isAr ? 'الوزن' : 'Weight'} <span className="num">{(obj.weight * 100).toFixed(0)}%</span></Chip>
                    <StatusChip map={GOAL_STATUS} value={obj.status} lang={lang} size="xs" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {obj.perspectiveLayer && PERSPECTIVE[obj.perspectiveLayer] && <Chip size="xs">{PERSPECTIVE[obj.perspectiveLayer][lang]}</Chip>}
                  {obj.target2030 && (
                    <Chip tone="accent" size="xs" icon={<Flag className="size-3" />}>{isAr ? 'مستهدف ٢٠٣٠:' : 'Target 2030:'} {obj.target2030}</Chip>
                  )}
                </div>

                <ProgressRow className="mt-4" label={isAr ? 'الحصة من الوزن الكلي' : 'Share of total weight'}
                  value={obj.weight} max={Math.max(totalWeight, 1)} color={color} />

                {obj.description && (
                  <p className="text-[12.5px] text-ink-3 mt-4 leading-relaxed">{tx(obj.description, lang)}</p>
                )}
              </Card>
            </Rise>
          );
        })}
      </Stagger>
    </>
  );
}
