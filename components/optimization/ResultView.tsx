'use client';

/**
 * A verified result, as a director reads it. Every number is the result's or
 * the snapshot's; the written explanation, when there is one, sits apart and is
 * never read for values.
 */
import React from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleAlert, Info, XCircle } from 'lucide-react';
import type { OptimizationRun } from '@/lib/optimization/types';
import {
  bindingSentence, candidateValue, checkLabel, costOf, diagnosticSentence, reasonSentence, SOLVER_BANNER,
  type Infeasible, type NotSelected, type Solved,
} from '@/lib/optimization/view';
import {
  Alert, Card, CardHead, DataTable, EmptyState, Legend, StackedBar, StatStrip, fmtDate, fmtNum, type Column, type Lang,
} from '@/components/nq';
import { Ref, moneyIn, type ProjectLabel } from './common';

type Labels = (projectId: string) => ProjectLabel;

function ProjectCell({ id, labels }: { id: string; labels: Labels }) {
  const p = labels(id);
  return (
    <div className="min-w-[180px]">
      {p.gone ? <span className="font-medium">{p.name}</span>
        : <Link href={`/projects/${encodeURIComponent(id)}`} onClick={e => e.stopPropagation()} className="font-medium hover:text-brand line-clamp-1">{p.name}</Link>}
      <div className="text-[11.5px]"><Ref>{p.ref}</Ref></div>
    </div>
  );
}

export function SolverBanner({ status, lang, objective, bound }: { status: 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE'; lang: Lang; objective?: number | null; bound?: number | null }) {
  const b = SOLVER_BANNER[status];
  const gap = objective !== null && objective !== undefined && bound !== null && bound !== undefined ? bound - objective : null;
  return (
    <Alert tone={b.tone} icon={b.tone === 'ok' ? <CheckCircle2 className="size-4" /> : b.tone === 'warn' ? <CircleAlert className="size-4" /> : <XCircle className="size-4" />} className="mb-4">
      <div className="font-semibold text-[14px] text-ink">{b.title[lang]}</div>
      <div className="mt-0.5">{b.body[lang]}</div>
      {status === 'FEASIBLE' && gap !== null && (
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-ink-2">
          <span>{lang === 'ar' ? 'قيمة الهدف' : 'Objective'}: <bdi dir="ltr" className="num font-medium">{fmtNum(objective, lang)}</bdi></span>
          <span>{lang === 'ar' ? 'أعلى حد ممكن' : 'Best bound'}: <bdi dir="ltr" className="num font-medium">{fmtNum(bound, lang)}</bdi></span>
          <span>{lang === 'ar' ? 'الفجوة (بوحدات الهدف)' : 'Gap (objective units)'}: <bdi dir="ltr" className="num font-medium">{fmtNum(gap, lang)}</bdi></span>
        </div>
      )}
    </Alert>
  );
}

export function ResultView({ run, result, labels, lang }: { run: OptimizationRun; result: Solved; labels: Labels; lang: Lang }) {
  const isAr = lang === 'ar';
  const snapshot = run.snapshot!;
  const money = moneyIn(snapshot.currency, lang);
  const num = (n: number) => fmtNum(n, lang);
  const nameOf = (id: string) => labels(id).name;
  const b = result.budget;

  const selectedCols: Column<string>[] = [
    { key: 'p', header: isAr ? 'المشروع' : 'Project', sort: id => labels(id).ref, cell: id => <ProjectCell id={id} labels={labels} /> },
    { key: 'cost', header: isAr ? 'التكلفة' : 'Cost', sort: id => costOf(snapshot, id) ?? 0, cell: id => <span className="num">{money(costOf(snapshot, id))}</span> },
    { key: 'value', header: isAr ? 'القيمة' : 'Value', hideBelow: 'md', sort: id => candidateValue(snapshot, id) ?? 0, cell: id => { const v = candidateValue(snapshot, id); return <span className="num">{v === null ? '—' : num(v)}</span>; } },
  ];
  const notSelectedCols: Column<NotSelected>[] = [
    { key: 'p', header: isAr ? 'المشروع' : 'Project', sort: n => labels(n.projectId).ref, cell: n => <ProjectCell id={n.projectId} labels={labels} /> },
    { key: 'cost', header: isAr ? 'التكلفة' : 'Cost', sort: n => costOf(snapshot, n.projectId) ?? 0, cell: n => <span className="num">{money(costOf(snapshot, n.projectId))}</span> },
    { key: 'value', header: isAr ? 'القيمة' : 'Value', hideBelow: 'md', cell: n => { const v = candidateValue(snapshot, n.projectId); return <span className="num">{v === null ? '—' : num(v)}</span>; } },
    { key: 'why', header: isAr ? 'سبب عدم الاختيار' : 'Why it was not selected', cell: n => <span className="text-ink-2">{reasonSentence(n, nameOf, num)[lang]}</span> },
  ];

  const parts = [
    { value: b.committed ?? 0, label: isAr ? 'التزامات قائمة' : 'Commitments', color: 'rgb(var(--ink-3))' },
    { value: b.selected ?? 0, label: isAr ? 'المشاريع المختارة' : 'Selected', color: 'rgb(var(--brand))' },
    { value: b.slack ?? 0, label: isAr ? 'المتبقي' : 'Left over', color: 'rgb(var(--accent))' },
  ];

  return (
    <>
      <SolverBanner status={result.solverStatus} lang={lang} objective={result.objectiveValue} bound={result.bestBound} />

      <Card className="mb-4">
        <CardHead title={isAr ? 'الميزانية' : 'Budget'} />
        <StatStrip items={[
          { label: isAr ? 'السقف' : 'Cap', value: money(b.cap) },
          { label: isAr ? 'الالتزامات' : 'Committed', value: money(b.committed) },
          { label: isAr ? 'المختارة' : 'Selected', value: money(b.selected) },
          { label: isAr ? 'المتبقي' : 'Left', value: money(b.slack) },
        ]} />
        {b.cap !== null && b.cap > 0 && <StackedBar className="mt-4" height={14} showPct={false} segments={parts} />}
        <Legend className="mt-2" items={parts.map(p => ({ label: p.label, color: p.color }))} />
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-[13px] text-ink-2">
          <span>{isAr ? 'قيمة الهدف' : 'Objective'}: <bdi dir="ltr" className="num font-medium text-ink">{result.objectiveValue === null ? '—' : num(result.objectiveValue)}</bdi></span>
          <span>{isAr ? 'أقصى ما يمكن بلوغه لو اختير الجميع' : 'If every candidate were chosen'}: <bdi dir="ltr" className="num font-medium text-ink">{result.maxAttainable === null ? '—' : num(result.maxAttainable)}</bdi></span>
        </div>
      </Card>

      <Card className="mb-4">
        <CardHead title={isAr ? 'المشاريع المختارة' : 'Selected'} subtitle={lang === 'ar' ? `${num(result.selected.length)} من ${num(snapshot.candidates.length)} مرشحين` : `${num(result.selected.length)} of ${num(snapshot.candidates.length)} candidates`} />
        <DataTable lang={lang} rows={result.selected} columns={selectedCols} rowKey={id => id}
          empty={<EmptyState lang={lang} compact title={isAr ? 'لم يُختر أي مشروع' : 'No project was selected'} />} />
      </Card>

      <Card className="mb-4">
        <CardHead title={isAr ? 'غير المختارة' : 'Not selected'} />
        <DataTable lang={lang} rows={result.notSelected} columns={notSelectedCols} rowKey={n => n.projectId}
          empty={<EmptyState lang={lang} compact title={isAr ? 'اختيرت كل المشاريع المرشحة' : 'Every candidate was selected'} />} />
      </Card>

      {result.binding.length > 0 && (
        <Card className="mb-4">
          <CardHead title={isAr ? 'القيود المحكِمة' : 'Binding constraints'} />
          <ul className="space-y-1.5 text-[13px] text-ink-2">{result.binding.map(c => <li key={c}>{bindingSentence(c)[lang]}</li>)}</ul>
        </Card>
      )}

      <Card className="mb-4">
        <CardHead title={isAr ? 'التحقق' : 'Verification'} subtitle={isAr ? 'أعاد المحرك حساب الاختيار، ثم أعاده نسق PMO على لقطة البيانات.' : 'The engine rechecked the selection, and so did Nasaq PMO against the snapshot.'} />
        <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
          {result.checks.map(c => (
            <li key={c.name} className="flex items-center gap-2">
              {c.passed ? <CheckCircle2 className="size-4 text-ok shrink-0" /> : <XCircle className="size-4 text-bad shrink-0" />}
              <span className="text-ink-2">{checkLabel(c.name)[lang]}</span>
            </li>
          ))}
        </ul>
      </Card>

      {result.explanation && (
        <Card tone="soft" className="mb-4">
          <CardHead icon={<Info className="size-4" />} title={isAr ? 'شرح مكتوب آليًا' : 'Generated explanation'} />
          <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{result.explanation}</p>
          <p className="text-[11.5px] text-ink-3 mt-3">
            {isAr ? 'نص مولَّد لا يُقرأ منه أي رقم. إن اختلف عن الجداول أعلاه فالجداول هي الصحيحة.' : 'Generated text; no number is read from it. If it disagrees with the tables above, the tables are right.'}
          </p>
        </Card>
      )}

      <SnapshotInfo run={run} lang={lang} />
    </>
  );
}

export function InfeasibleView({ run, result, labels, lang }: { run: OptimizationRun; result: Infeasible; labels: Labels; lang: Lang }) {
  const money = moneyIn(run.snapshot?.currency, lang);
  const num = (n: number) => fmtNum(n, lang);
  return (
    <>
      <SolverBanner status="INFEASIBLE" lang={lang} />
      <Card className="mb-4">
        <CardHead title={lang === 'ar' ? 'لماذا لا توجد خطة' : 'Why there is no plan'} />
        <ul className="space-y-2 text-[13px] text-ink-2 list-disc ps-5">
          {result.diagnostics.map((d, i) => <li key={i}>{diagnosticSentence(d, id => labels(id).name, minor => money(minor), num)[lang]}</li>)}
        </ul>
      </Card>
      <SnapshotInfo run={run} lang={lang} />
    </>
  );
}

/** What the run was built from. Collapsed, read-only. */
export function SnapshotInfo({ run, lang }: { run: OptimizationRun; lang: Lang }) {
  if (!run.snapshot) return null;
  const isAr = lang === 'ar';
  return (
    <details className="rounded-card border border-line/70 bg-surface p-5 mb-4">
      <summary className="cursor-pointer text-[14px] font-semibold">{isAr ? 'لقطة البيانات والإعدادات' : 'Snapshot and inputs'}</summary>
      <dl className="mt-4 grid sm:grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-[13px]">
        <dt className="text-ink-3">{isAr ? 'بصمة اللقطة' : 'Snapshot hash'}</dt>
        <dd><bdi dir="ltr" className="num break-all text-ink-2">{run.snapshotHash}</bdi></dd>
        {run.resultHash && <><dt className="text-ink-3">{isAr ? 'بصمة النتيجة' : 'Result hash'}</dt><dd><bdi dir="ltr" className="num break-all text-ink-2">{run.resultHash}</bdi></dd></>}
        <dt className="text-ink-3">{isAr ? 'وقت الإرسال' : 'Sent'}</dt>
        <dd className="num text-ink-2">{fmtDate(run.requestedAt, lang, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd>
        <dt className="text-ink-3">{isAr ? 'طالب التشغيل' : 'Requested by'}</dt>
        <dd className="text-ink-2">{run.requestedByName || '—'}</dd>
        <dt className="text-ink-3">{isAr ? 'مهلة المحرك' : 'Solver time limit'}</dt>
        <dd className="num text-ink-2">{run.snapshot.solver.time_limit_s} {isAr ? 'ث' : 's'}</dd>
        <dt className="text-ink-3">{isAr ? 'الإعدادات' : 'Inputs'}</dt>
        <dd><pre dir="ltr" className="text-[11.5px] bg-surface-2 rounded-xl p-3 overflow-x-auto">{JSON.stringify(run.inputs, null, 2)}</pre></dd>
      </dl>
    </details>
  );
}
