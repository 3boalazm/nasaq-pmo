'use client';

import { Chip } from './primitives';
import type { StatusMeta } from './status';
import type { Lang } from './cn';

/** <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} /> */
export function StatusChip({ map, value, lang, size = 'sm', dot = true }: { map: Record<string, StatusMeta>; value?: string | null; lang: Lang; size?: 'xs' | 'sm'; dot?: boolean }) {
  if (!value) return <Chip size={size}>—</Chip>;
  const meta = map[value];
  return <Chip tone={meta?.tone ?? 'neutral'} size={size} dot={dot}>{meta ? meta[lang] : value}</Chip>;
}
