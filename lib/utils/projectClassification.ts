/**
 * projectClassification.ts — Sprint 1F
 *
 * Pure helper functions for Project Classification.
 * No Firestore reads. No mutations. No side effects.
 * Safe to call on old projects that have none of the new fields.
 *
 * Types are canonical in lib/types/index.ts — imported here, not re-defined.
 */

import type { Project, ProjectClassification, ProjectSource, PortfolioCategory } from '@/lib/types';

// ─── Label maps ───────────────────────────────────────────────────────────────

const CLASSIFICATION_LABELS: Record<ProjectClassification, { ar: string; en: string; bg: string; color: string; icon: string }> = {
  client_engagement:   { ar: 'تنفيذ جهة',    en: 'Client Engagement',  bg: '#fef3c7', color: '#92400e', icon: '⚙️' },
  portfolio_project:   { ar: 'محفظة مشاريع', en: 'Portfolio Project',   bg: '#dbeafe', color: '#1d4ed8', icon: '📁' },
  internal_initiative: { ar: 'مبادرة داخلية', en: 'Internal Initiative', bg: '#f0fdf4', color: '#15803d', icon: '🔧' },
};

const SOURCE_LABELS: Record<ProjectSource, { ar: string; en: string }> = {
  manual: { ar: 'إدخال يدوي',   en: 'Manual Entry' },
  import: { ar: 'مستورد',       en: 'Imported'     },
  seed:   { ar: 'بيانات أولية', en: 'Seed Data'    },
  system:  { ar: 'النظام', en: 'System' },
  request: { ar: 'طلب مشروع', en: 'Request' },
};

const PORTFOLIO_CATEGORY_LABELS: Record<PortfolioCategory, { ar: string; en: string }> = {
  strategic:           { ar: 'استراتيجي',      en: 'Strategic'           },
  operational:         { ar: 'تشغيلي',         en: 'Operational'         },
  compliance:          { ar: 'امتثال',         en: 'Compliance'          },
  technology:          { ar: 'تقنية',          en: 'Technology'          },
  service_improvement: { ar: 'تحسين الخدمات',  en: 'Service Improvement' },
};

// ─── Core helpers ─────────────────────────────────────────────────────────────

/**
 * Derives classification without mutating the project.
 * Priority: explicit `classification` field → derive from `projectContext` → default.
 *
 * Fallback rules:
 *   projectContext 'client_engagement'      → 'client_engagement'
 *   projectContext 'organization_portfolio' → 'portfolio_project'
 *   projectContext 'internal_platform'      → 'internal_initiative'
 *   missing both fields                     → 'client_engagement' (display-only fallback)
 *
 * Does NOT write the fallback back to Firestore.
 */
export function getProjectClassification(project: Project): ProjectClassification {
  // Explicit field takes priority (Sprint 1E)
  const explicit = project.classification;
  if (explicit && explicit in CLASSIFICATION_LABELS) return explicit;

  // Derive from existing projectContext field (Sprint 1C)
  switch (project.projectContext) {
    case 'client_engagement':      return 'client_engagement';
    case 'organization_portfolio': return 'portfolio_project';
    case 'internal_platform':      return 'internal_initiative';
    default:                        return 'client_engagement'; // display-only fallback
  }
}

export function isClientEngagementProject(project: Project): boolean {
  return getProjectClassification(project) === 'client_engagement';
}

export function isPortfolioProject(project: Project): boolean {
  return getProjectClassification(project) === 'portfolio_project';
}

export function isInternalInitiativeProject(project: Project): boolean {
  return getProjectClassification(project) === 'internal_initiative';
}

// ─── Label getters ────────────────────────────────────────────────────────────

export function getProjectClassificationLabel(
  classification: ProjectClassification,
  lang: 'ar' | 'en'
): string {
  const meta = CLASSIFICATION_LABELS[classification];
  return meta ? (lang === 'ar' ? meta.ar : meta.en) : classification;
}

export function getProjectClassificationMeta(classification: ProjectClassification) {
  return CLASSIFICATION_LABELS[classification] ?? CLASSIFICATION_LABELS.client_engagement;
}

export function getProjectSourceLabel(source: ProjectSource, lang: 'ar' | 'en'): string {
  const meta = SOURCE_LABELS[source];
  return meta ? (lang === 'ar' ? meta.ar : meta.en) : source;
}

export function getPortfolioCategoryLabel(category: PortfolioCategory, lang: 'ar' | 'en'): string {
  const meta = PORTFOLIO_CATEGORY_LABELS[category];
  return meta ? (lang === 'ar' ? meta.ar : meta.en) : category;
}

