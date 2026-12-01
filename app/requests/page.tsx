'use client';

/**
 * Project requests — UI v2. Refs 4 (master–detail with a dark list and status
 * tabs), 13 (summary tiles per stage), 11/17 (request flow stepper).
 * See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Plus, X, Inbox, Building2, UserRound, Target, Coins, Link2, Send, Undo2, Check, Clock, Ban,
  Repeat2, AlertTriangle, ClipboardList, ChevronDown, ArrowRight, ArrowLeft, PenLine, Lightbulb, Zap,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getClients }   from '@/lib/services/clientService';
import { getGoals }     from '@/lib/services/goalService';
import {
  getRequests, createRequest, submitRequest,
  approveRequest, rejectRequest, deferRequest, recallRequest,
  calculatePriorityScore, convertApprovedRequestToProject,
  type CreateRequestInput,
} from '@/lib/services/requestService';
import type { Client, ClientGoal, ProjectRequest, RequestStatus, RequestUrgency, EstimatedSize, UniversityEntity } from '@/lib/types';
import { listUniversityEntities } from '@/lib/services/organizationService';
import { assessRequestGovernanceReadiness } from '@/lib/services/governanceReadinessService';
import type { GovernanceReadinessResult } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, QuickClientModal } from '@/components/forms/QuickCreate';
import {
  PageHeader, Card, CardHead, Button, Chip, StatusChip, PillTabs, Stagger, Rise, MasterDetail, DarkList,
  SummaryTile, JourneyStepper, Ring, ProgressRow, StatStrip, EmptyState, ErrorState, PageSkeleton,
  Field, FormGrid, Input, Select, Textarea, FormActions, Alert, Modal,
  REQUEST_STATUS, REQUEST_FLOW, PRIORITY, C, fmtDate, fmtNum, cn, motion, AnimatePresence, EASE,
  type Lang, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'طلبات المشاريع', en: 'Project requests' };

// ─── Constants ────────────────────────────────────────────────────────────────

type Tab = RequestStatus | 'all';

const TAB_KEYS: Tab[] = ['all', 'draft', 'submitted', 'under_review', 'approved', 'rejected', 'deferred', 'converted'];

const URGENCY_KEYS: RequestUrgency[] = ['critical', 'high', 'medium', 'low'];

const SIZES: { value: EstimatedSize; ar: string; en: string }[] = [
  { value: 'small',       ar: 'صغير (أقل من 3 أشهر)',      en: 'Small (< 3 months)' },
  { value: 'medium',      ar: 'متوسط (3–6 أشهر)',          en: 'Medium (3–6 months)' },
  { value: 'large',       ar: 'كبير (6–12 شهرًا)',          en: 'Large (6–12 months)' },
  { value: 'extra_large', ar: 'كبير جدًا (أكثر من 12 شهرًا)', en: 'Extra large (12+ months)' },
];

/** Stage tiles (ref 13); colors are token-based */
const STAGE_TILES: { key: RequestStatus; color: string }[] = [
  { key: 'draft',        color: 'rgb(var(--surface-3))' },
  { key: 'submitted',    color: 'rgb(var(--info) / .16)' },
  { key: 'under_review', color: 'rgb(var(--violet) / .16)' },
  { key: 'approved',     color: 'rgb(var(--accent) / .7)' },
  { key: 'deferred',     color: 'rgb(var(--warn) / .18)' },
  { key: 'rejected',     color: 'rgb(var(--bad) / .14)' },
  { key: 'converted',    color: 'rgb(var(--brand-soft))' },
];

type ModalState = null | { type: 'approve' | 'reject' | 'defer'; requestId: string };

// ─── Initial form state ───────────────────────────────────────────────────────

const EMPTY_FORM: CreateRequestInput = {
  clientId: '', clientName: '', linkedGoalIds: [], linkedGoalNames: [],
  title: '', titleEn: '', businessNeed: '', expectedOutcome: '',
  urgency: 'high', estimatedValue: 0, estimatedSize: 'medium', sponsorName: '',
  requestingEntityId: '', beneficiaryEntityId: '', organizationEntityId: '',
  requestOwnerId: '', businessJustification: '', urgencyReason: '', strategicObjectiveId: '',
};

// ─── Conversion error → user-friendly message ─────────────────────────────────

function getConvertErrorMsg(err: unknown, isAr: boolean): string {
  const msg = String(err);
  if (msg.includes('REQUEST_NOT_FOUND'))
    return isAr ? 'الطلب غير موجود.' : 'Request not found.';
  if (msg.includes('REQUEST_NOT_APPROVED'))
    return isAr
      ? 'الطلب غير معتمد؛ التحويل متاح للطلبات المعتمدة فقط.'
      : 'The request is not approved; only approved requests can be converted.';
  if (msg.includes('REQUEST_ALREADY_CONVERTED'))
    return isAr ? 'سبق تحويل هذا الطلب إلى مشروع.' : 'This request has already been converted.';
  return isAr ? 'تعذّر التحويل، يُرجى المحاولة مرة أخرى.' : 'Conversion failed, please try again.';
}

function scoreTone(score: number): string {
  return score >= 70 ? C.bad : score >= 50 ? C.warn : C.night;
}
function scoreBg(score: number): string {
  return score >= 70 ? 'bg-bad' : score >= 50 ? 'bg-warn' : 'bg-brand';
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RequestsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const params = useSearchParams();
  const isPmoDirector = profile?.role === 'pmo_director' || profile?.role === 'org_admin';

  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [clients,  setClients]  = useState<Client[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const s = params?.get('status') as Tab | null;
    return s && TAB_KEYS.includes(s) ? s : 'all';
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [clientGoals, setClientGoals] = useState<ClientGoal[]>([]);
  const [form, setForm] = useState<CreateRequestInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Approval modal state
  const [modal,     setModal]     = useState<ModalState>(null);
  const [rationale, setRationale] = useState('');
  const [deferDate, setDeferDate] = useState('');
  const [modalBusy, setModalBusy] = useState(false);

  // Sprint 2B — Conversion state
  const [converting,    setConverting]    = useState<string | null>(null); // requestId currently being converted
  const [convertErrors, setConvertErrors] = useState<Record<string, string>>({});

  // Sprint 2J: organization entities for dropdown pickers
  const [entities, setEntities] = useState<UniversityEntity[]>([]);
  const [addClient, setAddClient] = useState(false);

  // Autosaved draft of the new-request form (reopens the form when one is waiting)
  const draft = useFormDraft<CreateRequestInput>({
    formKey:   'request:new',
    value:     form,
    onRestore: setForm,
    open:      showForm,
    onFound:   () => setShowForm(true),
  });

  // Goals follow the selected client (also after a draft restore)
  useEffect(() => {
    if (!form.clientId || !profile?.orgId) { setClientGoals([]); return; }
    let live = true;
    getGoals(profile.orgId, form.clientId)
      .then(goals => { if (live) setClientGoals(goals.filter(g => g.status === 'active')); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [form.clientId, profile?.orgId]);

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile) return;
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, isLoading]);

  // Sprint 2J: load org entities separately; never blocks the form
  useEffect(() => {
    if (isLoading || !profile?.orgId) return;
    listUniversityEntities(profile.orgId)
      .then(setEntities)
      .catch(() => { /* silent: fallback to text input */ });
  }, [profile?.orgId, isLoading]);

  async function loadAll() {
    setLoading(true);
    try {
      const [reqs, cls] = await Promise.all([
        getRequests(profile!.orgId),
        getClients(profile!.orgId),
      ]);
      setRequests(reqs);
      setClients(cls);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  function onClientChange(clientId: string, list: Client[] = clients) {
    if (clientId === ADD_NEW) { setAddClient(true); return; }
    const client = list.find(c => c.id === clientId);
    setForm(f => ({
      ...f,
      clientId,
      clientName: client ? (typeof client.name === 'string' ? client.name : client.name.ar) : '',
      linkedGoalIds: [], linkedGoalNames: [],
    }));
  }

  function toggleGoal(goal: ClientGoal) {
    setForm(f => {
      const goalName = typeof goal.name === 'string' ? goal.name : goal.name.ar;
      const has = f.linkedGoalIds.includes(goal.id);
      return {
        ...f,
        linkedGoalIds:   has ? f.linkedGoalIds.filter(id => id !== goal.id) : [...f.linkedGoalIds, goal.id],
        linkedGoalNames: has ? f.linkedGoalNames.filter((n: string) => n !== goalName) : [...f.linkedGoalNames, goalName],
      };
    });
  }

  const liveScore = calculatePriorityScore(
    form.urgency, form.linkedGoalIds.length, form.estimatedValue, form.estimatedSize
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.clientId) { setFormError(isAr ? 'يُرجى اختيار العميل.' : 'Select a client.'); return; }
    if (!form.title.trim()) { setFormError(isAr ? 'عنوان الطلب مطلوب.' : 'Title is required.'); return; }
    if (!form.sponsorName.trim()) { setFormError(isAr ? 'اسم الراعي مطلوب.' : 'Sponsor is required.'); return; }
    setSaving(true);
    try {
      await createRequest(profile!.orgId, user!.uid, form);
      void draft.clear();
      setShowForm(false);
      resetForm();
      await loadAll();
    } catch {
      setFormError(isAr ? 'تعذّر حفظ الطلب.' : 'Failed to save.');
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setClientGoals([]);
    setFormError('');
  }

  async function handleSubmit(req: ProjectRequest) {
    await submitRequest(profile!.orgId, req.id, user!.uid);
    setRequests(rs => rs.map(r => r.id === req.id ? { ...r, status: 'submitted' } : r));
  }

  async function handleRecall(req: ProjectRequest) {
    await recallRequest(profile!.orgId, req.id, user!.uid);
    setRequests(rs => rs.map(r => r.id === req.id ? { ...r, status: 'draft' } : r));
  }

  function closeModal() { setModal(null); setRationale(''); setDeferDate(''); }

  async function handleModalConfirm() {
    if (!modal) return;
    if (!rationale.trim()) return;
    setModalBusy(true);
    try {
      const orgId    = profile!.orgId;
      const userName = profile!.displayName;
      if (modal.type === 'approve') {
        await approveRequest(orgId, modal.requestId, user!.uid, userName, rationale);
        setRequests(rs => rs.map(r => r.id === modal.requestId ? { ...r, status: 'approved' } : r));
      } else if (modal.type === 'reject') {
        await rejectRequest(orgId, modal.requestId, user!.uid, userName, rationale);
        setRequests(rs => rs.map(r => r.id === modal.requestId ? { ...r, status: 'rejected' } : r));
      } else if (modal.type === 'defer') {
        if (!deferDate) return;
        await deferRequest(orgId, modal.requestId, user!.uid, userName, rationale, new Date(deferDate));
        setRequests(rs => rs.map(r => r.id === modal.requestId ? { ...r, status: 'deferred' } : r));
      }
      setModal(null);
      setRationale('');
      setDeferDate('');
    } finally {
      setModalBusy(false);
    }
  }

  // Sprint 2B — Convert approved request to project
  async function handleConvert(req: ProjectRequest) {
    if (converting) return; // prevent concurrent conversions
    setConverting(req.id);
    setConvertErrors(e => ({ ...e, [req.id]: '' }));
    try {
      const projectId = await convertApprovedRequestToProject(
        profile!.orgId, req.id, user!.uid
      );
      // Update local state — request is now converted
      setRequests(rs => rs.map(r =>
        r.id === req.id
          ? { ...r, status: 'converted', convertedProjectId: projectId, linkedProjectId: projectId }
          : r
      ));
    } catch (err) {
      setConvertErrors(e => ({ ...e, [req.id]: getConvertErrorMsg(err, isAr) }));
    } finally {
      setConverting(null);
    }
  }

  const filtered = requests.filter(r => activeTab === 'all' || r.status === activeTab);
  const tabCount = (s: Tab) =>
    s === 'all' ? requests.length : requests.filter(r => r.status === s).length;

  const selected = useMemo(
    () => filtered.find(r => r.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );
  const hasSelection = !!selectedId && filtered.some(r => r.id === selectedId);

  const pickTab = (t: Tab) => { setActiveTab(t); setSelectedId(null); };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {(isLoading || loading) && <PageSkeleton kpis={4} panels={2} />}
      {!(isLoading || loading) && error && <ErrorState lang={lang} message={error} onRetry={() => { setError(''); void loadAll(); }} />}
      {!(isLoading || loading) && !error && (
        <>
          <PageHeader
            title={isAr ? 'طلبات المشاريع' : 'Project requests'}
            subtitle={isAr ? 'يبدأ كل مشروع بطلب مرتبط بهدف استراتيجي، ثم يمر بالمراجعة والاعتماد قبل تحويله إلى مشروع.' : 'Every project starts with a request linked to a strategic goal, then goes through review and approval before it becomes a project.'}
            actions={
              <Button
                variant={showForm ? 'secondary' : 'primary'}
                icon={showForm ? <X className="size-4" /> : <Plus className="size-4" />}
                onClick={() => { setShowForm(!showForm); if (showForm) resetForm(); }}
              >
                {showForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'طلب جديد' : 'New request')}
              </Button>
            }
          />

          {/* Requests by stage (ref 13) */}
          {requests.length > 0 && (
            <Stagger className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3 mb-5">
              {STAGE_TILES.map(t => (
                <Rise key={t.key}>
                  <button type="button" onClick={() => pickTab(t.key)} className={cn('block w-full text-start rounded-2xl transition-shadow', activeTab === t.key && 'ring-2 ring-night dark:ring-accent')}>
                    <SummaryTile label={REQUEST_STATUS[t.key][lang]} value={tabCount(t.key)} color={t.color}
                      sub={requests.length ? `${Math.round((tabCount(t.key) / requests.length) * 100)}%` : undefined} />
                  </button>
                </Rise>
              ))}
            </Stagger>
          )}

          {/* Create form */}
          <AnimatePresence initial={false}>
            {showForm && (
              <motion.div key="form" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: EASE }} className="mb-5">
                <CreateForm
                  lang={lang} form={form} setForm={setForm}
                  entities={entities}
                  clients={clients} clientGoals={clientGoals}
                  onClientChange={onClientChange} toggleGoal={toggleGoal}
                  liveScore={liveScore} formError={formError} saving={saving}
                  draft={draft}
                  onSubmit={handleCreate} onCancel={() => { setShowForm(false); resetForm(); }}
                />
              </motion.div>
            )}
          </AnimatePresence>
          {addClient && (
            <QuickClientModal
              onClose={() => setAddClient(false)}
              onCreated={(id, list) => {
                setClients(list);
                onClientChange(id, list);
                setAddClient(false);
              }}
            />
          )}

          {/* Status tabs with counts (ref 4) */}
          <Rise className="mb-4">
            <PillTabs<Tab> value={activeTab} onChange={pickTab} items={TAB_KEYS.map(k => ({
              key: k,
              label: k === 'all' ? (isAr ? 'الكل' : 'All') : REQUEST_STATUS[k][lang],
              count: tabCount(k) || undefined,
            }))} />
          </Rise>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState lang={lang} icon={<Inbox className="size-6" />}
                title={activeTab === 'all'
                  ? (isAr ? 'لا توجد طلبات مشاريع بعد' : 'No project requests yet')
                  : (isAr ? `لا توجد طلبات بحالة «${REQUEST_STATUS[activeTab]?.ar}»` : `No requests with status “${REQUEST_STATUS[activeTab]?.en}”`)}
                body={activeTab === 'all'
                  ? (isAr ? 'أنشئ أول طلب وحدد العميل والراعي والأهداف المرتبطة به.' : 'Create the first request and set its client, sponsor and linked goals.')
                  : (isAr ? 'اختر تبويبًا آخر لعرض بقية الطلبات.' : 'Pick another tab to see the other requests.')}
                action={activeTab === 'all'
                  ? <Button icon={<Plus className="size-4" />} onClick={() => setShowForm(true)}>{isAr ? 'إنشاء أول طلب' : 'Create first request'}</Button>
                  : <Button variant="secondary" onClick={() => pickTab('all')}>{isAr ? 'عرض الكل' : 'Show all'}</Button>} />
            </Card>
          ) : (
            <MasterDetail
              hasSelection={hasSelection}
              list={
                <DarkList<ProjectRequest>
                  items={filtered}
                  selected={selected?.id ?? null}
                  rowKey={r => r.id}
                  onSelect={setSelectedId}
                  render={(r, on) => (
                    <div className="flex items-start gap-3">
                      <span className={cn('grid place-items-center size-10 rounded-full text-white num text-[13px] font-semibold shrink-0 ring-2 ring-white/10', scoreBg(r.priorityScore.total))}>
                        {r.priorityScore.total}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-[13.5px] truncate">{isAr ? r.title : (r.titleEn || r.title)}</span>
                        <span className={cn('block text-[11.5px] truncate mt-0.5', on ? 'text-white/80' : 'text-white/50')}>{r.clientName} · {r.sponsorName}</span>
                        <span className="flex items-center gap-1.5 mt-2">
                          <StatusChip map={REQUEST_STATUS} value={r.status} lang={lang} size="xs" />
                          <StatusChip map={PRIORITY} value={r.urgency} lang={lang} size="xs" dot={false} />
                        </span>
                      </span>
                    </div>
                  )}
                />
              }
              detail={selected && (
                <RequestDetail
                  key={selected.id}
                  req={selected}
                  lang={lang}
                  isPmoDirector={isPmoDirector}
                  entities={entities}
                  canEdit={selected.createdBy === user?.uid}
                  converting={converting === selected.id}
                  convertError={convertErrors[selected.id] ?? ''}
                  onBack={() => setSelectedId(null)}
                  onSubmit={() => handleSubmit(selected)}
                  onRecall={() => handleRecall(selected)}
                  onApprove={() => setModal({ type: 'approve', requestId: selected.id })}
                  onReject={() => setModal({ type: 'reject', requestId: selected.id })}
                  onDefer={() => setModal({ type: 'defer', requestId: selected.id })}
                  onConvert={() => handleConvert(selected)}
                />
              )}
            />
          )}

          {/* Approval modal */}
          <Modal
            open={!!modal}
            onOpenChange={v => { if (!v) closeModal(); }}
            size="sm"
            title={
              modal?.type === 'approve' ? (isAr ? 'اعتماد الطلب' : 'Approve request')
              : modal?.type === 'reject' ? (isAr ? 'رفض الطلب' : 'Reject request')
              : (isAr ? 'تأجيل الطلب' : 'Defer request')
            }
            subtitle={isAr ? 'يُسجَّل المبرر في سجل اعتماد الطلب.' : 'The rationale is saved on the request’s approval record.'}
            footer={<>
              <Button
                variant={modal?.type === 'reject' ? 'danger' : modal?.type === 'defer' ? 'dark' : 'primary'}
                loading={modalBusy}
                onClick={handleModalConfirm}
                disabled={modalBusy || !rationale.trim() || (modal?.type === 'defer' && !deferDate)}
              >
                {isAr ? 'تأكيد' : 'Confirm'}
              </Button>
              <Button variant="ghost" onClick={closeModal}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
            </>}
          >
            <div className="space-y-4">
              <Field label={isAr ? 'المبرر' : 'Rationale'} required>
                <Textarea value={rationale} onChange={e => setRationale(e.target.value)} rows={4}
                  placeholder={isAr ? 'اكتب سبب القرار…' : 'Enter the rationale for this decision…'} />
              </Field>
              {modal?.type === 'defer' && (
                <Field label={isAr ? 'التأجيل حتى' : 'Defer until'} required>
                  <Input type="date" value={deferDate} onChange={e => setDeferDate(e.target.value)} />
                </Field>
              )}
            </div>
          </Modal>
        </>
      )}
    </AppShell>
  );
}

// ─── Request detail (master–detail right panel) ───────────────────────────────

function RequestDetail({
  req, lang, isPmoDirector, entities, canEdit, converting, convertError, onBack,
  onSubmit, onRecall, onApprove, onReject, onDefer, onConvert,
}: {
  req: ProjectRequest;
  lang: Lang;
  isPmoDirector: boolean;
  entities: UniversityEntity[];
  canEdit: boolean;
  converting: boolean;
  convertError: string;
  onBack: () => void;
  onSubmit: () => void;
  onRecall: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDefer: () => void;
  onConvert: () => void;
}) {
  const isAr = lang === 'ar';
  const score = req.priorityScore.total;

  // Sprint 2A: any demand context field set?
  const hasDemandContext = !!(
    req.requestingEntityId || req.beneficiaryEntityId || req.organizationEntityId ||
    req.requestOwnerId || req.businessJustification || req.urgencyReason || req.strategicObjectiveId
  );

  // Sprint 2B: which project reference to show (prefer convertedProjectId)
  const projectRef = req.convertedProjectId || req.linkedProjectId;

  // Sprint 2B: eligible for conversion
  const canConvert = isPmoDirector &&
    req.status === 'approved' &&
    !req.convertedProjectId &&
    !req.linkedProjectId;

  // Sprint 2K: governance readiness (pure, no async)
  const readiness = assessRequestGovernanceReadiness(req);

  const flowIdx = (REQUEST_FLOW as readonly string[]).indexOf(req.status);
  const current = flowIdx >= 0 ? flowIdx : 2; // rejected / deferred stop at the review step

  const showDirectorActions = isPmoDirector && (req.status === 'submitted' || req.status === 'under_review');
  const hasActions = (req.status === 'draft' && canEdit) || (req.status === 'submitted' && canEdit) || showDirectorActions || canConvert;

  return (
    <div className="space-y-4">
      <Card>
        <button type="button" onClick={onBack} className="lg:hidden inline-flex items-center gap-1.5 text-[12px] text-ink-3 hover:text-ink mb-3">
          <ArrowRight className="size-3.5 rtl:block ltr:hidden" /><ArrowLeft className="size-3.5 rtl:hidden ltr:block" />
          {isAr ? 'العودة إلى القائمة' : 'Back to the list'}
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <StatusChip map={REQUEST_STATUS} value={req.status} lang={lang} />
              <StatusChip map={PRIORITY} value={req.urgency} lang={lang} dot={false} />
            </div>
            <h2 className="text-[22px] font-semibold leading-snug">{isAr ? req.title : (req.titleEn || req.title)}</h2>
            {req.businessNeed && <p className="text-[13px] text-ink-2 mt-2 leading-relaxed">{req.businessNeed}</p>}
          </div>
          <div className="flex flex-col items-center gap-1">
            <Ring value={score} size={76} stroke={8} color={scoreTone(score)}>
              <span className="text-center leading-none">
                <span className="num block text-[20px] font-medium">{score}</span>
                <span className="num block text-[9.5px] text-ink-3">/100</span>
              </span>
            </Ring>
            <span className="text-[11px] text-ink-3">{isAr ? 'درجة الأولوية' : 'Priority score'}</span>
          </div>
        </div>

        <div className="mt-5 rounded-inner bg-surface-2 p-4">
          <JourneyStepper lang={lang} current={current}
            steps={REQUEST_FLOW.map(s => ({ label: REQUEST_STATUS[s][lang] }))}
            caption={(req.status === 'rejected' || req.status === 'deferred')
              ? <StatusChip map={REQUEST_STATUS} value={req.status} lang={lang} size="xs" />
              : <span className="text-[12.5px] font-medium">{isAr ? 'مسار الطلب' : 'Request flow'}</span>} />
        </div>

        <StatStrip className="mt-4" items={[
          { label: isAr ? 'العميل' : 'Client', value: <span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5 text-ink-3" />{req.clientName || '—'}</span> },
          { label: isAr ? 'الراعي' : 'Sponsor', value: <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5 text-ink-3" />{req.sponsorName || '—'}</span> },
          { label: isAr ? 'القيمة المقدّرة' : 'Estimated value', value: <span className="inline-flex items-center gap-1.5"><Coins className="size-3.5 text-ink-3" />{fmtNum(req.estimatedValue, lang)} {isAr ? 'ر.س' : 'SAR'}</span> },
        ]} />

        {req.linkedGoalNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-4">
            <Target className="size-3.5 text-ink-3" />
            {req.linkedGoalNames.map((g, i) => <Chip key={i} tone="brand" size="xs">{g}</Chip>)}
          </div>
        )}

        {req.approvalRecord && (
          <div className={cn('mt-4 rounded-inner border p-3.5', req.approvalRecord.decision === 'approved' ? 'border-ok/25 bg-ok/8' : 'border-bad/20 bg-bad/5')}>
            <div className={cn('flex items-center gap-2 text-[12.5px] font-medium', req.approvalRecord.decision === 'approved' ? 'text-ok' : 'text-bad')}>
              <PenLine className="size-3.5" />
              {req.approvalRecord.decidedByName} · <span className="num">{fmtDate(req.approvalRecord.decidedAt, lang)}</span>
            </div>
            {req.approvalRecord.rationale && <p className="text-[12.5px] text-ink-2 mt-1.5 leading-relaxed">{req.approvalRecord.rationale}</p>}
          </div>
        )}

        {/* Sprint 2B — Converted project reference */}
        {projectRef && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-brand-soft text-brand dark:text-brand-strong px-3 py-1.5 text-[12px] font-medium">
            <Link2 className="size-3.5" />
            {isAr ? 'المشروع المرتبط:' : 'Linked project:'} <code className="num text-[11px]">{projectRef}</code>
          </div>
        )}

        {hasActions && (
          <FormActions>
            {/* Existing workflow actions */}
            {req.status === 'draft' && canEdit && (
              <Button size="sm" icon={<Send className="size-3.5" />} onClick={onSubmit}>{isAr ? 'إرسال للمراجعة' : 'Submit'}</Button>
            )}
            {req.status === 'submitted' && canEdit && (
              <Button size="sm" variant="secondary" icon={<Undo2 className="size-3.5" />} onClick={onRecall}>{isAr ? 'سحب الطلب' : 'Recall'}</Button>
            )}
            {showDirectorActions && (
              <>
                <Button size="sm" icon={<Check className="size-3.5" />} onClick={onApprove}>{isAr ? 'اعتماد' : 'Approve'}</Button>
                <Button size="sm" variant="dark" icon={<Clock className="size-3.5" />} onClick={onDefer}>{isAr ? 'تأجيل' : 'Defer'}</Button>
                <Button size="sm" variant="danger" icon={<Ban className="size-3.5" />} onClick={onReject}>{isAr ? 'رفض' : 'Reject'}</Button>
              </>
            )}

            {/* Sprint 2B — Convert to Project (approved + not converted + pmo_director only) */}
            {canConvert && (
              <Button size="sm" variant="accent" icon={<Repeat2 className="size-3.5" />} loading={converting} disabled={converting} onClick={onConvert}>
                {converting ? (isAr ? 'جارٍ التحويل…' : 'Converting…') : (isAr ? 'تحويل إلى مشروع' : 'Convert to project')}
              </Button>
            )}
          </FormActions>
        )}

        {/* Sprint 2B — Conversion error */}
        {convertError && <Alert tone="bad" className="mt-3" icon={<AlertTriangle className="size-4" />}>{convertError}</Alert>}
      </Card>

      {/* Score breakdown */}
      <Card>
        <CardHead title={isAr ? 'تفصيل درجة الأولوية' : 'Priority score breakdown'} subtitle={isAr ? 'الإلحاح والتوافق الاستراتيجي والقيمة والجهد' : 'Urgency, strategic alignment, value and effort'} />
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
          <ProgressRow label={isAr ? 'الإلحاح' : 'Urgency'}   value={req.priorityScore.urgency}            max={40} count={`${req.priorityScore.urgency}/40`} color={C.bad} />
          <ProgressRow label={isAr ? 'التوافق الاستراتيجي' : 'Alignment'} value={req.priorityScore.strategicAlignment} max={30} count={`${req.priorityScore.strategicAlignment}/30`} color={C.brand} />
          <ProgressRow label={isAr ? 'القيمة' : 'Value'}      value={req.priorityScore.estimatedValue}     max={20} count={`${req.priorityScore.estimatedValue}/20`} color={C.info} />
          <ProgressRow label={isAr ? 'الجهد (عكسي)' : 'Effort'} value={req.priorityScore.effortInverse}      max={10} count={`${req.priorityScore.effortInverse}/10`} color={C.violet} />
        </div>
        {/* Sprint 2K: Governance Readiness badge */}
        <ReadinessBadge readiness={readiness} lang={lang} />
      </Card>

      {/* Sprint 2A — Demand Context (compact, only when set) */}
      {hasDemandContext && (
        <Card tone="soft">
          <CardHead icon={<ClipboardList className="size-4" />} title={isAr ? 'سياق الطلب' : 'Demand context'} />
          <div className="flex flex-wrap gap-2">
            {req.requestingEntityId && (
              <Chip tone="info">{isAr ? 'الجهة الطالبة:' : 'Requesting:'} {resolveEntityLabel(req.requestingEntityId, entities, isAr)}</Chip>
            )}
            {req.beneficiaryEntityId && (
              <Chip tone="ok">{isAr ? 'الجهة المستفيدة:' : 'Beneficiary:'} {resolveEntityLabel(req.beneficiaryEntityId, entities, isAr)}</Chip>
            )}
            {req.strategicObjectiveId && (
              <Chip tone="warn">{isAr ? 'الهدف الاستراتيجي:' : 'Objective:'} {req.strategicObjectiveId}</Chip>
            )}
            {req.requestOwnerId && (
              <Chip>{isAr ? 'صاحب الطلب:' : 'Owner:'} {req.requestOwnerId}</Chip>
            )}
          </div>
          {req.businessJustification && (
            <p className="flex items-start gap-2 text-[12.5px] text-ink-2 mt-3 leading-relaxed">
              <Lightbulb className="size-3.5 mt-0.5 shrink-0 text-warn" />
              {req.businessJustification.length > 120 ? req.businessJustification.slice(0, 120) + '…' : req.businessJustification}
            </p>
          )}
          {req.urgencyReason && (
            <p className="flex items-start gap-2 text-[12.5px] text-ink-3 mt-2 leading-relaxed">
              <Zap className="size-3.5 mt-0.5 shrink-0 text-bad" />
              {isAr ? 'سبب الإلحاح:' : 'Urgency reason:'} {req.urgencyReason}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

// ─── Create Form ──────────────────────────────────────────────────────────────

function CreateForm({ lang, form, setForm, entities, clients, clientGoals, onClientChange, toggleGoal, liveScore, formError, saving, draft, onSubmit, onCancel }: {
  lang: Lang;
  form: CreateRequestInput;
  setForm: (f: CreateRequestInput) => void;
  entities: UniversityEntity[];
  clients: Client[];
  clientGoals: ClientGoal[];
  onClientChange: (id: string) => void;
  toggleGoal: (g: ClientGoal) => void;
  liveScore: ReturnType<typeof calculatePriorityScore>;
  formError: string;
  saving: boolean;
  draft: FormDraft;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  const isAr = lang === 'ar';
  const [showDemandCtx, setShowDemandCtx] = useState(false);

  return (
    <Card className="ring-2 ring-accent/60">
      <CardHead
        title={isAr ? 'طلب مشروع جديد' : 'New project request'}
        subtitle={isAr ? 'تُحسب درجة الأولوية مباشرةً من الإلحاح والأهداف والقيمة والحجم.' : 'The priority score updates live from urgency, goals, value and size.'}
        action={
          <span className="flex items-center gap-2">
            <span className="text-[11.5px] text-ink-3 hidden sm:inline">{isAr ? 'درجة الأولوية' : 'Live priority'}</span>
            <Ring value={liveScore.total} size={48} stroke={5} color={scoreTone(liveScore.total)}>
              <span className="num text-[13px] font-semibold">{liveScore.total}</span>
            </Ring>
          </span>
        }
      />

      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit}>
        {/* ── Core fields ─────────────────────────────────────────────── */}
        <FormGrid>
          <Field label={isAr ? 'العميل' : 'Client'} required>
            <Select value={form.clientId} onChange={e => onClientChange(e.target.value)}>
              <option value="">{isAr ? 'اختر العميل' : 'Select a client'}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{typeof c.name === 'string' ? c.name : (isAr ? c.name.ar : c.name.en)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
            </Select>
          </Field>
          <Field label={isAr ? 'الراعي' : 'Sponsor'} required>
            <Input value={form.sponsorName}
              onChange={e => setForm({ ...form, sponsorName: e.target.value })}
              placeholder={isAr ? 'اسم الراعي' : 'Sponsor name'} />
          </Field>
          <Field label={isAr ? 'عنوان الطلب (بالعربية)' : 'Request title (Arabic)'} required className="sm:col-span-2">
            <Input value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              placeholder={isAr ? 'عنوان واضح ومحدد' : 'Clear and specific title'} />
          </Field>

          {form.clientId && clientGoals.length > 0 && (
            <Field label={isAr ? 'الأهداف المرتبطة' : 'Linked goals'} className="sm:col-span-2">
              <div className="flex flex-wrap gap-2">
                {clientGoals.map(g => {
                  const selected = form.linkedGoalIds.includes(g.id);
                  return (
                    <button key={g.id} type="button" onClick={() => toggleGoal(g)} aria-pressed={selected}
                      className={cn('inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border text-[12px] transition-colors',
                        selected ? 'bg-night border-night text-white dark:bg-accent dark:border-accent dark:text-accent-ink' : 'bg-surface border-line-strong text-ink-2 hover:border-brand hover:text-brand')}>
                      {selected && <Check className="size-3.5" />}
                      {typeof g.name === 'string' ? g.name : (isAr ? g.name.ar : g.name.en)}
                    </button>
                  );
                })}
              </div>
            </Field>
          )}

          <Field label={isAr ? 'الاحتياج التشغيلي' : 'Business need'} required className="sm:col-span-2">
            <Textarea rows={3}
              value={form.businessNeed} onChange={e => setForm({ ...form, businessNeed: e.target.value })}
              placeholder={isAr ? 'ما المشكلة أو الفرصة؟' : 'What problem or opportunity?'} />
          </Field>
          <Field label={isAr ? 'النتيجة المتوقعة' : 'Expected outcome'} className="sm:col-span-2">
            <Textarea rows={2}
              value={form.expectedOutcome} onChange={e => setForm({ ...form, expectedOutcome: e.target.value })}
              placeholder={isAr ? 'ما الذي سيتحقق؟' : 'What will be achieved?'} />
          </Field>

          <Field label={isAr ? 'مستوى الإلحاح' : 'Urgency'}>
            <Select value={form.urgency}
              onChange={e => setForm({ ...form, urgency: e.target.value as RequestUrgency })}>
              {URGENCY_KEYS.map(u => <option key={u} value={u}>{PRIORITY[u][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الحجم التقديري للمشروع' : 'Estimated size'}>
            <Select value={form.estimatedSize}
              onChange={e => setForm({ ...form, estimatedSize: e.target.value as EstimatedSize })}>
              {SIZES.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'القيمة التقديرية (ريال سعودي)' : 'Estimated value (SAR)'} className="sm:col-span-2">
            <Input type="number" value={form.estimatedValue || ''}
              onChange={e => setForm({ ...form, estimatedValue: Number(e.target.value) })}
              placeholder="0" min="0" />
          </Field>
        </FormGrid>

        {/* ── Demand context (Sprint 2A) — collapsible ───────────────── */}
        <div className="mt-5 rounded-inner border border-line overflow-hidden">
          <button type="button" onClick={() => setShowDemandCtx(v => !v)} aria-expanded={showDemandCtx}
            className={cn('flex items-center gap-2.5 w-full px-4 py-3 text-start text-[13px] font-medium transition-colors', showDemandCtx ? 'bg-brand-soft/60' : 'bg-surface-2 hover:bg-surface-3')}>
            <ClipboardList className="size-4 text-brand" />
            <span>{isAr ? 'السياق التنظيمي للطلب (اختياري)' : 'Demand context — organization linking (optional)'}</span>
            <ChevronDown className={cn('size-4 ms-auto text-ink-3 transition-transform duration-300', showDemandCtx && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {showDemandCtx && (
              <motion.div key="ctx" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
                <div className="p-4 border-t border-line">
                  <p className="text-[12px] text-ink-3 mb-4 leading-relaxed">
                    {isAr
                      ? 'هذه الحقول اختيارية، وتربط الطلب بالهيكل التنظيمي والأهداف الاستراتيجية. تُنقل تلقائيًا عند تحويل الطلب إلى مشروع.'
                      : 'Optional. Links the request to the org structure and strategic objectives. Copied automatically when the request is converted to a project.'}
                  </p>
                  <FormGrid>
                    <Field label={isAr ? 'الجهة الطالبة' : 'Requesting entity'}>
                      <EntityPicker value={form.requestingEntityId ?? ''} onChange={v => setForm({ ...form, requestingEntityId: v })}
                        entities={entities} isAr={isAr} placeholder={isAr ? 'مثال: ENT-001' : 'e.g. ENT-001'} />
                    </Field>
                    <Field label={isAr ? 'الجهة المستفيدة' : 'Beneficiary entity'}>
                      <EntityPicker value={form.beneficiaryEntityId ?? ''} onChange={v => setForm({ ...form, beneficiaryEntityId: v })}
                        entities={entities} isAr={isAr} placeholder={isAr ? 'مثال: ENT-002' : 'e.g. ENT-002'} />
                    </Field>
                    <Field label={isAr ? 'الوحدة التنظيمية' : 'Organization unit'}>
                      <EntityPicker value={form.organizationEntityId ?? ''} onChange={v => setForm({ ...form, organizationEntityId: v })}
                        entities={entities} isAr={isAr} placeholder={isAr ? 'الوحدة المسؤولة' : 'Responsible org unit'} />
                    </Field>
                    <Field label={isAr ? 'معرّف صاحب الطلب' : 'Request owner ID'}>
                      <Input value={form.requestOwnerId ?? ''} onChange={e => setForm({ ...form, requestOwnerId: e.target.value })}
                        placeholder={isAr ? 'معرّف المستخدم' : 'User ID'} />
                    </Field>
                    <Field label={isAr ? 'رمز الهدف الاستراتيجي' : 'Strategic objective ID'} className="sm:col-span-2">
                      <Input value={form.strategicObjectiveId ?? ''} onChange={e => setForm({ ...form, strategicObjectiveId: e.target.value })}
                        placeholder={isAr ? 'مثال: OBJ-001' : 'e.g. OBJ-001'} />
                    </Field>
                    <Field label={isAr ? 'المبرر التفصيلي' : 'Business justification'} className="sm:col-span-2">
                      <Textarea rows={3} value={form.businessJustification ?? ''} onChange={e => setForm({ ...form, businessJustification: e.target.value })}
                        placeholder={isAr ? 'لماذا يُعد هذا الطلب ضروريًا؟' : 'Why is this request necessary?'} />
                    </Field>
                    <Field label={isAr ? 'سبب مستوى الإلحاح' : 'Urgency reason'} className="sm:col-span-2">
                      <Input value={form.urgencyReason ?? ''} onChange={e => setForm({ ...form, urgencyReason: e.target.value })}
                        placeholder={isAr ? 'ما الدافع وراء مستوى الإلحاح؟' : 'What drives the urgency level?'} />
                    </Field>
                  </FormGrid>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Submit ──────────────────────────────────────────────────── */}
        {formError && <Alert tone="bad" className="mt-4" icon={<AlertTriangle className="size-4" />}>{formError}</Alert>}
        <FormActions>
          <Button type="submit" loading={saving} icon={<Check className="size-4" />}>{isAr ? 'إنشاء الطلب' : 'Create request'}</Button>
          <SaveDraftButton draft={draft} />
          <Button type="button" variant="ghost" onClick={onCancel}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
        </FormActions>
      </form>
    </Card>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────

// ---- Sprint 2K: Governance Readiness UI ----

const READINESS_CFG: Record<GovernanceReadinessResult['status'], { tone: Tone; ar: string; en: string }> = {
  ready:           { tone: 'ok',   ar: 'جاهز',        en: 'Ready' },
  partially_ready: { tone: 'warn', ar: 'جاهز جزئيًا', en: 'Partially ready' },
  not_ready:       { tone: 'bad',  ar: 'غير جاهز',    en: 'Not ready' },
};

function ReadinessBadge({ readiness, lang }: { readiness: GovernanceReadinessResult; lang: Lang }) {
  const isAr = lang === 'ar';
  const cfg  = READINESS_CFG[readiness.status];
  const fails = readiness.checks.filter(c => c.status === 'fail').length;
  const warns = readiness.checks.filter(c => c.status === 'warning').length;

  return (
    <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center gap-2">
      <span className="text-[12px] text-ink-3">{isAr ? 'جاهزية الحوكمة' : 'Governance readiness'}</span>
      <Chip tone={cfg.tone} dot>{isAr ? cfg.ar : cfg.en} · <span className="num">{readiness.score}/100</span></Chip>
      {fails > 0 && (
        <span className="text-[11.5px] text-bad">
          {isAr ? `${fmtNum(fails, lang)} بند مطلوب غير مستوفى` : `${fails} required item${fails !== 1 ? 's' : ''} missing`}
        </span>
      )}
      {fails === 0 && warns > 0 && (
        <span className="text-[11.5px] text-warn">
          {isAr ? `${fmtNum(warns, lang)} توصية لتحسين الجاهزية` : `${warns} recommendation${warns !== 1 ? 's' : ''} to improve readiness`}
        </span>
      )}
    </div>
  );
}

/** Resolve a stored entity ID to a display label.
 *  Falls back to the raw id/ref string for old records without a match. */
function resolveEntityLabel(
  entityId: string,
  entities: UniversityEntity[],
  isAr: boolean,
): string {
  if (!entityId) return '';
  const entity = entities.find(e => e.id === entityId || e.ref === entityId);
  if (!entity) return entityId; // backward compat: show raw id
  const name = isAr ? entity.name.ar : entity.name.en;
  return entity.code ? `${name} (${entity.code})` : name;
}

/** Entity picker — dropdown when entities available, text input fallback. */
function EntityPicker({
  value, onChange, entities, isAr, placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  entities: UniversityEntity[];
  isAr: boolean;
  placeholder?: string;
}) {
  if (entities.length > 0) {
    return (
      <Select value={value} onChange={e => onChange(e.target.value)}>
        <option value=''>{isAr ? 'اختر الجهة' : 'Select entity'}</option>
        {entities
          .filter(e => e.isActive !== false)
          .map(e => {
            const name = isAr ? e.name.ar : e.name.en;
            const label = e.code ? `${name} (${e.code})` : name;
            return <option key={e.id} value={e.id}>{label}</option>;
          })}
      </Select>
    );
  }
  // Fallback: free-text input when no entities loaded
  return <Input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />;
}
