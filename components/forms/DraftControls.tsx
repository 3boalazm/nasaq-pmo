'use client';

/**
 * Draft UI — the "restored" note and the "حفظ كمسودة" button that go with
 * useFormDraft (lib/hooks/useFormDraft.ts).
 */

import { useState } from 'react';
import type { FormDraft } from '@/lib/hooks/useFormDraft';

function formatWhen(d: Date, isAr: boolean): string {
  const sameDay = d.toDateString() === new Date().toDateString();
  const loc = isAr ? 'ar-EG' : 'en-GB';
  const time = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })} ${time}`;
}

/** Shown at the top of a form when a saved draft was put back into it */
export function DraftNotice({ draft, style }: { draft: FormDraft; style?: React.CSSProperties }) {
  const [busy, setBusy] = useState(false);
  if (!draft.restoredAt) return null;
  const { isAr } = draft;
  return (
    <div role="status" style={{
      display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
      padding: '8px 12px', marginBottom: 14, borderRadius: 8,
      background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: 12,
      ...style,
    }}>
      <span>
        📝 {isAr
          ? `تمت استعادة مسودتك المحفوظة (آخر حفظ ${formatWhen(draft.restoredAt, true)}) — يمكنك المتابعة من حيث توقفت.`
          : `Restored your saved draft (last saved ${formatWhen(draft.restoredAt, false)}) — pick up where you left off.`}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!confirm(isAr ? 'تجاهل المسودة والرجوع للنموذج الأصلي؟' : 'Discard the draft and go back to the original form?')) return;
          setBusy(true);
          try { await draft.discard(); } finally { setBusy(false); }
        }}
        style={{
          marginInlineStart: 'auto', background: 'none', border: 'none', cursor: 'pointer',
          color: '#b91c1c', fontSize: 12, fontWeight: 600, textDecoration: 'underline', padding: 0,
        }}
      >
        {isAr ? 'تجاهل المسودة' : 'Discard draft'}
      </button>
    </div>
  );
}

/** "Save as draft" button plus the autosave status; sits next to the submit button */
export function SaveDraftButton({ draft, style }: { draft: FormDraft; style?: React.CSSProperties }) {
  if (!draft.enabled) return null;
  const { isAr, status, savedAt } = draft;
  const statusText =
    status === 'saving' ? (isAr ? 'جار حفظ المسودة…' : 'Saving draft…')
    : status === 'error' ? (isAr ? 'تعذّر حفظ المسودة' : 'Could not save draft')
    : savedAt ? (isAr ? `✓ المسودة محفوظة ${formatWhen(savedAt, true)}` : `✓ Draft saved ${formatWhen(savedAt, false)}`)
    : (isAr ? 'يُحفظ تلقائياً أثناء الكتابة' : 'Autosaves as you type');
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={() => { void draft.saveNow(); }}
        disabled={status === 'saving'}
        style={{
          padding: '8px 16px', fontSize: 13, fontWeight: 500, borderRadius: 8, cursor: 'pointer',
          background: '#fff', color: 'var(--color-navy, #0f1f3d)',
          border: '1px dashed var(--color-border, #cbd5e1)',
          opacity: status === 'saving' ? 0.6 : 1,
          ...style,
        }}
      >
        💾 {isAr ? 'حفظ كمسودة' : 'Save as draft'}
      </button>
      <span style={{ fontSize: 11, color: status === 'error' ? '#dc2626' : '#94a3b8' }}>{statusText}</span>
    </span>
  );
}
