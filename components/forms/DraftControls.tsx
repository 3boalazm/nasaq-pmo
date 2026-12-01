'use client';

/**
 * Draft UI — the "restored" note and the "حفظ كمسودة" button that go with
 * useFormDraft (lib/hooks/useFormDraft.ts). UI v2.
 */

import { useState } from 'react';
import { History, Save, Check, Loader2, AlertTriangle, CloudUpload } from 'lucide-react';
import type { FormDraft } from '@/lib/hooks/useFormDraft';
import { Alert, Button, cn } from '@/components/nq';

function formatWhen(d: Date, isAr: boolean): string {
  const sameDay = d.toDateString() === new Date().toDateString();
  const loc = isAr ? 'ar-EG-u-nu-latn' : 'en-GB';
  const time = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })} ${time}`;
}

/** Shown at the top of a form when a saved draft was put back into it */
export function DraftNotice({ draft, style }: { draft: FormDraft; style?: React.CSSProperties }) {
  const [busy, setBusy] = useState(false);
  if (!draft.restoredAt) return null;
  const { isAr } = draft;
  return (
    <div style={style} className="mb-4">
      <Alert tone="info" icon={<History className="size-4" />}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex-1 min-w-[200px]">
            {isAr
              ? `تمت استعادة مسودتك المحفوظة (آخر حفظ ${formatWhen(draft.restoredAt, true)})، ويمكنك المتابعة من حيث توقفت.`
              : `Your saved draft was restored (last saved ${formatWhen(draft.restoredAt, false)}). You can pick up where you left off.`}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!confirm(isAr ? 'هل تريد تجاهل المسودة والعودة إلى النموذج الأصلي؟' : 'Discard the draft and go back to the original form?')) return;
              setBusy(true);
              try { await draft.discard(); } finally { setBusy(false); }
            }}
            className="ms-auto inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-medium text-bad hover:bg-bad/10 transition-colors disabled:opacity-50"
          >
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            {isAr ? 'تجاهل المسودة' : 'Discard draft'}
          </button>
        </div>
      </Alert>
    </div>
  );
}

/** "Save as draft" button plus the autosave status; sits next to the submit button */
export function SaveDraftButton({ draft, style }: { draft: FormDraft; style?: React.CSSProperties }) {
  if (!draft.enabled) return null;
  const { isAr, status, savedAt } = draft;
  const statusText =
    status === 'saving' ? (isAr ? 'جارٍ حفظ المسودة…' : 'Saving draft…')
    : status === 'error' ? (isAr ? 'تعذّر حفظ المسودة' : 'Could not save draft')
    : savedAt ? (isAr ? `حُفظت المسودة ${formatWhen(savedAt, true)}` : `Draft saved ${formatWhen(savedAt, false)}`)
    : (isAr ? 'تُحفظ تلقائيًا أثناء الكتابة' : 'Autosaves as you type');
  const StatusIcon =
    status === 'saving' ? Loader2
    : status === 'error' ? AlertTriangle
    : savedAt ? Check
    : CloudUpload;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="dashed"
        onClick={() => { void draft.saveNow(); }}
        disabled={status === 'saving'}
        icon={<Save className="size-4" />}
        style={style}
      >
        {isAr ? 'حفظ كمسودة' : 'Save as draft'}
      </Button>
      <span className={cn('inline-flex items-center gap-1 text-[11.5px]', status === 'error' ? 'text-bad' : savedAt && status !== 'saving' ? 'text-ok' : 'text-ink-3')}>
        <StatusIcon className={cn('size-3.5', status === 'saving' && 'animate-spin')} />
        {statusText}
      </span>
    </span>
  );
}
