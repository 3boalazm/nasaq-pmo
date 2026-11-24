'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getDeliverables, createDeliverable, submitForReview, startWork,
  acceptDeliverable, rejectDeliverable,
  type CreateDeliverableInput,
} from '@/lib/services/deliverableService';
import { getProjects } from '@/lib/services/projectService';
import { getClients, getStakeholders } from '@/lib/services/clientService';
import { AppShell } from '@/components/layout/AppShell';
import { useFormDraft, useDraftPeek } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { ADD_NEW, AddNewOption, QuickClientModal, QuickProjectModal } from '@/components/forms/QuickCreate';
import type {
  Deliverable, DeliverableStatus, Project, Client, Stakeholder,
  AcceptanceCriteria, LocalizedText,
} from '@/lib/types';

// ─── Status pipeline ──────────────────────────────────────────────────────────

type Column = {
  id:    DeliverableStatus;
  ar:    string;
  en:    string;
  color: string;
  bg:    string;
};

const COLUMNS: Column[] = [
  { id: 'defined',             ar: 'محدد',              en: 'Defined',             color: '#475569', bg: '#f1f5f9' },
  { id: 'in_progress',         ar: 'قيد التنفيذ',       en: 'In Progress',         color: '#1d4ed8', bg: '#dbeafe' },
  { id: 'ready_for_review',    ar: 'جاهز للمراجعة',    en: 'Ready for Review',    color: '#d97706', bg: '#fef3c7' },
  { id: 'under_client_review', ar: 'مراجعة العميل',     en: 'Under Client Review', color: '#7c3aed', bg: '#ede9fe' },
  { id: 'accepted',            ar: 'مقبول ✓',           en: 'Accepted ✓',          color: '#15803d', bg: '#dcfce7' },
  { id: 'rejected',            ar: 'مرفوض',             en: 'Rejected',            color: '#dc2626', bg: '#fee2e2' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getName(v: string | { ar: string; en: string } | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function formatDate(d: Date | undefined, isAr: boolean): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short' });
}

function uid() { return Math.random().toString(36).slice(2, 9); }

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DeliverablesPage() {
  const router = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [projects,     setProjects]     = useState<Project[]>([]);
  const [clients,      setClients]      = useState<Client[]>([]);
  const [loading,      setLoading]      = useState(true);

  const [showCreate,   setShowCreate]   = useState(false);
  const [filterProject,setFilterProject]= useState<string>('all');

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

  const filtered = filterProject === 'all'
    ? deliverables
    : deliverables.filter(d => d.projectId === filterProject);

  if (isLoading || loading) return <Spinner isAr={isAr} />;

  return (
    <AppShell pageTitle={{ ar: 'التسليمات', en: 'Deliverables' }}>
    <div dir={dir} style={{ padding: '24px 32px', maxWidth: '100%', overflowX: 'auto' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: 'var(--color-navy)' }}>
            {isAr ? 'التسليمات' : 'Deliverables'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            {isAr ? `${deliverables.length} تسليم` : `${deliverables.length} deliverable(s)`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {projects.length > 0 && (
            <select value={filterProject} onChange={e => setFilterProject(e.target.value)}
              style={{ ...inputSt, minWidth: 160 }}>
              <option value="all">{isAr ? 'كل المشاريع' : 'All Projects'}</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{getName(p.name, isAr)}</option>
              ))}
            </select>
          )}
          <button onClick={() => setShowCreate(true)} style={btnPri}>
            {isAr ? '+ تسليم جديد' : '+ New Deliverable'}
          </button>
        </div>
      </div>

      {/* Create form */}
      {showCreate && (
        <CreateDeliverableForm
          isAr={isAr} projects={projects} clients={clients}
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
      )}

      {/* Empty state */}
      {deliverables.length === 0 && !showCreate && (
        <div style={{ textAlign: 'center', padding: '64px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📦</div>
          <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: 'var(--color-navy)' }}>
            {isAr ? 'لا توجد تسليمات بعد' : 'No deliverables yet'}
          </h3>
          <p style={{ margin: '0 0 24px', color: '#64748b', maxWidth: 380, marginInline: 'auto' }}>
            {isAr
              ? 'التسليمات هي مخرجات المشروع التي يتم تسليمها للعميل للمراجعة والقبول'
              : 'Deliverables are project outputs submitted to the client for review and acceptance'}
          </p>
          <button onClick={() => setShowCreate(true)} style={{ ...btnPri, padding: '10px 24px' }}>
            {isAr ? '+ إضافة أول تسليم' : '+ Add First Deliverable'}
          </button>
        </div>
      )}

      {/* Kanban board */}
      {filtered.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(220px, 1fr))`,
          gap: 12, minWidth: 1200,
        }}>
          {COLUMNS.map(col => {
            const colItems = filtered.filter(d => d.status === col.id);
            return (
              <div key={col.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Column header */}
                <div style={{
                  padding: '8px 12px', borderRadius: 8,
                  background: col.bg, color: col.color,
                  fontWeight: 700, fontSize: 12,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span>{isAr ? col.ar : col.en}</span>
                  <span style={{
                    background: 'rgba(255,255,255,0.6)', borderRadius: 10,
                    padding: '1px 7px', fontSize: 11,
                  }}>
                    {colItems.length}
                  </span>
                </div>

                {/* Cards */}
                {colItems.map(d => (
                  <DeliverableCard
                    key={d.id}
                    deliverable={d}
                    project={projectMap[d.projectId]}
                    client={clientMap[d.clientId]}
                    isAr={isAr}
                    orgId={profile!.orgId}
                    userId={user!.uid}
                    onRefresh={load}
                  />
                ))}

                {colItems.length === 0 && (
                  <div style={{
                    padding: '20px 12px', textAlign: 'center',
                    border: '2px dashed var(--color-border)',
                    borderRadius: 8, color: '#cbd5e1', fontSize: 12,
                  }}>
                    {isAr ? 'فارغ' : 'Empty'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
    </AppShell>
  );
}

// ─── Deliverable Card ──────────────────────────────────────────────────────────

function DeliverableCard({ deliverable: d, project, client, isAr, orgId, userId, onRefresh }: {
  deliverable: Deliverable;
  project:     Project | undefined;
  client:      Client  | undefined;
  isAr:        boolean;
  orgId:       string;
  userId:      string;
  onRefresh:   () => Promise<void>;
}) {
  const [expanded,       setExpanded]       = useState(false);
  const [showReject,     setShowReject]     = useState(false);
  const [showAccept,     setShowAccept]     = useState(false);
  const [rejectFeedback, setRejectFeedback] = useState('');
  const [acceptName,     setAcceptName]     = useState('');
  const [saving,         setSaving]         = useState(false);
  const [actionError,    setActionError]    = useState('');

  const col = COLUMNS.find(c => c.id === d.status) ?? COLUMNS[0];
  const checkedCount = d.acceptanceCriteria.filter(c => c.checked).length;
  const totalCriteria = d.acceptanceCriteria.length;
  const isOverdue = d.dueDate && new Date(d.dueDate) < new Date() && d.status !== 'accepted';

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

  return (
    <div style={{
      background: d.status === 'accepted' ? '#f0fdf4' : '#fff',
      border: `1px solid ${d.status === 'rejected' ? '#fca5a5' : d.status === 'accepted' ? '#86efac' : 'var(--color-border)'}`,
      borderRadius: 10, padding: 12, fontSize: 12,
      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    }}>
      {/* Card header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
        <div style={{ flex: 1 }}>
          {/* Version badge */}
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginBottom: 3 }}>
            <span style={{
              fontSize: 9, padding: '1px 5px', borderRadius: 10, fontWeight: 700,
              background: col.bg, color: col.color,
            }}>
              v{d.version}
            </span>
            {isOverdue && (
              <span style={{ fontSize: 9, color: '#dc2626', fontWeight: 700 }}>
                {isAr ? 'متأخر' : 'OVERDUE'}
              </span>
            )}
          </div>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-navy)', lineHeight: 1.3 }}>
            {getName(d.name, isAr)}
          </div>
        </div>
        <button onClick={() => setExpanded(v => !v)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 14, padding: '0 2px' }}>
          {expanded ? '▲' : '▼'}
        </button>
      </div>

      {/* Project / client */}
      {project && (
        <div style={{ color: '#64748b', marginBottom: 4, fontSize: 11 }}>
          📁 {getName(project.name, isAr)}
          {client && <span style={{ color: '#94a3b8' }}> · {getName(client.name, isAr)}</span>}
        </div>
      )}

      {/* Due date */}
      {d.dueDate && (
        <div style={{ fontSize: 11, color: isOverdue ? '#dc2626' : '#94a3b8', marginBottom: 4 }}>
          📅 {formatDate(d.dueDate, isAr)}
        </div>
      )}

      {/* Criteria progress */}
      {totalCriteria > 0 && (
        <div style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginBottom: 2 }}>
            <span>{isAr ? 'معايير القبول' : 'Acceptance Criteria'}</span>
            <span>{checkedCount}/{totalCriteria}</span>
          </div>
          <div style={{ height: 4, background: '#e2e8f4', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{
              height: '100%', borderRadius: 2, background: '#15803d',
              width: totalCriteria > 0 ? `${(checkedCount / totalCriteria) * 100}%` : '0%',
            }} />
          </div>
        </div>
      )}

      {/* Acceptance signoff */}
      {d.status === 'accepted' && d.signOff && (
        <div style={{
          padding: '5px 8px', background: '#dcfce7', borderRadius: 6, fontSize: 10, color: '#15803d',
          marginBottom: 6,
        }}>
          ✓ {isAr ? 'قُبل بواسطة' : 'Accepted by'}: {d.signOff.acceptedBy}
        </div>
      )}

      {/* Rejection feedback */}
      {d.status === 'rejected' && d.rejectionFeedback && (
        <div style={{
          padding: '5px 8px', background: '#fee2e2', borderRadius: 6, fontSize: 10, color: '#dc2626',
          marginBottom: 6, lineHeight: 1.4,
        }}>
          ✕ {d.rejectionFeedback}
        </div>
      )}

      {/* Expanded: criteria checklist + actions */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 8, marginTop: 6 }}>
          {/* Criteria list */}
          {d.acceptanceCriteria.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                {isAr ? 'معايير القبول:' : 'Acceptance Criteria:'}
              </div>
              {d.acceptanceCriteria.map(c => (
                <div key={c.id} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 3 }}>
                  <input type="checkbox" checked={c.checked} readOnly style={{ marginTop: 1 }} />
                  <span style={{ fontSize: 11, color: c.checked ? '#15803d' : '#374151', lineHeight: 1.3 }}>
                    {getName(c.text, isAr)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Action error */}
          {actionError && (
            <p style={{ color: '#dc2626', fontSize: 10, marginBottom: 6 }}>{actionError}</p>
          )}

          {/* Action buttons by status */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {d.status === 'defined' && (
              <ActionBtn label={isAr ? 'ابدأ العمل' : 'Start Work'} disabled={saving}
                onClick={() => doAction(() => startWork(orgId, d.id, userId, d.status, d.version))} />
            )}
            {d.status === 'rejected' && (
              <ActionBtn label={isAr ? 'إعادة تقديم' : 'Resubmit'} disabled={saving}
                onClick={() => doAction(() => startWork(orgId, d.id, userId, d.status, d.version))} />
            )}
            {(d.status === 'in_progress') && (
              <ActionBtn label={isAr ? 'تقديم للمراجعة' : 'Submit for Review'} disabled={saving}
                onClick={() => doAction(() => submitForReview(orgId, d.id, userId, d))} />
            )}
            {d.status === 'ready_for_review' && (
              <ActionBtn label={isAr ? 'إرسال للعميل' : 'Send to Client'} disabled={saving}
                onClick={() => doAction(() => submitForReview(orgId, d.id, userId, d))} />
            )}
            {d.status === 'under_client_review' && (
              <>
                <ActionBtn label={isAr ? 'قبول' : 'Accept'} primary disabled={saving}
                  onClick={() => setShowAccept(true)} />
                <ActionBtn label={isAr ? 'رفض' : 'Reject'} danger disabled={saving}
                  onClick={() => setShowReject(true)} />
              </>
            )}
          </div>

          {/* Accept form */}
          {showAccept && (
            <div style={{ marginTop: 8, padding: '8px', background: '#f0fdf4', borderRadius: 6 }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                {isAr ? 'اسم الموافق *' : 'Reviewer Name *'}
              </label>
              <input style={{ ...miniInput }} value={acceptName}
                onChange={e => setAcceptName(e.target.value)}
                placeholder={isAr ? 'اسم صاحب المصلحة' : 'Stakeholder name'} />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <ActionBtn label={isAr ? 'تأكيد القبول' : 'Confirm Accept'} primary disabled={saving || !acceptName.trim()}
                  onClick={() => doAction(() => acceptDeliverable(orgId, d.id, userId, {
                    name: acceptName, stakeholderId: d.clientReviewerStakeholderId ?? userId,
                  }))} />
                <ActionBtn label={isAr ? 'إلغاء' : 'Cancel'} onClick={() => setShowAccept(false)} />
              </div>
            </div>
          )}

          {/* Reject form */}
          {showReject && (
            <div style={{ marginTop: 8, padding: '8px', background: '#fff5f5', borderRadius: 6 }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#dc2626', marginBottom: 4 }}>
                {isAr ? 'سبب الرفض *' : 'Rejection Feedback *'}
              </label>
              <textarea style={{ ...miniInput, height: 56, resize: 'vertical' }}
                value={rejectFeedback} onChange={e => setRejectFeedback(e.target.value)}
                placeholder={isAr ? 'اشرح سبب الرفض...' : 'Explain why rejected...'} />
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <ActionBtn label={isAr ? 'تأكيد الرفض' : 'Confirm Reject'} danger disabled={saving || !rejectFeedback.trim()}
                  onClick={() => doAction(() => rejectDeliverable(orgId, d.id, userId, rejectFeedback))} />
                <ActionBtn label={isAr ? 'إلغاء' : 'Cancel'} onClick={() => setShowReject(false)} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Create Deliverable Form ───────────────────────────────────────────────────

function CreateDeliverableForm({ isAr, projects, clients, onClientsChange, reloadProjects, onSave, onCancel }: {
  isAr: boolean;
  projects: Project[];
  clients:  Client[];
  onClientsChange: (list: Client[]) => void;
  reloadProjects:  () => Promise<void>;
  onSave:   (input: CreateDeliverableInput) => Promise<void>;
  onCancel: () => void;
}) {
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
    if (!form.nameAr.trim() && !form.nameEn.trim()) { setError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!form.projectId) { setError(isAr ? 'المشروع مطلوب' : 'Project is required'); return; }
    if (!form.clientId)  { setError(isAr ? 'العميل مطلوب' : 'Client is required'); return; }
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

  return (
    <div style={{ ...cardStyle, marginBottom: 20, borderColor: 'var(--color-gold, #c9983a)', borderWidth: 1.5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-navy)' }}>
          {isAr ? 'تسليم جديد' : 'New Deliverable'}
        </h3>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 18 }}>✕</button>
      </div>
      <DraftNotice draft={draft} />
      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <LF label={isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}>
            <input style={inputSt} value={form.nameAr} dir="rtl"
              onChange={e => setForm({ ...form, nameAr: e.target.value })}
              placeholder={isAr ? 'مثال: تقرير الجدوى الأولية' : 'e.g. Initial Feasibility Report'} />
          </LF>
          <LF label={isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}>
            <input style={inputSt} value={form.nameEn} dir="ltr"
              onChange={e => setForm({ ...form, nameEn: e.target.value })} />
          </LF>
          <LF label={isAr ? 'المشروع' : 'Project'} required>
            <select style={inputSt} value={form.projectId} onChange={e => onProjectChange(e.target.value)}>
              <option value="">{isAr ? '— اختر مشروعاً —' : '— Select Project —'}</option>
              {projects.map(p => <option key={p.id} value={p.id}>{getName(p.name, isAr)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة مشروع جديد…' : 'Add new project…'} />
            </select>
          </LF>
          <LF label={isAr ? 'العميل' : 'Client'} required>
            <select style={inputSt} value={form.clientId} onChange={e => {
              if (e.target.value === ADD_NEW) { setQuick('client'); return; }
              setForm({ ...form, clientId: e.target.value });
            }}>
              <option value="">{isAr ? '— اختر عميلاً —' : '— Select Client —'}</option>
              {clients.map(c => <option key={c.id} value={c.id}>{getName(c.name, isAr)}</option>)}
              <AddNewOption isAr={isAr} label={isAr ? 'إضافة عميل جديد…' : 'Add new client…'} />
            </select>
          </LF>
          <LF label={isAr ? 'تاريخ الاستحقاق' : 'Due Date'}>
            <input type="date" style={inputSt} value={form.dueDate}
              onChange={e => setForm({ ...form, dueDate: e.target.value })} />
          </LF>
        </div>
        <LF label={isAr ? 'معايير القبول (سطر لكل معيار)' : 'Acceptance Criteria (one per line)'}>
          <textarea style={{ ...inputSt, height: 80, resize: 'vertical' }}
            value={form.criteria}
            onChange={e => setForm({ ...form, criteria: e.target.value })}
            placeholder={isAr ? 'يتضمن جميع البيانات المطلوبة...\nمراجع من الفريق التقني...' : 'Contains all required data...\nReviewed by technical team...'} />
        </LF>
        {error && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="submit" disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
            {saving ? '...' : (isAr ? '✓ إنشاء' : '✓ Create')}
          </button>
          <SaveDraftButton draft={draft} />
          <button type="button" onClick={onCancel} style={btnSec}>{isAr ? 'إلغاء' : 'Cancel'}</button>
        </div>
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
    </div>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────

function ActionBtn({ label, onClick, primary, danger, disabled }: {
  label: string; onClick: () => void;
  primary?: boolean; danger?: boolean; disabled?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: '4px 10px', fontSize: 11, fontWeight: 600, borderRadius: 5, cursor: disabled ? 'default' : 'pointer',
      border: 'none', opacity: disabled ? 0.5 : 1,
      background: primary ? 'var(--color-navy)' : danger ? '#dc2626' : '#f1f5f9',
      color:      primary ? '#fff'              : danger ? '#fff'    : '#374151',
    }}>
      {label}
    </button>
  );
}

function LF({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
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

// ─── Styles ────────────────────────────────────────────────────────────────────

const cardStyle: React.CSSProperties = {
  background: '#fff', border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 10, padding: 16,
};

const inputSt: React.CSSProperties = {
  width: '100%', padding: '7px 10px', fontSize: 12,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 7, background: '#fff', color: 'var(--color-navy, #0f1f3d)',
  outline: 'none', boxSizing: 'border-box',
};

const miniInput: React.CSSProperties = {
  width: '100%', padding: '5px 8px', fontSize: 11,
  border: '1px solid var(--color-border, #e2e8f0)',
  borderRadius: 5, outline: 'none', boxSizing: 'border-box',
};

const btnPri: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 600,
  background: 'var(--color-navy, #0f1f3d)', color: '#fff',
  border: 'none', borderRadius: 8, cursor: 'pointer',
};

const btnSec: React.CSSProperties = {
  padding: '8px 16px', fontSize: 13, fontWeight: 500,
  background: 'transparent', color: 'var(--color-navy, #0f1f3d)',
  border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 8, cursor: 'pointer',
};
