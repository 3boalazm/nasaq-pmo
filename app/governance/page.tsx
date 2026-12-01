'use client';

/**
 * Governance — UI v2. Refs 5 (activity heat grid + stacked gate checklist),
 * 7 (tables), 4/16 (pill tabs per section). See docs/ui-v2/references.md.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus, ShieldCheck, Gavel, FileSearch, ClipboardCheck, Users, Grid3x3, Library, Link2, ExternalLink,
  CircleCheckBig, Hourglass, Percent, Milestone, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, QuickCreateModal } from '@/components/forms/QuickCreate';
import { fetchGates } from '@/lib/services/pmoServices';
import {
  getGovernanceDecisionRights,
  createGovernanceDecisionRight,
  updateGovernanceDecisionRight,
  type CreateGovernanceDecisionRightInput,
} from '@/lib/services/governanceService';
import {
  getEvidenceItems,
  createEvidenceItem,
  getConformanceRecords,
  createConformanceRecord,
  type CreateEvidenceItemInput,
  type CreateConformanceRecordInput,
} from '@/lib/services/evidenceService';
import {
  getAccountabilityRoles,
  createAccountabilityRole,
  getRaciAssignments,
  createRaciAssignment,
  type CreateRoleInput,
  type CreateRaciInput,
} from '@/lib/services/accountabilityService';
import { getBenefits } from '@/lib/services/benefitService';
import { getClosureRecords } from '@/lib/services/closureService';
import {
  getStandardFrameworks,
  createStandardFramework,
  getStandardAlignments,
  createStandardAlignment,
  type CreateFrameworkInput,
  type CreateAlignmentInput,
} from '@/lib/services/standardsAlignmentService';
import type {
  GovernanceGate,
  GateDecision,
  GovernanceDecisionRight,
  EvidenceItem,
  ConformanceRecord,
  AccountabilityRole,
  RaciAssignment,
  StandardFramework,
  StandardAlignment,
} from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, Stagger, Rise, KpiCard, PillTabs, DataTable, StatusChip, HeatGrid,
  StackCard, Checklist, StackedBar, Legend, MiniStat, EmptyState, ErrorState, Skeleton, CountUp, Modal,
  Field, FormGrid, Input, Select, Textarea, Toggle, Alert, C, tx, toDate, fmtNum, cn,
  type Column, type Lang, type StatusMeta, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'بوابات الحوكمة', en: 'Governance Gates' };

const m = (ar: string, en: string, tone: Tone): StatusMeta => ({ ar, en, tone });

// ---- Gate decision ----

const GATE_DECISION: Record<GateDecision, StatusMeta> = {
  approved: m('معتمد', 'Approved', 'ok'),
  pending:  m('معلق', 'Pending', 'warn'),
  rejected: m('مرفوض', 'Rejected', 'bad'),
  deferred: m('مؤجل', 'Deferred', 'neutral'),
};

const TONE_TILE: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-ink-2', brand: 'bg-brand-soft text-brand', ok: 'bg-ok/12 text-ok', warn: 'bg-warn/14 text-warn',
  bad: 'bg-bad/12 text-bad', info: 'bg-info/12 text-info', violet: 'bg-violet/12 text-violet', accent: 'bg-accent text-accent-ink', dark: 'bg-night text-white',
};

// ---- Decision rights ----

const SCOPE_MAP: Record<GovernanceDecisionRight['scope'], StatusMeta> = {
  demand:    m('طلب', 'Demand', 'info'),
  project:   m('مشروع', 'Project', 'brand'),
  program:   m('برنامج', 'Program', 'violet'),
  portfolio: m('محفظة', 'Portfolio', 'warn'),
};

const DTYPE_MAP: Record<GovernanceDecisionRight['decisionType'], StatusMeta> = {
  recommend: m('توصية', 'Recommend', 'info'),
  approve:   m('اعتماد', 'Approve', 'ok'),
  reject:    m('رفض', 'Reject', 'bad'),
  defer:     m('تأجيل', 'Defer', 'neutral'),
  escalate:  m('تصعيد', 'Escalate', 'warn'),
  close:     m('إغلاق', 'Close', 'dark'),
};

const AUTH_MAP: Record<NonNullable<GovernanceDecisionRight['authorityLevel']>, StatusMeta> = {
  advisory:       m('استشاري', 'Advisory', 'neutral'),
  recommender:    m('موصٍ', 'Recommender', 'info'),
  approver:       m('معتمِد', 'Approver', 'ok'),
  final_approver: m('معتمِد نهائي', 'Final approver', 'violet'),
};

const SCOPE_OPTIONS: GovernanceDecisionRight['scope'][] = ['demand', 'project', 'program', 'portfolio'];
const DTYPE_OPTIONS: GovernanceDecisionRight['decisionType'][] = ['recommend', 'approve', 'reject', 'defer', 'escalate', 'close'];
const AUTH_OPTIONS: NonNullable<GovernanceDecisionRight['authorityLevel']>[] = ['advisory', 'recommender', 'approver', 'final_approver'];

// ---- RACI ----

const RACI_MAP: Record<RaciAssignment['raci'], StatusMeta & { letter: string }> = {
  responsible: { ...m('المسؤول عن التنفيذ', 'Responsible', 'brand'), letter: 'R' },
  accountable: { ...m('المساءَل', 'Accountable', 'violet'), letter: 'A' },
  consulted:   { ...m('المستشار', 'Consulted', 'info'), letter: 'C' },
  informed:    { ...m('المُبلَّغ', 'Informed', 'neutral'), letter: 'I' },
};

const ROLE_SCOPE_OPTIONS: AccountabilityRole['scope'][] = [
  'organization', 'demand', 'project', 'program', 'portfolio', 'governance', 'benefits',
];

const ROLE_SCOPE_LABEL: Record<string, { ar: string; en: string }> = {
  organization: { ar: 'المنظمة', en: 'Organization' },
  demand:       { ar: 'الطلبات', en: 'Demand' },
  project:      { ar: 'المشاريع', en: 'Project' },
  program:      { ar: 'البرامج', en: 'Program' },
  portfolio:    { ar: 'المحفظة', en: 'Portfolio' },
  governance:   { ar: 'الحوكمة', en: 'Governance' },
  benefits:     { ar: 'المنافع', en: 'Benefits' },
};

const RACI_TARGET_TYPES: RaciAssignment['targetType'][] = [
  'request', 'project', 'program', 'portfolio', 'benefit', 'decision', 'governance', 'closure',
];

const TARGET_LABEL: Record<string, { ar: string; en: string }> = {
  request:    { ar: 'طلب', en: 'Request' },
  project:    { ar: 'مشروع', en: 'Project' },
  program:    { ar: 'برنامج', en: 'Program' },
  portfolio:  { ar: 'محفظة', en: 'Portfolio' },
  benefit:    { ar: 'منفعة', en: 'Benefit' },
  decision:   { ar: 'قرار', en: 'Decision' },
  governance: { ar: 'الحوكمة', en: 'Governance' },
  closure:    { ar: 'إغلاق', en: 'Closure' },
};

// ---- Evidence / conformance / alignment ----

const EV_TYPE: Record<string, StatusMeta> = {
  document:        m('وثيقة', 'Document', 'info'),
  link:            m('رابط', 'Link', 'violet'),
  note:            m('ملاحظة', 'Note', 'neutral'),
  approval:        m('اعتماد', 'Approval', 'ok'),
  meeting_minutes: m('محضر اجتماع', 'Meeting minutes', 'warn'),
  report:          m('تقرير', 'Report', 'brand'),
  screenshot:      m('لقطة شاشة', 'Screenshot', 'bad'),
  other:           m('أخرى', 'Other', 'neutral'),
};
const EV_TYPE_FORM = ['document', 'link', 'note', 'approval', 'meeting_minutes', 'report', 'other'];

const EV_STATUS: Record<string, StatusMeta> = {
  draft:     m('مسودة', 'Draft', 'neutral'),
  submitted: m('مُرسَل', 'Submitted', 'info'),
  accepted:  m('مقبول', 'Accepted', 'ok'),
  rejected:  m('مرفوض', 'Rejected', 'bad'),
  archived:  m('مؤرشف', 'Archived', 'neutral'),
};
const EV_STATUS_FORM = ['draft', 'submitted', 'accepted', 'rejected'];

const CF_STATUS: Record<string, StatusMeta> = {
  not_assessed:         m('لم يُقيَّم', 'Not assessed', 'neutral'),
  conformant:           m('مطابق', 'Conformant', 'ok'),
  partially_conformant: m('مطابق جزئيًا', 'Partially conformant', 'warn'),
  non_conformant:       m('غير مطابق', 'Non-conformant', 'bad'),
  not_applicable:       m('لا ينطبق', 'Not applicable', 'neutral'),
};

const CF_AREAS: Record<string, { ar: string; en: string }> = {
  strategy_alignment: { ar: 'التوافق الاستراتيجي', en: 'Strategy alignment' },
  business_case:      { ar: 'دراسة الجدوى', en: 'Business case' },
  approval:           { ar: 'الاعتماد', en: 'Approval' },
  governance:         { ar: 'الحوكمة', en: 'Governance' },
  benefits:           { ar: 'المنافع', en: 'Benefits' },
  closure:            { ar: 'الإغلاق', en: 'Closure' },
  risk:               { ar: 'المخاطر', en: 'Risk' },
  stakeholder:        { ar: 'أصحاب المصلحة', en: 'Stakeholders' },
  other:              { ar: 'أخرى', en: 'Other' },
};

const AL_STATUS: Record<string, StatusMeta> = {
  not_assessed:      m('لم يُقيَّم', 'Not assessed', 'neutral'),
  aligned:           m('متوافق', 'Aligned', 'ok'),
  partially_aligned: m('متوافق جزئيًا', 'Partially aligned', 'warn'),
  not_aligned:       m('غير متوافق', 'Not aligned', 'bad'),
  not_applicable:    m('لا ينطبق', 'Not applicable', 'neutral'),
};

const FW_STATUS: Record<string, StatusMeta> = {
  draft:    m('مسودة', 'Draft', 'neutral'),
  active:   m('نشط', 'Active', 'ok'),
  archived: m('مؤرشف', 'Archived', 'neutral'),
};

const TONE_COLOR: Partial<Record<Tone, string>> = { ok: C.ok, warn: C.warn, bad: C.bad, info: C.info, violet: C.violet, brand: C.brand };

// ---- Blank forms ----

const BLANK_RIGHT: CreateGovernanceDecisionRightInput = {
  scope: 'demand', decisionType: 'approve', authorityLevel: 'approver',
  roleName: '', committeeId: '', entityId: '', notes: '', isActive: true,
};

const BLANK_EV: CreateEvidenceItemInput = {
  targetType: 'governance', targetId: 'org',
  title: '', evidenceType: 'document', description: '', url: '',
  referenceCode: '', status: 'draft',
};

const BLANK_CF: CreateConformanceRecordInput = {
  targetType: 'governance', targetId: 'org',
  conformanceArea: 'other', status: 'not_assessed', rationale: '',
};

const BLANK_ROLE: CreateRoleInput = {
  name: '', nameEn: '', code: '', description: '', scope: 'governance', isActive: true,
};

const BLANK_RACI: CreateRaciInput = {
  targetType: 'governance', targetId: 'org',
  raci: 'responsible', activity: '', roleName: '', userName: '', notes: '',
};

type GatesState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; gates: GovernanceGate[] };

type Section = 'overview' | 'rights' | 'evidence' | 'accountability' | 'standards';

// ===========================================================================
// Page component
// ===========================================================================

export default function GovernancePage() {
  const { user, profile, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<Section>('overview');

  // Section 1: Gates
  const [gatesState, setGatesState] = useState<GatesState>({ status: 'loading' });

  // Section 2: Decision Rights (Sprint 2C)
  const [rights,        setRights]        = useState<GovernanceDecisionRight[]>([]);
  const [rightsLoading, setRightsLoading] = useState(true);
  const [rightsError,   setRightsError]   = useState('');
  const [showRightForm, setShowRightForm] = useState(false);
  const [rightForm,     setRightForm]     = useState<CreateGovernanceDecisionRightInput>(BLANK_RIGHT);
  const [savingRight,   setSavingRight]   = useState(false);
  const [rightFormErr,  setRightFormErr]  = useState('');
  const [togglingId,    setTogglingId]    = useState<string | null>(null);

  // Sections 3-4: Evidence + Conformance (Sprint 2F)
  const [evidence,        setEvidence]        = useState<EvidenceItem[]>([]);
  const [conformance,     setConformance]     = useState<ConformanceRecord[]>([]);
  const [evidenceLoading, setEvidenceLoading] = useState(true);
  const [showEvForm,      setShowEvForm]      = useState(false);
  const [evForm,          setEvForm]          = useState<CreateEvidenceItemInput>(BLANK_EV);
  const [showCfForm,      setShowCfForm]      = useState(false);
  const [cfForm,          setCfForm]          = useState<CreateConformanceRecordInput>(BLANK_CF);
  const [savingEv,        setSavingEv]        = useState(false);
  const [savingCf,        setSavingCf]        = useState(false);

  // Sections 5-6: Accountability Roles + RACI (Sprint 2G)
  const [roles,         setRoles]         = useState<AccountabilityRole[]>([]);
  const [raciItems,     setRaciItems]     = useState<RaciAssignment[]>([]);
  const [acctLoading,   setAcctLoading]   = useState(true);
  const [showRoleForm,  setShowRoleForm]  = useState(false);
  const [roleForm,      setRoleForm]      = useState<CreateRoleInput>(BLANK_ROLE);
  const [showRaciForm,  setShowRaciForm]  = useState(false);
  const [raciForm,      setRaciForm]      = useState<CreateRaciInput>(BLANK_RACI);
  const [savingRole,    setSavingRole]    = useState(false);
  const [savingRaci,    setSavingRaci]    = useState(false);

  // Sprint 2L: Standard Frameworks + Alignments state
  const [frameworks,    setFrameworks]    = useState<StandardFramework[]>([]);
  const [alignments,    setAlignments]    = useState<StandardAlignment[]>([]);
  const [fwLoading,     setFwLoading]     = useState(true);
  const [showFwForm,    setShowFwForm]    = useState(false);
  const [fwForm,        setFwForm]        = useState<CreateFrameworkInput>({ code: '', name: '', description: '', version: '', status: 'active' });
  const [showAlForm,    setShowAlForm]    = useState(false);
  const [alForm,        setAlForm]        = useState<CreateAlignmentInput>({ frameworkId: '', targetType: 'governance', targetId: 'org', alignmentStatus: 'not_assessed', rationale: '' });
  const [savingFw,      setSavingFw]      = useState(false);
  const [savingAl,      setSavingAl]      = useState(false);

  // Inline "+ add framework" from the alignment form
  const [quickFw,       setQuickFw]       = useState(false);
  const [quickFwForm,   setQuickFwForm]   = useState({ code: '', name: '' });
  const [quickFwSaving, setQuickFwSaving] = useState(false);
  const [quickFwError,  setQuickFwError]  = useState('');

  // Drafts for every governance form on this page (a found draft also opens its tab)
  const rightDraft = useFormDraft({ formKey: 'gov:right:new', value: rightForm, onRestore: setRightForm, open: showRightForm, onFound: () => setShowRightForm(true) });
  const evDraft    = useFormDraft({ formKey: 'gov:evidence:new', value: evForm, onRestore: setEvForm, open: showEvForm, onFound: () => { setShowEvForm(true); setTab('evidence'); } });
  const cfDraft    = useFormDraft({ formKey: 'gov:conformance:new', value: cfForm, onRestore: setCfForm, open: showCfForm, onFound: () => { setShowCfForm(true); setTab('evidence'); } });
  const roleDraft  = useFormDraft({ formKey: 'gov:role:new', value: roleForm, onRestore: setRoleForm, open: showRoleForm, onFound: () => { setShowRoleForm(true); setTab('accountability'); } });
  const raciDraft  = useFormDraft({ formKey: 'gov:raci:new', value: raciForm, onRestore: setRaciForm, open: showRaciForm, onFound: () => { setShowRaciForm(true); setTab('accountability'); } });
  const fwDraft    = useFormDraft({ formKey: 'gov:framework:new', value: fwForm, onRestore: setFwForm, open: showFwForm, onFound: () => { setShowFwForm(true); setTab('standards'); } });
  const alDraft    = useFormDraft({ formKey: 'gov:alignment:new', value: alForm, onRestore: setAlForm, open: showAlForm, onFound: () => { setShowAlForm(true); setTab('standards'); } });

  // Sprint 2H: Control Tower aggregate
  const [benefitsCount, setBenefitsCount] = useState(0);
  const [closureCount,  setClosureCount]  = useState(0); // Sprint 2M

  // ---- Load gates ----
  useEffect(() => {
    if (!profile?.orgId) return;
    fetchGates(profile.orgId)
      .then(gates => setGatesState(
        gates.length === 0 ? { status: 'empty' } : { status: 'data', gates }
      ))
      .catch(err => setGatesState({ status: 'error', message: err?.message ?? 'Error' }));
  }, [profile?.orgId]);

  // ---- Load decision rights ----
  useEffect(() => {
    if (!profile?.orgId) return;
    setRightsLoading(true);
    getGovernanceDecisionRights(profile.orgId)
      .then(list => { setRights(list); setRightsLoading(false); })
      .catch(err => { setRightsError(String(err)); setRightsLoading(false); });
  }, [profile?.orgId]);

  // ---- Load evidence + conformance ----
  useEffect(() => {
    if (!profile?.orgId) return;
    setEvidenceLoading(true);
    Promise.all([
      getEvidenceItems(profile.orgId, 'governance'),
      getConformanceRecords(profile.orgId, 'governance'),
    ]).then(([ev, cf]) => {
      setEvidence(ev);
      setConformance(cf);
      setEvidenceLoading(false);
    }).catch(() => setEvidenceLoading(false));
  }, [profile?.orgId]);

  // ---- Load accountability roles + RACI ----
  useEffect(() => {
    if (!profile?.orgId) return;
    setAcctLoading(true);
    Promise.all([
      getAccountabilityRoles(profile.orgId),
      getRaciAssignments(profile.orgId, 'governance'),
    ]).then(([r, ra]) => {
      setRoles(r);
      setRaciItems(ra);
      setAcctLoading(false);
    }).catch(() => setAcctLoading(false));
  }, [profile?.orgId]);

  // ---- Sprint 2H: Load benefits count for Control Tower ----
  useEffect(() => {
    if (!profile?.orgId) return;
    getBenefits(profile.orgId)
      .then(list => setBenefitsCount(list.length))
      .catch(() => {});
  }, [profile?.orgId]);

  // ---- Sprint 2M: Load closure records count ----
  useEffect(() => {
    if (!profile?.orgId) return;
    getClosureRecords(profile.orgId)
      .then(list => setClosureCount(list.length))
      .catch(() => {});
  }, [profile?.orgId]);

  // ---- Sprint 2L: Load standard frameworks + alignments ----
  useEffect(() => {
    if (!profile?.orgId) return;
    setFwLoading(true);
    Promise.all([
      getStandardFrameworks(profile.orgId),
      getStandardAlignments(profile.orgId, 'governance'),
    ]).then(([fw, al]) => {
      setFrameworks(fw);
      setAlignments(al);
      setFwLoading(false);
    }).catch(() => setFwLoading(false));
  }, [profile?.orgId]);

  // ---- Handlers: Decision Rights ----
  async function handleCreateRight() {
    if (!profile?.orgId || !user?.uid) return;
    setRightFormErr('');
    setSavingRight(true);
    try {
      const id = await createGovernanceDecisionRight(profile.orgId, user.uid, rightForm);
      setRights(prev => [{
        id, orgId: profile.orgId,
        scope: rightForm.scope, decisionType: rightForm.decisionType,
        authorityLevel: rightForm.authorityLevel,
        roleName: rightForm.roleName || undefined,
        committeeId: rightForm.committeeId || undefined,
        entityId: rightForm.entityId || undefined,
        notes: rightForm.notes || undefined,
        isActive: rightForm.isActive ?? true,
        createdAt: new Date(), updatedAt: new Date(),
        createdBy: user.uid, updatedBy: user.uid,
      }, ...prev]);
      void rightDraft.clear();
      setShowRightForm(false);
      setRightForm(BLANK_RIGHT);
    } catch { setRightFormErr(isAr ? 'تعذّر الحفظ' : 'Save failed'); }
    finally { setSavingRight(false); }
  }

  async function handleToggleActive(right: GovernanceDecisionRight) {
    if (!profile?.orgId || !user?.uid || togglingId) return;
    setTogglingId(right.id);
    try {
      await updateGovernanceDecisionRight(profile.orgId, right.id, user.uid, { isActive: !right.isActive });
      setRights(prev => prev.map(r => r.id === right.id ? { ...r, isActive: !r.isActive } : r));
    } finally { setTogglingId(null); }
  }

  // ---- Handlers: Evidence + Conformance ----
  async function handleCreateEvidence() {
    if (!profile?.orgId || !user?.uid || !evForm.title.trim()) return;
    setSavingEv(true);
    try {
      const id = await createEvidenceItem(profile.orgId, user.uid, evForm);
      setEvidence(prev => [{
        id, orgId: profile.orgId, targetType: 'governance', targetId: 'org',
        title: evForm.title, evidenceType: evForm.evidenceType ?? 'other',
        description: evForm.description, url: evForm.url,
        referenceCode: evForm.referenceCode, status: evForm.status ?? 'draft',
        createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid,
      }, ...prev]);
      void evDraft.clear();
      setShowEvForm(false);
      setEvForm(BLANK_EV);
    } finally { setSavingEv(false); }
  }

  async function handleCreateConformance() {
    if (!profile?.orgId || !user?.uid) return;
    setSavingCf(true);
    try {
      const id = await createConformanceRecord(profile.orgId, user.uid, cfForm);
      setConformance(prev => [{
        id, orgId: profile.orgId, targetType: 'governance', targetId: 'org',
        conformanceArea: cfForm.conformanceArea ?? 'other',
        status: cfForm.status ?? 'not_assessed', rationale: cfForm.rationale,
        createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid,
      }, ...prev]);
      void cfDraft.clear();
      setShowCfForm(false);
      setCfForm(BLANK_CF);
    } finally { setSavingCf(false); }
  }

  // ---- Handlers: Accountability (Sprint 2G) ----
  async function handleCreateRole() {
    if (!profile?.orgId || !user?.uid || !roleForm.name.trim()) return;
    setSavingRole(true);
    try {
      const id = await createAccountabilityRole(profile.orgId, user.uid, roleForm);
      setRoles(prev => [{
        id, orgId: profile.orgId,
        name: roleForm.name, nameEn: roleForm.nameEn || undefined,
        code: roleForm.code || undefined,
        description: roleForm.description || undefined,
        scope: roleForm.scope, isActive: roleForm.isActive ?? true,
        createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid,
      }, ...prev]);
      void roleDraft.clear();
      setShowRoleForm(false);
      setRoleForm(BLANK_ROLE);
    } finally { setSavingRole(false); }
  }

  async function handleCreateRaci() {
    if (!profile?.orgId || !user?.uid) return;
    setSavingRaci(true);
    try {
      const id = await createRaciAssignment(profile.orgId, user.uid, raciForm);
      setRaciItems(prev => [{
        id, orgId: profile.orgId,
        targetType: raciForm.targetType, targetId: raciForm.targetId,
        raci: raciForm.raci, activity: raciForm.activity || undefined,
        roleName: raciForm.roleName || undefined, userName: raciForm.userName || undefined,
        notes: raciForm.notes || undefined,
        createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid,
      }, ...prev]);
      void raciDraft.clear();
      setShowRaciForm(false);
      setRaciForm(BLANK_RACI);
    } finally { setSavingRaci(false); }
  }

  // Sprint 2L: Create standard framework handler
  async function handleCreateFramework() {
    if (!profile?.orgId || !user?.uid || !fwForm.code.trim() || !fwForm.name.trim()) return;
    setSavingFw(true);
    try {
      const id = await createStandardFramework(profile.orgId, user.uid, fwForm);
      setFrameworks(prev => [{ id, orgId: profile.orgId, code: fwForm.code, name: fwForm.name, description: fwForm.description, version: fwForm.version, status: fwForm.status ?? 'active', createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid }, ...prev]);
      void fwDraft.clear();
      setShowFwForm(false);
      setFwForm({ code: '', name: '', description: '', version: '', status: 'active' });
    } finally { setSavingFw(false); }
  }

  // Sprint 2L: Create standard alignment handler
  async function handleCreateAlignment() {
    if (!profile?.orgId || !user?.uid || !alForm.frameworkId) return;
    setSavingAl(true);
    try {
      const id = await createStandardAlignment(profile.orgId, user.uid, alForm);
      setAlignments(prev => [{ id, orgId: profile.orgId, frameworkId: alForm.frameworkId, controlId: alForm.controlId, targetType: alForm.targetType, targetId: alForm.targetId, alignmentStatus: alForm.alignmentStatus ?? 'not_assessed', rationale: alForm.rationale, createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid }, ...prev]);
      void alDraft.clear();
      setShowAlForm(false);
      setAlForm({ frameworkId: '', targetType: 'governance', targetId: 'org', alignmentStatus: 'not_assessed', rationale: '' });
    } finally { setSavingAl(false); }
  }

  // ---- Derived view data ----
  const gates = gatesState.status === 'data' ? gatesState.gates : [];

  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    return d.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' });
  }), [isAr]);

  /** Governance log activity: records created per month for each register (ref 5 heat grid) */
  const activity = useMemo(() => {
    const now = new Date();
    const starts = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (5 - i), 1));
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const per = (dates: unknown[]) => starts.map((s, i) => {
      const e = starts[i + 1] ?? end;
      return dates.filter(v => { const d = toDate(v); return d && d >= s && d < e; }).length;
    });
    return [
      { label: isAr ? 'البوابات' : 'Gates', values: per(gates.map(g => g.decisionDate ?? g.reviewDate ?? g.createdAt)) },
      { label: isAr ? 'صلاحيات القرار' : 'Decision rights', values: per(rights.map(r => r.createdAt)) },
      { label: isAr ? 'الأدلة' : 'Evidence', values: per(evidence.map(e => e.createdAt)) },
      { label: isAr ? 'المطابقة' : 'Conformance', values: per(conformance.map(c => c.createdAt)) },
      { label: isAr ? 'الأدوار' : 'Roles', values: per(roles.map(r => r.createdAt)) },
      { label: 'RACI', values: per(raciItems.map(r => r.createdAt)) },
      { label: isAr ? 'الأطر' : 'Frameworks', values: per(frameworks.map(f => f.createdAt)) },
      { label: isAr ? 'التوافق' : 'Alignments', values: per(alignments.map(a => a.createdAt)) },
    ].filter(r => r.values.some(Boolean));
  }, [gates, rights, evidence, conformance, roles, raciItems, frameworks, alignments, isAr]);

  const towerItems = [
    { label: isAr ? 'صلاحيات القرار' : 'Decision rights', value: rightsLoading ? null : rights.length },
    { label: isAr ? 'الأدلة' : 'Evidence', value: evidenceLoading ? null : evidence.length },
    { label: isAr ? 'المطابقة' : 'Conformance', value: evidenceLoading ? null : conformance.length },
    { label: isAr ? 'المنافع' : 'Benefits', value: benefitsCount },
    { label: isAr ? 'سجلات الإغلاق' : 'Closure records', value: closureCount },
    { label: 'RACI', value: acctLoading ? null : raciItems.length },
    { label: isAr ? 'الأدوار' : 'Roles', value: acctLoading ? null : roles.length },
  ];

  const tabs = [
    { key: 'overview' as const, label: isAr ? 'نظرة عامة' : 'Overview', icon: <ShieldCheck className="size-4" />, count: gates.length || undefined },
    { key: 'rights' as const, label: isAr ? 'صلاحيات القرار' : 'Decision rights', icon: <Gavel className="size-4" />, count: rights.length || undefined },
    { key: 'evidence' as const, label: isAr ? 'الأدلة والمطابقة' : 'Evidence & conformance', icon: <FileSearch className="size-4" />, count: (evidence.length + conformance.length) || undefined },
    { key: 'accountability' as const, label: isAr ? 'المساءلة و RACI' : 'Accountability & RACI', icon: <Users className="size-4" />, count: (roles.length + raciItems.length) || undefined },
    { key: 'standards' as const, label: isAr ? 'المعايير' : 'Standards', icon: <Library className="size-4" />, count: (frameworks.length + alignments.length) || undefined },
  ];

  const openRightForm = () => { setShowRightForm(true); setRightForm(BLANK_RIGHT); setRightFormErr(''); };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'الحوكمة' : 'Governance'}
        subtitle={isAr
          ? 'بوابات المراحل وصلاحيات القرار والأدلة والمساءلة والتوافق مع المعايير في مكان واحد.'
          : 'Stage gates, decision rights, evidence, accountability and standards alignment in one place.'}
        actions={<Button icon={<Plus className="size-4" />} onClick={openRightForm}>{isAr ? 'إضافة صلاحية' : 'Add right'}</Button>}
      />

      {/* PMO control tower (Sprint 2H) */}
      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
        <Rise className="xl:col-span-8">
          <Card tone="night" className="h-full">
            <CardHead title={isAr ? 'برج التحكم في مكتب إدارة المشاريع' : 'PMO control tower'} subtitle={isAr ? 'حجم سجلات الحوكمة في المنظمة' : 'Size of the governance registers in the org'} />
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
              {towerItems.map(it => (
                <div key={it.label} className="rounded-inner bg-white/10 px-3 py-3 min-w-0">
                  <div className="num text-[26px] font-light leading-none">{it.value == null ? '—' : <CountUp value={it.value} />}</div>
                  <div className="text-[11px] text-white/60 mt-1.5 truncate">{it.label}</div>
                </div>
              ))}
            </div>
          </Card>
        </Rise>
        <Rise className="xl:col-span-4">
          <Card className="h-full">
            <CardHead title={isAr ? 'جاهزية الحوكمة' : 'Governance readiness'} icon={<ShieldCheck className="size-4 text-brand" />} />
            <p className="text-[12.5px] text-ink-3 leading-relaxed">
              {isAr
                ? 'يُحتسب مؤشر استرشادي لجاهزية كل طلب ومشروع بناءً على بيانات الحوكمة المتوافرة، ولا يؤثر في سير العمل. الغاية تشجيع اكتمال البيانات لا فرضه.'
                : 'An advisory readiness score is computed for each request and project based on available governance data. It encourages data completeness without blocking any workflow transitions.'}
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Chip tone="bad" dot>{isAr ? 'يحتاج إلى اهتمام' : 'Needs attention'} <span className="num">(0-49)</span></Chip>
              <Chip tone="warn" dot>{isAr ? 'جاهز جزئيًا' : 'Partially ready'} <span className="num">(50-79)</span></Chip>
              <Chip tone="ok" dot>{isAr ? 'جاهز' : 'Ready'} <span className="num">(80-100)</span></Chip>
            </div>
          </Card>
        </Rise>
      </Stagger>

      <div className="mb-4">
        <PillTabs<Section> value={tab} onChange={setTab} items={tabs} />
      </div>

      {/* ── OVERVIEW: gates ───────────────────────────────────────────── */}
      {tab === 'overview' && (
        <>
          {gatesState.status === 'loading' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-card" />)}</div>
              <Skeleton className="h-64 rounded-card" />
            </div>
          )}

          {gatesState.status === 'empty' && (
            <Card>
              <EmptyState lang={lang} icon={<Milestone className="size-6" />}
                title={isAr ? 'لا توجد بوابات حوكمة مسجلة' : 'No governance gates recorded'}
                body={isAr ? 'تظهر بوابات المراحل هنا عند تسجيلها على المشاريع.' : 'Stage gates appear here once they are recorded on projects.'} />
            </Card>
          )}

          {gatesState.status === 'error' && <ErrorState lang={lang} message={gatesState.message} />}

          {gatesState.status === 'data' && (() => {
            const approved = gates.filter(g => g.decision === 'approved').length;
            const pending  = gates.filter(g => g.decision === 'pending').length;
            const rate     = Math.round((approved / gates.length) * 100);
            return (
              <>
                <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
                  <KpiCard tone="feature" label={isAr ? 'إجمالي البوابات' : 'Total gates'} value={gates.length} icon={<Milestone className="size-4" />} />
                  <KpiCard label={isAr ? 'معتمدة' : 'Approved'} value={approved} icon={<CircleCheckBig className="size-4" />} />
                  <KpiCard label={isAr ? 'معلقة' : 'Pending'} value={pending} icon={<Hourglass className="size-4" />} />
                  <KpiCard tone="accent" label={isAr ? 'معدل الاعتماد' : 'Approval rate'} value={rate} format={n => `${n}%`} icon={<Percent className="size-4" />} />
                </Stagger>

                <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
                  {/* Gate readiness (ref 5 stacked checklist) */}
                  <Rise className="xl:col-span-5">
                    <StackCard title={isAr ? 'جاهزية البوابات' : 'Gate readiness'} badge={<Chip tone="accent" size="xs"><span className="num">{approved}/{gates.length}</span></Chip>}>
                      <div className="max-h-[340px] overflow-y-auto -mx-2">
                        <Checklist dark lang={lang} items={gates.map(g => ({
                          id: g.id,
                          title: `${g.ref} · ${tx(g.gateLabel, lang)}`,
                          done: g.decision === 'approved',
                          meta: `${GATE_DECISION[g.decision]?.[lang] ?? g.decision}${g.projectId ? ` · ${isAr ? 'المشروع' : 'Project'}: ${g.projectId}` : ''}`,
                        }))} />
                      </div>
                    </StackCard>
                  </Rise>

                  {/* Governance activity map (ref 5 heat grid) */}
                  <Rise className="xl:col-span-7">
                    <Card className="h-full">
                      <CardHead title={isAr ? 'خريطة نشاط الحوكمة' : 'Governance activity map'} subtitle={isAr ? 'السجلات المضافة في كل سجل خلال ستة أشهر' : 'Records added to each register over six months'} icon={<Grid3x3 className="size-4" />} />
                      {activity.length
                        ? <HeatGrid rows={activity} cols={months} />
                        : <EmptyState lang={lang} compact title={isAr ? 'لا نشاط خلال ستة أشهر' : 'No activity in six months'} />}
                    </Card>
                  </Rise>
                </Stagger>

                {/* Gate pipeline */}
                <Rise className="mb-4">
                  <Card>
                    <CardHead title={isAr ? 'مسار البوابات' : 'Gate pipeline'} action={
                      <Legend items={(Object.keys(GATE_DECISION) as GateDecision[]).map(k => ({ label: GATE_DECISION[k][lang], color: TONE_COLOR[GATE_DECISION[k].tone] ?? C.ink3, value: gates.filter(g => g.decision === k).length }))} />
                    } />
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {gates.map((g, i) => {
                        const meta = GATE_DECISION[g.decision];
                        return (
                          <React.Fragment key={g.id}>
                            <div className={cn('shrink-0 rounded-2xl px-3 py-2 text-center min-w-[72px]', TONE_TILE[meta?.tone ?? 'neutral'])}>
                              <div className="num text-[13px] font-semibold">{g.ref}</div>
                              <div className="text-[10.5px] mt-0.5 opacity-80">{meta?.[lang] ?? g.decision}</div>
                            </div>
                            {i < gates.length - 1 && (
                              <span className="text-ink-3 shrink-0"><ChevronLeft className="size-4 rtl:block ltr:hidden" /><ChevronRight className="size-4 rtl:hidden ltr:block" /></span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </Card>
                </Rise>

                {/* Gate details */}
                <Stagger className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {gates.map(g => (
                    <Rise key={g.id}>
                      <Card className="h-full">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="num text-[11px] text-ink-3">{g.ref}</span>
                              <span className="font-semibold text-[14px] truncate">{tx(g.gateLabel, lang)}</span>
                            </div>
                            {g.projectId && (
                              <div className="text-[12px] text-ink-3 mt-1">{isAr ? 'المشروع:' : 'Project:'} <span className="text-brand font-medium num">{g.projectId}</span></div>
                            )}
                          </div>
                          <StatusChip map={GATE_DECISION} value={g.decision} lang={lang} size="xs" />
                        </div>
                        {g.requiredEvidence && (
                          <div className="mt-3 text-[12.5px] text-ink-2">
                            <span className="font-medium text-ink">{isAr ? 'الأدلة المطلوبة: ' : 'Required evidence: '}</span>
                            {tx(g.requiredEvidence, lang)}
                          </div>
                        )}
                        {g.comments && <div className="mt-2.5 text-[12px] text-ink-3 rounded-xl bg-surface-2 px-3 py-2">{g.comments}</div>}
                      </Card>
                    </Rise>
                  ))}
                </Stagger>
              </>
            );
          })()}
        </>
      )}

      {/* ── DECISION RIGHTS (Sprint 2C) ─────────────────────────────────── */}
      {tab === 'rights' && (
        <Rise>
          <Card>
            <CardHead
              title={isAr ? 'صلاحيات القرار الحوكمي' : 'Governance decision rights'}
              subtitle={isAr ? 'تحديد من يملك صلاحية التوصية أو الاعتماد أو الرفض' : 'Define who holds authority to recommend, approve, or reject decisions'}
              icon={<Gavel className="size-4" />}
              action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={openRightForm}>{isAr ? 'إضافة صلاحية' : 'Add right'}</Button>}
            />
            {rightsLoading && <Skeleton className="h-40" />}
            {!rightsLoading && rightsError && <ErrorState lang={lang} message={rightsError} />}
            {!rightsLoading && !rightsError && rights.length === 0 && (
              <EmptyState lang={lang} compact icon={<Gavel className="size-6" />} title={isAr ? 'لا توجد صلاحيات محددة بعد' : 'No decision rights defined yet'}
                action={<Button variant="secondary" icon={<Plus className="size-4" />} onClick={openRightForm}>{isAr ? 'إضافة صلاحية' : 'Add right'}</Button>} />
            )}
            {!rightsLoading && !rightsError && rights.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {SCOPE_OPTIONS.map(scope => {
                    const count = rights.filter(r => r.scope === scope).length;
                    if (count === 0) return null;
                    return <Chip key={scope} tone={SCOPE_MAP[scope].tone}>{SCOPE_MAP[scope][lang]} · <span className="num">{count}</span></Chip>;
                  })}
                  <span className="ms-auto text-[12px] text-ink-3 num">
                    {rights.filter(r => r.isActive !== false).length} {isAr ? 'نشطة' : 'active'} / {rights.length}
                  </span>
                </div>
                <DataTable lang={lang} rows={rights} rowKey={r => r.id} exportName="decision-rights" columns={[
                  { key: 'scope', header: isAr ? 'النطاق' : 'Scope', sort: r => r.scope, cell: r => <span className={cn(r.isActive === false && 'opacity-60')}><StatusChip map={SCOPE_MAP} value={r.scope} lang={lang} size="xs" /></span> },
                  { key: 'type', header: isAr ? 'نوع القرار' : 'Decision type', sort: r => r.decisionType, cell: r => <StatusChip map={DTYPE_MAP} value={r.decisionType} lang={lang} size="xs" dot={false} /> },
                  { key: 'auth', header: isAr ? 'مستوى الصلاحية' : 'Authority', hideBelow: 'md', sort: r => r.authorityLevel ?? '', cell: r => r.authorityLevel ? <StatusChip map={AUTH_MAP} value={r.authorityLevel} lang={lang} size="xs" dot={false} /> : <span className="text-ink-3">—</span> },
                  {
                    key: 'holder', header: isAr ? 'الدور / اللجنة' : 'Role / committee', sort: r => r.roleName ?? '',
                    cell: r => (
                      <div className={cn('min-w-[160px]', r.isActive === false && 'opacity-60')}>
                        <div className="font-medium">{r.roleName || '—'}{r.committeeId && <span className="text-ink-3 font-normal ms-2 num">{r.committeeId}</span>}</div>
                        {r.notes && <div className="text-[11.5px] text-ink-3 line-clamp-1">{r.notes}</div>}
                      </div>
                    ),
                  },
                  {
                    key: 'active', header: isAr ? 'الحالة' : 'Status', sort: r => (r.isActive === false ? 1 : 0),
                    cell: r => {
                      const inactive = r.isActive === false;
                      return (
                        <button type="button" onClick={() => handleToggleActive(r)} disabled={togglingId === r.id}
                          className={cn('inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11.5px] font-medium transition-colors disabled:opacity-50',
                            inactive ? 'bg-surface-3 text-ink-3 hover:text-ink' : 'bg-ok/12 text-ok hover:bg-ok/20')}>
                          <span className="size-1.5 rounded-full bg-current" />
                          {inactive ? (isAr ? 'معطّلة' : 'Inactive') : (isAr ? 'نشطة' : 'Active')}
                        </button>
                      );
                    },
                  },
                ] satisfies Column<GovernanceDecisionRight>[]} />
              </>
            )}
          </Card>
        </Rise>
      )}

      {/* ── EVIDENCE + CONFORMANCE (Sprint 2F) ──────────────────────────── */}
      {tab === 'evidence' && (
        <Stagger className="space-y-4">
          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'أدلة الحوكمة' : 'Governance evidence'}
                subtitle={isAr ? 'المستندات والأدلة الداعمة لعمليات الحوكمة' : 'Documents and references supporting governance processes'}
                icon={<FileSearch className="size-4" />}
                action={<Button size="sm" variant={showEvForm ? 'secondary' : 'primary'} icon={showEvForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowEvForm(v => !v); setEvForm(BLANK_EV); }}>
                  {showEvForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'دليل جديد' : 'Add evidence')}
                </Button>}
              />
              {showEvForm && (
                <InlineForm draft={evDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'عنوان الدليل' : 'Evidence title'} required className="sm:col-span-2">
                      <Input value={evForm.title} onChange={e => setEvForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'عنوان واضح للدليل' : 'Clear evidence title'} />
                    </Field>
                    <Field label={isAr ? 'النوع' : 'Type'}>
                      <Select value={evForm.evidenceType ?? 'document'} onChange={e => setEvForm(f => ({ ...f, evidenceType: e.target.value as EvidenceItem['evidenceType'] }))}>
                        {EV_TYPE_FORM.map(v => <option key={v} value={v}>{EV_TYPE[v][lang]}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'الحالة' : 'Status'}>
                      <Select value={evForm.status ?? 'draft'} onChange={e => setEvForm(f => ({ ...f, status: e.target.value as EvidenceItem['status'] }))}>
                        {EV_STATUS_FORM.map(v => <option key={v} value={v}>{EV_STATUS[v][lang]}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'الرابط' : 'URL'}>
                      <Input dir="ltr" value={evForm.url ?? ''} onChange={e => setEvForm(f => ({ ...f, url: e.target.value }))} placeholder="https://..." />
                    </Field>
                    <Field label={isAr ? 'رمز المرجع' : 'Reference'}>
                      <Input dir="ltr" value={evForm.referenceCode ?? ''} onChange={e => setEvForm(f => ({ ...f, referenceCode: e.target.value }))} placeholder="GOV-DOC-001" />
                    </Field>
                    <Field label={isAr ? 'الوصف' : 'Description'} className="sm:col-span-2">
                      <Input value={evForm.description ?? ''} onChange={e => setEvForm(f => ({ ...f, description: e.target.value }))} placeholder={isAr ? 'وصف مختصر…' : 'Brief description…'} />
                    </Field>
                  </FormGrid>
                  <SaveBar draft={evDraft} onSave={handleCreateEvidence} onCancel={() => setShowEvForm(false)} saving={savingEv} isAr={isAr} />
                </InlineForm>
              )}
              {evidenceLoading ? <Skeleton className="h-32" /> : evidence.length === 0 ? (
                <EmptyState lang={lang} compact icon={<FileSearch className="size-6" />} title={isAr ? 'لا توجد أدلة مسجلة' : 'No governance evidence recorded yet'} />
              ) : (
                <DataTable lang={lang} rows={evidence} rowKey={e => e.id} exportName="governance-evidence" columns={[
                  {
                    key: 'title', header: isAr ? 'الدليل' : 'Evidence', sort: e => e.title,
                    cell: e => (
                      <div className="min-w-[220px]">
                        <div className="font-medium">{e.title}</div>
                        {e.description && <div className="text-[11.5px] text-ink-3 line-clamp-1">{e.description}</div>}
                      </div>
                    ),
                  },
                  { key: 'type', header: isAr ? 'النوع' : 'Type', hideBelow: 'md', sort: e => e.evidenceType ?? 'other', cell: e => <StatusChip map={EV_TYPE} value={e.evidenceType ?? 'other'} lang={lang} size="xs" dot={false} /> },
                  { key: 'ref', header: isAr ? 'المرجع' : 'Reference', hideBelow: 'lg', sort: e => e.referenceCode ?? '', cell: e => <span className="num text-ink-2 text-[12px]">{e.referenceCode || '—'}</span> },
                  { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: e => e.status ?? 'draft', cell: e => <StatusChip map={EV_STATUS} value={e.status ?? 'draft'} lang={lang} size="xs" /> },
                  {
                    key: 'url', header: '', cell: e => e.url
                      ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12px] text-brand hover:underline"><ExternalLink className="size-3.5" />{isAr ? 'فتح الرابط' : 'Open'}</a>
                      : null,
                  },
                ] satisfies Column<EvidenceItem>[]} />
              )}
            </Card>
          </Rise>

          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'سجل الامتثال والمطابقة' : 'Conformance summary'}
                subtitle={isAr ? 'تقييم مدى مطابقة العمليات لمتطلبات الحوكمة' : 'Assessment of process conformance to governance requirements'}
                icon={<ClipboardCheck className="size-4" />}
                action={<Button size="sm" variant={showCfForm ? 'secondary' : 'primary'} icon={showCfForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowCfForm(v => !v); setCfForm(BLANK_CF); }}>
                  {showCfForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'تقييم جديد' : 'Add assessment')}
                </Button>}
              />
              {showCfForm && (
                <InlineForm draft={cfDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'مجال المطابقة' : 'Area'}>
                      <Select value={cfForm.conformanceArea ?? 'other'} onChange={e => setCfForm(f => ({ ...f, conformanceArea: e.target.value as ConformanceRecord['conformanceArea'] }))}>
                        {Object.entries(CF_AREAS).map(([v, l]) => <option key={v} value={v}>{l[lang]}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'الحالة' : 'Status'}>
                      <Select value={cfForm.status ?? 'not_assessed'} onChange={e => setCfForm(f => ({ ...f, status: e.target.value as ConformanceRecord['status'] }))}>
                        {Object.entries(CF_STATUS).map(([v, s]) => <option key={v} value={v}>{s[lang]}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'المبرر' : 'Rationale'} className="sm:col-span-2">
                      <Input value={cfForm.rationale ?? ''} onChange={e => setCfForm(f => ({ ...f, rationale: e.target.value }))} placeholder={isAr ? 'اشرح أساس التقييم…' : 'Explain basis for assessment…'} />
                    </Field>
                  </FormGrid>
                  <SaveBar draft={cfDraft} onSave={handleCreateConformance} onCancel={() => setShowCfForm(false)} saving={savingCf} isAr={isAr} />
                </InlineForm>
              )}
              {conformance.length === 0 ? (
                <EmptyState lang={lang} compact icon={<ClipboardCheck className="size-6" />} title={isAr ? 'لا توجد تقييمات مطابقة مسجلة' : 'No conformance assessments recorded yet'} />
              ) : (
                <>
                  <div className="mb-5">
                    <StackedBar height={36} segments={Object.keys(CF_STATUS).map(k => ({
                      value: conformance.filter(c => (c.status ?? 'not_assessed') === k).length,
                      color: TONE_COLOR[CF_STATUS[k].tone], hatch: CF_STATUS[k].tone === 'neutral', label: CF_STATUS[k][lang],
                    }))} />
                    <Legend className="mt-3" items={Object.keys(CF_STATUS).map(k => ({
                      label: CF_STATUS[k][lang], color: TONE_COLOR[CF_STATUS[k].tone], hatch: CF_STATUS[k].tone === 'neutral',
                      value: conformance.filter(c => (c.status ?? 'not_assessed') === k).length,
                    })).filter(i => i.value > 0)} />
                  </div>
                  <DataTable lang={lang} rows={conformance} rowKey={c => c.id} columns={[
                    { key: 'area', header: isAr ? 'المجال' : 'Area', sort: c => c.conformanceArea ?? 'other', cell: c => <span className="font-medium">{(CF_AREAS[c.conformanceArea ?? 'other'] ?? CF_AREAS.other)[lang]}</span> },
                    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: c => c.status ?? 'not_assessed', cell: c => <StatusChip map={CF_STATUS} value={c.status ?? 'not_assessed'} lang={lang} size="xs" /> },
                    { key: 'why', header: isAr ? 'المبرر' : 'Rationale', hideBelow: 'md', cell: c => <span className="text-ink-2 text-[12.5px] line-clamp-2">{c.rationale || '—'}</span> },
                  ] satisfies Column<ConformanceRecord>[]} />
                </>
              )}
            </Card>
          </Rise>
        </Stagger>
      )}

      {/* ── ACCOUNTABILITY + RACI (Sprint 2G) ───────────────────────────── */}
      {tab === 'accountability' && (
        <Stagger className="space-y-4">
          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'أدوار المساءلة' : 'Accountability roles'}
                subtitle={isAr ? 'تعريف الأدوار المرتبطة بالمساءلة في نطاقات مكتب إدارة المشاريع' : 'Define accountability roles across PMO scopes'}
                icon={<Users className="size-4" />}
                action={<Button size="sm" variant={showRoleForm ? 'secondary' : 'primary'} icon={showRoleForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowRoleForm(v => !v); setRoleForm(BLANK_ROLE); }}>
                  {showRoleForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'إضافة دور' : 'Add role')}
                </Button>}
              />
              {showRoleForm && (
                <InlineForm draft={roleDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'اسم الدور (بالعربية)' : 'Role name (Arabic)'} required>
                      <Input value={roleForm.name} onChange={e => setRoleForm(f => ({ ...f, name: e.target.value }))} placeholder={isAr ? 'مثال: مدير المشروع' : 'e.g. Project Manager'} />
                    </Field>
                    <Field label={isAr ? 'اسم الدور (بالإنجليزية)' : 'Role name (English)'}>
                      <Input dir="ltr" value={roleForm.nameEn ?? ''} onChange={e => setRoleForm(f => ({ ...f, nameEn: e.target.value }))} placeholder="e.g. Project Manager" />
                    </Field>
                    <Field label={isAr ? 'رمز الدور' : 'Role code'}>
                      <Input dir="ltr" value={roleForm.code ?? ''} onChange={e => setRoleForm(f => ({ ...f, code: e.target.value }))} placeholder="PM, PMO-DIR, ..." />
                    </Field>
                    <Field label={isAr ? 'النطاق' : 'Scope'}>
                      <Select value={roleForm.scope ?? 'governance'} onChange={e => setRoleForm(f => ({ ...f, scope: e.target.value as AccountabilityRole['scope'] }))}>
                        {ROLE_SCOPE_OPTIONS.map(s => <option key={s} value={s}>{ROLE_SCOPE_LABEL[s as string]?.[lang] ?? s}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'الوصف' : 'Description'} className="sm:col-span-2">
                      <Input value={roleForm.description ?? ''} onChange={e => setRoleForm(f => ({ ...f, description: e.target.value }))} placeholder={isAr ? 'وصف مختصر للدور…' : 'Brief description of the role…'} />
                    </Field>
                    <div className="sm:col-span-2">
                      <Toggle checked={roleForm.isActive !== false} onChange={v => setRoleForm(f => ({ ...f, isActive: v }))} label={isAr ? 'الدور نشط' : 'Role is active'} />
                    </div>
                  </FormGrid>
                  <SaveBar draft={roleDraft} onSave={handleCreateRole} onCancel={() => setShowRoleForm(false)} saving={savingRole} isAr={isAr} disabled={!roleForm.name.trim()} />
                </InlineForm>
              )}
              {acctLoading ? <Skeleton className="h-32" /> : roles.length === 0 ? (
                <EmptyState lang={lang} compact icon={<Users className="size-6" />} title={isAr ? 'لا توجد أدوار محددة بعد' : 'No accountability roles defined yet'} />
              ) : (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {roles.map(role => {
                    const inactive = role.isActive === false;
                    return (
                      <div key={role.id} className={cn('rounded-inner border border-line bg-surface-2 p-4', inactive && 'opacity-60')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {role.code && <Chip tone="dark" size="xs"><span className="num">{role.code}</span></Chip>}
                            <span className="font-semibold text-[13.5px] truncate">{isAr ? role.name : (role.nameEn || role.name)}</span>
                          </div>
                          <Chip tone={inactive ? 'neutral' : 'ok'} size="xs" dot>{inactive ? (isAr ? 'معطّل' : 'Inactive') : (isAr ? 'نشط' : 'Active')}</Chip>
                        </div>
                        {role.scope && <div className="mt-2"><Chip size="xs">{ROLE_SCOPE_LABEL[role.scope as string]?.[lang] ?? role.scope}</Chip></div>}
                        {role.description && <p className="text-[12px] text-ink-3 mt-2 line-clamp-2">{role.description}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </Rise>

          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'مصفوفة RACI للحوكمة' : 'RACI assignments: governance'}
                subtitle={isAr ? 'تسجيل المسؤوليات والمساءلة لأنشطة الحوكمة' : 'Record Responsible/Accountable/Consulted/Informed for governance activities'}
                icon={<Grid3x3 className="size-4" />}
                action={<Button size="sm" variant={showRaciForm ? 'secondary' : 'primary'} icon={showRaciForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowRaciForm(v => !v); setRaciForm(BLANK_RACI); }}>
                  {showRaciForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'إضافة مهمة' : 'Add assignment')}
                </Button>}
              />
              {showRaciForm && (
                <InlineForm draft={raciDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'نوع الهدف' : 'Target type'}>
                      <Select value={raciForm.targetType} onChange={e => setRaciForm(f => ({ ...f, targetType: e.target.value as RaciAssignment['targetType'] }))}>
                        {RACI_TARGET_TYPES.map(t => <option key={t} value={t}>{TARGET_LABEL[t]?.[lang] ?? t}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'نوع RACI' : 'RACI type'}>
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(RACI_MAP) as RaciAssignment['raci'][]).map(r => (
                          <ChoicePill key={r} on={raciForm.raci === r} tone={RACI_MAP[r].tone} onClick={() => setRaciForm(f => ({ ...f, raci: r }))}>
                            <strong className="num">{RACI_MAP[r].letter}</strong> {RACI_MAP[r][lang]}
                          </ChoicePill>
                        ))}
                      </div>
                    </Field>
                    <Field label={isAr ? 'النشاط / المهمة' : 'Activity'} className="sm:col-span-2">
                      <Input value={raciForm.activity ?? ''} onChange={e => setRaciForm(f => ({ ...f, activity: e.target.value }))} placeholder={isAr ? 'مثال: اعتماد ميزانية المشروع' : 'e.g. Approve project budget'} />
                    </Field>
                    <Field label={isAr ? 'اسم الدور' : 'Role name'}>
                      <Input value={raciForm.roleName ?? ''} onChange={e => setRaciForm(f => ({ ...f, roleName: e.target.value }))} placeholder={isAr ? 'مثال: مدير مكتب إدارة المشاريع' : 'e.g. PMO Director'} />
                    </Field>
                    <Field label={isAr ? 'اسم الشخص' : 'Person name'}>
                      <Input value={raciForm.userName ?? ''} onChange={e => setRaciForm(f => ({ ...f, userName: e.target.value }))} placeholder={isAr ? 'اختياري' : 'Optional'} />
                    </Field>
                    <Field label={isAr ? 'ملاحظات' : 'Notes'} className="sm:col-span-2">
                      <Input value={raciForm.notes ?? ''} onChange={e => setRaciForm(f => ({ ...f, notes: e.target.value }))} placeholder={isAr ? 'ملاحظات إضافية…' : 'Additional notes…'} />
                    </Field>
                  </FormGrid>
                  <SaveBar draft={raciDraft} onSave={handleCreateRaci} onCancel={() => setShowRaciForm(false)} saving={savingRaci} isAr={isAr} />
                </InlineForm>
              )}
              {!acctLoading && raciItems.length === 0 ? (
                <EmptyState lang={lang} compact icon={<Grid3x3 className="size-6" />} title={isAr ? 'لا توجد مهام RACI مسجلة' : 'No RACI assignments recorded yet'} />
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                    {(Object.keys(RACI_MAP) as RaciAssignment['raci'][]).map(r => (
                      <MiniStat key={r} label={`${RACI_MAP[r].letter} · ${RACI_MAP[r][lang]}`} value={fmtNum(raciItems.filter(x => x.raci === r).length, lang)} tone={RACI_MAP[r].tone} />
                    ))}
                  </div>
                  <DataTable lang={lang} rows={raciItems} rowKey={r => r.id} exportName="governance-raci" columns={[
                    {
                      key: 'raci', header: 'RACI', width: '64px', sort: r => RACI_MAP[r.raci]?.letter ?? r.raci,
                      cell: r => <span className={cn('grid place-items-center size-8 rounded-xl num font-semibold text-[13px]', TONE_TILE[RACI_MAP[r.raci]?.tone ?? 'neutral'])}>{RACI_MAP[r.raci]?.letter ?? '?'}</span>,
                    },
                    {
                      key: 'activity', header: isAr ? 'النشاط' : 'Activity', sort: r => r.activity ?? '',
                      cell: r => (
                        <div className="min-w-[200px]">
                          <div className="font-medium">{r.activity || '—'}</div>
                          {r.notes && <div className="text-[11.5px] text-ink-3 line-clamp-1">{r.notes}</div>}
                        </div>
                      ),
                    },
                    { key: 'type', header: isAr ? 'الدور في المصفوفة' : 'Assignment', hideBelow: 'md', sort: r => r.raci, cell: r => <StatusChip map={RACI_MAP} value={r.raci} lang={lang} size="xs" /> },
                    { key: 'target', header: isAr ? 'الهدف' : 'Target', hideBelow: 'lg', sort: r => r.targetType, cell: r => <Chip size="xs">{TARGET_LABEL[r.targetType]?.[lang] ?? r.targetType}</Chip> },
                    { key: 'role', header: isAr ? 'الدور' : 'Role', sort: r => r.roleName ?? '', cell: r => <span className="text-ink-2">{r.roleName || '—'}</span> },
                    { key: 'person', header: isAr ? 'الشخص' : 'Person', hideBelow: 'md', sort: r => r.userName ?? '', cell: r => <span className="text-ink-2">{r.userName || '—'}</span> },
                  ] satisfies Column<RaciAssignment>[]} />
                </>
              )}
            </Card>
          </Rise>
        </Stagger>
      )}

      {/* ── STANDARDS (Sprint 2L) ───────────────────────────────────────── */}
      {tab === 'standards' && (
        <Stagger className="space-y-4">
          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'أطر المعايير والمقاييس' : 'Standard frameworks'}
                subtitle={isAr ? 'أضف الأطر المرجعية التي ترغب في قياس الامتثال لها، ولا تُضاف معايير ISO تلقائيًا' : 'Add reference frameworks to track alignment — ISO controls are not auto-seeded'}
                icon={<Library className="size-4" />}
                action={<Button size="sm" variant={showFwForm ? 'secondary' : 'primary'} icon={showFwForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowFwForm(v => !v); }}>
                  {showFwForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'إضافة إطار' : 'Add framework')}
                </Button>}
              />
              {showFwForm && (
                <InlineForm draft={fwDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'الرمز' : 'Code'} required>
                      <Input dir="ltr" value={fwForm.code} onChange={e => setFwForm(f => ({ ...f, code: e.target.value }))} placeholder="ISO-21500, PMBOK-7, ..." />
                    </Field>
                    <Field label={isAr ? 'الإصدار' : 'Version'}>
                      <Input dir="ltr" value={fwForm.version ?? ''} onChange={e => setFwForm(f => ({ ...f, version: e.target.value }))} placeholder="2021, v7, ..." />
                    </Field>
                    <Field label={isAr ? 'الاسم الكامل' : 'Full name'} required className="sm:col-span-2">
                      <Input value={fwForm.name} onChange={e => setFwForm(f => ({ ...f, name: e.target.value }))} placeholder={isAr ? 'مثال: إدارة المشاريع وفق ISO 21500' : 'e.g. ISO 21500 Project Management'} />
                    </Field>
                    <Field label={isAr ? 'الوصف' : 'Description'} className="sm:col-span-2">
                      <Input value={fwForm.description ?? ''} onChange={e => setFwForm(f => ({ ...f, description: e.target.value }))} placeholder={isAr ? 'وصف مختصر للإطار…' : 'Brief description…'} />
                    </Field>
                  </FormGrid>
                  <SaveBar draft={fwDraft} onSave={handleCreateFramework} onCancel={() => setShowFwForm(false)} saving={savingFw} isAr={isAr} disabled={!fwForm.code.trim() || !fwForm.name.trim()} />
                </InlineForm>
              )}
              {fwLoading ? <Skeleton className="h-32" /> : frameworks.length === 0 ? (
                <EmptyState lang={lang} compact icon={<Library className="size-6" />}
                  title={isAr ? 'لم تُضف أطر معايير بعد' : 'No frameworks added yet'}
                  body={isAr ? 'أضف الأطر التي تريد قياس التوافق معها.' : 'Add the standards you want to align with.'} />
              ) : (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {frameworks.map(fw => (
                    <div key={fw.id} className="rounded-inner border border-line bg-surface-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Chip tone="dark" size="xs"><span className="num">{fw.code}</span></Chip>
                        <StatusChip map={FW_STATUS} value={fw.status} lang={lang} size="xs" />
                      </div>
                      <div className="font-semibold text-[13.5px] mt-2.5">{fw.name}</div>
                      {fw.version && <div className="text-[11.5px] text-ink-3 num mt-0.5">v{fw.version}</div>}
                      {fw.description && <p className="text-[12px] text-ink-3 mt-2 line-clamp-2">{fw.description}</p>}
                      <div className="text-[11.5px] text-ink-3 mt-3 num">
                        {alignments.filter(a => a.frameworkId === fw.id).length} {isAr ? 'رابط توافق' : 'alignments'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Rise>

          <Rise>
            <Card>
              <CardHead
                title={isAr ? 'ربط التوافق مع المعايير' : 'Standard alignments'}
                subtitle={isAr ? 'سجل كيفية توافق أنشطة الحوكمة مع الإطار المرجعي، وهو تقييم ذاتي للمتابعة فقط' : 'Record how governance activities relate to standards — advisory self-assessment only'}
                icon={<Link2 className="size-4" />}
                action={<Button size="sm" variant={showAlForm ? 'secondary' : 'primary'} icon={showAlForm ? undefined : <Plus className="size-3.5" />} onClick={() => { setShowAlForm(v => !v); }}>
                  {showAlForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'إضافة ربط' : 'Add alignment')}
                </Button>}
              />
              {showAlForm && (
                <InlineForm draft={alDraft}>
                  <FormGrid>
                    <Field label={isAr ? 'الإطار المرجعي' : 'Framework'}>
                      <Select value={alForm.frameworkId}
                        onChange={e => {
                          if (e.target.value === ADD_NEW) { setQuickFwForm({ code: '', name: '' }); setQuickFwError(''); setQuickFw(true); return; }
                          setAlForm(f => ({ ...f, frameworkId: e.target.value }));
                        }}>
                        <option value="">{isAr ? '— اختر إطارًا —' : '— Select framework —'}</option>
                        {frameworks.map(fw => <option key={fw.id} value={fw.id}>{fw.code} - {fw.name}</option>)}
                        <AddNewOption isAr={isAr} label={isAr ? 'إضافة إطار مرجعي جديد…' : 'Add new framework…'} />
                      </Select>
                    </Field>
                    <Field label={isAr ? 'حالة التوافق' : 'Alignment status'}>
                      <Select value={alForm.alignmentStatus ?? 'not_assessed'} onChange={e => setAlForm(f => ({ ...f, alignmentStatus: e.target.value as StandardAlignment['alignmentStatus'] }))}>
                        {Object.entries(AL_STATUS).map(([v, s]) => <option key={v} value={v}>{s[lang]}</option>)}
                      </Select>
                    </Field>
                    <Field label={isAr ? 'رمز البند / المجال' : 'Control code / domain'} className="sm:col-span-2">
                      <Input value={alForm.controlId ?? ''} onChange={e => setAlForm(f => ({ ...f, controlId: e.target.value }))} placeholder={isAr ? 'مثال: 4.3.1 أو إدارة الجاهزية' : 'e.g. 4.3.1 or Readiness Management'} />
                    </Field>
                    <Field label={isAr ? 'المبرر / الملاحظة' : 'Rationale / note'} className="sm:col-span-2">
                      <Input value={alForm.rationale ?? ''} onChange={e => setAlForm(f => ({ ...f, rationale: e.target.value }))} placeholder={isAr ? 'كيف يتوافق هذا مع المعيار؟' : 'How does this align with the standard?'} />
                    </Field>
                  </FormGrid>
                  <SaveBar draft={alDraft} onSave={handleCreateAlignment} onCancel={() => setShowAlForm(false)} saving={savingAl} isAr={isAr} disabled={!alForm.frameworkId} />
                </InlineForm>
              )}
              {alignments.length === 0 ? (
                <EmptyState lang={lang} compact icon={<Link2 className="size-6" />} title={isAr ? 'لا توجد روابط توافق مسجلة بعد' : 'No alignment records yet'} />
              ) : (
                <DataTable lang={lang} rows={alignments} rowKey={a => a.id} exportName="standard-alignments" columns={[
                  { key: 'fw', header: isAr ? 'الإطار' : 'Framework', sort: a => frameworks.find(f => f.id === a.frameworkId)?.code ?? '', cell: a => { const fw = frameworks.find(f => f.id === a.frameworkId); return fw ? <Chip tone="dark" size="xs"><span className="num">{fw.code}</span></Chip> : <span className="text-ink-3">—</span>; } },
                  { key: 'control', header: isAr ? 'البند' : 'Control', sort: a => a.controlId ?? '', cell: a => <span className="text-ink-2">{a.controlId || '—'}</span> },
                  { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: a => a.alignmentStatus ?? 'not_assessed', cell: a => <StatusChip map={AL_STATUS} value={a.alignmentStatus ?? 'not_assessed'} lang={lang} size="xs" /> },
                  { key: 'why', header: isAr ? 'المبرر' : 'Rationale', hideBelow: 'md', cell: a => <span className="text-ink-2 text-[12.5px] line-clamp-2">{a.rationale || '—'}</span> },
                ] satisfies Column<StandardAlignment>[]} />
              )}
            </Card>
          </Rise>
        </Stagger>
      )}

      {quickFw && (
        <QuickCreateModal
          title={isAr ? 'إطار مرجعي جديد' : 'New framework'}
          subtitle={isAr ? 'يمكنك إكمال وصفه وإصداره لاحقًا من قسم الأطر' : 'Add its description and version later from the frameworks section'}
          saving={quickFwSaving}
          error={quickFwError}
          onClose={() => setQuickFw(false)}
          onSubmit={async () => {
            if (!quickFwForm.code.trim() || !quickFwForm.name.trim()) {
              setQuickFwError(isAr ? 'الرمز والاسم مطلوبان' : 'Code and name are required'); return;
            }
            if (!profile?.orgId || !user?.uid) return;
            setQuickFwSaving(true); setQuickFwError('');
            try {
              const input: CreateFrameworkInput = { code: quickFwForm.code.trim(), name: quickFwForm.name.trim(), description: '', version: '', status: 'active' };
              const id = await createStandardFramework(profile.orgId, user.uid, input);
              setFrameworks(prev => [{ id, orgId: profile.orgId, code: input.code, name: input.name, description: input.description, version: input.version, status: 'active', createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid }, ...prev]);
              setAlForm(f => ({ ...f, frameworkId: id }));
              setQuickFw(false);
            } catch {
              setQuickFwError(isAr ? 'تعذّر الحفظ، يُرجى المحاولة مرة أخرى' : 'Save failed, please retry');
            } finally { setQuickFwSaving(false); }
          }}
        >
          <FormGrid className="sm:grid-cols-[1fr_2fr]">
            <Field label={isAr ? 'الرمز' : 'Code'} required>
              <Input dir="ltr" value={quickFwForm.code} placeholder="ISO 21500" onChange={e => setQuickFwForm(f => ({ ...f, code: e.target.value }))} />
            </Field>
            <Field label={isAr ? 'الاسم' : 'Name'} required>
              <Input value={quickFwForm.name} onChange={e => setQuickFwForm(f => ({ ...f, name: e.target.value }))} />
            </Field>
          </FormGrid>
        </QuickCreateModal>
      )}

      {/* ── MODAL: create decision right ─────────────────────────────────── */}
      <Modal
        open={showRightForm}
        onOpenChange={v => { if (!v) setShowRightForm(false); }}
        title={isAr ? 'إضافة صلاحية قرار حوكمي' : 'Add governance decision right'}
        footer={<>
          <SaveDraftButton draft={rightDraft} />
          <div className="flex-1" />
          <Button variant="secondary" onClick={() => setShowRightForm(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={handleCreateRight} loading={savingRight}>{isAr ? 'حفظ' : 'Save'}</Button>
        </>}
      >
        <DraftNotice draft={rightDraft} />
        <div className="space-y-4">
          <FormGrid>
            <Field label={isAr ? 'النطاق' : 'Scope'}>
              <Select value={rightForm.scope} onChange={e => setRightForm(f => ({ ...f, scope: e.target.value as GovernanceDecisionRight['scope'] }))}>
                {SCOPE_OPTIONS.map(s => <option key={s} value={s}>{SCOPE_MAP[s][lang]}</option>)}
              </Select>
            </Field>
            <Field label={isAr ? 'نوع القرار' : 'Decision type'}>
              <Select value={rightForm.decisionType} onChange={e => setRightForm(f => ({ ...f, decisionType: e.target.value as GovernanceDecisionRight['decisionType'] }))}>
                {DTYPE_OPTIONS.map(d => <option key={d} value={d}>{DTYPE_MAP[d][lang]}</option>)}
              </Select>
            </Field>
          </FormGrid>
          <Field label={isAr ? 'مستوى الصلاحية' : 'Authority level'}>
            <div className="flex flex-wrap gap-1.5">
              {AUTH_OPTIONS.map(al => (
                <ChoicePill key={al} on={rightForm.authorityLevel === al} tone={AUTH_MAP[al].tone} onClick={() => setRightForm(f => ({ ...f, authorityLevel: al }))}>
                  {AUTH_MAP[al][lang]}
                </ChoicePill>
              ))}
            </div>
          </Field>
          <Field label={isAr ? 'اسم الدور' : 'Role name'}>
            <Input value={rightForm.roleName ?? ''} onChange={e => setRightForm(f => ({ ...f, roleName: e.target.value }))} placeholder={isAr ? 'مثال: مدير مكتب إدارة المشاريع' : 'e.g. PMO Director'} />
          </Field>
          <FormGrid>
            <Field label={isAr ? 'رمز اللجنة' : 'Committee ID'}>
              <Input dir="ltr" value={rightForm.committeeId ?? ''} onChange={e => setRightForm(f => ({ ...f, committeeId: e.target.value }))} placeholder="CMT-001" />
            </Field>
            <Field label={isAr ? 'رمز الجهة' : 'Entity ID'}>
              <Input dir="ltr" value={rightForm.entityId ?? ''} onChange={e => setRightForm(f => ({ ...f, entityId: e.target.value }))} placeholder="ENT-001" />
            </Field>
          </FormGrid>
          <Field label={isAr ? 'ملاحظات' : 'Notes'}>
            <Textarea rows={2} value={rightForm.notes ?? ''} onChange={e => setRightForm(f => ({ ...f, notes: e.target.value }))} placeholder={isAr ? 'ملاحظات إضافية…' : 'Additional notes…'} />
          </Field>
          <Toggle checked={rightForm.isActive !== false} onChange={v => setRightForm(f => ({ ...f, isActive: v }))} label={isAr ? 'الصلاحية نشطة' : 'Right is active'} />
          {rightFormErr && <Alert tone="bad">{rightFormErr}</Alert>}
        </div>
      </Modal>
    </AppShell>
  );
}

// ===========================================================================
// Local helpers
// ===========================================================================

/** Inline create form shown at the top of a section card */
function InlineForm({ children, draft }: { children: React.ReactNode; draft?: FormDraft }) {
  return (
    <div className="rounded-inner border border-brand/25 bg-brand-soft/40 p-4 sm:p-5 mb-5">
      {draft && <DraftNotice draft={draft} />}
      {children}
    </div>
  );
}

function SaveBar({ onSave, onCancel, saving, isAr, disabled, draft }: {
  onSave: () => void; onCancel: () => void; saving: boolean; isAr: boolean; disabled?: boolean; draft?: FormDraft;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-4 mt-4 border-t border-line">
      {draft && <SaveDraftButton draft={draft} />}
      <div className="flex-1" />
      <Button variant="secondary" size="sm" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
      <Button size="sm" onClick={onSave} loading={saving} disabled={disabled}>{isAr ? 'حفظ' : 'Save'}</Button>
    </div>
  );
}

/** Pill used as a single-choice option (RACI type, authority level) */
function ChoicePill({ on, tone, onClick, children }: { on: boolean; tone: Tone; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn('inline-flex items-center gap-1 h-8 px-3 rounded-full text-[12px] border transition-colors',
        on ? cn(TONE_TILE[tone], 'border-current font-semibold') : 'border-line-strong bg-surface text-ink-3 hover:text-ink hover:border-ink-3')}>
      {children}
    </button>
  );
}
