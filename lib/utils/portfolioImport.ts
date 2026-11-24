/**
 * portfolioImport.ts — Sprint 1H
 *
 * Foundation utilities for future Excel/CSV portfolio project imports.
 *
 * CONSTRAINTS:
 *   - Pure functions only — NO Firestore reads or writes in this file.
 *   - No IAU or ICT center data hardcoded.
 *   - No auto-migration of existing records.
 *   - Designed to feed a future /projects/import wizard or server action.
 *
 * USAGE (future sprint):
 *   const rows    = parseExcelToRows(file);           // future Excel parser
 *   const preview = generatePortfolioImportPreview(rows);
 *   // user reviews preview
 *   const valid   = preview.filter(r => r.validation.valid);
 *   await Promise.all(valid.map(r => createProject(orgId, userId, r.mapped)));
 */

import type { ProjectStatus, Priority, PortfolioCategory } from '@/lib/types';

// ─── Raw import row ───────────────────────────────────────────────────────────
//
// Represents one row from an Excel/CSV file before normalization.
// All fields optional — we validate presence in validatePortfolioImportRow().
// Accept both bilingual (ar/en) and single-language columns.

export interface PortfolioImportRow {
  // Title — accept bilingual or single language
  title?:           string;   // single language fallback
  titleAr?:         string;
  titleEn?:         string;

  // Description — optional, bilingual
  description?:     string;
  descriptionAr?:   string;
  descriptionEn?:   string;

  // Classification fields — always 'portfolio_project' for this importer
  portfolioCategory?: string;  // raw string, validated against PortfolioCategory

  // Ownership / org structure
  owner?:            string;  // display name or user ID
  department?:       string;  // free text department name
  orgUnitId?:        string;  // UniversityEntity.id if already exists in Firestore

  // Dates — accept ISO (YYYY-MM-DD) or DD/MM/YYYY or MM/DD/YYYY
  startDate?:        string;
  endDate?:          string;

  // Status & priority — validated against known enums
  status?:           string;
  priority?:         string;

  // Financials
  budget?:           string | number;  // raw — may be string from Excel

  // Strategic linkage (optional)
  strategicGoalId?:  string;  // ClientGoal.id if available
  linkedObjective?:  string;  // StrategicObjective ref if available

  // Row metadata (set by parser, not by user)
  _rowIndex?:        number;
  _sourceFile?:      string;
}

// ─── Validation result ────────────────────────────────────────────────────────

export interface PortfolioImportValidationResult {
  valid:    boolean;
  errors:   string[];   // blocking — row will not be imported
  warnings: string[];   // non-blocking — row can be imported with caveats
}

// ─── Mapped output ────────────────────────────────────────────────────────────
//
// This is the normalized shape ready for createProject().
// clientId is intentionally optional here — must be resolved before Firestore write.
// (Import wizard will let user select or create a client in a future sprint.)

export interface MappedPortfolioProject {
  name:              { ar: string; en: string };
  description?:      { ar: string; en: string };

  // Always set by the importer — never overridden by raw data
  classification:    'portfolio_project';
  source:            'import';

  // Optional typed fields from the row
  portfolioCategory?: PortfolioCategory;
  status?:           ProjectStatus;
  priority?:         Priority;
  startDate?:        Date;
  endDate?:          Date;
  budget?:           number;

  // Org linkage (resolved if orgUnitId provided)
  orgUnitId?:        string;
  department?:       string;
  owner?:            string;

  // Strategic linkage
  linkedGoalIds:     string[];   // populated from strategicGoalId if valid
  linkedObjectiveId?: string;

  // Metadata preserved for audit / display
  _rowIndex?:        number;
  _sourceFile?:      string;
}

// ─── Preview item ─────────────────────────────────────────────────────────────

export interface PortfolioImportPreviewItem {
  rowIndex:   number;
  raw:        PortfolioImportRow;
  mapped:     MappedPortfolioProject | null;  // null if validation fails
  validation: PortfolioImportValidationResult;
}

// ─── Preview summary ──────────────────────────────────────────────────────────

export interface PortfolioImportPreviewSummary {
  total:    number;
  valid:    number;
  invalid:  number;
  warnings: number;
  items:    PortfolioImportPreviewItem[];
}

// ─── Valid enum sets ──────────────────────────────────────────────────────────

const VALID_STATUSES = new Set<ProjectStatus>([
  'planned', 'active', 'on_hold', 'delayed', 'completed', 'cancelled',
]);

const VALID_PRIORITIES = new Set<Priority>([
  'critical', 'high', 'medium', 'low',
]);

const VALID_PORTFOLIO_CATEGORIES = new Set<PortfolioCategory>([
  'strategic', 'operational', 'compliance', 'technology', 'service_improvement',
]);

function allowedSetValues<T>(values: Set<T>): string {
  return Array.from(values).join(', ');
}

// ─── Date parsing ─────────────────────────────────────────────────────────────

/**
 * Accepts:
 *   YYYY-MM-DD (ISO)
 *   DD/MM/YYYY (Arabic/EU convention)
 *   MM/DD/YYYY (US convention)
 * Returns null if unparseable.
 */
function parseImportDate(raw: string | undefined): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const d = new Date(`${dmyMatch[3]}-${dmyMatch[2].padStart(2,'0')}-${dmyMatch[1].padStart(2,'0')}`);
    return isNaN(d.getTime()) ? null : d;
  }

  // Fallback: let JS parse (handles many formats)
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// ─── Budget parsing ───────────────────────────────────────────────────────────

function parseBudget(raw: string | number | undefined): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(/,/g, ''));
  return isNaN(n) || n < 0 ? null : n;
}

// ─── Title resolution ─────────────────────────────────────────────────────────

function resolveTitle(row: PortfolioImportRow): { ar: string; en: string } | null {
  const ar = (row.titleAr || row.title || '').trim();
  const en = (row.titleEn || row.title || '').trim();
  if (!ar && !en) return null;
  return { ar: ar || en, en: en || ar };
}

function resolveDescription(row: PortfolioImportRow): { ar: string; en: string } | null {
  const ar = (row.descriptionAr || row.description || '').trim();
  const en = (row.descriptionEn || row.description || '').trim();
  if (!ar && !en) return null;
  return { ar: ar || en, en: en || ar };
}

// ─── Core functions ───────────────────────────────────────────────────────────

/**
 * validatePortfolioImportRow
 *
 * Validates a single raw import row.
 * Returns blocking errors and non-blocking warnings.
 * Does NOT read from or write to Firestore.
 */
export function validatePortfolioImportRow(row: PortfolioImportRow): PortfolioImportValidationResult {
  const errors:   string[] = [];
  const warnings: string[] = [];

  // Required: title
  const title = resolveTitle(row);
  if (!title) {
    errors.push('Title is required (titleAr, titleEn, or title).');
  }

  // Optional typed: status
  if (row.status) {
    const s = row.status.toLowerCase().trim().replace(/\s+/g, '_');
    if (!VALID_STATUSES.has(s as ProjectStatus)) {
      errors.push(`Invalid status "${row.status}". Allowed: ${Array.from(VALID_STATUSES).join(', ')}.`);
    }
  } else {
    warnings.push('Status not provided — will default to "planned".');
  }

  // Optional typed: priority
  if (row.priority) {
    const p = row.priority.toLowerCase().trim();
    if (!VALID_PRIORITIES.has(p as Priority)) {
      errors.push(`Invalid priority "${row.priority}". Allowed: ${allowedSetValues(VALID_PRIORITIES)}.`);
    }
  } else {
    warnings.push('Priority not provided — will default to "medium".');
  }

  // Optional typed: portfolioCategory
  if (row.portfolioCategory) {
    const c = row.portfolioCategory.toLowerCase().trim().replace(/\s+/g, '_');
    if (!VALID_PORTFOLIO_CATEGORIES.has(c as PortfolioCategory)) {
      errors.push(
        `Invalid portfolioCategory "${row.portfolioCategory}". ` +
        `Allowed: ${allowedSetValues(VALID_PORTFOLIO_CATEGORIES)}.`
      );
    }
  } else {
    warnings.push('Portfolio category not provided — category will be unset.');
  }

  // Optional: startDate
  if (row.startDate) {
    if (!parseImportDate(row.startDate)) {
      errors.push(`Cannot parse startDate "${row.startDate}". Use YYYY-MM-DD or DD/MM/YYYY.`);
    }
  }

  // Optional: endDate
  if (row.endDate) {
    if (!parseImportDate(row.endDate)) {
      errors.push(`Cannot parse endDate "${row.endDate}". Use YYYY-MM-DD or DD/MM/YYYY.`);
    } else if (row.startDate) {
      const start = parseImportDate(row.startDate);
      const end   = parseImportDate(row.endDate);
      if (start && end && end < start) {
        errors.push('endDate cannot be before startDate.');
      }
    }
  }

  // Optional: budget
  if (row.budget !== undefined && row.budget !== '') {
    if (parseBudget(row.budget) === null) {
      errors.push(`Cannot parse budget "${row.budget}". Must be a non-negative number.`);
    }
  }

  // Warnings only
  if (!row.owner) warnings.push('Owner not provided — project owner will be unset.');
  if (!row.startDate) warnings.push('Start date not provided.');
  if (!row.endDate)   warnings.push('End date not provided.');

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * mapPortfolioImportRowToProject
 *
 * Converts a validated raw row into a MappedPortfolioProject.
 * Returns null if the row has blocking validation errors.
 * Safe to call on any row — will not throw.
 */
export function mapPortfolioImportRowToProject(row: PortfolioImportRow): MappedPortfolioProject | null {
  const validation = validatePortfolioImportRow(row);
  if (!validation.valid) return null;

  const title = resolveTitle(row)!;  // guaranteed by validation
  const desc  = resolveDescription(row);

  // Normalize status
  let status: ProjectStatus = 'planned';
  if (row.status) {
    const s = row.status.toLowerCase().trim().replace(/\s+/g, '_') as ProjectStatus;
    if (VALID_STATUSES.has(s)) status = s;
  }

  // Normalize priority
  let priority: Priority = 'medium';
  if (row.priority) {
    const p = row.priority.toLowerCase().trim() as Priority;
    if (VALID_PRIORITIES.has(p)) priority = p;
  }

  // Normalize portfolioCategory
  let portfolioCategory: PortfolioCategory | undefined;
  if (row.portfolioCategory) {
    const c = row.portfolioCategory.toLowerCase().trim().replace(/\s+/g, '_') as PortfolioCategory;
    if (VALID_PORTFOLIO_CATEGORIES.has(c)) portfolioCategory = c;
  }

  const mapped: MappedPortfolioProject = {
    name:              title,
    description:       desc ?? undefined,
    classification:    'portfolio_project',
    source:            'import',
    status,
    priority,
    portfolioCategory,
    startDate:         parseImportDate(row.startDate) ?? undefined,
    endDate:           parseImportDate(row.endDate)   ?? undefined,
    budget:            parseBudget(row.budget)         ?? undefined,
    owner:             row.owner?.trim()               || undefined,
    department:        row.department?.trim()          || undefined,
    orgUnitId:         row.orgUnitId?.trim()           || undefined,
    linkedGoalIds:     row.strategicGoalId ? [row.strategicGoalId.trim()] : [],
    linkedObjectiveId: row.linkedObjective?.trim()     || undefined,
    _rowIndex:         row._rowIndex,
    _sourceFile:       row._sourceFile,
  };

  return mapped;
}

/**
 * generatePortfolioImportPreview
 *
 * Processes an array of raw rows and returns a complete preview:
 *   - validation result per row
 *   - mapped project per valid row
 *   - summary counts
 *
 * No Firestore interaction. Pure transformation.
 *
 * @param rows  Raw rows from Excel/CSV parser (with _rowIndex set)
 * @returns     Preview summary with per-row details
 */
export function generatePortfolioImportPreview(
  rows: PortfolioImportRow[]
): PortfolioImportPreviewSummary {
  const items: PortfolioImportPreviewItem[] = rows.map((row, idx) => {
    const rowIndex  = row._rowIndex ?? idx + 2;  // +2 = 1-based + header row
    const validation = validatePortfolioImportRow(row);
    const mapped     = validation.valid ? mapPortfolioImportRowToProject(row) : null;
    return { rowIndex, raw: row, mapped, validation };
  });

  const valid    = items.filter(i => i.validation.valid).length;
  const invalid  = items.filter(i => !i.validation.valid).length;
  const warnings = items.filter(i => i.validation.warnings.length > 0).length;

  return { total: rows.length, valid, invalid, warnings, items };
}

// ─── Column name aliases (for future Excel header mapping) ────────────────────
//
// Maps common column header variations to the canonical PortfolioImportRow fields.
// A future Excel parser can use this to normalize headers before calling mapRow().

export const PORTFOLIO_IMPORT_COLUMN_ALIASES: Record<string, keyof PortfolioImportRow> = {
  // Title
  'title':              'title',
  'project title':      'title',
  'project name':       'title',
  'name':               'title',
  'اسم المشروع':        'title',
  'title (arabic)':     'titleAr',
  'arabic title':       'titleAr',
  'title (english)':    'titleEn',
  'english title':      'titleEn',

  // Description
  'description':        'description',
  'الوصف':              'description',
  'description (ar)':   'descriptionAr',
  'description (en)':   'descriptionEn',

  // Classification
  'portfolio category': 'portfolioCategory',
  'category':           'portfolioCategory',
  'الفئة':              'portfolioCategory',

  // Ownership
  'owner':              'owner',
  'project owner':      'owner',
  'مالك المشروع':       'owner',
  'department':         'department',
  'الإدارة':            'department',
  'org unit':           'orgUnitId',
  'org unit id':        'orgUnitId',

  // Dates
  'start date':         'startDate',
  'تاريخ البدء':        'startDate',
  'end date':           'endDate',
  'تاريخ الانتهاء':     'endDate',

  // Status & priority
  'status':             'status',
  'الحالة':             'status',
  'priority':           'priority',
  'الأولوية':           'priority',

  // Financials
  'budget':             'budget',
  'الميزانية':          'budget',

  // Strategic linkage
  'goal id':            'strategicGoalId',
  'strategic goal id':  'strategicGoalId',
  'معرف الهدف':         'strategicGoalId',
};

/**
 * normalizeColumnHeader
 *
 * Converts a raw Excel column header string to the canonical PortfolioImportRow key.
 * Returns null if no match found.
 */
export function normalizeColumnHeader(rawHeader: string): keyof PortfolioImportRow | null {
  const key = rawHeader.trim().toLowerCase();
  return (PORTFOLIO_IMPORT_COLUMN_ALIASES[key] as keyof PortfolioImportRow) ?? null;
}


