'use client';

/**
 * ProjectClassificationBadge — UI v2.
 *
 * Inline chip showing the project classification.
 * - Backward-compatible: old projects without a classification field still render
 * - No Firestore reads, no mutations — pure display component
 * - Bilingual AR/EN
 */

import { Settings2, FolderOpen, Wrench } from 'lucide-react';
import type { Project, ProjectClassification } from '@/lib/types';
import {
  getProjectClassification,
  getProjectClassificationMeta,
} from '@/lib/utils/projectClassification';
import { Chip, type Tone } from '@/components/nq';

interface Props {
  project: Project;
  lang:    'ar' | 'en';
  size?:   'xs' | 'sm';
}

const LOOK: Record<ProjectClassification, { tone: Tone; Icon: typeof Settings2 }> = {
  client_engagement:   { tone: 'warn', Icon: Settings2 },
  portfolio_project:   { tone: 'info', Icon: FolderOpen },
  internal_initiative: { tone: 'ok',   Icon: Wrench },
};

export default function ProjectClassificationBadge({ project, lang, size = 'sm' }: Props) {
  const classification: ProjectClassification = getProjectClassification(project);
  const meta  = getProjectClassificationMeta(classification);
  const label = lang === 'ar' ? meta.ar : meta.en;
  const look  = LOOK[classification] ?? LOOK.portfolio_project;
  const Icon  = look.Icon;

  return (
    <span title={lang === 'ar' ? `تصنيف المشروع: ${meta.ar}` : `Project classification: ${meta.en}`} className="inline-flex select-none">
      <Chip tone={look.tone} size={size} icon={<Icon className={size === 'xs' ? 'size-3' : 'size-3.5'} />}>
        {label}
      </Chip>
    </span>
  );
}
