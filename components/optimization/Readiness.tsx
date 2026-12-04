'use client';

/** What stops a run, and where each thing is fixed. Nothing has been sent when this is shown. */
import React from 'react';
import Link from 'next/link';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import type { InputError, OptimizationRun } from '@/lib/optimization/types';
import { blockerSentence, fixLink, INPUT_ERROR_SENTENCE, unlistedBlockers } from '@/lib/optimization/view';
import { Alert, Card, CardHead, fmtNum, type Lang } from '@/components/nq';
import { Ref, moneyIn, type ProjectLabel } from './common';

type StoredBlocker = OptimizationRun['blockers'][number] & { path?: string; ref?: string };
type StoredInputError = InputError & { path?: string };

export function ReadinessList({ blockers, total, inputErrors, labels, currency, lang }: {
  blockers: StoredBlocker[]; total?: number; inputErrors: StoredInputError[]; labels: (id: string) => ProjectLabel; currency: string; lang: Lang;
}) {
  const isAr = lang === 'ar';
  const money = moneyIn(currency, lang);
  const num = (n: number) => fmtNum(n, lang);
  const nameOf = (id: string) => labels(id).name;
  if (!blockers.length && !inputErrors.length) return null;
  const unlisted = unlistedBlockers(blockers.length, total, num);
  return (
    <Card className="mb-4">
      <CardHead icon={<TriangleAlert className="size-4 text-warn" />}
        title={isAr ? 'ما يمنع التشغيل' : 'What blocks the run'}
        subtitle={isAr ? 'لم يُرسل شيء إلى المحرك. لا يبدأ التشغيل قبل معالجة كل بند.' : 'Nothing was sent to the engine. The run cannot start until every item is dealt with.'} />
      <ul className="space-y-2.5">
        {inputErrors.map((e, i) => (
          <li key={`i${i}`} className="text-[13px] flex flex-wrap gap-x-2">
            <span>{INPUT_ERROR_SENTENCE[e.code]?.[lang] ?? e.code}</span>
            {e.ids?.length ? <span className="text-ink-3">{e.ids.map(id => (e.code === 'unknown_field' ? id : labels(id).ref)).join(', ')}</span> : null}
          </li>
        ))}
        {blockers.map((b, i) => {
          const link = b.path ? fixLink(b.path) : null;
          return (
            <li key={`b${i}`} className="text-[13px] flex flex-wrap items-baseline gap-x-2">
              {b.projectId && <span className="font-medium">{labels(b.projectId).name} <Ref>{b.ref ?? labels(b.projectId).ref}</Ref></span>}
              <span className="text-ink-2">{blockerSentence(b, nameOf, minor => money(minor), num)[lang]}</span>
              {link && <Link href={link} className="text-brand underline underline-offset-2">{isAr ? 'عالج' : 'Fix it'}</Link>}
            </li>
          );
        })}
      </ul>
      {unlisted && <p className="text-[12.5px] text-ink-3 mt-3">{unlisted[lang]}</p>}
    </Card>
  );
}

export function ReadyNote({ lang }: { lang: Lang }) {
  return (
    <Alert tone="ok" icon={<CheckCircle2 className="size-4" />} className="mb-4">
      {lang === 'ar' ? 'البيانات جاهزة. لم يُرسل شيء إلى المحرك بعد.' : 'The data is ready. Nothing has been sent to the engine yet.'}
    </Alert>
  );
}
