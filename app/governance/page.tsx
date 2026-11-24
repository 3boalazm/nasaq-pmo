'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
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

const PAGE_TITLE = { ar: 'بوابات الحوكمة', en: 'Governance Gates' };

// ---- Gate decision config ----

const DECISION_CFG: Record<GateDecision, { ar: string; color: string; bg: string; icon: string }> = {
  approved: { ar: 'معتمد',  color: '#059669', bg: '#d1fae5', icon: 'V' },
  pending:  { ar: 'معلق',   color: '#d97706', bg: '#fef3c7', icon: '...' },
  rejected: { ar: 'مرفوض', color: '#dc2626', bg: '#fee2e2', icon: 'X' },
  deferred: { ar: 'مؤجل',  color: '#6b7280', bg: '#f3f4f6', icon: '->' },
};

// ---- Decision right configs ----

const SCOPE_CFG: Record<GovernanceDecisionRight['scope'], { ar: string; en: string; color: string; bg: string }> = {
  demand:    { ar: 'طلب',     en: 'Demand',    color: '#1d4ed8', bg: '#dbeafe' },
  project:   { ar: 'مشروع',  en: 'Project',   color: '#0f766e', bg: '#ccfbf1' },
  program:   { ar: 'برنامج', en: 'Program',   color: '#7c3aed', bg: '#ede9fe' },
  portfolio: { ar: 'محفظة',  en: 'Portfolio', color: '#c2410c', bg: '#ffedd5' },
};

const DTYPE_CFG: Record<GovernanceDecisionRight['decisionType'], { ar: string; en: string; color: string }> = {
  recommend: { ar: 'توصية',  en: 'Recommend', color: '#2563eb' },
  approve:   { ar: 'اعتماد', en: 'Approve',   color: '#059669' },
  reject:    { ar: 'رفض',    en: 'Reject',    color: '#dc2626' },
  defer:     { ar: 'تاجيل',  en: 'Defer',     color: '#6b7280' },
  escalate:  { ar: 'تصعيد',  en: 'Escalate',  color: '#d97706' },
  close:     { ar: 'اغلاق',  en: 'Close',     color: '#374151' },
};

const AUTH_CFG: Record<NonNullable<GovernanceDecisionRight['authorityLevel']>, { ar: string; en: string; color: string; bg: string }> = {
  advisory:       { ar: 'استشاري',     en: 'Advisory',       color: '#6b7280', bg: '#f3f4f6' },
  recommender:    { ar: 'موصي',        en: 'Recommender',    color: '#2563eb', bg: '#dbeafe' },
  approver:       { ar: 'معتمد',       en: 'Approver',       color: '#059669', bg: '#d1fae5' },
  final_approver: { ar: 'معتمد نهائي', en: 'Final Approver', color: '#7c3aed', bg: '#ede9fe' },
};

const SCOPE_OPTIONS: GovernanceDecisionRight['scope'][] = ['demand', 'project', 'program', 'portfolio'];
const DTYPE_OPTIONS: GovernanceDecisionRight['decisionType'][] = ['recommend', 'approve', 'reject', 'defer', 'escalate', 'close'];
const AUTH_OPTIONS: NonNullable<GovernanceDecisionRight['authorityLevel']>[] = ['advisory', 'recommender', 'approver', 'final_approver'];

// ---- RACI config (Sprint 2G) ----

const RACI_CFG: Record<RaciAssignment['raci'], { ar: string; en: string; color: string; bg: string; letter: string }> = {
  responsible: { ar: 'المسؤول',      en: 'Responsible', color: '#0f766e', bg: '#ccfbf1', letter: 'R' },
  accountable: { ar: 'المحاسب',      en: 'Accountable', color: '#7c3aed', bg: '#ede9fe', letter: 'A' },
  consulted:   { ar: 'يستشار',       en: 'Consulted',   color: '#2563eb', bg: '#dbeafe', letter: 'C' },
  informed:    { ar: 'يبلغ',         en: 'Informed',    color: '#6b7280', bg: '#f3f4f6', letter: 'I' },
};

const ROLE_SCOPE_OPTIONS: AccountabilityRole['scope'][] = [
  'organization', 'demand', 'project', 'program', 'portfolio', 'governance', 'benefits',
];

const RACI_TARGET_TYPES: RaciAssignment['targetType'][] = [
  'request', 'project', 'program', 'portfolio', 'benefit', 'decision', 'governance', 'closure',
];

// ---- Evidence / Conformance configs ----

const EV_COLORS: Record<string, string> = {
  document: '#2563eb', link: '#7c3aed', note: '#6b7280',
  approval: '#059669', meeting_minutes: '#d97706',
  report: '#0f766e', screenshot: '#dc2626', other: '#94a3b8',
};

const CF_STATUS: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  not_assessed:         { ar: 'لم يقيم',      en: 'Not Assessed',         color: '#6b7280', bg: '#f3f4f6' },
  conformant:           { ar: 'مطابق',         en: 'Conformant',           color: '#059669', bg: '#d1fae5' },
  partially_conformant: { ar: 'مطابق جزئيا',  en: 'Partially Conformant', color: '#d97706', bg: '#fef3c7' },
  non_conformant:       { ar: 'غير مطابق',     en: 'Non-Conformant',       color: '#dc2626', bg: '#fee2e2' },
  not_applicable:       { ar: 'لا ينطبق',      en: 'Not Applicable',       color: '#94a3b8', bg: '#f1f5f9' },
};

const CF_AREAS: Record<string, [string, string]> = {
  strategy_alignment: ['توافق الاستراتيجية', 'Strategy Alignment'],
  business_case:      ['جدوى الاعمال',        'Business Case'],
  approval:           ['الاعتماد',             'Approval'],
  governance:         ['الحوكمة',              'Governance'],
  benefits:           ['الفوائد',              'Benefits'],
  closure:            ['الاغلاق',              'Closure'],
  risk:               ['المخاطر',              'Risk'],
  stakeholder:        ['اصحاب المصلحة',        'Stakeholder'],
  other:              ['اخرى',                 'Other'],
};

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

// ---- Gate state type ----

type GatesState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; gates: GovernanceGate[] };

// ===========================================================================
// Page component
// ===========================================================================

export default function GovernancePage() {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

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

  // Drafts for every governance form on this page
  const rightDraft = useFormDraft({ formKey: 'gov:right:new', value: rightForm, onRestore: setRightForm, open: showRightForm, onFound: () => setShowRightForm(true) });
  const evDraft    = useFormDraft({ formKey: 'gov:evidence:new', value: evForm, onRestore: setEvForm, open: showEvForm, onFound: () => setShowEvForm(true) });
  const cfDraft    = useFormDraft({ formKey: 'gov:conformance:new', value: cfForm, onRestore: setCfForm, open: showCfForm, onFound: () => setShowCfForm(true) });
  const roleDraft  = useFormDraft({ formKey: 'gov:role:new', value: roleForm, onRestore: setRoleForm, open: showRoleForm, onFound: () => setShowRoleForm(true) });
  const raciDraft  = useFormDraft({ formKey: 'gov:raci:new', value: raciForm, onRestore: setRaciForm, open: showRaciForm, onFound: () => setShowRaciForm(true) });
  const fwDraft    = useFormDraft({ formKey: 'gov:framework:new', value: fwForm, onRestore: setFwForm, open: showFwForm, onFound: () => setShowFwForm(true) });
  const alDraft    = useFormDraft({ formKey: 'gov:alignment:new', value: alForm, onRestore: setAlForm, open: showAlForm, onFound: () => setShowAlForm(true) });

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
    } catch { setRightFormErr(isAr ? 'فشل الحفظ' : 'Save failed'); }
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

  // ===========================================================================
  // Render
  // ===========================================================================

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

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* ----------------------------------------------------------------
            SPRINT 2K: GOVERNANCE READINESS OVERVIEW (static)
        ---------------------------------------------------------------- */}

        <div style={{
          padding: '12px 16px',
          background: 'var(--color-bg-card)',
          border: '1px solid #c7d2fe',
          borderRadius: 10,
          borderInlineStart: '4px solid #6366f1',
          marginBottom: 4,
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4338ca', marginBottom: 6 }}>
            {isAr ? 'جاهزية الحوكمة' : 'Governance Readiness'}
          </div>
          <p style={{ margin: 0, fontSize: 12, color: '#64748b', lineHeight: 1.6 }}>
            {isAr
              ? 'تقييم مدى توافر بيانات الحوكمة اللازمة للطلبات والمشاريع — يُعرض كمؤشر اختياري بدون تأثير على سير العمل. الهدف هو تشجيع اكتمال البيانات لا إلزامها.'
              : 'An advisory readiness score is computed for each request and project based on available governance data. It encourages data completeness without blocking any workflow transitions.'}
          </p>
          <div style={{ marginTop: 6, display: 'flex', gap: 12, fontSize: 11, flexWrap: 'wrap' }}>
            {[['0-49', '#dc2626', '#fee2e2', isAr ? 'يحتاج اهتمام' : 'Needs Attention'],
              ['50-79', '#d97706', '#fef3c7', isAr ? 'مستعد جزئياً' : 'Partially Ready'],
              ['80-100', '#059669', '#d1fae5', isAr ? 'مستعد' : 'Ready'],
            ].map(([range, color, bg, label]) => (
              <span key={range as string} style={{ padding: '2px 8px', borderRadius: 20, background: bg as string, color: color as string, fontWeight: 600 }}>
                {label} ({range})
              </span>
            ))}
          </div>
        </div>

        {/* ----------------------------------------------------------------
            SPRINT 2H: PMO GOVERNANCE CONTROL TOWER SUMMARY
        ---------------------------------------------------------------- */}

        <div style={{
          padding: '12px 16px',
          background: 'var(--color-navy, #0f1f3d)',
          borderRadius: 12,
          marginBottom: 4,
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#c9983a', marginBottom: 10 }}>
            {isAr ? 'برج تحكم PMO' : 'PMO Control Tower'}
          </div>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            {[
              { label: isAr ? 'صلاحيات القرار' : 'Decision Rights', value: rightsLoading ? '-' : rights.length, accent: '#93c5fd' },
              { label: isAr ? 'الادلة' : 'Evidence',             value: evidenceLoading ? '-' : evidence.length,    accent: '#86efac' },
              { label: isAr ? 'الامتثال' : 'Conformance',        value: evidenceLoading ? '-' : conformance.length,  accent: '#fde68a' },
              { label: isAr ? 'الفوائد' : 'Benefits',            value: benefitsCount,                               accent: '#6ee7b7' },
              { label: isAr ? 'سجلات الاغلاق' : 'Closure Records', value: closureCount, accent: '#fca5a5' },
              { label: 'RACI',                                     value: acctLoading   ? '-' : raciItems.length,     accent: '#c4b5fd' },
              { label: isAr ? 'الادوار' : 'Roles',               value: acctLoading   ? '-' : roles.length,          accent: '#fca5a5' },
            ].map(item => (
              <div key={item.label} style={{ textAlign: 'center', minWidth: 60 }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: item.accent, lineHeight: 1 }}>
                  {item.value}
                </div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3 }}>{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ----------------------------------------------------------------
            SECTION 1: GOVERNANCE GATES
        ---------------------------------------------------------------- */}

        {gatesState.status === 'loading' && (
          <div style={{ height: 120, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 13 }}>
            {isAr ? 'جار التحميل...' : 'Loading...'}
          </div>
        )}

        {gatesState.status === 'empty' && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              {isAr ? 'لا توجد بوابات حوكمة مسجلة' : 'No governance gates recorded'}
            </div>
          </div>
        )}

        {gatesState.status === 'error' && (
          <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 12, padding: '16px 20px', color: '#991b1b' }}>
            <strong>Error: </strong>{gatesState.message}
          </div>
        )}

        {gatesState.status === 'data' && (() => {
          const { gates } = gatesState;
          const approved = gates.filter(g => g.decision === 'approved').length;
          const pending  = gates.filter(g => g.decision === 'pending').length;
          const rate     = Math.round((approved / gates.length) * 100);
          return (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
                {[
                  { l: isAr ? 'اجمالي البوابات' : 'Total Gates',   v: gates.length, c: '#2d5aff' },
                  { l: isAr ? 'معتمدة'           : 'Approved',      v: approved,     c: '#059669' },
                  { l: isAr ? 'معلقة'            : 'Pending',       v: pending,      c: '#d97706' },
                  { l: isAr ? 'معدل الموافقة'    : 'Approval Rate', v: `${rate}%`,   c: '#10b981' },
                ].map((s, i) => (
                  <div key={i} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
                    <div style={{ fontSize: 24, fontWeight: 800, color: s.c }}>{s.v}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>{s.l}</div>
                    <div style={{ position: 'absolute', top: 0, right: 0, width: 3, height: '100%', background: s.c, borderRadius: '0 12px 12px 0' }} />
                  </div>
                ))}
              </div>
              <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>
                  {isAr ? 'خط سير البوابات' : 'Gate Pipeline'}
                </div>
                <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 6 }}>
                  {gates.map((g, i) => {
                    const cfg = DECISION_CFG[g.decision];
                    return (
                      <React.Fragment key={g.id}>
                        <div style={{ flexShrink: 0, textAlign: 'center', padding: '8px 10px', background: cfg.bg, border: `1.5px solid ${cfg.color}40`, borderRadius: 8, minWidth: 66 }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: cfg.color }}>{g.ref}</div>
                          <div style={{ fontSize: 9, color: cfg.color, marginTop: 2 }}>{cfg.ar}</div>
                        </div>
                        {i < gates.length - 1 && (
                          <div style={{ display: 'flex', alignItems: 'center', color: 'var(--color-border)', fontSize: 12, flexShrink: 0 }}>{'>'}</div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {gates.map(g => {
                  const cfg = DECISION_CFG[g.decision];
                  return (
                    <div key={g.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <div style={{ width: 32, height: 32, borderRadius: '50%', background: cfg.bg, border: `2px solid ${cfg.color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: cfg.color, flexShrink: 0 }}>
                        {cfg.icon}
                      </div>
                      <div style={{ flex: 1, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '14px 18px', borderRight: `3px solid ${cfg.color}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              <span style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 700, color: 'var(--color-text-muted)' }}>{g.ref}</span>
                              <span style={{ fontSize: 13, fontWeight: 700 }}>{isAr ? g.gateLabel.ar : g.gateLabel.en}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>
                              {isAr ? 'المشروع:' : 'Project:'} <strong style={{ color: '#2d5aff' }}>{g.projectId}</strong>
                            </div>
                          </div>
                          <span style={{ background: cfg.bg, color: cfg.color, borderRadius: 99, padding: '2px 10px', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{cfg.ar}</span>
                        </div>
                        {g.requiredEvidence && (
                          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                            <strong>{isAr ? 'الادلة المطلوبة: ' : 'Required evidence: '}</strong>
                            {isAr ? g.requiredEvidence.ar : g.requiredEvidence.en}
                          </div>
                        )}
                        {g.comments && (
                          <div style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-muted)', background: 'var(--color-bg)', borderRadius: 7, padding: '6px 10px' }}>{g.comments}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}

        {/* ----------------------------------------------------------------
            SECTION 2: GOVERNANCE DECISION RIGHTS (Sprint 2C)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'صلاحيات القرار الحوكمي' : 'Governance Decision Rights'}
          subtitle={isAr ? 'تحديد من يملك صلاحية التوصية او الاعتماد او الرفض' : 'Define who holds authority to recommend, approve, or reject decisions'}
          onAdd={() => { setShowRightForm(true); setRightForm(BLANK_RIGHT); setRightFormErr(''); }}
          addLabel={isAr ? 'اضافة صلاحية' : 'Add Right'}
        />

        {rightsLoading && <LoadingRow isAr={isAr} />}
        {!rightsLoading && rightsError && <ErrorRow message={rightsError} />}
        {!rightsLoading && !rightsError && rights.length === 0 && (
          <EmptyRow icon="shield" label={isAr ? 'لا توجد صلاحيات محددة بعد' : 'No decision rights defined yet'} />
        )}
        {!rightsLoading && !rightsError && rights.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              {SCOPE_OPTIONS.map(scope => {
                const count = rights.filter(r => r.scope === scope).length;
                if (count === 0) return null;
                const cfg = SCOPE_CFG[scope];
                return (
                  <span key={scope} style={{ fontSize: 11, padding: '3px 10px', borderRadius: 20, background: cfg.bg, color: cfg.color, fontWeight: 600 }}>
                    {isAr ? cfg.ar : scope} · {count}
                  </span>
                );
              })}
              <span style={{ fontSize: 11, color: '#94a3b8', marginInlineStart: 'auto' }}>
                {rights.filter(r => r.isActive !== false).length} {isAr ? 'نشط' : 'active'} / {rights.length}
              </span>
            </div>
            {rights.map(right => {
              const scopeCfg = SCOPE_CFG[right.scope];
              const dtypeCfg = DTYPE_CFG[right.decisionType];
              const authCfg  = right.authorityLevel ? AUTH_CFG[right.authorityLevel] : null;
              const inactive = right.isActive === false;
              return (
                <div key={right.id} style={{ background: inactive ? '#f8fafc' : 'var(--color-bg-card)', border: `1px solid ${inactive ? '#e2e8f0' : 'var(--color-border)'}`, borderRadius: 10, padding: '12px 16px', opacity: inactive ? 0.65 : 1, display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: scopeCfg.bg, color: scopeCfg.color, flexShrink: 0 }}>
                    {isAr ? scopeCfg.ar : right.scope}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: `${dtypeCfg.color}14`, color: dtypeCfg.color, border: `1px solid ${dtypeCfg.color}30`, flexShrink: 0 }}>
                    {isAr ? dtypeCfg.ar : right.decisionType}
                  </span>
                  {authCfg && (
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: authCfg.bg, color: authCfg.color, flexShrink: 0 }}>
                      {isAr ? authCfg.ar : right.authorityLevel}
                    </span>
                  )}
                  <div style={{ flex: 1, minWidth: 120 }}>
                    {right.roleName && <span style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>{right.roleName}</span>}
                    {right.committeeId && <span style={{ fontSize: 12, color: '#374151', marginInlineStart: 8 }}>{right.committeeId}</span>}
                    {right.notes && <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>{right.notes}</div>}
                  </div>
                  <button onClick={() => handleToggleActive(right)} disabled={togglingId === right.id} style={{ padding: '3px 10px', fontSize: 11, fontWeight: 600, borderRadius: 20, border: 'none', cursor: 'pointer', background: inactive ? '#f1f5f9' : '#dcfce7', color: inactive ? '#64748b' : '#15803d', flexShrink: 0 }}>
                    {inactive ? (isAr ? 'معطل' : 'Inactive') : (isAr ? 'نشط' : 'Active')}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 3: GOVERNANCE EVIDENCE (Sprint 2F)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'ادلة الحوكمة' : 'Governance Evidence'}
          subtitle={isAr ? 'المستندات والادلة الداعمة لعمليات الحوكمة' : 'Documents and references supporting governance processes'}
          onAdd={() => { setShowEvForm(v => !v); setEvForm(BLANK_EV); }}
          addLabel={showEvForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'دليل جديد' : 'Add Evidence')}
        />

        {showEvForm && (
          <InlineFormCard draft={evDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'عنوان الدليل *' : 'Evidence Title *'}</label>
                <input style={inp} value={evForm.title} onChange={e => setEvForm(f => ({ ...f, title: e.target.value }))}
                  placeholder={isAr ? 'عنوان واضح للدليل' : 'Clear evidence title'} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'النوع' : 'Type'}</label>
                <select style={inp} value={evForm.evidenceType ?? 'document'} onChange={e => setEvForm(f => ({ ...f, evidenceType: e.target.value as EvidenceItem['evidenceType'] }))}>
                  {[['document','وثيقة','Document'],['link','رابط','Link'],['note','ملاحظة','Note'],['approval','اعتماد','Approval'],['meeting_minutes','محضر اجتماع','Meeting Minutes'],['report','تقرير','Report'],['other','اخرى','Other']].map(([v,ar,en]) => (
                    <option key={v} value={v}>{isAr ? ar : en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الحالة' : 'Status'}</label>
                <select style={inp} value={evForm.status ?? 'draft'} onChange={e => setEvForm(f => ({ ...f, status: e.target.value as EvidenceItem['status'] }))}>
                  {[['draft','مسودة','Draft'],['submitted','مرسل','Submitted'],['accepted','مقبول','Accepted'],['rejected','مرفوض','Rejected']].map(([v,ar,en]) => (
                    <option key={v} value={v}>{isAr ? ar : en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الرابط' : 'URL'}</label>
                <input style={inp} value={evForm.url ?? ''} onChange={e => setEvForm(f => ({ ...f, url: e.target.value }))} placeholder="https://..." />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'رمز المرجع' : 'Reference'}</label>
                <input style={inp} value={evForm.referenceCode ?? ''} onChange={e => setEvForm(f => ({ ...f, referenceCode: e.target.value }))} placeholder="GOV-DOC-001" />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'الوصف' : 'Description'}</label>
                <input style={inp} value={evForm.description ?? ''} onChange={e => setEvForm(f => ({ ...f, description: e.target.value }))} placeholder={isAr ? 'وصف مختصر...' : 'Brief description...'} />
              </div>
            </div>
            <FormActions draft={evDraft} onSave={handleCreateEvidence} onCancel={() => setShowEvForm(false)} saving={savingEv} isAr={isAr} />
          </InlineFormCard>
        )}

        {evidenceLoading ? <LoadingRow isAr={isAr} /> : evidence.length === 0 ? (
          <EmptyRow icon="search" label={isAr ? 'لا توجد ادلة مسجلة' : 'No governance evidence recorded yet'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {evidence.map(ev => {
              const color = EV_COLORS[ev.evidenceType ?? 'other'] ?? '#94a3b8';
              const STATUS_LABELS: Record<string, string> = { draft: isAr ? 'مسودة' : 'Draft', submitted: isAr ? 'مرسل' : 'Submitted', accepted: isAr ? 'مقبول' : 'Accepted', rejected: isAr ? 'مرفوض' : 'Rejected', archived: isAr ? 'مؤرشف' : 'Archived' };
              return (
                <div key={ev.id} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', borderInlineStart: `3px solid ${color}` }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{ev.title}</span>
                      <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: '#f1f5f9', color: '#64748b' }}>{STATUS_LABELS[ev.status ?? 'draft'] ?? 'Draft'}</span>
                    </div>
                    {ev.description && <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{ev.description}</div>}
                    <div style={{ display: 'flex', gap: 10, fontSize: 11, color: '#94a3b8', marginTop: 3, flexWrap: 'wrap' }}>
                      {ev.referenceCode && <span>{ev.referenceCode}</span>}
                      {ev.url && <a href={ev.url} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', textDecoration: 'none' }}>{isAr ? 'فتح الرابط' : 'Open'}</a>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 4: CONFORMANCE SUMMARY (Sprint 2F)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'سجل الامتثال والمطابقة' : 'Conformance Summary'}
          subtitle={isAr ? 'تقييم مدى مطابقة العمليات لمتطلبات الحوكمة' : 'Assessment of process conformance to governance requirements'}
          onAdd={() => { setShowCfForm(v => !v); setCfForm(BLANK_CF); }}
          addLabel={showCfForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'تقييم جديد' : 'Add Assessment')}
        />

        {showCfForm && (
          <InlineFormCard draft={cfDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'مجال المطابقة' : 'Area'}</label>
                <select style={inp} value={cfForm.conformanceArea ?? 'other'} onChange={e => setCfForm(f => ({ ...f, conformanceArea: e.target.value as ConformanceRecord['conformanceArea'] }))}>
                  {Object.entries(CF_AREAS).map(([v, [ar, en]]) => <option key={v} value={v}>{isAr ? ar : en}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الحالة' : 'Status'}</label>
                <select style={inp} value={cfForm.status ?? 'not_assessed'} onChange={e => setCfForm(f => ({ ...f, status: e.target.value as ConformanceRecord['status'] }))}>
                  {Object.entries(CF_STATUS).map(([v, s]) => <option key={v} value={v}>{isAr ? s.ar : s.en}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'المبرر' : 'Rationale'}</label>
                <input style={inp} value={cfForm.rationale ?? ''} onChange={e => setCfForm(f => ({ ...f, rationale: e.target.value }))} placeholder={isAr ? 'اشرح اساس التقييم...' : 'Explain basis for assessment...'} />
              </div>
            </div>
            <FormActions draft={cfDraft} onSave={handleCreateConformance} onCancel={() => setShowCfForm(false)} saving={savingCf} isAr={isAr} />
          </InlineFormCard>
        )}

        {conformance.length === 0 ? (
          <EmptyRow icon="clipboard" label={isAr ? 'لا توجد تقييمات امتثال مسجلة' : 'No conformance assessments recorded yet'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {conformance.map(cf => {
              const sc = CF_STATUS[cf.status ?? 'not_assessed'] ?? CF_STATUS.not_assessed;
              const [arArea, enArea] = CF_AREAS[cf.conformanceArea ?? 'other'] ?? ['اخرى', 'Other'];
              return (
                <div key={cf.id} style={{ background: 'var(--color-bg-card)', border: `1px solid ${sc.color}30`, borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-navy)' }}>{isAr ? arArea : enArea}</span>
                      <span style={{ fontSize: 10, fontWeight: 700, color: sc.color, background: sc.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sc.ar : sc.en}</span>
                    </div>
                    {cf.rationale && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{cf.rationale}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 5: ACCOUNTABILITY ROLES (Sprint 2G)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'ادوار المساءلة' : 'Accountability Roles'}
          subtitle={isAr ? 'تعريف الادوار المرتبطة بالمساءلة في نطاقات PMO المختلفة' : 'Define accountability roles across PMO scopes'}
          onAdd={() => { setShowRoleForm(v => !v); setRoleForm(BLANK_ROLE); }}
          addLabel={showRoleForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'اضافة دور' : 'Add Role')}
        />

        {showRoleForm && (
          <InlineFormCard draft={roleDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'اسم الدور (عربي) *' : 'Role Name (Arabic) *'}</label>
                <input style={inp} value={roleForm.name} onChange={e => setRoleForm(f => ({ ...f, name: e.target.value }))}
                  placeholder={isAr ? 'مثال: مدير المشروع' : 'e.g. Project Manager'} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'اسم الدور (انجليزي)' : 'Role Name (English)'}</label>
                <input style={inp} value={roleForm.nameEn ?? ''} onChange={e => setRoleForm(f => ({ ...f, nameEn: e.target.value }))}
                  placeholder="e.g. Project Manager" />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'رمز الدور' : 'Role Code'}</label>
                <input style={inp} value={roleForm.code ?? ''} onChange={e => setRoleForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="PM, PMO-DIR, ..." />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'النطاق' : 'Scope'}</label>
                <select style={inp} value={roleForm.scope ?? 'governance'} onChange={e => setRoleForm(f => ({ ...f, scope: e.target.value as AccountabilityRole['scope'] }))}>
                  {ROLE_SCOPE_OPTIONS.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'الوصف' : 'Description'}</label>
                <input style={inp} value={roleForm.description ?? ''} onChange={e => setRoleForm(f => ({ ...f, description: e.target.value }))}
                  placeholder={isAr ? 'وصف مختصر للدور...' : 'Brief description of the role...'} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="checkbox" id="roleActive" checked={roleForm.isActive !== false} onChange={e => setRoleForm(f => ({ ...f, isActive: e.target.checked }))} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                <label htmlFor="roleActive" style={{ fontSize: 13, color: '#374151', cursor: 'pointer' }}>
                  {isAr ? 'الدور نشط' : 'Role is active'}
                </label>
              </div>
            </div>
            <FormActions draft={roleDraft} onSave={handleCreateRole} onCancel={() => setShowRoleForm(false)} saving={savingRole} isAr={isAr} disabled={!roleForm.name.trim()} />
          </InlineFormCard>
        )}

        {acctLoading ? <LoadingRow isAr={isAr} /> : roles.length === 0 ? (
          <EmptyRow icon="person" label={isAr ? 'لا توجد ادوار محددة بعد' : 'No accountability roles defined yet'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {roles.map(role => {
              const inactive = role.isActive === false;
              return (
                <div key={role.id} style={{ background: inactive ? '#f8fafc' : 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'flex-start', opacity: inactive ? 0.65 : 1 }}>
                  {role.code && (
                    <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20, background: '#0f1f3d', color: '#fff', flexShrink: 0 }}>
                      {role.code}
                    </span>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{isAr ? role.name : (role.nameEn || role.name)}</span>
                      {role.scope && (
                        <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: '#f1f5f9', color: '#64748b' }}>{role.scope}</span>
                      )}
                      <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: inactive ? '#f1f5f9' : '#dcfce7', color: inactive ? '#64748b' : '#15803d' }}>
                        {inactive ? (isAr ? 'معطل' : 'Inactive') : (isAr ? 'نشط' : 'Active')}
                      </span>
                    </div>
                    {role.description && <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>{role.description}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 6: RACI ASSIGNMENTS (Sprint 2G)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'مصفوفة RACI للحوكمة' : 'RACI Assignments - Governance'}
          subtitle={isAr ? 'تسجيل المسؤوليات والمحاسبة لانشطة الحوكمة' : 'Record Responsible/Accountable/Consulted/Informed for governance activities'}
          onAdd={() => { setShowRaciForm(v => !v); setRaciForm(BLANK_RACI); }}
          addLabel={showRaciForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'اضافة مهمة' : 'Add Assignment')}
        />

        {showRaciForm && (
          <InlineFormCard draft={raciDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'نوع الهدف' : 'Target Type'}</label>
                <select style={inp} value={raciForm.targetType} onChange={e => setRaciForm(f => ({ ...f, targetType: e.target.value as RaciAssignment['targetType'] }))}>
                  {RACI_TARGET_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'نوع RACI' : 'RACI Type'}</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(Object.keys(RACI_CFG) as RaciAssignment['raci'][]).map(r => {
                    const cfg = RACI_CFG[r];
                    const selected = raciForm.raci === r;
                    return (
                      <button key={r} type="button" onClick={() => setRaciForm(f => ({ ...f, raci: r }))}
                        style={{ padding: '4px 12px', fontSize: 11, borderRadius: 20, cursor: 'pointer', border: `1.5px solid ${selected ? cfg.color : '#e2e8f0'}`, background: selected ? cfg.bg : '#fff', color: selected ? cfg.color : '#64748b', fontWeight: selected ? 700 : 400 }}>
                        <strong>{cfg.letter}</strong> {isAr ? cfg.ar : r}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'النشاط / المهمة' : 'Activity'}</label>
                <input style={inp} value={raciForm.activity ?? ''} onChange={e => setRaciForm(f => ({ ...f, activity: e.target.value }))}
                  placeholder={isAr ? 'مثال: اعتماد ميزانية المشروع' : 'e.g. Approve project budget'} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'اسم الدور' : 'Role Name'}</label>
                <input style={inp} value={raciForm.roleName ?? ''} onChange={e => setRaciForm(f => ({ ...f, roleName: e.target.value }))}
                  placeholder={isAr ? 'مثال: مدير PMO' : 'e.g. PMO Director'} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'اسم الشخص' : 'Person Name'}</label>
                <input style={inp} value={raciForm.userName ?? ''} onChange={e => setRaciForm(f => ({ ...f, userName: e.target.value }))}
                  placeholder={isAr ? 'اختياري' : 'Optional'} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label>
                <input style={inp} value={raciForm.notes ?? ''} onChange={e => setRaciForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder={isAr ? 'ملاحظات اضافية...' : 'Additional notes...'} />
              </div>
            </div>
            <FormActions draft={raciDraft} onSave={handleCreateRaci} onCancel={() => setShowRaciForm(false)} saving={savingRaci} isAr={isAr} />
          </InlineFormCard>
        )}

        {!acctLoading && raciItems.length === 0 ? (
          <EmptyRow icon="raci" label={isAr ? 'لا توجد مهام RACI مسجلة' : 'No RACI assignments recorded yet'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {raciItems.map(ra => {
              const cfg = RACI_CFG[ra.raci];
              return (
                <div key={ra.id} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'flex-start', borderInlineStart: `3px solid ${cfg.color}` }}>
                  <div style={{ width: 28, height: 28, borderRadius: '50%', background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13, color: cfg.color, flexShrink: 0 }}>
                    {cfg.letter}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {ra.activity && <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{ra.activity}</span>}
                      <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: cfg.bg, color: cfg.color, fontWeight: 600 }}>
                        {isAr ? cfg.ar : ra.raci}
                      </span>
                      <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: '#f1f5f9', color: '#64748b' }}>{ra.targetType}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#64748b', marginTop: 3, flexWrap: 'wrap' }}>
                      {ra.roleName && <span>Role: {ra.roleName}</span>}
                      {ra.userName && <span>Person: {ra.userName}</span>}
                    </div>
                    {ra.notes && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{ra.notes}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 7: STANDARD FRAMEWORKS (Sprint 2L)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'اطر المعايير والمقاييس' : 'Standard Frameworks'}
          subtitle={isAr ? 'اضف الاطر المرجعية التي ترغب في قياس الامتثال بها — لا يتم ادخال معايير ISO تلقائياً' : 'Add reference frameworks to track alignment — ISO controls are not auto-seeded'}
          onAdd={() => { setShowFwForm(v => !v); }}
          addLabel={showFwForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'اضافة اطار' : 'Add Framework')}
        />

        {showFwForm && (
          <InlineFormCard draft={fwDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'الرمز *' : 'Code *'}</label>
                <input style={inp} value={fwForm.code}
                  onChange={e => setFwForm(f => ({ ...f, code: e.target.value }))}
                  placeholder='ISO-21500, PMBOK-7, ...' />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الاصدار' : 'Version'}</label>
                <input style={inp} value={fwForm.version ?? ''}
                  onChange={e => setFwForm(f => ({ ...f, version: e.target.value }))}
                  placeholder='2021, v7, ...' />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</label>
                <input style={inp} value={fwForm.name}
                  onChange={e => setFwForm(f => ({ ...f, name: e.target.value }))}
                  placeholder={isAr ? 'مثال: ادارة المشاريع وفق ISO 21500' : 'e.g. ISO 21500 Project Management'} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'الوصف' : 'Description'}</label>
                <input style={inp} value={fwForm.description ?? ''}
                  onChange={e => setFwForm(f => ({ ...f, description: e.target.value }))}
                  placeholder={isAr ? 'وصف مختصر للاطار...' : 'Brief description...'} />
              </div>
            </div>
            <FormActions
              draft={fwDraft}
              onSave={handleCreateFramework}
              onCancel={() => setShowFwForm(false)}
              saving={savingFw}
              isAr={isAr}
              disabled={!fwForm.code.trim() || !fwForm.name.trim()}
            />
          </InlineFormCard>
        )}

        {fwLoading ? <LoadingRow isAr={isAr} /> : frameworks.length === 0 ? (
          <EmptyRow icon='fw' label={isAr ? 'لا توجد اطار معايير مضافة بعد — اضف الاطر التي تريد قياس التوافق معها' : 'No frameworks added yet — add the standards you want to align with'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {frameworks.map(fw => (
              <div key={fw.id} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 20, background: '#0f1f3d', color: '#fff', flexShrink: 0 }}>
                  {fw.code}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-navy)' }}>{fw.name}</span>
                    {fw.version && <span style={{ fontSize: 10, color: '#64748b' }}>v{fw.version}</span>}
                    <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 99, background: fw.status === 'active' ? '#dcfce7' : '#f1f5f9', color: fw.status === 'active' ? '#15803d' : '#64748b' }}>
                      {fw.status}
                    </span>
                  </div>
                  {fw.description && <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{fw.description}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ----------------------------------------------------------------
            SECTION 8: STANDARD ALIGNMENTS (Sprint 2L)
        ---------------------------------------------------------------- */}

        <SectionHeader
          title={isAr ? 'ربط التوافق مع المعايير' : 'Standard Alignments'}
          subtitle={isAr ? 'سجل كيفية توافق انشطة الحوكمة مع الاطار المرجعي — هذا تقييم ذاتي للمتابعة فقط' : 'Record how governance activities relate to standards — advisory self-assessment only'}
          onAdd={() => { setShowAlForm(v => !v); }}
          addLabel={showAlForm ? (isAr ? 'الغاء' : 'Cancel') : (isAr ? 'اضافة ربط' : 'Add Alignment')}
        />

        {showAlForm && (
          <InlineFormCard draft={alDraft}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'الاطار المرجعي' : 'Framework'}</label>
                <select style={inp} value={alForm.frameworkId}
                  onChange={e => {
                    if (e.target.value === ADD_NEW) { setQuickFwForm({ code: '', name: '' }); setQuickFwError(''); setQuickFw(true); return; }
                    setAlForm(f => ({ ...f, frameworkId: e.target.value }));
                  }}>
                  <option value=''>{isAr ? '-- اختر اطار --' : '-- Select framework --'}</option>
                  {frameworks.map(fw => (
                    <option key={fw.id} value={fw.id}>{fw.code} - {fw.name}</option>
                  ))}
                  <AddNewOption isAr={isAr} label={isAr ? 'إضافة إطار مرجعي جديد…' : 'Add new framework…'} />
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'حالة التوافق' : 'Alignment Status'}</label>
                <select style={inp} value={alForm.alignmentStatus ?? 'not_assessed'}
                  onChange={e => setAlForm(f => ({ ...f, alignmentStatus: e.target.value as StandardAlignment['alignmentStatus'] }))}>
                  {[['not_assessed','لم يقيم','Not Assessed'],['aligned','متوافق','Aligned'],['partially_aligned','متوافق جزئياً','Partially Aligned'],['not_aligned','غير متوافق','Not Aligned'],['not_applicable','لا ينطبق','Not Applicable']].map(([v,ar,en]) => (
                    <option key={v} value={v}>{isAr ? ar : en}</option>
                  ))}
                </select>
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'رمز البند / المجال' : 'Control Code / Domain'}</label>
                <input style={inp} value={alForm.controlId ?? ''}
                  onChange={e => setAlForm(f => ({ ...f, controlId: e.target.value }))}
                  placeholder={isAr ? 'مثال: 4.3.1 أو ادارة الجاهزية' : 'e.g. 4.3.1 or Readiness Management'} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'المبرر / الملاحظة' : 'Rationale / Note'}</label>
                <input style={inp} value={alForm.rationale ?? ''}
                  onChange={e => setAlForm(f => ({ ...f, rationale: e.target.value }))}
                  placeholder={isAr ? 'كيف يتوافق هذا مع المعيار؟' : 'How does this align with the standard?'} />
              </div>
            </div>
            <FormActions
              draft={alDraft}
              onSave={handleCreateAlignment}
              onCancel={() => setShowAlForm(false)}
              saving={savingAl}
              isAr={isAr}
              disabled={!alForm.frameworkId}
            />
          </InlineFormCard>
        )}

        {quickFw && (
          <QuickCreateModal
            title={isAr ? 'إطار مرجعي جديد' : 'New framework'}
            subtitle={isAr ? 'يمكنك إكمال وصفه وإصداره لاحقاً من قسم الأطر' : 'Add its description and version later from the frameworks section'}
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
                setQuickFwError(isAr ? 'فشل الحفظ، حاول مرة أخرى' : 'Save failed, please retry');
              } finally { setQuickFwSaving(false); }
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
              <div>
                <label style={lbl}>{isAr ? 'الرمز *' : 'Code *'}</label>
                <input style={inp} dir="ltr" value={quickFwForm.code} placeholder="ISO 21500"
                  onChange={e => setQuickFwForm(f => ({ ...f, code: e.target.value }))} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الاسم *' : 'Name *'}</label>
                <input style={inp} value={quickFwForm.name}
                  onChange={e => setQuickFwForm(f => ({ ...f, name: e.target.value }))} />
              </div>
            </div>
          </QuickCreateModal>
        )}

        {alignments.length === 0 ? (
          <EmptyRow icon='al' label={isAr ? 'لا توجد روابط توافق مسجلة بعد' : 'No alignment records yet'} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {alignments.map(al => {
              const AL_STATUS: Record<string, { ar: string; en: string; color: string; bg: string }> = {
                not_assessed:       { ar: 'لم يقيم',      en: 'Not Assessed',       color: '#6b7280', bg: '#f3f4f6' },
                aligned:            { ar: 'متوافق',        en: 'Aligned',            color: '#059669', bg: '#d1fae5' },
                partially_aligned:  { ar: 'جزئياً',       en: 'Partially Aligned',  color: '#d97706', bg: '#fef3c7' },
                not_aligned:        { ar: 'غير متوافق',   en: 'Not Aligned',        color: '#dc2626', bg: '#fee2e2' },
                not_applicable:     { ar: 'لا ينطبق',      en: 'N/A',                color: '#94a3b8', bg: '#f1f5f9' },
              };
              const fw  = frameworks.find(f => f.id === al.frameworkId);
              const sc  = AL_STATUS[al.alignmentStatus ?? 'not_assessed'] ?? AL_STATUS.not_assessed;
              return (
                <div key={al.id} style={{ background: 'var(--color-bg-card)', border: `1px solid ${sc.color}30`, borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      {fw && <span style={{ fontSize: 11, fontWeight: 700, color: '#0f1f3d', background: '#f1f5f9', padding: '1px 7px', borderRadius: 99 }}>{fw.code}</span>}
                      {al.controlId && <span style={{ fontSize: 11, color: '#64748b' }}>{al.controlId}</span>}
                      <span style={{ fontSize: 10, fontWeight: 700, color: sc.color, background: sc.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sc.ar : sc.en}</span>
                    </div>
                    {al.rationale && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{al.rationale}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------
            MODAL: Create Decision Right
        ---------------------------------------------------------------- */}

        {showRightForm && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,31,61,.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div dir={dir} style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(15,31,61,.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f1f3d' }}>
                  {isAr ? 'اضافة صلاحية قرار حوكمي' : 'Add Governance Decision Right'}
                </h2>
                <button onClick={() => setShowRightForm(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#94a3b8' }}>X</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={lbl}>{isAr ? 'النطاق' : 'Scope'}</label>
                    <select style={inp} value={rightForm.scope} onChange={e => setRightForm(f => ({ ...f, scope: e.target.value as GovernanceDecisionRight['scope'] }))}>
                      {SCOPE_OPTIONS.map(s => <option key={s} value={s}>{isAr ? SCOPE_CFG[s].ar : s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>{isAr ? 'نوع القرار' : 'Decision Type'}</label>
                    <select style={inp} value={rightForm.decisionType} onChange={e => setRightForm(f => ({ ...f, decisionType: e.target.value as GovernanceDecisionRight['decisionType'] }))}>
                      {DTYPE_OPTIONS.map(d => <option key={d} value={d}>{isAr ? DTYPE_CFG[d].ar : d}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={lbl}>{isAr ? 'مستوى الصلاحية' : 'Authority Level'}</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {AUTH_OPTIONS.map(al => {
                      const selected = rightForm.authorityLevel === al;
                      const cfg = AUTH_CFG[al];
                      return (
                        <button key={al} type="button" onClick={() => setRightForm(f => ({ ...f, authorityLevel: al }))}
                          style={{ padding: '5px 12px', fontSize: 11, borderRadius: 20, cursor: 'pointer', border: `1.5px solid ${selected ? cfg.color : '#e2e8f0'}`, background: selected ? cfg.bg : '#fff', color: selected ? cfg.color : '#64748b', fontWeight: selected ? 700 : 400 }}>
                          {isAr ? cfg.ar : al}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label style={lbl}>{isAr ? 'اسم الدور' : 'Role Name'}</label>
                  <input style={inp} value={rightForm.roleName ?? ''} onChange={e => setRightForm(f => ({ ...f, roleName: e.target.value }))}
                    placeholder={isAr ? 'مثال: مدير PMO' : 'e.g. PMO Director'} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={lbl}>{isAr ? 'رمز اللجنة' : 'Committee ID'}</label>
                    <input style={inp} value={rightForm.committeeId ?? ''} onChange={e => setRightForm(f => ({ ...f, committeeId: e.target.value }))} placeholder="CMT-001" />
                  </div>
                  <div>
                    <label style={lbl}>{isAr ? 'رمز الجهة' : 'Entity ID'}</label>
                    <input style={inp} value={rightForm.entityId ?? ''} onChange={e => setRightForm(f => ({ ...f, entityId: e.target.value }))} placeholder="ENT-001" />
                  </div>
                </div>
                <div>
                  <label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label>
                  <textarea style={{ ...inp, height: 60, resize: 'vertical' }} value={rightForm.notes ?? ''} onChange={e => setRightForm(f => ({ ...f, notes: e.target.value }))} placeholder={isAr ? 'ملاحظات اضافية...' : 'Additional notes...'} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input type="checkbox" id="isActive" checked={rightForm.isActive !== false} onChange={e => setRightForm(f => ({ ...f, isActive: e.target.checked }))} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                  <label htmlFor="isActive" style={{ fontSize: 13, color: '#374151', cursor: 'pointer' }}>{isAr ? 'الصلاحية نشطة' : 'Right is active'}</label>
                </div>
                {rightFormErr && <div style={{ padding: '8px 12px', background: '#fee2e2', borderRadius: 8, fontSize: 12, color: '#dc2626' }}>{rightFormErr}</div>}
              </div>
              <DraftNotice draft={rightDraft} style={{ marginTop: 14 }} />
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20, alignItems: 'center', flexWrap: 'wrap' }}>
                <SaveDraftButton draft={rightDraft} />
                <button onClick={() => setShowRightForm(false)} style={btnSec}>{isAr ? 'الغاء' : 'Cancel'}</button>
                <button onClick={handleCreateRight} disabled={savingRight} style={btnPri}>{savingRight ? '...' : (isAr ? 'حفظ' : 'Save')}</button>
              </div>
            </div>
          </div>
        )}

      </div>
    </AppShell>
  );
}

// ===========================================================================
// Sub-components (shared layout helpers)
// ===========================================================================

function SectionHeader({ title, subtitle, onAdd, addLabel }: {
  title: string; subtitle: string; onAdd: () => void; addLabel: string;
}) {
  return (
    <div style={{ marginTop: 8, borderTop: '2px solid var(--color-border)', paddingTop: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--color-navy)' }}>{title}</h2>
          <p style={{ margin: '3px 0 0', fontSize: 12, color: '#64748b' }}>{subtitle}</p>
        </div>
        <button onClick={onAdd} style={{ padding: '8px 16px', fontSize: 12, fontWeight: 600, background: 'var(--color-navy)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          + {addLabel}
        </button>
      </div>
    </div>
  );
}

function InlineFormCard({ children, draft }: { children: React.ReactNode; draft?: FormDraft }) {
  return (
    <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 18, marginBottom: 8 }}>
      {draft && <DraftNotice draft={draft} />}
      {children}
    </div>
  );
}

function FormActions({ onSave, onCancel, saving, isAr, disabled, draft }: {
  onSave: () => void; onCancel: () => void; saving: boolean; isAr: boolean; disabled?: boolean; draft?: FormDraft;
}) {
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
      {draft && <SaveDraftButton draft={draft} />}
      <button onClick={onCancel} style={btnSec}>{isAr ? 'الغاء' : 'Cancel'}</button>
      <button onClick={onSave} disabled={saving || disabled} style={{ ...btnPri, opacity: disabled ? 0.5 : 1 }}>
        {saving ? '...' : (isAr ? 'حفظ' : 'Save')}
      </button>
    </div>
  );
}

function LoadingRow({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: 13 }}>
      {isAr ? 'جار التحميل...' : 'Loading...'}
    </div>
  );
}

function ErrorRow({ message }: { message: string }) {
  return (
    <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 10, padding: '12px 16px', color: '#991b1b', fontSize: 13 }}>
      {message}
    </div>
  );
}

function EmptyRow({ label }: { icon: string; label: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '28px 20px', background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 12, color: '#94a3b8', fontSize: 13 }}>
      {label}
    </div>
  );
}

// ===========================================================================
// Shared style constants
// ===========================================================================

const lbl: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 5,
};

const inp: React.CSSProperties = {
  width: '100%', padding: '8px 11px', fontSize: 13,
  border: '1px solid #e2e8f4', borderRadius: 7,
  background: '#fff', color: '#0f1f3d', outline: 'none',
  boxSizing: 'border-box', fontFamily: 'inherit',
};

const btnPri: React.CSSProperties = {
  padding: '9px 24px', fontSize: 13, fontWeight: 700,
  background: '#0f1f3d', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '9px 20px', fontSize: 13,
  background: 'transparent', color: '#4a5673',
  border: '1px solid #e2e8f4', borderRadius: 8, cursor: 'pointer',
};
