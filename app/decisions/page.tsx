'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  getDecisions, createDecision, closeDecision,
  deferDecision, cancelDecision, deleteDecision,
  reopenDecision, isOverdue,
  type CreateDecisionInput,
} from '@/lib/services/decisionService';
import {
  getActionItems, createActionItem, updateActionItemStatus,
  deleteActionItem, isActionItemOverdue,
  type CreateActionItemInput,
} from '@/lib/services/actionItemService';
import { getProjects } from '@/lib/services/projectService';
import type { Decision, ActionItem, ActionItemStatus, Project, RACIAssignment } from '@/lib/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(d: Date | undefined, isAr: boolean): string {
  if (!d || isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

const STATUS_META = {
  pending:   { ar: 'قيد الانتظار', en: 'Pending',   color: '#d97706', bg: '#fef3c7' },
  decided:   { ar: 'تم القرار',    en: 'Decided',   color: '#059669', bg: '#d1fae5' },
  deferred:  { ar: 'مؤجل',        en: 'Deferred',  color: '#6b7280', bg: '#f3f4f6' },
  cancelled: { ar: 'ملغى',        en: 'Cancelled', color: '#dc2626', bg: '#fee2e2' },
} as const;

const IMPACT_META = {
  critical: { ar: 'حرج',    en: 'Critical', color: '#991b1b', bg: '#fee2e2' },
  high:     { ar: 'عالٍ',   en: 'High',     color: '#dc2626', bg: '#fee2e2' },
  medium:   { ar: 'متوسط',  en: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  low:      { ar: 'منخفض',  en: 'Low',      color: '#059669', bg: '#d1fae5' },
};

const PRIORITY_META = {
  critical: { ar: 'حرج',   en: 'Critical', color: '#991b1b' },
  high:     { ar: 'عالٍ',  en: 'High',     color: '#dc2626' },
  medium:   { ar: 'متوسط', en: 'Medium',   color: '#d97706' },
  low:      { ar: 'منخفض', en: 'Low',      color: '#059669' },
};

const ITEM_STATUS_META: Record<ActionItemStatus, { ar: string; en: string; color: string; bg: string }> = {
  open:        { ar: 'مفتوح',     en: 'Open',        color: '#d97706', bg: '#fef3c7' },
  in_progress: { ar: 'قيد التنفيذ', en: 'In Progress', color: '#2563eb', bg: '#dbeafe' },
  done:        { ar: 'مكتمل',    en: 'Done',        color: '#059669', bg: '#d1fae5' },
  cancelled:   { ar: 'ملغى',     en: 'Cancelled',   color: '#6b7280', bg: '#f3f4f6' },
};

// RACI badge colors
const RACI_META = {
  responsible: { label: 'R', color: '#fff', bg: '#c9983a',   title: { ar: 'المسؤول',   en: 'Responsible' } },
  accountable: { label: 'A', color: '#fff', bg: '#0f1f3d',   title: { ar: 'المحاسَب',  en: 'Accountable' } },
  consulted:   { label: 'C', color: '#fff', bg: '#2563eb',   title: { ar: 'يُستشار',   en: 'Consulted' } },
  informed:    { label: 'I', color: '#fff', bg: '#6b7280',   title: { ar: 'يُعلَم',    en: 'Informed' } },
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DecisionsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router  = useRouter();
  const isAr    = locale === 'ar';
  const dir     = isAr ? 'rtl' : 'ltr';

  const [decisions,   setDecisions]   = useState<Decision[]>([]);
  const [projects,    setProjects]    = useState<Project[]>([]);
  const [actionItems, setActionItems] = useState<Record<string, ActionItem[]>>({});
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);

  // UI state
  const [filter,       setFilter]      = useState<'all' | 'pending' | 'decided' | 'deferred' | 'overdue' | 'cancelled'>('all');
  const [search,       setSearch]      = useState('');
  const [expanded,     setExpanded]    = useState<string | null>(null);
  const [showForm,     setShowForm]    = useState(false);
  const [showClose,    setShowClose]   = useState<string | null>(null); // decisionId
  const [showAddItem,  setShowAddItem] = useState<string | null>(null); // decisionId
  const [saving,       setSaving]      = useState(false);
  const [itemLoading,  setItemLoading] = useState<string | null>(null);

  // Forms
  const blankDecision: CreateDecisionInput = {
    title: '', titleEn: '', context: '', options: ['', ''],
    recommendation: '', approver: '', impact: 'medium',
    linkedProjectId: '', linkedProjectName: '',
  };
  const [form, setForm] = useState<CreateDecisionInput & { requiredByDateStr: string }>({ ...blankDecision, requiredByDateStr: '' });

  const blankClose = { decision: '', rationale: '', decidedBy: '' };
  const [closeForm, setCloseForm] = useState(blankClose);

  const blankItem: CreateActionItemInput & { dueDateStr: string } = {
    titleAr: '', titleEn: '', priority: 'medium',
    responsible: { role: 'responsible', name: '', nameEn: '' },
    accountable: { role: 'accountable', name: '', nameEn: '' },
    consulted: [], informed: [], notes: '',
    linkedDecisionId: '', dueDateStr: '',
  };
  const [itemForm, setItemForm] = useState(blankItem);

  // Drafts: the new-decision modal and the inline action-item form
  const decisionDraft = useFormDraft({
    formKey: 'decision:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const itemDraft = useFormDraft({
    formKey: showAddItem ? `decision-item:new:${showAddItem}` : null,
    value: itemForm, onRestore: setItemForm,
  });

  // ── Load ─────────────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError(null);
    try {
      const [dec, proj] = await Promise.all([
        getDecisions(profile.orgId),
        getProjects(profile.orgId),
      ]);
      setDecisions(dec);
      setProjects(proj);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile?.orgId]);

  useEffect(() => {
    if (!isLoading && user && profile?.orgId) load();
  }, [isLoading, user, profile?.orgId, load]);

  // Load action items when a decision is expanded
  useEffect(() => {
    if (!expanded || !profile?.orgId) return;
    if (actionItems[expanded]) return; // already loaded
    getActionItems(profile.orgId, { decisionId: expanded })
      .then(items => setActionItems(prev => ({ ...prev, [expanded]: items })))
      .catch(console.error);
  }, [expanded, profile?.orgId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Stats ─────────────────────────────────────────────────────────────────

  const total    = decisions.length;
  const pending  = decisions.filter(d => d.status === 'pending').length;
  const overdue  = decisions.filter(d => isOverdue(d)).length;
  const decided  = decisions.filter(d => d.status === 'decided').length;

  // ── Filter ────────────────────────────────────────────────────────────────

  const visible = decisions.filter(d => {
    if (filter === 'overdue')  return isOverdue(d);
    if (filter === 'all')      return true;
    return d.status === filter;
  }).filter(d => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return d.title?.toLowerCase().includes(s) || d.approver?.toLowerCase().includes(s);
  });

  // ── Handlers ──────────────────────────────────────────────────────────────

  async function handleCreate() {
    if (!form.title.trim()) return;
    if (!profile?.orgId || !user) return;
    setSaving(true);
    try {
      const proj = projects.find(p => p.id === form.linkedProjectId);
      await createDecision(profile.orgId, user.uid, user.email ?? '', {
        ...form,
        requiredByDate: form.requiredByDateStr ? new Date(form.requiredByDateStr) : undefined,
        linkedProjectName: proj ? (isAr ? (proj.name?.ar ?? proj.name?.en ?? '') : (proj.name?.en ?? proj.name?.ar ?? '')) : '',
      });
      void decisionDraft.clear();
      setShowForm(false);
      setForm({ ...blankDecision, requiredByDateStr: '' });
      await load();
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleClose(decisionId: string) {
    if (!closeForm.decision.trim() || !profile?.orgId || !user) return;
    setSaving(true);
    try {
      await closeDecision(profile.orgId, decisionId, user.uid, closeForm.decision, closeForm.rationale, closeForm.decidedBy || profile.displayName);
      setShowClose(null);
      setCloseForm(blankClose);
      setDecisions(prev => prev.map(d => d.id === decisionId ? { ...d, status: 'decided' } : d));
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleDefer(id: string) {
    if (!profile?.orgId || !user) return;
    await deferDecision(profile.orgId, id, user.uid);
    setDecisions(prev => prev.map(d => d.id === id ? { ...d, status: 'deferred' } : d));
  }

  async function handleCancel(id: string) {
    if (!profile?.orgId || !user) return;
    await cancelDecision(profile.orgId, id, user.uid);
    setDecisions(prev => prev.map(d => d.id === id ? { ...d, status: 'cancelled' } : d));
  }

  async function handleReopen(id: string) {
    if (!profile?.orgId || !user) return;
    await reopenDecision(profile.orgId, id, user.uid);
    setDecisions(prev => prev.map(d => d.id === id ? { ...d, status: 'pending' } : d));
  }

  async function handleDelete(id: string) {
    if (!profile?.orgId || !user) return;
    if (!confirm(isAr ? 'هل تريد حذف هذا القرار؟' : 'Delete this decision?')) return;
    await deleteDecision(profile.orgId, id, user.uid);
    setDecisions(prev => prev.filter(d => d.id !== id));
  }

  async function handleAddItem(decisionId: string) {
    if (!itemForm.titleAr.trim() || !itemForm.responsible.name.trim()) return;
    if (!profile?.orgId || !user) return;
    setSaving(true);
    try {
      await createActionItem(profile.orgId, user.uid, {
        ...itemForm,
        dueDate: itemForm.dueDateStr ? new Date(itemForm.dueDateStr) : undefined,
        linkedDecisionId: decisionId,
      });
      // Refresh action items for this decision
      const items = await getActionItems(profile.orgId, { decisionId });
      setActionItems(prev => ({ ...prev, [decisionId]: items }));
      void itemDraft.clear();
      setShowAddItem(null);
      setItemForm({ ...blankItem, linkedDecisionId: decisionId });
    } catch (e) { alert(String(e)); }
    finally { setSaving(false); }
  }

  async function handleItemStatus(decisionId: string, itemId: string, status: ActionItemStatus) {
    if (!profile?.orgId || !user) return;
    setItemLoading(itemId);
    try {
      await updateActionItemStatus(profile.orgId, itemId, user.uid, status);
      setActionItems(prev => ({
        ...prev,
        [decisionId]: (prev[decisionId] ?? []).map(i => i.id === itemId ? { ...i, status } : i),
      }));
    } catch (e) { alert(String(e)); }
    finally { setItemLoading(null); }
  }

  async function handleDeleteItem(decisionId: string, itemId: string) {
    if (!profile?.orgId || !user) return;
    if (!confirm(isAr ? 'حذف بند العمل؟' : 'Delete action item?')) return;
    await deleteActionItem(profile.orgId, itemId, user.uid);
    setActionItems(prev => ({
      ...prev,
      [decisionId]: (prev[decisionId] ?? []).filter(i => i.id !== itemId),
    }));
  }

  const canEdit = profile?.role === 'org_admin' || profile?.role === 'platform_admin' ||
    profile?.role === 'pmo_director' || profile?.role === 'consultant' || profile?.role === 'project_manager';

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <AppShell pageTitle={{ ar: 'مركز القرارات', en: 'Decision Center' }}>
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? '⚡ مركز القرارات' : '⚡ Decision Center'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#94a3b8' }}>
            {isAr ? 'تسجيل ومتابعة القرارات وبنود العمل مع مصفوفة RACI' : 'Log and track decisions and action items with RACI matrix'}
          </p>
        </div>
        {canEdit && (
          <button onClick={() => setShowForm(true)} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 700, background: 'var(--color-navy)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer' }}>
            {isAr ? '+ قرار جديد' : '+ New Decision'}
          </button>
        )}
      </div>

      {/* ── Stats ──────────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12, marginBottom: 24 }}>
        {[
          { label: isAr ? 'إجمالي القرارات' : 'Total', value: total, color: '#0f1f3d', bg: '#fff' },
          { label: isAr ? 'قيد الانتظار'   : 'Pending', value: pending, color: '#d97706', bg: '#fffbeb' },
          { label: isAr ? 'متأخرة'          : 'Overdue', value: overdue, color: '#dc2626', bg: '#fef2f2' },
          { label: isAr ? 'تم القرار'       : 'Decided', value: decided, color: '#059669', bg: '#f0fdf4' },
        ].map(s => (
          <div key={s.label} style={{ background: s.bg, border: '1px solid #e2e8f4', borderRadius: 12, padding: '14px 16px', textAlign: 'center' }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Filter & Search ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['all', 'pending', 'overdue', 'decided', 'deferred', 'cancelled'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{
            padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
            border: `1px solid ${filter === f ? 'var(--color-navy)' : '#e2e8f4'}`,
            background: filter === f ? 'var(--color-navy)' : '#fff',
            color: filter === f ? '#fff' : '#4a5673',
          }}>
            {isAr
              ? { all: 'الكل', pending: 'انتظار', overdue: 'متأخرة', decided: 'تم القرار', deferred: 'مؤجلة', cancelled: 'ملغية' }[f]
              : { all: 'All', pending: 'Pending', overdue: 'Overdue', decided: 'Decided', deferred: 'Deferred', cancelled: 'Cancelled' }[f]}
          </button>
        ))}
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={isAr ? '🔍 بحث...' : '🔍 Search...'}
          style={{ padding: '6px 12px', border: '1px solid #e2e8f4', borderRadius: 8, fontSize: 13, outline: 'none', minWidth: 180 }}
        />
      </div>

      {/* ── Error / Loading ─────────────────────────────────────────────────── */}
      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '12px 16px', marginBottom: 16, color: '#dc2626', fontSize: 13 }}>
          ⚠️ {error} <button onClick={load} style={{ marginInlineStart: 12, fontSize: 12, textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626' }}>{isAr ? 'إعادة' : 'Retry'}</button>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
          {isAr ? 'جار التحميل...' : 'Loading...'}
        </div>
      ) : visible.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 24px', background: '#fff', border: '1px solid #e2e8f4', borderRadius: 14 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>⚡</div>
          <h3 style={{ margin: '0 0 8px', color: '#0f1f3d' }}>{isAr ? 'لا توجد قرارات' : 'No decisions yet'}</h3>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
            {canEdit ? (isAr ? 'اضغط "+ قرار جديد" لتسجيل أول قرار' : 'Click "+ New Decision" to log the first decision') : (isAr ? 'لا توجد قرارات مسجلة بعد' : 'No decisions recorded yet')}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map(d => {
            const over     = isOverdue(d);
            const smeta    = STATUS_META[d.status as keyof typeof STATUS_META] ?? STATUS_META.pending;
            const imeta    = IMPACT_META[d.impact as keyof typeof IMPACT_META] ?? IMPACT_META.medium;
            const isOpen   = expanded === d.id;
            const items    = actionItems[d.id] ?? [];
            const openItems = items.filter(i => i.status === 'open' || i.status === 'in_progress').length;

            return (
              <div key={d.id} style={{
                background: '#fff', border: `1px solid ${over ? '#fecaca' : '#e2e8f4'}`,
                borderRadius: 12, overflow: 'hidden',
                borderInlineStart: `4px solid ${over ? '#dc2626' : smeta.color}`,
              }}>
                {/* Card header */}
                <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  {/* Status + overdue */}
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0, alignItems: 'center' }}>
                    {over && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: 99 }}>
                        {isAr ? '⏰ متأخر' : '⏰ Overdue'}
                      </span>
                    )}
                    <span style={{ fontSize: 11, fontWeight: 600, color: smeta.color, background: smeta.bg, padding: '2px 8px', borderRadius: 99 }}>
                      {isAr ? smeta.ar : smeta.en}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: imeta.color, background: imeta.bg, padding: '2px 8px', borderRadius: 99 }}>
                      {isAr ? imeta.ar : imeta.en}
                    </span>
                  </div>

                  {/* Title */}
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0f1f3d' }}>{d.title}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, display: 'flex', gap: 12 }}>
                      {d.approver && <span>👤 {d.approver}</span>}
                      {d.linkedProjectName && <span>📁 {d.linkedProjectName}</span>}
                      {d.requiredByDate && (
                        <span style={{ color: over ? '#dc2626' : '#94a3b8' }}>
                          📅 {fmtDate(d.requiredByDate, isAr)}
                        </span>
                      )}
                      {openItems > 0 && (
                        <span style={{ color: '#d97706' }}>
                          📋 {openItems} {isAr ? 'بند مفتوح' : 'open items'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                    {d.status === 'pending' && canEdit && (
                      <>
                        <button onClick={() => { setShowClose(d.id); setCloseForm({ ...blankClose, decidedBy: profile?.displayName ?? '' }); }}
                          style={btnSm('#059669', '#d1fae5')}>
                          {isAr ? '✅ قرار' : '✅ Decide'}
                        </button>
                        <button onClick={() => handleDefer(d.id)} style={btnSm('#6b7280', '#f3f4f6')}>
                          {isAr ? '⏸ تأجيل' : '⏸ Defer'}
                        </button>
                      </>
                    )}
                    {(d.status === 'deferred' || d.status === 'decided') && canEdit && (
                      <button onClick={() => handleReopen(d.id)} style={btnSm('#d97706', '#fef3c7')}>
                        {isAr ? '↩ إعادة فتح' : '↩ Reopen'}
                      </button>
                    )}
                    <button onClick={() => setExpanded(isOpen ? null : d.id)}
                      style={btnSm(isOpen ? '#0f1f3d' : '#4a5673', isOpen ? '#e0e7ff' : '#f3f4f6')}>
                      {isOpen ? (isAr ? '▲ طي' : '▲ Close') : (isAr ? '▼ تفاصيل' : '▼ Details')}
                    </button>
                  </div>
                </div>

                {/* Expanded section */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid #f1f5f9', padding: '16px 20px', background: '#fafbfd' }}>

                    {/* Decision details */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                      {d.context && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>
                            {isAr ? 'السياق' : 'Context'}
                          </div>
                          <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.6 }}>{d.context}</div>
                        </div>
                      )}
                      {d.options?.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>
                            {isAr ? 'الخيارات' : 'Options'}
                          </div>
                          <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, color: '#374151' }}>
                            {d.options.filter(o => o).map((o, i) => <li key={i} style={{ marginBottom: 3 }}>{o}</li>)}
                          </ul>
                        </div>
                      )}
                      {d.recommendation && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#c9983a', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>
                            {isAr ? 'التوصية' : 'Recommendation'}
                          </div>
                          <div style={{ fontSize: 13, color: '#374151' }}>{d.recommendation}</div>
                        </div>
                      )}
                      {d.status === 'decided' && d.decision && (
                        <div style={{ background: '#d1fae5', border: '1px solid #6ee7b7', borderRadius: 8, padding: 12 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>
                            {isAr ? '✅ القرار المتخذ' : '✅ Decision Made'}
                          </div>
                          <div style={{ fontSize: 13, color: '#065f46', fontWeight: 600 }}>{d.decision}</div>
                          {d.decidedRationale && <div style={{ fontSize: 12, color: '#065f46', marginTop: 4 }}>{d.decidedRationale}</div>}
                          {d.decidedBy && <div style={{ fontSize: 11, color: '#059669', marginTop: 4 }}>— {d.decidedBy}</div>}
                        </div>
                      )}
                    </div>

                    {/* ── Action Items / RACI ──────────────────────────────── */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d' }}>
                          📋 {isAr ? `بنود العمل (${items.length})` : `Action Items (${items.length})`}
                          <span style={{ marginInlineStart: 8, fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>
                            {isAr ? '— مع مصفوفة RACI' : '— with RACI matrix'}
                          </span>
                        </div>
                        {canEdit && (
                          <button onClick={() => { setShowAddItem(d.id); setItemForm({ ...blankItem, linkedDecisionId: d.id }); }}
                            style={{ fontSize: 12, fontWeight: 600, color: '#c9983a', background: 'none', border: '1px solid #c9983a', padding: '4px 12px', borderRadius: 6, cursor: 'pointer' }}>
                            {isAr ? '+ بند عمل' : '+ Action Item'}
                          </button>
                        )}
                      </div>

                      {/* RACI Legend */}
                      <div style={{ display: 'flex', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                        {Object.entries(RACI_META).map(([role, m]) => (
                          <span key={role} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                            <span style={{ width: 18, height: 18, borderRadius: 4, background: m.bg, color: m.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 10 }}>{m.label}</span>
                            <span style={{ color: '#94a3b8' }}>{isAr ? m.title.ar : m.title.en}</span>
                          </span>
                        ))}
                      </div>

                      {/* Action Items list */}
                      {items.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '20px 0', color: '#94a3b8', fontSize: 13, background: '#fff', borderRadius: 8, border: '1px dashed #e2e8f4' }}>
                          {isAr ? 'لا توجد بنود عمل بعد' : 'No action items yet'}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {items.map(item => {
                            const imOver = isActionItemOverdue(item);
                            const ist    = ITEM_STATUS_META[item.status];
                            const isBusy = itemLoading === item.id;
                            return (
                              <div key={item.id} style={{
                                background: '#fff', border: `1px solid ${imOver ? '#fecaca' : '#e2e8f4'}`,
                                borderRadius: 8, padding: '10px 14px',
                                display: 'flex', alignItems: 'flex-start', gap: 10,
                              }}>
                                {/* Status toggle */}
                                <select
                                  value={item.status}
                                  disabled={isBusy || !canEdit}
                                  onChange={e => handleItemStatus(d.id, item.id, e.target.value as ActionItemStatus)}
                                  style={{ fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 6, border: `1px solid ${ist.color}30`, background: ist.bg, color: ist.color, cursor: 'pointer', flexShrink: 0 }}>
                                  {Object.entries(ITEM_STATUS_META).map(([k, v]) => (
                                    <option key={k} value={k}>{isAr ? v.ar : v.en}</option>
                                  ))}
                                </select>

                                {/* Content */}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1f3d', textDecoration: item.status === 'done' ? 'line-through' : 'none', opacity: item.status === 'done' ? 0.6 : 1 }}>
                                    {isAr ? item.title.ar : item.title.en}
                                  </div>
                                  {/* RACI badges */}
                                  <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                                    {item.responsible && (
                                      <RACIBadge role="responsible" name={isAr ? item.responsible.name : (item.responsible.nameEn ?? item.responsible.name)} />
                                    )}
                                    {item.accountable && (
                                      <RACIBadge role="accountable" name={isAr ? item.accountable.name : (item.accountable.nameEn ?? item.accountable.name)} />
                                    )}
                                    {(item.consulted ?? []).map((c, i) => (
                                      <RACIBadge key={i} role="consulted" name={isAr ? c.name : (c.nameEn ?? c.name)} />
                                    ))}
                                    {(item.informed ?? []).map((inf, i) => (
                                      <RACIBadge key={i} role="informed" name={isAr ? inf.name : (inf.nameEn ?? inf.name)} />
                                    ))}
                                    {item.dueDate && (
                                      <span style={{ fontSize: 10, color: imOver ? '#dc2626' : '#94a3b8' }}>
                                        📅 {fmtDate(item.dueDate, isAr)}
                                      </span>
                                    )}
                                  </div>
                                  {item.notes && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{item.notes}</div>}
                                </div>

                                {/* Delete */}
                                {canEdit && (
                                  <button onClick={() => handleDeleteItem(d.id, item.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#fca5a5', fontSize: 16, flexShrink: 0, padding: 2 }}>✕</button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add Action Item Form (inline) */}
                      {showAddItem === d.id && (
                        <div style={{ marginTop: 12, background: '#f0f4ff', border: '1px solid #c7d2fe', borderRadius: 10, padding: 16 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1f3d', marginBottom: 12 }}>
                            {isAr ? '➕ بند عمل جديد' : '➕ New Action Item'}
                          </div>
                          <DraftNotice draft={itemDraft} />
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                            <div>
                              <label style={lblSt}>{isAr ? 'العنوان *' : 'Title (AR) *'}</label>
                              <input dir="rtl" value={itemForm.titleAr} onChange={e => setItemForm(f => ({ ...f, titleAr: e.target.value }))} placeholder={isAr ? 'بند العمل...' : 'Action item...'} style={inpSt} />
                            </div>
                            <div>
                              <label style={lblSt}>{isAr ? 'العنوان إنجليزي' : 'Title (EN)'}</label>
                              <input dir="ltr" value={itemForm.titleEn ?? ''} onChange={e => setItemForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Action item..." style={inpSt} />
                            </div>
                            <div>
                              <label style={lblSt}>{isAr ? '(R) المسؤول عن التنفيذ *' : '(R) Responsible *'}</label>
                              <input value={itemForm.responsible.name} onChange={e => setItemForm(f => ({ ...f, responsible: { ...f.responsible, name: e.target.value } }))} placeholder={isAr ? 'الاسم...' : 'Name...'} style={inpSt} />
                            </div>
                            <div>
                              <label style={lblSt}>{isAr ? '(A) المحاسَب عن النتيجة' : '(A) Accountable'}</label>
                              <input value={itemForm.accountable?.name ?? ''} onChange={e => setItemForm(f => ({ ...f, accountable: { role: 'accountable', name: e.target.value } }))} placeholder={isAr ? 'الاسم...' : 'Name...'} style={inpSt} />
                            </div>
                            <div>
                              <label style={lblSt}>{isAr ? 'الأولوية' : 'Priority'}</label>
                              <select value={itemForm.priority} onChange={e => setItemForm(f => ({ ...f, priority: e.target.value as 'low' | 'medium' | 'high' | 'critical' }))} style={inpSt}>
                                {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{isAr ? v.ar : v.en}</option>)}
                              </select>
                            </div>
                            <div>
                              <label style={lblSt}>{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</label>
                              <input type="date" value={itemForm.dueDateStr} onChange={e => setItemForm(f => ({ ...f, dueDateStr: e.target.value }))} style={inpSt} />
                            </div>
                            <div style={{ gridColumn: '1 / -1' }}>
                              <label style={lblSt}>{isAr ? 'ملاحظات' : 'Notes'}</label>
                              <input value={itemForm.notes ?? ''} onChange={e => setItemForm(f => ({ ...f, notes: e.target.value }))} style={inpSt} />
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                            <SaveDraftButton draft={itemDraft} style={{ padding: '7px 14px', fontSize: 12 }} />
                            <button onClick={() => setShowAddItem(null)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button onClick={() => handleAddItem(d.id)} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 600, background: 'var(--color-navy)', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}>
                              {saving ? '⏳' : (isAr ? '✅ إضافة' : '✅ Add')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Footer actions */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, gap: 8 }}>
                      {canEdit && (
                        <button onClick={() => handleDelete(d.id)} style={{ fontSize: 12, color: '#dc2626', background: 'none', border: '1px solid #fecaca', padding: '5px 12px', borderRadius: 6, cursor: 'pointer' }}>
                          {isAr ? 'حذف' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Close Decision inline form */}
                {showClose === d.id && (
                  <div style={{ padding: '16px 20px', background: '#f0fdf4', borderTop: '1px solid #86efac' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#059669', marginBottom: 12 }}>
                      {isAr ? '✅ تسجيل القرار المتخذ' : '✅ Record Decision'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                      <div>
                        <label style={lblSt}>{isAr ? 'القرار المتخذ *' : 'Decision *'}</label>
                        <input value={closeForm.decision} onChange={e => setCloseForm(f => ({ ...f, decision: e.target.value }))} placeholder={isAr ? 'نص القرار...' : 'Decision text...'} style={inpSt} />
                      </div>
                      <div>
                        <label style={lblSt}>{isAr ? 'المُقرِّر' : 'Decided By'}</label>
                        <input value={closeForm.decidedBy} onChange={e => setCloseForm(f => ({ ...f, decidedBy: e.target.value }))} style={inpSt} />
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={lblSt}>{isAr ? 'المبرر / الرأي' : 'Rationale'}</label>
                        <input value={closeForm.rationale} onChange={e => setCloseForm(f => ({ ...f, rationale: e.target.value }))} style={inpSt} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowClose(null)} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 7, cursor: 'pointer', color: '#4a5673' }}>
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button onClick={() => handleClose(d.id)} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 600, background: '#059669', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>
                        {saving ? '⏳' : (isAr ? '✅ تأكيد القرار' : '✅ Confirm Decision')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── New Decision Modal ─────────────────────────────────────────────── */}
      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,31,61,.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div dir={dir} style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(15,31,61,.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f1f3d' }}>
                {isAr ? '⚡ قرار جديد' : '⚡ New Decision'}
              </h2>
              <button onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#94a3b8' }}>✕</button>
            </div>
            <DraftNotice draft={decisionDraft} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={lblSt}>{isAr ? 'عنوان القرار (عربي) *' : 'Title (Arabic) *'}</label>
                  <input dir="rtl" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'عنوان واضح وموجز...' : 'Clear, concise title...'} style={inpSt} />
                </div>
                <div>
                  <label style={lblSt}>{isAr ? 'عنوان القرار (إنجليزي)' : 'Title (English)'}</label>
                  <input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Decision title..." style={inpSt} />
                </div>
              </div>

              <div>
                <label style={lblSt}>{isAr ? 'السياق والخلفية *' : 'Context & Background *'}</label>
                <textarea value={form.context} onChange={e => setForm(f => ({ ...f, context: e.target.value }))} rows={3} placeholder={isAr ? 'ما الذي يستدعي هذا القرار؟' : 'Why is this decision needed?'} style={{ ...inpSt, resize: 'vertical' }} />
              </div>

              <div>
                <label style={lblSt}>{isAr ? 'الخيارات المتاحة' : 'Options Available'}</label>
                {form.options.map((opt, i) => (
                  <div key={i} style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <input value={opt} onChange={e => { const opts = [...form.options]; opts[i] = e.target.value; setForm(f => ({ ...f, options: opts })); }}
                      placeholder={`${isAr ? 'الخيار' : 'Option'} ${i + 1}`} style={{ ...inpSt, flex: 1 }} />
                    {form.options.length > 1 && (
                      <button onClick={() => setForm(f => ({ ...f, options: f.options.filter((_, j) => j !== i) }))}
                        style={{ padding: '0 10px', background: '#fee2e2', border: 'none', borderRadius: 6, cursor: 'pointer', color: '#dc2626', fontSize: 16 }}>✕</button>
                    )}
                  </div>
                ))}
                <button onClick={() => setForm(f => ({ ...f, options: [...f.options, ''] }))}
                  style={{ fontSize: 12, color: '#c9983a', background: 'none', border: '1px dashed #c9983a', padding: '4px 12px', borderRadius: 6, cursor: 'pointer' }}>
                  {isAr ? '+ خيار' : '+ Option'}
                </button>
              </div>

              <div>
                <label style={lblSt}>{isAr ? 'التوصية (اختياري)' : 'Recommendation (optional)'}</label>
                <input value={form.recommendation ?? ''} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} placeholder={isAr ? 'الخيار الموصى به...' : 'Recommended option...'} style={inpSt} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={lblSt}>{isAr ? 'المعتمِد *' : 'Approver *'}</label>
                  <input value={form.approver} onChange={e => setForm(f => ({ ...f, approver: e.target.value }))} placeholder={isAr ? 'اسم المعتمِد...' : 'Approver name...'} style={inpSt} />
                </div>
                <div>
                  <label style={lblSt}>{isAr ? 'تاريخ القرار المطلوب' : 'Required By Date'}</label>
                  <input type="date" value={form.requiredByDateStr} onChange={e => setForm(f => ({ ...f, requiredByDateStr: e.target.value }))} style={inpSt} />
                </div>
                <div>
                  <label style={lblSt}>{isAr ? 'الأثر' : 'Impact'}</label>
                  <select value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))} style={inpSt}>
                    {Object.entries(IMPACT_META).map(([k, v]) => <option key={k} value={k}>{isAr ? v.ar : v.en}</option>)}
                  </select>
                </div>
                <div>
                  <label style={lblSt}>{isAr ? 'المشروع المرتبط' : 'Linked Project'}</label>
                  <select value={form.linkedProjectId ?? ''} onChange={e => setForm(f => ({ ...f, linkedProjectId: e.target.value }))} style={inpSt}>
                    <option value="">{isAr ? '— بدون ربط' : '— None'}</option>
                    {projects.map(p => <option key={p.id} value={p.id}>{isAr ? (p.name?.ar ?? p.name?.en ?? p.id) : (p.name?.en ?? p.name?.ar ?? p.id)}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20, alignItems: 'center', flexWrap: 'wrap' }}>
              <SaveDraftButton draft={decisionDraft} />
              <button onClick={() => setShowForm(false)} style={{ padding: '9px 20px', fontSize: 13, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 8, cursor: 'pointer', color: '#4a5673' }}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button onClick={handleCreate} disabled={saving || !form.title.trim()} style={{ padding: '9px 24px', fontSize: 13, fontWeight: 700, background: saving ? '#94a3b8' : 'var(--color-navy)', color: '#fff', border: 'none', borderRadius: 8, cursor: saving ? 'not-allowed' : 'pointer' }}>
                {saving ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...') : (isAr ? '✅ حفظ القرار' : '✅ Save Decision')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </AppShell>
  );
}

// ─── RACI Badge Component ─────────────────────────────────────────────────────

function RACIBadge({ role, name }: { role: keyof typeof RACI_META; name: string }) {
  const m = RACI_META[role];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11 }}>
      <span style={{ width: 16, height: 16, borderRadius: 3, background: m.bg, color: m.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 9, flexShrink: 0 }}>{m.label}</span>
      <span style={{ color: '#374151' }}>{name}</span>
    </span>
  );
}

// ─── Style helpers ────────────────────────────────────────────────────────────

function btnSm(color: string, bg: string): React.CSSProperties {
  return { padding: '5px 12px', fontSize: 11, fontWeight: 600, background: bg, color, border: `1px solid ${color}40`, borderRadius: 6, cursor: 'pointer' };
}

const lblSt: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4,
};
const inpSt: React.CSSProperties = {
  width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid #e2e8f4',
  borderRadius: 7, background: '#fff', color: '#0f1f3d', outline: 'none',
  boxSizing: 'border-box', fontFamily: 'inherit',
};
