'use client';

/**
 * ProjectClassificationBadge — Sprint 1F
 *
 * Lightweight inline badge showing project classification.
 * - Non-invasive: renders as a small pill alongside existing badges
 * - Backward-compatible: old projects without classification field still render
 * - No Firestore reads, no mutations — pure display component
 * - Bilingual AR/EN
 *
 * Sprint 1F: type ProjectClassification now imported from @/lib/types (canonical source)
 */

import type { Project, ProjectClassification } from '@/lib/types';
import {
  getProjectClassification,
  getProjectClassificationMeta,
} from '@/lib/utils/projectClassification';

interface Props {
  project: Project;
  lang:    'ar' | 'en';
  size?:   'xs' | 'sm';
}

export default function ProjectClassificationBadge({ project, lang, size = 'sm' }: Props) {
  const classification: ProjectClassification = getProjectClassification(project);
  const meta     = getProjectClassificationMeta(classification);
  const label    = lang === 'ar' ? meta.ar : meta.en;
  const fontSize = size === 'xs' ? 10 : 11;

  return (
    <span
      title={lang === 'ar' ? `تصنيف المشروع: ${meta.en}` : `Project classification: ${meta.en}`}
      style={{
        display:    'inline-flex',
        alignItems: 'center',
        gap:         3,
        padding:     size === 'xs' ? '1px 6px' : '2px 8px',
        borderRadius: 20,
        fontSize,
        fontWeight: 600,
        background: meta.bg,
        color:      meta.color,
        border:     `1px solid ${meta.color}30`,
        whiteSpace: 'nowrap',
        userSelect: 'none',
      }}
    >
      <span style={{ fontSize: size === 'xs' ? 9 : 11 }}>{meta.icon}</span>
      {label}
    </span>
  );
}
