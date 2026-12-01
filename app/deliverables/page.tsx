'use client';

/**
 * Deliverables — UI v2. Refs 4 (master–detail, status tabs with counts,
 * dashed "add item" tile), 13 (summary tiles per stage), 2 (accepted vs the
 * rest split bar), 11 (deliverable flow stepper). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Plus, X, PackageCheck, FolderKanban, Building2, CalendarDays, Play, RotateCcw, Send, Check, Ban,
  AlertTriangle, ArrowRight, ArrowLeft, Trash2, BadgeCheck, MessageSquareWarning,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getDeliverables, createDeliverable, submitForReview, startWork,
  acceptDeliverable, rejectDeliverable,
  type CreateDeliverableInput,
} from '@/lib/services/deliverableService';
import { getProjects } from '@/lib/services/projectService';
import { getClients } from '@/lib/services/clientService';
import { AppShell } from '@/components/shell/Shell';
import { useFormDraft, useDraftPeek } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, QuickClientModal, QuickProjectModal } from '@/components/forms/QuickCreate';
import type { Deliverable, DeliverableStatus, Project, Client, AcceptanceCriteria } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, StatusChip, PillTabs, SelectPill, Stagger, Rise, MasterDetail,
  DarkList, SummaryTile, SplitProgress, JourneyStepper, StepDots, Checklist, AddTile, EmptyState, PageSkeleton,
  Field, FormGrid, Input, Select, Textarea, FormActions, Alert, IconButton,
  DELIVERABLE_STATUS, DELIVERABLE_FLOW, tx, fmtDate, relDays, cn, motion, AnimatePresence, EASE,
  type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'التسليمات', en: 'Deliverables' };

// ─── Status pipeline ──────────────────────────────────────────────────────────

const STATUSES: DeliverableStatus[] = ['defined', 'in_progress', 'ready_for_review', 'under_client_review', 'accepted', 'rejected'];
type Tab = 'all' | DeliverableStatus;

const STAGE_COLOR: Record<DeliverableStatus, string> = {
  defined:             'rgb(var(--surface-3))',
  in_progress:         'rgb(var(--info) / .16)',
  ready_for_review:    'rgb(var(--violet) / .16)',
  under_client_review: 'rgb(var(--warn) / .18)',
  accepted:            'rgb(var(--accent) / .7)',
  rejected:            'rgb(var(--bad) / .14)',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid() { return Math.random().toString(36).slice(2, 9); }

function isOverdue(d: Deliverable) {
  return !!d.dueDate && new Date(d.dueDate) < new Date() && d.status !== 'accepted';
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DeliverablesPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const params = useSearchParams();

  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [projects,     setProjects]     = useState<Project[]>([]);
  const [clients,      setClients]      = useState<Client[]>([]);
  const [loading,      setLoading]      = useState(true);

  const [showCreate,   setShowCreate]   = useState(false);
  const [filterProject,setFilterProject]= useState<string>('all');
  const [tab, setTab] = useState<Tab>(() => {
    const s = params?.get('status') as Tab | null;
    return s && (s === 'all' || STATUSES.includes(s as DeliverableStatus)) ? s : 'all';
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    try {
      const [d, p, c] = await Promise.all([
        getDeliverables(profile.orgId),
        getProjects(profile.orgId),
        getClients(profile.orgId),
      ]);
      setDeliverables(d);
      setProjects(p);
      setClients(c);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isLoading && user && profile) load();
  }, [isLoading, user, profile, load]);

  // A deliverable draft is waiting → reopen the form
  useDraftPeek('deliverable:new', () => setShowCreate(true));

  const projectMap = Object.fromEntries(projects.map(p => [p.id, p]));
  const clientMap  = Object.fromEntries(clients.map(c => [c.id, c]));

  const byProject = filterProject === 'all'
    ? deliverables
    : deliverables.filter(d => d.projectId === filterProject);
  const filtered = tab === 'all' ? byProject : byProject.filter(d => d.status === tab);
  const count = (s: Tab) => (s === 'all' ? byProject.length : byProject.filter(d => d.status === s).length);

  const selected = useMemo(() => filtered.find(d => d.id === selectedId) ?? filtered[0] ?? null, [filtered, selectedId]);
  const hasSelection = !!selectedId && filtered.some(d => d.id === selectedId);
  const pickTab = (t: Tab) => { setTab(t); setSelectedId(null); };

  const accepted = byProject.filter(d => d.status === 'accepted').length;

  if (isLoading || loading) {
    return <AppShell pageTitle={PAGE_TITLE}><PageSkeleton kpis={4} panels={2} /></AppShell>;
  }

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'التسليمات' : 'Deliverables'}
        subtitle={isAr
          ? `${deliverables.length.toLocaleString('ar-EG-u-nu-latn')} تسليم · مخرجات المشاريع التي تُسلَّم للعميل للمراجعة والقبول.`
          : `${deliverables.length} deliverable(s) · project outputs handed to the client for review and acceptance.`}
        actions={<>
          {projects.length > 0 && (
            <SelectPill value={filterProject} onChange={v => { setFilterProject(v); setSelectedId(null); }} label={isAr ? 'المشروع' : 'Project'} options={[
              { value: 'all', label: isAr ? 'كل المشاريع' : 'All projects' },
              ...projects.map(p => ({ value: p.id, label: tx(p.name, lang) })),
            ]} />
          )}
          <Button icon={<Plus className="size-4" />} onClick={() => setShowCreate(true)}>{isAr ? 'تسليم جديد' : 'New deliverable'}</Button>
        </>}
      />

      {/* Stages (ref 13) + accepted vs the rest (ref 2) */}
      {deliverables.length > 0 && (
        <>
          <Stagger className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
            {STATUSES.map(s => (
              <Rise key={s}>
                <button type="button" onClick={() => pickTab(s)} className={cn('block w-full text-start rounded-2xl', tab === s && 'ring-2 ring-night dark:ring-accent')}>
                  <SummaryTile label={DELIVERABLE_STATUS[s][lang]} value={count(s)} color={STAGE_COLOR[s]}
                    sub={s === 'rejected' || s === 'accepted' ? undefined : (isAr ? `الخطوة ${DELIVERABLE_FLOW.indexOf(s as typeof DELIVERABLE_FLOW[number]) + 1}` : `Step ${DELIVERABLE_FLOW.indexOf(s as typeof DELIVERABLE_FLOW[number]) + 1}`)} />
                </button>
              </Rise>
            ))}
          </Stagger>
          <Rise className="mb-5">
            <SplitProgress
              a={{ label: isAr ? 'مقبولة' : 'Accepted', value: accepted }}
              b={{ label: isAr ? 'قيد العمل والمراجعة' : 'In work and review', value: byProject.length - accepted }} />
          </Rise>
        </>
      )}

      {/* Create form */}
      <AnimatePresence initial={false}>
        {showCreate && (
          <motion.div key="create" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: EASE }} className="mb-5">
            <CreateDeliverableForm
              lang={lang} projects={projects} clients={clients}
              onClientsChange={setClients}
              reloadProjects={async () => {
                const p = await getProjects(profile!.orgId);
                setProjects(p);
              }}
              onSave={async (input) => {
                await createDeliverable(profile!.orgId, user!.uid, input);
                setShowCreate(false);
                await load();
              }}
              onCancel={() => setShowCreate(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Empty state */}
      {deliverables.length === 0 && !showCreate && (
        <Card>
          <EmptyState lang={lang} icon={<PackageCheck className="size-6" />}
            title={isAr ? 'لا توجد تسليمات بعد' : 'No deliverables yet'}
            body={isAr ? 'التسليمات هي مخرجات المشروع التي تُقدَّم للعميل للمراجعة والقبول.' : 'Deliverables are project outputs submitted to the client for review and acceptance.'}
            action={<Button icon={<Plus className="size-4" />} onClick={() => setShowCreate(true)}>{isAr ? 'إضافة أول تسليم' : 'Add first deliverable'}</Button>} />
        </Card>
      )}

      {deliverables.length > 0 && (
        <>
          <Rise className="mb-4">
            <PillTabs<Tab> value={tab} onChange={pickTab} items={[
              { key: 'all', label: isAr ? 'الكل' : 'All', count: count('all') },
              ...STATUSES.map(s => ({ key: s as Tab, label: DELIVERABLE_STATUS[s][lang], count: count(s) || undefined })),
            ]} />
          </Rise>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState lang={lang} compact icon={<PackageCheck className="size-6" />}
                title={isAr ? 'لا توجد تسليمات في هذا العرض' : 'Nothing in this view'}
                body={isAr ? 'غيّر الحالة أو المشروع المحدد لعرض تسليمات أخرى.' : 'Change the status or project filter to see other deliverables.'}
                action={<Button variant="secondary" onClick={() => { pickTab('all'); setFilterProject('all'); }}>{isAr ? 'عرض الكل' : 'Show all'}</Button>} />
            </Card>
          ) : (
            <MasterDetail
              hasSelection={hasSelection}
              list={
                <DarkList<Deliverable>
                  items={filtered}
                  selected={selected?.id ?? null}
                  rowKey={d => d.id}
                  onSelect={setSelectedId}
                  render={(d, on) => {
                    const done = d.acceptanceCriteria.filter(c => c.checked).length;
                    const total = d.acceptanceCriteria.length;
                    return (
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="num text-[10.5px] h-5 px-1.5 rounded-md bg-white/10 grid place-items-center shrink-0">v{d.version}</span>
                          <span className="font-medium text-[13.5px] truncate">{tx(d.name, lang)}</span>
                        </div>
                        <div className={cn('text-[11.5px] truncate mt-1', on ? 'text-white/80' : 'text-white/50')}>
                          {tx(projectMap[d.projectId]?.name, lang) || '—'}
                          {d.dueDate && <> · <span className={cn('num', isOverdue(d) && 'text-bad')}>{fmtDate(d.dueDate, lang, { day: 'numeric', month: 'short' })}</span></>}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <StatusChip map={DELIVERABLE_STATUS} value={d.status} lang={lang} size="xs" />
                          {total > 0 && <span className={cn('num text-[11px]', on ? 'text-white/80' : 'text-white/50')}>{done}/{total}</span>}
                        </div>
                      </div>
                    );
                  }}
                />
              }
              detail={selected && (
                <DeliverableDetail
                  key={selected.id}
                  deliverable={selected}
                  project={projectMap[selected.projectId]}
                  client={clientMap[selected.clientId]}
                  lang={lang}
                  orgId={profile!.orgId}
                  userId={user!.uid}
                  onRefresh={load}
                  onBack={() => setSelectedId(null)}
                />
              )}
            />
          )}
        </>
      )}
    </AppShell>
  );
}

// ─── Deliverable detail ───────────────────────────────────────────────────────

function DeliverableDetail({ deliverable: d, project, client, lang, orgId, userId, onRefresh, onBack }: {
  deliverable: Deliverable;
  project:     Project | undefined;
  client:      Client  | undefined;
  lang:        Lang;
  orgId:       string;
  userId:      string;
  onRefresh:   () => Promise<void>;
  onBack:      () => void;
}) {
  const isAr = lang === 'ar';
  const [showReject,     setShowReject]     = useState(false);
  const [showAccept,     setShowAccept]     = useState(false);
  const [rejectFeedback, setRejectFeedback] = useState('');
  const [acceptName,     setAcceptName]     = useState('');
  const [saving,         setSaving]         = useState(false);
  const [actionError,    setActionError]    = useState('');

  const checkedCount = d.acceptanceCriteria.filter(c => c.checked).length;
  const totalCriteria = d.acceptanceCriteria.length;
  const overdue = isOverdue(d);

  async function doAction(fn: () => Promise<void>) {
    setSaving(true);
    setActionError('');
    try {
      await fn();
      await onRefresh();
      setShowReject(false);
      setShowAccept(false);
    } catch (e) {
      setActionError(String(e));
    } finally {
      setSaving(false);
    }
  }

  const flowIdx = (DELIVERABLE_FLOW as readonly string[]).indexOf(d.status);
  const current = flowIdx >= 0 ? flowIdx : 3; // rejected stops at the client review step

  return (
    <div className="space-y-4">
      <Card className={cn(d.status === 'accepted' && 'ring-2 ring-ok/30', d.status === 'rejected' && 'ring-2 ring-bad/25')}>
        <button type="button" onClick={onBack} className="lg:hidden inline-flex items-center gap-1.5 text-[12px] text-ink-3 hover:text-ink mb-3">
          <ArrowRight className="size-3.5 rtl:block ltr:hidden" /><ArrowLeft className="size-3.5 rtl:hidden ltr:block" />
          {isAr ? 'العودة إلى القائمة' : 'Back to the list'}
        </button>

        <div className="flex flex-wrap items-center gap-2 mb-2">
          <Chip tone="dark" size="xs"><span className="num">v{d.version}</span></Chip>
          <StatusChip map={DELIVERABLE_STATUS} value={d.status} lang={lang} />
          {overdue && <Chip tone="bad" size="xs" icon={<AlertTriangle className="size-3" />}>{isAr ? 'متأخر' : 'Overdue'}</Chip>}
        </div>
        <h2 className="text-[22px] font-semibold leading-snug">{tx(d.name, lang)}</h2>
        {d.description && <p className="text-[13px] text-ink-2 mt-2 leading-relaxed">{tx(d.description, lang)}</p>}

        <div className="flex flex-wrap gap-x-5 gap-y-2 mt-4 text-[12.5px] text-ink-2">
          {project && <span className="inline-flex items-center gap-1.5"><FolderKanban className="size-3.5 text-ink-3" />{tx(project.name, lang)}</span>}
          {client && <span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5 text-ink-3" />{tx(client.name, lang)}</span>}
          {d.dueDate && (
            <span className={cn('inline-flex items-center gap-1.5 num', overdue && 'text-bad')}>
              <CalendarDays className="size-3.5" />{fmtDate(d.dueDate, lang)} · {relDays(d.dueDate, lang)}
            </span>
          )}
        </div>

        <div className="mt-5 rounded-inner bg-surface-2 p-4">
          <JourneyStepper lang={lang} current={current}
            steps={DELIVERABLE_FLOW.map(s => ({ label: DELIVERABLE_STATUS[s][lang] }))}
            caption={d.status === 'rejected'
              ? <StatusChip map={DELIVERABLE_STATUS} value="rejected" lang={lang} size="xs" />
              : <StepDots total={DELIVERABLE_FLOW.length} current={current} labels={DELIVERABLE_FLOW.map(s => DELIVERABLE_STATUS[s][lang])} />} />
        </div>

        {/* Acceptance signoff */}
        {d.status === 'accepted' && d.signOff && (
          <Alert tone="ok" className="mt-4" icon={<BadgeCheck className="size-4" />}>
            {isAr ? 'تم القبول بواسطة:' : 'Accepted by:'} <strong>{d.signOff.acceptedBy}</strong>
          </Alert>
        )}

        {/* Rejection feedback */}
        {d.status === 'rejected' && d.rejectionFeedback && (
          <Alert tone="bad" className="mt-4" icon={<MessageSquareWarning className="size-4" />}>{d.rejectionFeedback}</Alert>
        )}

        {/* Action error */}
        {actionError && <Alert tone="bad" className="mt-4" icon={<AlertTriangle className="size-4" />}>{actionError}</Alert>}

        {/* Action buttons by status */}
        {d.status !== 'accepted' && (
          <FormActions>
            {d.status === 'defined' && (
              <Button size="sm" icon={<Play className="size-3.5" />} disabled={saving}
                onClick={() => doAction(() => startWork(orgId, d.id, userId, d.status, d.version))}>{isAr ? 'بدء العمل' : 'Start work'}</Button>
            )}
            {d.status === 'rejected' && (
              <Button size="sm" icon={<RotateCcw className="size-3.5" />} disabled={saving}
                onClick={() => doAction(() => startWork(orgId, d.id, userId, d.status, d.version))}>{isAr ? 'إعادة التقديم' : 'Resubmit'}</Button>
            )}
            {d.status === 'in_progress' && (
              <Button size="sm" icon={<Send className="size-3.5" />} disabled={saving}
                onClick={() => doAction(() => submitForReview(orgId, d.id, userId, d))}>{isAr ? 'تقديم للمراجعة' : 'Submit for review'}</Button>
            )}
            {d.status === 'ready_for_review' && (
              <Button size="sm" icon={<Send className="size-3.5" />} disabled={saving}
                onClick={() => doAction(() => submitForReview(orgId, d.id, userId, d))}>{isAr ? 'إرسال إلى العميل' : 'Send to client'}</Button>
            )}
            {d.status === 'under_client_review' && (
              <>
                <Button size="sm" variant="primary" icon={<Check className="size-3.5" />} disabled={saving}
                  onClick={() => { setShowAccept(true); setShowReject(false); }}>{isAr ? 'قبول' : 'Accept'}</Button>
                <Button size="sm" variant="danger" icon={<Ban className="size-3.5" />} disabled={saving}
                  onClick={() => { setShowReject(true); setShowAccept(false); }}>{isAr ? 'رفض' : 'Reject'}</Button>
              </>
            )}
          </FormActions>
        )}

        <AnimatePresence initial={false}>
          {/* Accept form */}
          {showAccept && (
            <motion.div key="accept" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
              <div className="mt-4 rounded-inner border border-ok/25 bg-ok/8 p-4">
                <Field label={isAr ? 'اسم المعتمِد' : 'Reviewer name'} required>
                  <Input value={acceptName} onChange={e => setAcceptName(e.target.value)}
                    placeholder={isAr ? 'اسم صاحب المصلحة' : 'Stakeholder name'} />
                </Field>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button size="sm" loading={saving} disabled={saving || !acceptName.trim()}
                    onClick={() => doAction(() => acceptDeliverable(orgId, d.id, userId, {
                      name: acceptName, stakeholderId: d.clientReviewerStakeholderId ?? userId,
                    }))}>{isAr ? 'تأكيد القبول' : 'Confirm accept'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowAccept(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Reject form */}
          {showReject && (
            <motion.div key="reject" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
              <div className="mt-4 rounded-inner border border-bad/20 bg-bad/5 p-4">
                <Field label={isAr ? 'سبب الرفض' : 'Rejection feedback'} required>
                  <Textarea rows={3} value={rejectFeedback} onChange={e => setRejectFeedback(e.target.value)}
                    placeholder={isAr ? 'وضّح سبب الرفض…' : 'Explain why it was rejected…'} />
                </Field>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button size="sm" variant="danger" loading={saving} disabled={saving || !rejectFeedback.trim()}
                    onClick={() => doAction(() => rejectDeliverable(orgId, d.id, userId, rejectFeedback))}>{isAr ? 'تأكيد الرفض' : 'Confirm reject'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowReject(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* Acceptance criteria */}
      <Card>
        <CardHead title={isAr ? 'معايير القبول' : 'Acceptance criteria'}
          subtitle={totalCriteria > 0 ? (isAr ? `${checkedCount} من ${totalCriteria} مستوفاة` : `${checkedCount} of ${totalCriteria} met`) : undefined}
          action={totalCriteria > 0 ? <span className="num text-[13px] font-medium">{Math.round((checkedCount / totalCriteria) * 100)}%</span> : undefined} />
        {totalCriteria > 0 && (
          <div className="h-2 rounded-full bg-surface-3 overflow-hidden mb-3">
            <motion.div initial={{ width: 0 }} animate={{ width: `${(checkedCount / totalCriteria) * 100}%` }} transition={{ duration: 0.8, ease: EASE }} className="h-full rounded-full bg-ok" />
          </div>
        )}
        <Checklist lang={lang} items={d.acceptanceCriteria.map(c => ({ id: c.id, title: tx(c.text, lang), done: c.checked }))} />
      </Card>
    </div>
  );
}

// ─── Create deliverable form ──────────────────────────────────────────────────

function CreateDeliverableForm({ lang, projects, clients, onClientsChange, reloadProjects, onSave, onCancel }: {
  lang: Lang;
  projects: Project[];
  clients:  Client[];
  onClientsChange: (list: Client[]) => void;
  reloadProjects:  () => Promise<void>;
  onSave:   (input: CreateDeliverableInput) => Promise<void>;
  onCancel: () => void;
}) {
  const isAr = lang === 'ar';
  const [form, setForm] = useState({
    nameAr: '', nameEn: '', descAr: '', descEn: '',
    projectId: '', clientId: '', dueDate: '',
    criteria: '' as string,   // one criterion per line (AR)
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const [quick,  setQuick]  = useState<'project' | 'client' | null>(null);
  const draft = useFormDraft({ formKey: 'deliverable:new', value: form, onRestore: setForm });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.nameAr.trim() && !form.nameEn.trim()) { setError(isAr ? 'الاسم مطلوب.' : 'Name is required.'); return; }
    if (!form.projectId) { setError(isAr ? 'المشروع مطلوب.' : 'Project is required.'); return; }
    if (!form.clientId)  { setError(isAr ? 'العميل مطلوب.' : 'Client is required.'); return; }
    setSaving(true);
    try {
      const criteriaLines = form.criteria.split('\n').map(l => l.trim()).filter(Boolean);
      const acceptanceCriteria: AcceptanceCriteria[] = criteriaLines.map(text => ({
        id: uid(), text: { ar: text, en: text }, checked: false,
      }));
      await onSave({
        clientId:  form.clientId,
        projectId: form.projectId,
        name:      { ar: form.nameAr || form.nameEn, en: form.nameEn || form.nameAr },
        description: (form.descAr || form.descEn)
          ? { ar: form.descAr || form.descEn, en: form.descEn || form.descAr }
          : undefined,
        dueDate:   form.dueDate ? new Date(form.dueDate) : undefined,
        acceptanceCriteria,
      });
      void draft.clear();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  // When project changes, auto-select client
  function onProjectChange(projectId: string) {
    if (projectId === ADD_NEW) { setQuick('project'); return; }
    const project = projects.find(p => p.id === projectId);
    setForm(f => ({ ...f, projectId, clientId: project?.clientId ?? f.clientId }));
  }

  // Criteria are stored as one line each in `form.criteria` (same shape as before, so drafts still load)
  const lines = form.criteria === '' ? [] : form.criteria.split('\n');
  const setLines = (next: string[]) => setForm(f => ({ ...f, criteria: next.join('\n') }));

  return (
    <Card className="ring-2 ring-accent/60">
      <CardHead
        title={isAr ? 'تسليم جديد' : 'New deliverable'}
        subtitle={isAr ? 'حدّد المشروع والعميل وتاريخ الاستحقاق ومعايير القبول.' : 'Set the project, client, due date and acceptance criteria.'}
        action={<IconButton label={isAr ? 'إغلاق' : 'Close'} variant="ghost" onClick={onCancel}><X className="size-4" /></IconButton>}
      />
      <DraftNotice draft={draft} />
      <form onSubmit={handleSubmit}>
        <FormGrid>
          <Field label={isAr ? 'الاسم (بالعربية)' : 'Name (Arabic)'}>
            <Input value={form.nameAr} dir="rtl"
              onChange={e => setForm({ ...form, nameAr: e.target.value })}
              placeholder={isAr ? 'مثال: تقرير الجدوى الأولية' : 'e.g. Initial feasibility report'} />
          </Field>
          <Field label={isAr ? 'الاسم (بالإنجليزية)' : 'Name (English)'}>
            <Input value={form.nameEn} dir="ltr" onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
          <Field label={isAr ? 'المشروع' : 'Project'} required>
            <Select value={form.projectId} onChange={e => onProjectChange(e.target.value)}>
              <option value="">{isAr ? 'اختر المشروع' : 'Select project'}</option>
              {projects.map(p => <option key={p.id} value={p.id}>{tx(p.name, lang)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة مشروع جديد…' : 'Add new project…'} />
            </Select>
          </Field>
          <Field label={isAr ? 'العميل' : 'Client'} required>
            <Select value={form.clientId} onChange={e => {
              if (e.target.value === ADD_NEW) { setQuick('client'); return; }
              setForm({ ...form, clientId: e.target.value });
            }}>
              <option value="">{isAr ? 'اختر العميل' : 'Select client'}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{tx(c.name, lang)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
            </Select>
          </Field>
          <Field label={isAr ? 'تاريخ الاستحقاق' : 'Due date'}>
            <Input type="date" value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
        </FormGrid>

        {/* Acceptance criteria — one row per line, dashed tile adds a new one (ref 4) */}
        <div className="mt-5">
          <div className="text-[12.5px] font-medium text-ink-2 mb-2">{isAr ? 'معايير القبول' : 'Acceptance criteria'}</div>
          <div className="space-y-2">
            <AnimatePresence initial={false}>
              {lines.map((line, i) => (
                <motion.div key={i} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease: EASE }}
                  className="flex items-center gap-2">
                  <span className="num grid place-items-center size-7 rounded-full bg-surface-2 border border-line text-[11px] text-ink-3 shrink-0">{i + 1}</span>
                  <Input value={line} autoFocus={i === lines.length - 1 && line === ''}
                    onChange={e => { const next = [...lines]; next[i] = e.target.value; setLines(next); }}
                    placeholder={isAr ? (i === 0 ? 'يتضمن جميع البيانات المطلوبة…' : 'مراجَع من الفريق التقني…') : (i === 0 ? 'Contains all required data…' : 'Reviewed by the technical team…')} />
                  <IconButton label={isAr ? 'حذف المعيار' : 'Remove criterion'} variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </motion.div>
              ))}
            </AnimatePresence>
            <AddTile className="w-full min-h-[64px] flex-row" label={isAr ? 'إضافة معيار قبول' : 'Add acceptance criterion'} onClick={() => setLines([...lines, ''])} />
          </div>
        </div>

        {error && <Alert tone="bad" className="mt-4" icon={<AlertTriangle className="size-4" />}>{error}</Alert>}
        <FormActions>
          <Button type="submit" loading={saving} icon={<Check className="size-4" />}>{isAr ? 'إنشاء' : 'Create'}</Button>
          <SaveDraftButton draft={draft} />
          <Button type="button" variant="ghost" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
        </FormActions>
      </form>

      {quick === 'project' && (
        <QuickProjectModal
          initialClientId={form.clientId}
          clients={clients}
          onClientsChange={onClientsChange}
          onClose={() => setQuick(null)}
          onCreated={async (id, clientId) => {
            await reloadProjects();
            setForm(f => ({ ...f, projectId: id, clientId }));
            setQuick(null);
          }}
        />
      )}
      {quick === 'client' && (
        <QuickClientModal
          onClose={() => setQuick(null)}
          onCreated={(id, list) => {
            onClientsChange(list);
            setForm(f => ({ ...f, clientId: id }));
            setQuick(null);
          }}
        />
      )}
    </Card>
  );
}
