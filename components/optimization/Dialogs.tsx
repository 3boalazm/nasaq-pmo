'use client';

/**
 * The confirmations: approve or reject, apply, cancel, discard. Each says exactly
 * what will and will not happen, and nothing is done until it is confirmed.
 */
import React, { useEffect, useState } from 'react';
import type { OptimizationRun } from '@/lib/optimization/types';
import type { Solved } from '@/lib/optimization/view';
import { SOLVER_BANNER } from '@/lib/optimization/view';
import { Alert, Button, Chip, Field, Modal, Textarea, fmtNum, type Lang } from '@/components/nq';
import { ApiAlert, moneyIn } from './common';

export type Dialog = 'approve' | 'reject' | 'apply' | 'cancel' | 'discard' | null;

/** How the run's snapshot compares with today's portfolio, as far as it is known. */
export type Freshness =
  | { state: 'checking' }
  | { state: 'failed' }
  | { state: 'checked'; stale: boolean; changes: { projectId: string; change: string }[] };

const isStale = (fresh: Freshness | null) => fresh?.state === 'checked' && fresh.stale;

export function ConfirmModal({ dialog, lang, busy, error, onClose, onConfirm }: {
  dialog: Dialog; lang: Lang; busy: boolean; error: string | null; onClose: () => void; onConfirm: () => void;
}) {
  const isAr = lang === 'ar';
  const open = dialog === 'cancel' || dialog === 'discard';
  const cancel = dialog === 'cancel';
  return (
    <Modal open={open} onOpenChange={v => { if (!v) onClose(); }} size="sm"
      title={cancel ? (isAr ? 'إلغاء التشغيل؟' : 'Cancel this run?') : (isAr ? 'حذف المسودة؟' : 'Discard this draft?')}
      footer={<>
        <Button variant="danger" loading={busy} onClick={onConfirm}>{cancel ? (isAr ? 'إلغاء التشغيل' : 'Cancel the run') : (isAr ? 'حذف المسودة' : 'Discard')}</Button>
        <Button variant="ghost" onClick={onClose}>{isAr ? 'رجوع' : 'Back'}</Button>
      </>}>
      <p className="text-[13.5px] text-ink-2 leading-relaxed">
        {cancel
          ? (isAr ? 'يُوقف المحرك التشغيل ولا تُعرض له نتيجة. لا يتغيّر شيء في المشاريع.' : 'The engine stops the run and no result is shown for it. Nothing changes on any project.')
          : (isAr ? 'تُحذف المسودة، ويبقى أثر الحذف في سجل التدقيق.' : 'The draft is deleted. A record of it stays in the audit trail.')}
      </p>
      <ApiAlert code={error} lang={lang} className="mt-3" />
    </Modal>
  );
}

export function DecisionModal({ dialog, run, result, fresh, lang, busy, error, onClose, onDecide }: {
  dialog: Dialog; run: OptimizationRun; result: Solved | null; fresh: Freshness | null; lang: Lang; busy: boolean; error: string | null;
  onClose: () => void; onDecide: (body: Record<string, unknown>) => void;
}) {
  const isAr = lang === 'ar';
  const approve = dialog === 'approve';
  const open = approve || dialog === 'reject';
  const [rationale, setRationale] = useState('');
  const [ack, setAck] = useState(false);
  useEffect(() => { if (!open) { setRationale(''); setAck(false); } }, [open]);

  if (!result || !run.snapshot) return null;
  const status = result.solverStatus;
  const needsAck = approve && status !== 'OPTIMAL';
  const ready = approve ? !needsAck || ack : rationale.trim().length > 0;
  const money = moneyIn(run.snapshot.currency, lang);

  return (
    <Modal open={open} onOpenChange={v => { if (!v) onClose(); }} size="md"
      title={approve ? (isAr ? 'اعتماد النتيجة' : 'Approve the result') : (isAr ? 'رفض النتيجة' : 'Reject the result')}
      subtitle={approve ? (isAr ? 'الاعتماد لا يغيّر أي مشروع. التطبيق خطوة منفصلة.' : 'Approving changes no project. Applying is a separate step.') : undefined}
      footer={<>
        <Button variant={approve ? 'primary' : 'danger'} disabled={!ready} loading={busy}
          onClick={() => onDecide({ outcome: approve ? 'approved' : 'rejected', resultHash: run.resultHash, rationale, acknowledgedNotOptimal: ack })}>
          {approve ? (isAr ? 'اعتماد' : 'Approve') : (isAr ? 'رفض' : 'Reject')}
        </Button>
        <Button variant="ghost" onClick={onClose}>{isAr ? 'رجوع' : 'Back'}</Button>
      </>}>
      <div className="space-y-4 text-[13.5px]">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={SOLVER_BANNER[status].tone}>{SOLVER_BANNER[status].title[lang]}</Chip>
          <Chip>{isAr ? 'المختارة' : 'Selected'}: <span className="num">{fmtNum(result.selected.length, lang)}</span> {isAr ? 'من' : 'of'} <span className="num">{fmtNum(run.snapshot.candidates.length, lang)}</span></Chip>
          <Chip>{isAr ? 'التكلفة' : 'Cost'}: <span className="num">{money(result.budget.selected)}</span></Chip>
        </div>
        {approve && isStale(fresh) && (
          <Alert tone="warn">{isAr ? 'تغيّرت بيانات المحفظة منذ اللقطة. يمكنك الاعتماد، لكن التطبيق سيُرفض إن بقيت مختلفة.' : 'The portfolio changed since the snapshot. You can approve, but applying will be refused if it is still different.'}</Alert>
        )}
        {approve && fresh?.state === 'failed' && (
          <Alert tone="warn">{isAr ? 'تعذّرت مقارنة المحفظة ببيانات اليوم. يمكنك الاعتماد، والتطبيق يعيد الفحص.' : 'The portfolio could not be compared with today\'s data. You can approve; applying checks again.'}</Alert>
        )}
        {needsAck && (
          <label className="flex items-start gap-2.5 rounded-2xl border border-warn/30 bg-warn/8 p-3 cursor-pointer">
            <input type="checkbox" className="mt-0.5 size-4 accent-[rgb(var(--brand))]" checked={ack} onChange={e => setAck(e.target.checked)} />
            <span>{isAr ? 'أُقرّ بأن هذه الخطة صالحة لكن لم يثبت أنها المثلى، وقد توجد خطة أعلى قيمة.' : 'I acknowledge that this plan is valid but not proven optimal, and a better one may exist.'}</span>
          </label>
        )}
        <Field label={approve ? (isAr ? 'ملاحظة (اختياري)' : 'Note (optional)') : (isAr ? 'سبب الرفض' : 'Reason for rejecting')} required={!approve}>
          <Textarea value={rationale} maxLength={2000} onChange={e => setRationale(e.target.value)} />
        </Field>
        <ApiAlert code={error} lang={lang} />
      </div>
    </Modal>
  );
}

export function ApplyModal({ dialog, run, result, fresh, lang, busy, error, onClose, onApply }: {
  dialog: Dialog; run: OptimizationRun; result: Solved | null; fresh: Freshness | null; lang: Lang; busy: boolean; error: string | null;
  onClose: () => void; onApply: () => void;
}) {
  const isAr = lang === 'ar';
  if (!result || !run.snapshot) return null;
  const selected = result.selected.length;
  const rest = run.snapshot.candidates.length - selected;
  const num = (n: number) => fmtNum(n, lang);
  return (
    <Modal open={dialog === 'apply'} onOpenChange={v => { if (!v) onClose(); }} size="md"
      title={isAr ? 'تطبيق القرار على المشاريع' : 'Apply the decision to the projects'}
      footer={<>
        <Button loading={busy} disabled={fresh?.state === 'checking'} onClick={onApply}>{isAr ? 'تطبيق' : 'Apply'}</Button>
        <Button variant="ghost" onClick={onClose}>{isAr ? 'رجوع' : 'Back'}</Button>
      </>}>
      <div className="space-y-3 text-[13.5px] leading-relaxed">
        <p>{isAr
          ? `يُكتب القرار في حقل القرار على المشاريع المرشحة: «مختار» (${num(selected)}) و«غير مختار» (${num(rest)}).`
          : `The decision is written to the candidate projects' decision field: "selected" (${num(selected)}) and "not selected" (${num(rest)}).`}</p>
        <ul className="list-disc ps-5 text-ink-2 space-y-1">
          <li>{isAr ? 'حالة أي مشروع لا تتغيّر، ولا يُمسّ أي التزام قائم.' : 'No project\'s status changes, and no existing commitment is touched.'}</li>
          <li>{isAr ? 'يُعاد بناء لقطة البيانات الآن. إن اختلفت عن لقطة التشغيل لا يُكتب شيء وتنتهي صلاحية التشغيل.' : 'The snapshot is rebuilt now. If it differs from the run\'s, nothing is written and the run expires.'}</li>
          <li>{isAr ? 'لا تراجع آلي ولا تطبيق جزئي.' : 'There is no automatic undo and no partial apply.'}</li>
        </ul>
        {fresh?.state === 'checking' && <p className="text-ink-3">{isAr ? 'جارٍ مقارنة المحفظة ببيانات اليوم…' : 'Comparing the portfolio with today\'s data…'}</p>}
        {isStale(fresh) && <Alert tone="warn">{isAr ? 'البيانات الحالية تختلف عن اللقطة. التطبيق سيُرفض وتنتهي صلاحية التشغيل.' : 'Today\'s data differs from the snapshot. Applying will be refused and the run will expire.'}</Alert>}
        {fresh?.state === 'failed' && <Alert tone="warn">{isAr ? 'تعذّرت المقارنة ببيانات اليوم. إن كانت البيانات تغيّرت فلن يُكتب شيء وتنتهي صلاحية التشغيل.' : 'The comparison with today\'s data failed. If the data has changed, nothing will be written and the run will expire.'}</Alert>}
        <ApiAlert code={error} lang={lang} />
      </div>
    </Modal>
  );
}
