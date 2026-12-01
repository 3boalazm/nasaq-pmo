'use client';

/**
 * Decision center — UI v2. Refs 15 (priority list with status chips and
 * Decide / Open buttons, "needs your approval" card), 10 (highlights and
 * action items with RACI). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Plus, Gavel, Clock, CircleCheckBig, AlertOctagon, FolderKanban, UserRound, CalendarDays, ListChecks,
  Pause, Undo2, Ban, Trash2, Check, Sparkles, Lightbulb, X, PanelRightOpen,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { AppShell } from '@/components/shell/Shell';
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
import type { Decision, ActionItem, ActionItemStatus, Project } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, StatusChip, PillTabs, FilterBar, Stagger, Rise, KpiCard,
  ApprovalCard, Checklist, EmptyState, ErrorState, PageSkeleton, IconTile, IconButton,
  Field, FormGrid, Input, Select, Textarea, Modal,
  DECISION_STATUS, ACTION_STATUS, PRIORITY, fmtDate, relDays, fmtNum, cn, motion, AnimatePresence, EASE,
  type Lang, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'مركز القرارات', en: 'Decision center' };

type Filter = 'all' | 'pending' | 'decided' | 'deferred' | 'overdue' | 'cancelled';
const FILTERS: Filter[] = ['all', 'pending', 'overdue', 'decided', 'deferred', 'cancelled'];

const FILTER_LABEL: Record<Filter, { ar: string; en: string }> = {
  all:       { ar: 'الكل',      en: 'All' },
  pending:   { ar: 'معلقة',     en: 'Pending' },
  overdue:   { ar: 'متأخرة',    en: 'Overdue' },
  decided:   { ar: 'محسومة',    en: 'Decided' },
  deferred:  { ar: 'مؤجلة',     en: 'Deferred' },
  cancelled: { ar: 'ملغاة',     en: 'Cancelled' },
};

const IMPACT_KEYS = ['critical', 'high', 'medium', 'low'] as const;

const IMPACT_TONE: Record<string, Tone> = { critical: 'bad', high: 'warn', medium: 'info', low: 'ok' };

// RACI badges
const RACI_META = {
  responsible: { label: 'R', cls: 'bg-accent text-accent-ink', title: { ar: 'المسؤول عن التنفيذ', en: 'Responsible' } },
  accountable: { label: 'A', cls: 'bg-night text-white',       title: { ar: 'المحاسَب',          en: 'Accountable' } },
  consulted:   { label: 'C', cls: 'bg-info text-white',        title: { ar: 'يُستشار',           en: 'Consulted' } },
  informed:    { label: 'I', cls: 'bg-ink-3 text-white',       title: { ar: 'يُبلَّغ',            en: 'Informed' } },
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DecisionsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const params = useSearchParams();

  const [decisions,   setDecisions]   = useState<Decision[]>([]);
  const [projects,    setProjects]    = useState<Project[]>([]);
  const [actionItems, setActionItems] = useState<Record<string, ActionItem[]>>({});
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);

  // UI state
  const [filter,       setFilter]      = useState<Filter>(() => {
    const s = params?.get('status') as Filter | null;
    return s && FILTERS.includes(s) ? s : 'all';
  });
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

  // ?open=<id> (from the approval card) opens that decision
  useEffect(() => {
    const id = params?.get('open');
    if (id) setExpanded(id);
  }, [params]);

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

  const countFor = (f: Filter) => (f === 'all' ? total : f === 'overdue' ? overdue : decisions.filter(d => d.status === f).length);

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

  const pendingSorted = useMemo(() => decisions
    .filter(d => d.status === 'pending')
    .sort((a, b) => (a.requiredByDate ? new Date(a.requiredByDate).getTime() : Infinity) - (b.requiredByDate ? new Date(b.requiredByDate).getTime() : Infinity)),
  [decisions]);

  const highlights = useMemo(() => decisions
    .filter(d => d.status === 'decided' && d.decision)
    .sort((a, b) => (b.decidedAt ? new Date(b.decidedAt).getTime() : 0) - (a.decidedAt ? new Date(a.decidedAt).getTime() : 0))
    .slice(0, 4),
  [decisions]);

  const titleOf = (d: Decision) => (isAr ? d.title : d.titleEn || d.title);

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
    setExpanded(e => (e === id ? null : e));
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

  const openDecide = (d: Decision) => {
    setShowClose(d.id);
    setCloseForm({ ...blankClose, decidedBy: profile?.displayName ?? '' });
    setExpanded(d.id);
  };

  const current = expanded ? decisions.find(d => d.id === expanded) ?? null : null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'مركز القرارات' : 'Decision center'}
        subtitle={isAr ? 'تسجيل القرارات ومتابعتها، وبنود العمل المترتبة عليها وفق مصفوفة RACI.' : 'Log and track decisions and their action items with a RACI matrix.'}
        actions={canEdit ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'قرار جديد' : 'New decision'}</Button> : undefined}
      />

      {error && <div className="mb-4"><ErrorState lang={lang} message={error} onRetry={load} /></div>}

      {loading ? <PageSkeleton kpis={4} panels={2} /> : (
        <>
          {/* ── KPIs ─────────────────────────────────────────────────────── */}
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
            <KpiCard tone="feature" label={isAr ? 'إجمالي القرارات' : 'All decisions'} value={total} icon={<Gavel className="size-4" />} />
            <KpiCard label={isAr ? 'معلقة' : 'Pending'} value={pending} icon={<Clock className="size-4" />}
              hint={isAr ? 'بانتظار الحسم' : 'Awaiting a decision'} />
            <KpiCard label={isAr ? 'متأخرة' : 'Overdue'} value={overdue} icon={<AlertOctagon className="size-4" />}
              hint={isAr ? 'تجاوزت التاريخ المطلوب' : 'Past the required date'} />
            <KpiCard label={isAr ? 'محسومة' : 'Decided'} value={decided} icon={<CircleCheckBig className="size-4" />}
              hint={total ? (isAr ? `${fmtNum(Math.round((decided / total) * 100), lang)}% من الإجمالي` : `${Math.round((decided / total) * 100)}% of all`) : undefined} />
          </Stagger>

          <FilterBar lang={lang} search={search} onSearch={setSearch} active={(search.trim() ? 1 : 0) + (filter !== 'all' ? 1 : 0)}
            onClear={() => { setSearch(''); setFilter('all'); }}
            placeholder={isAr ? 'عنوان القرار أو اسم المعتمِد' : 'Decision title or approver'}>
            <PillTabs<Filter> size="sm" value={filter} onChange={setFilter} items={FILTERS.map(f => ({
              key: f, label: FILTER_LABEL[f][lang], count: countFor(f) || undefined,
            }))} />
          </FilterBar>

          <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* ── Priority list (ref 15) ───────────────────────────────────── */}
            <Rise className="xl:col-span-8 min-w-0">
              <Card>
                <CardHead title={isAr ? 'أولويات القرار' : 'Decision priorities'}
                  subtitle={isAr ? `${fmtNum(visible.length, lang)} قرار في هذا العرض` : `${visible.length} decision(s) in this view`} />
                {visible.length === 0 ? (
                  <EmptyState lang={lang} icon={<Gavel className="size-6" />}
                    title={decisions.length === 0 ? (isAr ? 'لا توجد قرارات' : 'No decisions yet') : (isAr ? 'لا توجد نتائج مطابقة' : 'No matches')}
                    body={decisions.length === 0
                      ? (canEdit ? (isAr ? 'سجّل أول قرار من زر «قرار جديد».' : 'Log the first decision with “New decision”.') : (isAr ? 'لا توجد قرارات مسجلة بعد.' : 'No decisions recorded yet.'))
                      : (isAr ? 'غيّر التبويب أو عبارة البحث.' : 'Change the tab or the search text.')}
                    action={decisions.length === 0 && canEdit
                      ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'قرار جديد' : 'New decision'}</Button>
                      : decisions.length > 0 ? <Button variant="secondary" onClick={() => { setSearch(''); setFilter('all'); }}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button> : undefined} />
                ) : (
                  <ul className="space-y-2">
                    <AnimatePresence initial={false}>
                      {visible.map((d, i) => {
                        const over = isOverdue(d);
                        const items = actionItems[d.id] ?? [];
                        const openItems = items.filter(it => it.status === 'open' || it.status === 'in_progress').length;
                        return (
                          <motion.li key={d.id} layout
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                            transition={{ duration: 0.3, ease: EASE, delay: Math.min(i, 10) * 0.03 }}
                            className={cn('group flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-3 transition-colors',
                              over ? 'bg-bad/5 hover:bg-bad/8' : 'bg-surface-2 hover:bg-surface-3')}>
                            <IconTile tone={over ? 'bad' : IMPACT_TONE[d.impact] ?? 'info'} size={38}><Gavel className="size-4" /></IconTile>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                {over && <Chip tone="bad" size="xs" icon={<Clock className="size-3" />}>{isAr ? 'متأخر' : 'Overdue'}</Chip>}
                                <StatusChip map={DECISION_STATUS} value={d.status} lang={lang} size="xs" />
                                <StatusChip map={PRIORITY} value={d.impact} lang={lang} size="xs" dot={false} />
                              </div>
                              <button type="button" onClick={() => setExpanded(d.id)} className="block max-w-full text-start font-medium text-[13.5px] truncate hover:underline">{titleOf(d)}</button>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-ink-3 mt-0.5">
                                {d.approver && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{d.approver}</span>}
                                {d.linkedProjectName && <span className="inline-flex items-center gap-1"><FolderKanban className="size-3" />{d.linkedProjectName}</span>}
                                {d.requiredByDate && (
                                  <span className={cn('inline-flex items-center gap-1 num', over && 'text-bad')}>
                                    <CalendarDays className="size-3" />{fmtDate(d.requiredByDate, lang)} · {relDays(d.requiredByDate, lang)}
                                  </span>
                                )}
                                {openItems > 0 && (
                                  <span className="inline-flex items-center gap-1 text-warn"><ListChecks className="size-3" />{isAr ? `${fmtNum(openItems, lang)} بند مفتوح` : `${openItems} open items`}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {d.status === 'pending' && canEdit && (
                                <>
                                  <Button size="sm" variant="accent" icon={<Check className="size-3.5" />} onClick={() => openDecide(d)}>{isAr ? 'حسم' : 'Decide'}</Button>
                                  <Button size="sm" variant="ghost" icon={<Pause className="size-3.5" />} onClick={() => handleDefer(d.id)}>{isAr ? 'تأجيل' : 'Defer'}</Button>
                                </>
                              )}
                              {(d.status === 'deferred' || d.status === 'decided') && canEdit && (
                                <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => handleReopen(d.id)}>{isAr ? 'إعادة فتح' : 'Reopen'}</Button>
                              )}
                              <Button size="sm" variant="secondary" icon={<PanelRightOpen className="size-3.5" />} onClick={() => setExpanded(d.id)}>{isAr ? 'فتح' : 'Open'}</Button>
                            </div>
                          </motion.li>
                        );
                      })}
                    </AnimatePresence>
                  </ul>
                )}
              </Card>
            </Rise>

            {/* ── Side column: approvals + highlights ──────────────────────── */}
            <div className="xl:col-span-4 space-y-4 min-w-0">
              <ApprovalCard lang={lang} total={pendingSorted.length}
                items={pendingSorted.slice(0, 5).map(d => ({
                  id: d.id, title: titleOf(d), href: `/decisions?open=${d.id}`,
                  meta: [d.approver, d.requiredByDate ? relDays(d.requiredByDate, lang) : ''].filter(Boolean).join(' · ') || undefined,
                  tag: PRIORITY[d.impact]?.[lang],
                }))} />

              <Rise>
                <Card>
                  <CardHead icon={<Sparkles className="size-4" />} title={isAr ? 'أبرز القرارات' : 'Highlights'} subtitle={isAr ? 'آخر ما تم حسمه' : 'Most recently decided'} />
                  {highlights.length === 0 ? (
                    <div className="text-[13px] text-ink-3 py-6 text-center">{isAr ? 'لم يُحسم أي قرار بعد' : 'Nothing decided yet'}</div>
                  ) : (
                    <ul className="space-y-3">
                      {highlights.map((d, i) => (
                        <motion.li key={d.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease: EASE, delay: i * 0.05 }}>
                          <button type="button" onClick={() => setExpanded(d.id)} className="w-full text-start flex items-start gap-3 rounded-2xl p-2 -m-2 hover:bg-surface-2 transition-colors">
                            <IconTile tone="ok" size={32}><Lightbulb className="size-4" /></IconTile>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-medium truncate">{titleOf(d)}</span>
                              <span className="block text-[12px] text-ink-2 line-clamp-2 mt-0.5">{d.decision}</span>
                              <span className="block text-[11px] text-ink-3 mt-0.5 num">{[d.decidedBy, d.decidedAt ? fmtDate(d.decidedAt, lang) : ''].filter(Boolean).join(' · ')}</span>
                            </span>
                          </button>
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </Card>
              </Rise>
            </div>
          </Stagger>
        </>
      )}

      {/* ── Decision side panel (details, decide, action items) ───────────── */}
      <Modal side open={!!current} onOpenChange={v => { if (!v) { setExpanded(null); setShowClose(null); } }}
        title={current ? titleOf(current) : ''}
        subtitle={current ? [current.approver, current.linkedProjectName].filter(Boolean).join(' · ') : undefined}
        footer={current && canEdit ? <>
          {current.status === 'pending' && showClose !== current.id && (
            <>
              <Button size="sm" variant="accent" icon={<Check className="size-3.5" />} onClick={() => openDecide(current)}>{isAr ? 'حسم' : 'Decide'}</Button>
              <Button size="sm" variant="ghost" icon={<Pause className="size-3.5" />} onClick={() => handleDefer(current.id)}>{isAr ? 'تأجيل' : 'Defer'}</Button>
              <Button size="sm" variant="ghost" icon={<Ban className="size-3.5" />} onClick={() => handleCancel(current.id)}>{isAr ? 'إلغاء القرار' : 'Cancel decision'}</Button>
            </>
          )}
          {(current.status === 'deferred' || current.status === 'decided') && (
            <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => handleReopen(current.id)}>{isAr ? 'إعادة فتح' : 'Reopen'}</Button>
          )}
          <div className="flex-1" />
          <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => handleDelete(current.id)}>{isAr ? 'حذف' : 'Delete'}</Button>
        </> : undefined}
      >
        {current && (() => {
          const d = current;
          const over = isOverdue(d);
          const items = actionItems[d.id] ?? [];
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-1.5">
                {over && <Chip tone="bad" size="xs" icon={<Clock className="size-3" />}>{isAr ? 'متأخر' : 'Overdue'}</Chip>}
                <StatusChip map={DECISION_STATUS} value={d.status} lang={lang} size="xs" />
                <StatusChip map={PRIORITY} value={d.impact} lang={lang} size="xs" dot={false} />
                {d.requiredByDate && <Chip size="xs" icon={<CalendarDays className="size-3" />}><span className="num">{fmtDate(d.requiredByDate, lang)}</span></Chip>}
              </div>

              {/* Close-decision form */}
              <AnimatePresence initial={false}>
                {showClose === d.id && (
                  <motion.div key="decide" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
                    <div className="rounded-inner border border-ok/25 bg-ok/8 p-4">
                      <div className="text-[13px] font-semibold text-ok mb-3">{isAr ? 'تسجيل القرار المتخذ' : 'Record the decision'}</div>
                      <FormGrid>
                        <Field label={isAr ? 'القرار المتخذ' : 'Decision'} required>
                          <Input value={closeForm.decision} onChange={e => setCloseForm(f => ({ ...f, decision: e.target.value }))} placeholder={isAr ? 'نص القرار…' : 'Decision text…'} />
                        </Field>
                        <Field label={isAr ? 'متخذ القرار' : 'Decided by'}>
                          <Input value={closeForm.decidedBy} onChange={e => setCloseForm(f => ({ ...f, decidedBy: e.target.value }))} />
                        </Field>
                        <Field label={isAr ? 'المبرر' : 'Rationale'} className="sm:col-span-2">
                          <Input value={closeForm.rationale} onChange={e => setCloseForm(f => ({ ...f, rationale: e.target.value }))} />
                        </Field>
                      </FormGrid>
                      <div className="flex flex-wrap justify-end gap-2 mt-4">
                        <Button size="sm" variant="ghost" onClick={() => setShowClose(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
                        <Button size="sm" loading={saving} disabled={saving} icon={<Check className="size-3.5" />} onClick={() => handleClose(d.id)}>{isAr ? 'تأكيد القرار' : 'Confirm decision'}</Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Decision details */}
              <div className="grid sm:grid-cols-2 gap-4">
                {d.context && (
                  <Section label={isAr ? 'السياق' : 'Context'} className="sm:col-span-2">
                    <p className="text-[13px] text-ink-2 leading-relaxed whitespace-pre-line">{d.context}</p>
                  </Section>
                )}
                {d.options?.length > 0 && (
                  <Section label={isAr ? 'الخيارات' : 'Options'}>
                    <ol className="space-y-1.5">
                      {d.options.filter(o => o).map((o, i) => (
                        <li key={i} className="flex items-start gap-2 text-[13px] text-ink-2">
                          <span className="num grid place-items-center size-5 rounded-md bg-surface-3 text-[10.5px] shrink-0 mt-0.5">{i + 1}</span>{o}
                        </li>
                      ))}
                    </ol>
                  </Section>
                )}
                {d.recommendation && (
                  <Section label={isAr ? 'التوصية' : 'Recommendation'}>
                    <p className="rounded-inner bg-accent/40 text-accent-ink px-3 py-2 text-[13px]">{d.recommendation}</p>
                  </Section>
                )}
                {d.status === 'decided' && d.decision && (
                  <div className="sm:col-span-2 rounded-inner border border-ok/25 bg-ok/8 p-4">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ok mb-1"><CircleCheckBig className="size-3.5" />{isAr ? 'القرار المتخذ' : 'Decision made'}</div>
                    <div className="text-[13.5px] font-medium">{d.decision}</div>
                    {d.decidedRationale && <div className="text-[12.5px] text-ink-2 mt-1">{d.decidedRationale}</div>}
                    {d.decidedBy && <div className="text-[11.5px] text-ok mt-1.5">— {d.decidedBy}</div>}
                  </div>
                )}
              </div>

              {/* Action items / RACI (ref 10) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="text-[14px] font-semibold flex items-center gap-2">
                    <ListChecks className="size-4 text-brand" />
                    {isAr ? 'بنود العمل' : 'Action items'}
                    <span className="num grid place-items-center min-w-6 h-6 px-1.5 rounded-full bg-surface-3 text-[11px]">{items.length}</span>
                  </div>
                  {canEdit && showAddItem !== d.id && (
                    <Button size="sm" variant="dashed" icon={<Plus className="size-3.5" />}
                      onClick={() => { setShowAddItem(d.id); setItemForm({ ...blankItem, linkedDecisionId: d.id }); }}>
                      {isAr ? 'بند عمل' : 'Action item'}
                    </Button>
                  )}
                </div>

                {/* RACI legend */}
                <div className="flex flex-wrap gap-3 mb-3">
                  {(Object.keys(RACI_META) as (keyof typeof RACI_META)[]).map(role => (
                    <span key={role} className="inline-flex items-center gap-1.5 text-[11px] text-ink-3">
                      <span className={cn('grid place-items-center size-[18px] rounded-md text-[10px] font-bold', RACI_META[role].cls)}>{RACI_META[role].label}</span>
                      {RACI_META[role].title[lang]}
                    </span>
                  ))}
                </div>

                {items.length === 0 ? (
                  <div className="rounded-inner border border-dashed border-line-strong text-center text-[13px] text-ink-3 py-6">{isAr ? 'لا توجد بنود عمل بعد' : 'No action items yet'}</div>
                ) : (
                  <div className="rounded-inner bg-surface-2/60 p-1">
                    <Checklist lang={lang}
                      onToggle={canEdit ? (id, done) => { if (itemLoading !== id) void handleItemStatus(d.id, id, done ? 'done' : 'open'); } : undefined}
                      items={items.map(item => {
                        const imOver = isActionItemOverdue(item);
                        const nameOf = (r: { name: string; nameEn?: string }) => (isAr ? r.name : (r.nameEn ?? r.name));
                        return {
                          id: item.id,
                          title: isAr ? item.title.ar : (item.title.en || item.title.ar),
                          done: item.status === 'done',
                          meta: [item.dueDate ? `${isAr ? 'الاستحقاق' : 'Due'} ${fmtDate(item.dueDate, lang)}${imOver ? (isAr ? ' · متأخر' : ' · overdue') : ''}` : '', item.notes ?? ''].filter(Boolean).join(' · ') || undefined,
                          chip: (
                            <span className="hidden sm:flex flex-wrap items-center gap-1.5 max-w-[45%]">
                              {item.responsible && <RACIBadge role="responsible" name={nameOf(item.responsible)} />}
                              {item.accountable && <RACIBadge role="accountable" name={nameOf(item.accountable)} />}
                              {(item.consulted ?? []).map((c, i) => <RACIBadge key={`c${i}`} role="consulted" name={nameOf(c)} />)}
                              {(item.informed ?? []).map((inf, i) => <RACIBadge key={`i${i}`} role="informed" name={nameOf(inf)} />)}
                            </span>
                          ),
                          action: (
                            <span className="flex items-center gap-1">
                              <select
                                value={item.status}
                                disabled={itemLoading === item.id || !canEdit}
                                onChange={e => handleItemStatus(d.id, item.id, e.target.value as ActionItemStatus)}
                                aria-label={isAr ? 'حالة البند' : 'Item status'}
                                className={cn('h-7 rounded-full border border-line bg-surface px-2 text-[11px] outline-none focus:border-brand cursor-pointer disabled:opacity-60',
                                  imOver && item.status !== 'done' && 'border-bad/40 text-bad')}>
                                {(Object.keys(ACTION_STATUS) as ActionItemStatus[]).map(k => (
                                  <option key={k} value={k}>{ACTION_STATUS[k][lang]}</option>
                                ))}
                              </select>
                              {canEdit && (
                                <IconButton label={isAr ? 'حذف البند' : 'Delete item'} variant="ghost" className="size-8 hover:text-bad" onClick={() => handleDeleteItem(d.id, item.id)}>
                                  <X className="size-3.5" />
                                </IconButton>
                              )}
                            </span>
                          ),
                        };
                      })} />
                  </div>
                )}

                {/* Add action item form (inline) */}
                <AnimatePresence initial={false}>
                  {showAddItem === d.id && (
                    <motion.div key="add-item" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
                      <div className="mt-3 rounded-inner border border-line bg-surface-2 p-4">
                        <div className="text-[13px] font-semibold mb-3">{isAr ? 'بند عمل جديد' : 'New action item'}</div>
                        <DraftNotice draft={itemDraft} />
                        <FormGrid>
                          <Field label={isAr ? 'العنوان (بالعربية)' : 'Title (Arabic)'} required>
                            <Input dir="rtl" value={itemForm.titleAr} onChange={e => setItemForm(f => ({ ...f, titleAr: e.target.value }))} placeholder={isAr ? 'بند العمل…' : 'Action item…'} />
                          </Field>
                          <Field label={isAr ? 'العنوان (بالإنجليزية)' : 'Title (English)'}>
                            <Input dir="ltr" value={itemForm.titleEn ?? ''} onChange={e => setItemForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Action item…" />
                          </Field>
                          <Field label={isAr ? '(R) المسؤول عن التنفيذ' : '(R) Responsible'} required>
                            <Input value={itemForm.responsible.name} onChange={e => setItemForm(f => ({ ...f, responsible: { ...f.responsible, name: e.target.value } }))} placeholder={isAr ? 'الاسم…' : 'Name…'} />
                          </Field>
                          <Field label={isAr ? '(A) المحاسَب عن النتيجة' : '(A) Accountable'}>
                            <Input value={itemForm.accountable?.name ?? ''} onChange={e => setItemForm(f => ({ ...f, accountable: { role: 'accountable', name: e.target.value } }))} placeholder={isAr ? 'الاسم…' : 'Name…'} />
                          </Field>
                          <Field label={isAr ? 'الأولوية' : 'Priority'}>
                            <Select value={itemForm.priority} onChange={e => setItemForm(f => ({ ...f, priority: e.target.value as 'low' | 'medium' | 'high' | 'critical' }))}>
                              {IMPACT_KEYS.map(k => <option key={k} value={k}>{PRIORITY[k][lang]}</option>)}
                            </Select>
                          </Field>
                          <Field label={isAr ? 'تاريخ الاستحقاق' : 'Due date'}>
                            <Input type="date" value={itemForm.dueDateStr} onChange={e => setItemForm(f => ({ ...f, dueDateStr: e.target.value }))} />
                          </Field>
                          <Field label={isAr ? 'ملاحظات' : 'Notes'} className="sm:col-span-2">
                            <Input value={itemForm.notes ?? ''} onChange={e => setItemForm(f => ({ ...f, notes: e.target.value }))} />
                          </Field>
                        </FormGrid>
                        <div className="flex flex-wrap items-center justify-end gap-2 mt-4">
                          <SaveDraftButton draft={itemDraft} />
                          <Button size="sm" variant="ghost" onClick={() => setShowAddItem(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
                          <Button size="sm" loading={saving} disabled={saving} icon={<Check className="size-3.5" />} onClick={() => handleAddItem(d.id)}>{isAr ? 'إضافة' : 'Add'}</Button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── New decision modal ───────────────────────────────────────────── */}
      <Modal open={showForm} onOpenChange={setShowForm} size="lg"
        title={isAr ? 'قرار جديد' : 'New decision'}
        subtitle={isAr ? 'وثّق السياق والخيارات والتوصية، وحدد المعتمِد والتاريخ المطلوب.' : 'Document the context, options and recommendation, then set the approver and required date.'}
        footer={<>
          <SaveDraftButton draft={decisionDraft} />
          <div className="flex-1" />
          <Button variant="ghost" onClick={() => setShowForm(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button onClick={handleCreate} loading={saving} disabled={saving || !form.title.trim()} icon={<Check className="size-4" />}>
            {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ القرار' : 'Save decision')}
          </Button>
        </>}
      >
        <DraftNotice draft={decisionDraft} />
        <div className="space-y-4">
          <FormGrid>
            <Field label={isAr ? 'عنوان القرار (بالعربية)' : 'Title (Arabic)'} required>
              <Input dir="rtl" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder={isAr ? 'عنوان واضح وموجز…' : 'Clear, concise title…'} />
            </Field>
            <Field label={isAr ? 'عنوان القرار (بالإنجليزية)' : 'Title (English)'}>
              <Input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} placeholder="Decision title…" />
            </Field>
          </FormGrid>

          <Field label={isAr ? 'السياق والخلفية' : 'Context and background'} required>
            <Textarea value={form.context} onChange={e => setForm(f => ({ ...f, context: e.target.value }))} rows={3} placeholder={isAr ? 'ما الذي يستدعي هذا القرار؟' : 'Why is this decision needed?'} />
          </Field>

          <Field label={isAr ? 'الخيارات المتاحة' : 'Available options'}>
            <div className="space-y-2">
              <AnimatePresence initial={false}>
                {form.options.map((opt, i) => (
                  <motion.div key={i} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease: EASE }} className="flex items-center gap-2">
                    <span className="num grid place-items-center size-7 rounded-full bg-surface-2 border border-line text-[11px] text-ink-3 shrink-0">{i + 1}</span>
                    <Input value={opt} onChange={e => { const opts = [...form.options]; opts[i] = e.target.value; setForm(f => ({ ...f, options: opts })); }}
                      placeholder={`${isAr ? 'الخيار' : 'Option'} ${i + 1}`} />
                    {form.options.length > 1 && (
                      <IconButton label={isAr ? 'حذف الخيار' : 'Remove option'} variant="ghost" className="hover:text-bad" onClick={() => setForm(f => ({ ...f, options: f.options.filter((_, j) => j !== i) }))}>
                        <X className="size-4" />
                      </IconButton>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              <Button type="button" size="sm" variant="dashed" icon={<Plus className="size-3.5" />} onClick={() => setForm(f => ({ ...f, options: [...f.options, ''] }))}>
                {isAr ? 'إضافة خيار' : 'Add option'}
              </Button>
            </div>
          </Field>

          <Field label={isAr ? 'التوصية (اختياري)' : 'Recommendation (optional)'}>
            <Input value={form.recommendation ?? ''} onChange={e => setForm(f => ({ ...f, recommendation: e.target.value }))} placeholder={isAr ? 'الخيار الموصى به…' : 'Recommended option…'} />
          </Field>

          <FormGrid>
            <Field label={isAr ? 'المعتمِد' : 'Approver'} required>
              <Input value={form.approver} onChange={e => setForm(f => ({ ...f, approver: e.target.value }))} placeholder={isAr ? 'اسم المعتمِد…' : 'Approver name…'} />
            </Field>
            <Field label={isAr ? 'تاريخ القرار المطلوب' : 'Required by'}>
              <Input type="date" value={form.requiredByDateStr} onChange={e => setForm(f => ({ ...f, requiredByDateStr: e.target.value }))} />
            </Field>
            <Field label={isAr ? 'الأثر' : 'Impact'}>
              <Select value={form.impact} onChange={e => setForm(f => ({ ...f, impact: e.target.value }))}>
                {IMPACT_KEYS.map(k => <option key={k} value={k}>{PRIORITY[k][lang]}</option>)}
              </Select>
            </Field>
            <Field label={isAr ? 'المشروع المرتبط' : 'Linked project'}>
              <Select value={form.linkedProjectId ?? ''} onChange={e => setForm(f => ({ ...f, linkedProjectId: e.target.value }))}>
                <option value="">{isAr ? 'بدون ربط' : 'None'}</option>
                {projects.map(p => <option key={p.id} value={p.id}>{isAr ? (p.name?.ar ?? p.name?.en ?? p.id) : (p.name?.en ?? p.name?.ar ?? p.id)}</option>)}
              </Select>
            </Field>
          </FormGrid>
        </div>
      </Modal>
    </AppShell>
  );
}

// ─── Small pieces ─────────────────────────────────────────────────────────────

function Section({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-[11.5px] font-medium text-ink-3 mb-1.5">{label}</div>
      {children}
    </div>
  );
}

function RACIBadge({ role, name }: { role: keyof typeof RACI_META; name: string }) {
  const m = RACI_META[role];
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-ink-2 max-w-full" title={name}>
      <span className={cn('grid place-items-center size-4 rounded text-[9px] font-bold shrink-0', m.cls)}>{m.label}</span>
      <span className="truncate">{name}</span>
    </span>
  );
}
