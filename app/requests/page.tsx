'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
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
import { AppShell } from '@/components/layout/AppShell';
import { useFormDraft, type FormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, QuickClientModal } from '@/components/forms/QuickCreate';

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_TABS: { value: RequestStatus | 'all'; ar: string; en: string }[] = [
  { value: 'all',          ar: 'الكل',           en: 'All' },
  { value: 'draft',        ar: 'مسودة',          en: 'Draft' },
  { value: 'submitted',    ar: 'مُرسَل',          en: 'Submitted' },
  { value: 'under_review', ar: 'قيد المراجعة',   en: 'Under Review' },
  { value: 'approved',     ar: 'معتمد',           en: 'Approved' },
  { value: 'rejected',     ar: 'مرفوض',          en: 'Rejected' },
  { value: 'deferred',     ar: 'مؤجل',           en: 'Deferred' },
];

const URGENCY: { value: RequestUrgency; ar: string; en: string; color: string }[] = [
  { value: 'critical', ar: 'حرج',   en: 'Critical', color: '#dc2626' },
  { value: 'high',     ar: 'عالي',  en: 'High',     color: '#ea580c' },
  { value: 'medium',   ar: 'متوسط', en: 'Medium',   color: '#d97706' },
  { value: 'low',      ar: 'منخفض', en: 'Low',      color: '#64748b' },
];

const SIZES: { value: EstimatedSize; ar: string; en: string }[] = [
  { value: 'small',       ar: 'صغير',      en: 'Small (< 3 months)' },
  { value: 'medium',      ar: 'متوسط',     en: 'Medium (3–6 months)' },
  { value: 'large',       ar: 'كبير',      en: 'Large (6–12 months)' },
  { value: 'extra_large', ar: 'ضخم جداً',  en: 'Extra Large (12+ months)' },
];

const STATUS_META: Record<string, { ar: string; en: string; bg: string; color: string }> = {
  draft:        { ar: 'مسودة',         en: 'Draft',          bg: '#f1f5f9', color: '#475569' },
  submitted:    { ar: 'مُرسَل',         en: 'Submitted',      bg: '#dbeafe', color: '#1d4ed8' },
  under_review: { ar: 'قيد المراجعة',  en: 'Under Review',   bg: '#fef3c7', color: '#92400e' },
  approved:     { ar: 'معتمد ✓',       en: 'Approved ✓',     bg: '#dcfce7', color: '#15803d' },
  rejected:     { ar: 'مرفوض',         en: 'Rejected',       bg: '#fee2e2', color: '#dc2626' },
  deferred:     { ar: 'مؤجل',          en: 'Deferred',       bg: '#f5f3ff', color: '#6d28d9' },
  converted:    { ar: 'تحوّل لمشروع',  en: 'Converted',      bg: '#d1fae5', color: '#065f46' },
};

type Modal = null | { type: 'approve' | 'reject' | 'defer'; requestId: string };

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
    return isAr ? 'الطلب غير موجود' : 'Request not found';
  if (msg.includes('REQUEST_NOT_APPROVED'))
    return isAr
      ? 'الطلب غير معتمد — التحويل متاح للطلبات المعتمدة فقط'
      : 'Request is not approved — only approved requests can be converted';
  if (msg.includes('REQUEST_ALREADY_CONVERTED'))
    return isAr ? 'تم تحويل هذا الطلب مسبقاً' : 'This request has already been converted';
  return isAr ? 'فشل التحويل — حاول مرة أخرى' : `Conversion failed — please try again`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RequestsPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';
  const isPmoDirector = profile?.role === 'pmo_director' || profile?.role === 'org_admin';

  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [clients,  setClients]  = useState<Client[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [activeTab, setActiveTab] = useState<RequestStatus | 'all'>('all');

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [clientGoals, setClientGoals] = useState<ClientGoal[]>([]);
  const [form, setForm] = useState<CreateRequestInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Approval modal state
  const [modal,     setModal]     = useState<Modal>(null);
  const [rationale, setRationale] = useState('');
  const [deferDate, setDeferDate] = useState('');
  const [modalBusy, setModalBusy] = useState(false);

  // Sprint 2B — Conversion state
  const [converting,    setConverting]    = useState<string | null>(null); // requestId currently being converted
  const [convertErrors, setConvertErrors] = useState<Record<string, string>>({});

  // Sprint 2J: organization entities for dropdown pickers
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
    if (!form.clientId) { setFormError(isAr ? 'اختر عميلاً' : 'Select a client'); return; }
    if (!form.title.trim()) { setFormError(isAr ? 'عنوان الطلب مطلوب' : 'Title is required'); return; }
    if (!form.sponsorName.trim()) { setFormError(isAr ? 'الراعي مطلوب' : 'Sponsor is required'); return; }
    setSaving(true);
    try {
      await createRequest(profile!.orgId, user!.uid, form);
      void draft.clear();
      setShowForm(false);
      resetForm();
      await loadAll();
    } catch {
      setFormError(isAr ? 'فشل الحفظ' : 'Failed to save');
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
  const tabCount = (s: RequestStatus | 'all') =>
    s === 'all' ? requests.length : requests.filter(r => r.status === s).length;

  if (isLoading || loading) return <Spinner isAr={isAr} />;
  if (error) return <ErrBox message={error} isAr={isAr} onRetry={loadAll} />;

  return (
    <AppShell pageTitle={{ ar: 'طلبات المشاريع', en: 'Project Requests' }}>
    <div dir={dir} style={{ padding: '28px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'طلبات المشاريع' : 'Project Requests'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr ? 'كل مشروع يبدأ بطلب مرتبط بهدف استراتيجي' : 'Every project starts with a request linked to a strategic goal'}
          </p>
        </div>
        <button onClick={() => { setShowForm(!showForm); if (showForm) resetForm(); }} style={btnPrimary}>
          {showForm ? (isAr ? '✕ إلغاء' : '✕ Cancel') : (isAr ? '+ طلب جديد' : '+ New Request')}
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <CreateForm
          isAr={isAr} form={form} setForm={setForm}
          entities={entities}
          clients={clients} clientGoals={clientGoals}
          onClientChange={onClientChange} toggleGoal={toggleGoal}
          liveScore={liveScore} formError={formError} saving={saving}
          draft={draft}
          onSubmit={handleCreate} onCancel={() => { setShowForm(false); resetForm(); }}
        />
      )}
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

      {/* Status tabs */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '2px solid var(--color-border)', marginBottom: 20, flexWrap: 'wrap' }}>
        {STATUS_TABS.map(tab => {
          const count  = tabCount(tab.value);
          const active = activeTab === tab.value;
          return (
            <button key={tab.value} onClick={() => setActiveTab(tab.value)} style={{
              padding: '7px 14px', fontSize: 13,
              fontWeight: active ? 700 : 400,
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: active ? 'var(--color-navy)' : '#94a3b8',
              borderBottom: active ? '2px solid var(--color-gold)' : '2px solid transparent',
              marginBottom: -2, whiteSpace: 'nowrap',
            }}>
              {isAr ? tab.ar : tab.en}
              {count > 0 && (
                <span style={{
                  marginInlineStart: 6, fontSize: 11, padding: '1px 6px',
                  borderRadius: 10, background: active ? 'var(--color-gold)' : '#e2e8f4',
                  color: active ? '#fff' : '#64748b',
                }}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>📥</div>
          <p style={{ fontSize: 15, color: 'var(--color-navy)', marginBottom: 6 }}>
            {activeTab === 'all'
              ? (isAr ? 'لا توجد طلبات مشاريع بعد' : 'No project requests yet')
              : (isAr ? `لا توجد طلبات في حالة "${STATUS_META[activeTab]?.ar}"` : `No requests with status "${activeTab}"`)}
          </p>
          {activeTab === 'all' && (
            <button onClick={() => setShowForm(true)} style={{ ...btnPrimary, marginTop: 12 }}>
              {isAr ? '+ إنشاء أول طلب' : '+ Create First Request'}
            </button>
          )}
        </div>
      )}

      {/* Request cards */}
      <div style={{ display: 'grid', gap: 14 }}>
        {filtered.map(req => (
          <RequestCard
            key={req.id}
            req={req}
            isAr={isAr}
            isPmoDirector={isPmoDirector}
            entities={entities}
            canEdit={req.createdBy === user?.uid}
            converting={converting === req.id}
            convertError={convertErrors[req.id] ?? ''}
            onSubmit={() => handleSubmit(req)}
            onRecall={() => handleRecall(req)}
            onApprove={() => setModal({ type: 'approve', requestId: req.id })}
            onReject={() => setModal({ type: 'reject', requestId: req.id })}
            onDefer={() => setModal({ type: 'defer', requestId: req.id })}
            onConvert={() => handleConvert(req)}
          />
        ))}
      </div>

      {/* Approval Modal */}
      {modal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
        }}>
          <div style={{
            background: '#fff', borderRadius: 14, padding: 28,
            maxWidth: 460, width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, color: 'var(--color-navy)' }}>
              {modal.type === 'approve' && (isAr ? 'اعتماد الطلب' : 'Approve Request')}
              {modal.type === 'reject'  && (isAr ? 'رفض الطلب' : 'Reject Request')}
              {modal.type === 'defer'   && (isAr ? 'تأجيل الطلب' : 'Defer Request')}
            </h3>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
              {isAr ? 'المبرر (مطلوب)' : 'Rationale (required)'}
            </label>
            <textarea
              value={rationale}
              onChange={e => setRationale(e.target.value)}
              rows={4}
              style={{ ...inputStyle, resize: 'vertical', marginBottom: 12 }}
              placeholder={isAr ? 'اكتب سبب القرار...' : 'Enter the rationale for this decision...'}
            />
            {modal.type === 'defer' && (
              <>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  {isAr ? 'التأجيل حتى' : 'Defer Until'}
                </label>
                <input type="date" value={deferDate} onChange={e => setDeferDate(e.target.value)}
                  style={{ ...inputStyle, marginBottom: 12 }} />
              </>
            )}
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={handleModalConfirm}
                disabled={modalBusy || !rationale.trim() || (modal.type === 'defer' && !deferDate)}
                style={{
                  ...btnPrimary,
                  background: modal.type === 'approve' ? '#15803d' : modal.type === 'reject' ? '#dc2626' : '#6d28d9',
                  opacity: !rationale.trim() ? 0.5 : 1,
                }}>
                {modalBusy ? '...' : (isAr ? 'تأكيد' : 'Confirm')}
              </button>
              <button onClick={() => { setModal(null); setRationale(''); setDeferDate(''); }} style={btnSecondary}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </AppShell>
  );
}

// ─── Request Card ─────────────────────────────────────────────────────────────

function RequestCard({
  req, isAr, isPmoDirector, entities, canEdit, converting, convertError,
  onSubmit, onRecall, onApprove, onReject, onDefer, onConvert,
}: {
  req: ProjectRequest;
  isAr: boolean;
  isPmoDirector: boolean;
  entities: UniversityEntity[];
  canEdit: boolean;
  converting: boolean;
  convertError: string;
  onSubmit: () => void;
  onRecall: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDefer: () => void;
  onConvert: () => void;
}) {
  const sm    = STATUS_META[req.status];
  const urg   = URGENCY.find(u => u.value === req.urgency);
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

  return (
    <div style={{ ...card }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>

        {/* Left: info */}
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
              {isAr ? req.title : (req.titleEn || req.title)}
            </h3>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, fontWeight: 600, background: sm?.bg, color: sm?.color }}>
              {isAr ? sm?.ar : sm?.en}
            </span>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: `${urg?.color}18`, color: urg?.color, fontWeight: 600 }}>
              {isAr ? urg?.ar : urg?.en}
            </span>
          </div>
          <p style={{ margin: '0 0 6px', fontSize: 13, color: '#374151', lineHeight: 1.5 }}>
            {req.businessNeed}
          </p>
          <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#64748b', flexWrap: 'wrap' }}>
            <span>🏢 {req.clientName}</span>
            <span>👤 {req.sponsorName}</span>
            {req.linkedGoalNames.length > 0 && (
              <span>🎯 {req.linkedGoalNames.join(', ')}</span>
            )}
            <span>💰 {req.estimatedValue.toLocaleString()} SAR</span>
            {req.approvalRecord && (
              <span style={{ color: req.approvalRecord.decision === 'approved' ? '#15803d' : '#dc2626' }}>
                ✍️ {req.approvalRecord.decidedByName} · {new Date(req.approvalRecord.decidedAt).toLocaleDateString()}
              </span>
            )}
          </div>
          {req.approvalRecord?.rationale && (
            <div style={{ marginTop: 8, padding: '6px 10px', background: '#f8fafc', borderRadius: 6, fontSize: 12, color: '#475569' }}>
              💬 {req.approvalRecord.rationale}
            </div>
          )}

          {/* Sprint 2B — Converted project reference */}
          {projectRef && (
            <div style={{
              marginTop: 8, padding: '5px 10px',
              background: '#d1fae5', borderRadius: 6,
              fontSize: 12, color: '#065f46', fontWeight: 500,
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
              🔗 {isAr ? 'مشروع مرتبط:' : 'Linked Project:'} <code style={{ fontSize: 11 }}>{projectRef}</code>
            </div>
          )}
        </div>

        {/* Right: score + actions */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
          {/* Priority score bubble */}
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: 52, height: 52, borderRadius: '50%',
              background: score >= 70 ? '#dc2626' : score >= 50 ? '#d97706' : '#0f1f3d',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            }}>
              <span style={{ fontSize: 16, fontWeight: 800, lineHeight: 1 }}>{score}</span>
              <span style={{ fontSize: 8, opacity: 0.8 }}>/100</span>
            </div>
            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>
              {isAr ? 'الأولوية' : 'Priority'}
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {/* Existing workflow actions */}
            {req.status === 'draft' && canEdit && (
              <button onClick={onSubmit} style={{ ...btnPrimary, padding: '6px 12px', fontSize: 12 }}>
                {isAr ? 'إرسال للمراجعة' : 'Submit'}
              </button>
            )}
            {req.status === 'submitted' && canEdit && (
              <button onClick={onRecall} style={{ ...btnSecondary, padding: '6px 12px', fontSize: 12 }}>
                {isAr ? 'سحب' : 'Recall'}
              </button>
            )}
            {isPmoDirector && (req.status === 'submitted' || req.status === 'under_review') && (
              <>
                <button onClick={onApprove} style={{ ...btnPrimary, padding: '6px 12px', fontSize: 12, background: '#15803d' }}>
                  {isAr ? 'اعتماد' : 'Approve'}
                </button>
                <button onClick={onDefer} style={{ ...btnPrimary, padding: '6px 12px', fontSize: 12, background: '#6d28d9' }}>
                  {isAr ? 'تأجيل' : 'Defer'}
                </button>
                <button onClick={onReject} style={{ ...btnSecondary, padding: '6px 12px', fontSize: 12, color: '#dc2626', borderColor: '#dc2626' }}>
                  {isAr ? 'رفض' : 'Reject'}
                </button>
              </>
            )}

            {/* Sprint 2B — Convert to Project (approved + not converted + pmo_director only) */}
            {canConvert && (
              <button
                onClick={onConvert}
                disabled={converting}
                style={{
                  ...btnPrimary,
                  padding: '6px 12px', fontSize: 12,
                  background: '#0f766e',
                  opacity: converting ? 0.6 : 1,
                  cursor: converting ? 'wait' : 'pointer',
                }}
              >
                {converting
                  ? (isAr ? '⏳ جار التحويل...' : '⏳ Converting...')
                  : (isAr ? '🔄 تحويل لمشروع' : '🔄 Convert to Project')}
              </button>
            )}
          </div>

          {/* Sprint 2B — Conversion error */}
          {convertError && (
            <div style={{
              fontSize: 11, color: '#dc2626',
              background: '#fef2f2', borderRadius: 6,
              padding: '4px 8px', maxWidth: 220, textAlign: 'end',
            }}>
              ⚠️ {convertError}
            </div>
          )}
        </div>
      </div>

      {/* Score breakdown */}
      <div style={{ marginTop: 12, display: 'flex', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
        <ScoreChip label={isAr ? 'الإلحاح' : 'Urgency'}   value={req.priorityScore.urgency}            max={40} />
        <ScoreChip label={isAr ? 'التوافق' : 'Alignment'} value={req.priorityScore.strategicAlignment} max={30} />
        <ScoreChip label={isAr ? 'القيمة' : 'Value'}      value={req.priorityScore.estimatedValue}     max={20} />
        <ScoreChip label={isAr ? 'الجهد' : 'Effort'}      value={req.priorityScore.effortInverse}      max={10} />
      </div>

      {/* Sprint 2A — Demand Context (compact, only when set) */}
      {hasDemandContext && (
        <div style={{
          marginTop: 10, padding: '8px 12px',
          background: '#f0f7ff', borderRadius: 7,
          borderInlineStart: '3px solid #3b82f6', fontSize: 12,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', color: '#374151' }}>
            <span style={{ fontWeight: 700, color: '#1d4ed8' }}>
              📋 {isAr ? 'سياق الطلب' : 'Demand Context'}
            </span>
            {req.requestingEntityId && (
              <span style={{ background: '#dbeafe', color: '#1d4ed8', padding: '2px 8px', borderRadius: 10, fontWeight: 500 }}>
                🏛 {isAr ? 'الجهة الطالبة:' : 'Requesting:'} {resolveEntityLabel(req.requestingEntityId, entities, isAr)}
              </span>
            )}
            {req.beneficiaryEntityId && (
              <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 10, fontWeight: 500 }}>
                ✅ {isAr ? 'المستفيد:' : 'Beneficiary:'} {resolveEntityLabel(req.beneficiaryEntityId, entities, isAr)}
              </span>
            )}
            {req.strategicObjectiveId && (
              <span style={{ background: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: 10, fontWeight: 500 }}>
                🎯 {isAr ? 'الهدف الاستراتيجي:' : 'Objective:'} {req.strategicObjectiveId}
              </span>
            )}
            {req.requestOwnerId && (
              <span style={{ color: '#64748b' }}>
                👤 {isAr ? 'صاحب الطلب:' : 'Owner:'} {req.requestOwnerId}
              </span>
            )}
          </div>
          {req.businessJustification && (
            <p style={{ margin: '6px 0 0', color: '#475569', lineHeight: 1.4, fontSize: 12 }}>
              💡 {req.businessJustification.length > 120
                ? req.businessJustification.slice(0, 120) + '...'
                : req.businessJustification}
            </p>
          )}
          {req.urgencyReason && (
            <p style={{ margin: '4px 0 0', color: '#64748b', lineHeight: 1.4, fontSize: 12 }}>
              ⚡ {isAr ? 'سبب الإلحاح:' : 'Urgency reason:'} {req.urgencyReason}
            </p>
          )}
        </div>
      )}

      {/* Sprint 2K: Governance Readiness badge */}
      <ReadinessBadge readiness={readiness} isAr={isAr} />
    </div>
  );
}

// ─── Create Form ──────────────────────────────────────────────────────────────

function CreateForm({ isAr, form, setForm, entities, clients, clientGoals, onClientChange, toggleGoal, liveScore, formError, saving, draft, onSubmit, onCancel }: {
  isAr: boolean;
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
  const [showDemandCtx, setShowDemandCtx] = useState(false);

  return (
    <div style={{ ...card, marginBottom: 24, borderColor: 'var(--color-gold)', borderWidth: 1.5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isAr ? 'طلب مشروع جديد' : 'New Project Request'}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>{isAr ? 'درجة الأولوية (مباشر):' : 'Live Priority Score:'}</span>
          <div style={{
            width: 44, height: 44, borderRadius: '50%',
            background: liveScore.total >= 70 ? '#dc2626' : liveScore.total >= 50 ? '#d97706' : '#0f1f3d',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 800, fontSize: 15,
          }}>
            {liveScore.total}
          </div>
        </div>
      </div>

      <DraftNotice draft={draft} />
      <form onSubmit={onSubmit}>
        {/* ── Core Fields ──────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
          <FL label={isAr ? 'العميل' : 'Client'} required>
            <select style={inputStyle} value={form.clientId} onChange={e => onClientChange(e.target.value)}>
              <option value="">{isAr ? '-- اختر عميلاً --' : '-- Select a client --'}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{typeof c.name === 'string' ? c.name : (isAr ? c.name.ar : c.name.en)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
            </select>
          </FL>
          <FL label={isAr ? 'الراعي' : 'Sponsor'} required>
            <input style={inputStyle} value={form.sponsorName}
              onChange={e => setForm({ ...form, sponsorName: e.target.value })}
              placeholder={isAr ? 'اسم الراعي' : 'Sponsor name'} />
          </FL>
          <FL label={isAr ? 'عنوان الطلب (عربي)' : 'Request Title (Arabic)'} required style={{ gridColumn: 'span 2' }}>
            <input style={inputStyle} value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              placeholder={isAr ? 'عنوان واضح ومحدد' : 'Clear and specific title'} />
          </FL>

          {form.clientId && clientGoals.length > 0 && (
            <FL label={isAr ? 'الأهداف المرتبطة' : 'Linked Goals'} style={{ gridColumn: 'span 2' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {clientGoals.map(g => {
                  const selected = form.linkedGoalIds.includes(g.id);
                  return (
                    <button key={g.id} type="button" onClick={() => toggleGoal(g)} style={{
                      padding: '5px 12px', fontSize: 12, borderRadius: 20, cursor: 'pointer',
                      border: `1.5px solid ${selected ? 'var(--color-navy)' : 'var(--color-border)'}`,
                      background: selected ? 'var(--color-navy)' : '#fff',
                      color: selected ? '#fff' : '#374151', fontWeight: selected ? 600 : 400,
                    }}>
                      {typeof g.name === 'string' ? g.name : (isAr ? g.name.ar : g.name.en)}
                    </button>
                  );
                })}
              </div>
            </FL>
          )}

          <FL label={isAr ? 'الحاجة التجارية' : 'Business Need'} required style={{ gridColumn: 'span 2' }}>
            <textarea style={{ ...inputStyle, height: 72, resize: 'vertical' }}
              value={form.businessNeed} onChange={e => setForm({ ...form, businessNeed: e.target.value })}
              placeholder={isAr ? 'ما المشكلة أو الفرصة؟' : 'What problem or opportunity?'} />
          </FL>
          <FL label={isAr ? 'النتيجة المتوقعة' : 'Expected Outcome'} style={{ gridColumn: 'span 2' }}>
            <textarea style={{ ...inputStyle, height: 60, resize: 'vertical' }}
              value={form.expectedOutcome} onChange={e => setForm({ ...form, expectedOutcome: e.target.value })}
              placeholder={isAr ? 'ماذا سيتحقق؟' : 'What will be achieved?'} />
          </FL>

          <FL label={isAr ? 'مستوى الإلحاح' : 'Urgency'}>
            <select style={inputStyle} value={form.urgency}
              onChange={e => setForm({ ...form, urgency: e.target.value as RequestUrgency })}>
              {URGENCY.map(u => <option key={u.value} value={u.value}>{isAr ? u.ar : u.en}</option>)}
            </select>
          </FL>
          <FL label={isAr ? 'حجم المشروع المقدر' : 'Estimated Size'}>
            <select style={inputStyle} value={form.estimatedSize}
              onChange={e => setForm({ ...form, estimatedSize: e.target.value as EstimatedSize })}>
              {SIZES.map(s => <option key={s.value} value={s.value}>{isAr ? s.ar : s.en}</option>)}
            </select>
          </FL>
          <FL label={isAr ? 'القيمة المقدرة (ريال سعودي)' : 'Estimated Value (SAR)'} style={{ gridColumn: 'span 2' }}>
            <input type="number" style={inputStyle} value={form.estimatedValue || ''}
              onChange={e => setForm({ ...form, estimatedValue: Number(e.target.value) })}
              placeholder="0" min="0" />
          </FL>
        </div>

        {/* ── Demand Context Section (Sprint 2A) — Collapsible ─────────── */}
        <div style={{ marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => setShowDemandCtx(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, width: '100%',
              padding: '10px 14px', borderRadius: 8, cursor: 'pointer',
              background: showDemandCtx ? '#f0f7ff' : '#f8fafc',
              border: `1px solid ${showDemandCtx ? '#93c5fd' : 'var(--color-border)'}`,
              color: 'var(--color-navy)', fontSize: 13, fontWeight: 600,
              textAlign: 'start',
            }}
          >
            <span style={{ fontSize: 16 }}>📋</span>
            <span>{isAr ? 'السياق التنظيمي للطلب (اختياري)' : 'Demand Context — Organization Linking (Optional)'}</span>
            <span style={{ marginInlineStart: 'auto', fontSize: 11, color: '#64748b', fontWeight: 400 }}>
              {showDemandCtx ? (isAr ? '▲ إخفاء' : '▲ Hide') : (isAr ? '▼ توسيع' : '▼ Expand')}
            </span>
          </button>

          {showDemandCtx && (
            <div style={{
              marginTop: 4, padding: '16px 14px',
              borderRadius: '0 0 8px 8px',
              background: '#f8fbff', border: '1px solid #93c5fd', borderTop: 'none',
            }}>
              <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
                {isAr
                  ? 'هذه الحقول اختيارية. تُستخدم لربط الطلب بالهيكل التنظيمي والأهداف الاستراتيجية. ستُنقل تلقائياً عند تحويل الطلب لمشروع.'
                  : 'Optional. Links the request to org structure and strategic objectives. Auto-copied when converting to a project.'}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <FL label={isAr ? 'الجهة الطالبة' : 'Requesting Entity'}>
                  <EntityPicker
                    value={form.requestingEntityId ?? ''}
                    onChange={v => setForm({ ...form, requestingEntityId: v })}
                    entities={entities} isAr={isAr}
                    placeholder={isAr ? 'مثال: ENT-001' : 'e.g. ENT-001'} />
                </FL>
                <FL label={isAr ? 'الجهة المستفيدة' : 'Beneficiary Entity'}>
                  <EntityPicker
                    value={form.beneficiaryEntityId ?? ''}
                    onChange={v => setForm({ ...form, beneficiaryEntityId: v })}
                    entities={entities} isAr={isAr}
                    placeholder={isAr ? 'مثال: ENT-002' : 'e.g. ENT-002'} />
                </FL>
                <FL label={isAr ? 'الوحدة التنظيمية' : 'Organization Unit'}>
                  <EntityPicker
                    value={form.organizationEntityId ?? ''}
                    onChange={v => setForm({ ...form, organizationEntityId: v })}
                    entities={entities} isAr={isAr}
                    placeholder={isAr ? 'الوحدة المسؤولة' : 'Responsible org unit'} />
                </FL>
                <FL label={isAr ? 'معرّف صاحب الطلب' : 'Request Owner ID'}>
                  <input style={inputStyle} value={form.requestOwnerId ?? ''}
                    onChange={e => setForm({ ...form, requestOwnerId: e.target.value })}
                    placeholder={isAr ? 'معرّف المستخدم' : 'User ID'} />
                </FL>
                <FL label={isAr ? 'رمز الهدف الاستراتيجي' : 'Strategic Objective ID'} style={{ gridColumn: 'span 2' }}>
                  <input style={inputStyle} value={form.strategicObjectiveId ?? ''}
                    onChange={e => setForm({ ...form, strategicObjectiveId: e.target.value })}
                    placeholder={isAr ? 'مثال: OBJ-001' : 'e.g. OBJ-001'} />
                </FL>
                <FL label={isAr ? 'المبرر التفصيلي' : 'Business Justification'} style={{ gridColumn: 'span 2' }}>
                  <textarea style={{ ...inputStyle, height: 68, resize: 'vertical' }}
                    value={form.businessJustification ?? ''}
                    onChange={e => setForm({ ...form, businessJustification: e.target.value })}
                    placeholder={isAr ? 'لماذا هذا الطلب ضروري؟' : 'Why is this request necessary?'} />
                </FL>
                <FL label={isAr ? 'سبب مستوى الإلحاح' : 'Urgency Reason'} style={{ gridColumn: 'span 2' }}>
                  <input style={inputStyle} value={form.urgencyReason ?? ''}
                    onChange={e => setForm({ ...form, urgencyReason: e.target.value })}
                    placeholder={isAr ? 'ما السبب وراء مستوى الإلحاح؟' : 'What drives the urgency level?'} />
                </FL>
              </div>
            </div>
          )}
        </div>

        {/* ── Submit ───────────────────────────────────────────────────── */}
        {formError && <p style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{formError}</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" disabled={saving} style={btnPrimary}>
            {saving ? '...' : (isAr ? '✓ إنشاء الطلب' : '✓ Create Request')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={onCancel} style={btnSecondary}>{isAr ? 'إلغاء' : 'Cancel'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Helper Components ────────────────────────────────────────────────────────

// ---- Sprint 2K: Governance Readiness UI ----

const READINESS_CFG = {
  ready:            { color: '#059669', bg: '#d1fae5', ar: 'مستعد',         en: 'Ready' },
  partially_ready:  { color: '#d97706', bg: '#fef3c7', ar: 'مستعد جزئياً', en: 'Partially Ready' },
  not_ready:        { color: '#dc2626', bg: '#fee2e2', ar: 'غير مستعد',     en: 'Not Ready' },
} as const;

function ReadinessBadge({ readiness, isAr }: {
  readiness: GovernanceReadinessResult;
  isAr: boolean;
}) {
  const cfg  = READINESS_CFG[readiness.status];
  const fails = readiness.checks.filter(c => c.status === 'fail').length;
  const warns = readiness.checks.filter(c => c.status === 'warning').length;

  return (
    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{
        fontSize: 10, padding: '2px 9px', borderRadius: 20, fontWeight: 700,
        background: cfg.bg, color: cfg.color,
        border: `1px solid ${cfg.color}40`,
      }}>
        {isAr ? cfg.ar : cfg.en} {readiness.score}/100
      </span>
      {fails > 0 && (
        <span style={{ fontSize: 10, color: '#dc2626' }}>
          {fails} {isAr ? 'بند مطلوب' : `required item${fails !== 1 ? 's' : ''} missing`}
        </span>
      )}
      {fails === 0 && warns > 0 && (
        <span style={{ fontSize: 10, color: '#d97706' }}>
          {warns} {isAr ? 'توصية لتحسين الجاهزية' : `recommendation${warns !== 1 ? 's' : ''} to improve readiness`}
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
      <select
        style={inputStyle}
        value={value}
        onChange={e => onChange(e.target.value)}
      >
        <option value=''>{isAr ? '-- اختر جهة --' : '-- Select entity --'}</option>
        {entities
          .filter(e => e.isActive !== false)
          .map(e => {
            const name = isAr ? e.name.ar : e.name.en;
            const label = e.code ? `${name} (${e.code})` : name;
            return <option key={e.id} value={e.id}>{label}</option>;
          })}
      </select>
    );
  }
  // Fallback: free-text input when no entities loaded
  return (
    <input
      style={inputStyle}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
    />
  );
}

function ScoreChip({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.round((value / max) * 100);
  return (
    <div style={{ flex: 1, minWidth: 60 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b', marginBottom: 3 }}>
        <span>{label}</span>
        <span style={{ fontWeight: 600 }}>{value}/{max}</span>
      </div>
      <div style={{ height: 4, background: '#e2e8f4', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: 2, background: 'var(--color-gold)', width: `${pct}%` }} />
      </div>
    </div>
  );
}

function FL({ label, children, required, style }: {
  label?: string; children: React.ReactNode; required?: boolean; style?: React.CSSProperties;
}) {
  return (
    <div style={style}>
      {label && (
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 5 }}>
          {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
        </label>
      )}
      {children}
    </div>
  );
}

function Spinner({ isAr }: { isAr: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
      <span style={{ color: '#94a3b8' }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
    </div>
  );
}

function ErrBox({ message, isAr, onRetry }: { message: string; isAr: boolean; onRetry: () => void }) {
  return (
    <div style={{ textAlign: 'center', padding: 40, color: '#dc2626' }}>
      {message}<br />
      <button onClick={onRetry} style={{ marginTop: 12, ...btnSecondary }}>{isAr ? 'إعادة المحاولة' : 'Retry'}</button>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const card: React.CSSProperties = {
  background: 'var(--color-bg-card)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-lg)',
  padding: 20,
  boxShadow: '0 1px 4px rgba(15,31,61,0.06)',
};

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '7px 10px', fontSize: 13,
  border: '1px solid var(--color-border)', borderRadius: 7,
  background: '#fff', color: 'var(--color-navy)', outline: 'none',
  boxSizing: 'border-box',
};

const btnPrimary: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSecondary: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy)',
  border: '1px solid var(--color-border)', borderRadius: 8, cursor: 'pointer',
};
