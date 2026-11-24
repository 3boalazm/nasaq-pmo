'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getReport, updateSectionContent, submitForPMOApproval,
  approveReport, deliverReport, acknowledgeReport, returnToDraft,
} from '@/lib/services/reportService';
import { getClient, getStakeholders } from '@/lib/services/clientService';
import { getProjectsByClient } from '@/lib/services/projectService';
import { getDeliverablesByProject } from '@/lib/services/deliverableService';
import {
  collection, getDocs, query, where, orderBy,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Report, ReportSection, ReportStatus,
  Client, Project, Deliverable, Decision, Risk,
  LocalizedText,
} from '@/lib/types';

// ─── Status meta ─────────────────────────────────────────────────────────────

const STATUS_META: Record<ReportStatus, { ar: string; en: string; bg: string; color: string }> = {
  draft:                { ar: 'مسودة',            en: 'Draft',               bg: '#f1f5f9', color: '#475569' },
  pending_pmo_approval: { ar: 'بانتظار الاعتماد',  en: 'Pending PMO Approval', bg: '#fef3c7', color: '#92400e' },
  delivered:            { ar: 'تم التسليم',        en: 'Delivered',           bg: '#dcfce7', color: '#15803d' },
  acknowledged:         { ar: 'تم الاطلاع',        en: 'Acknowledged',        bg: '#dbeafe', color: '#1d4ed8' },
};

const RAG_META: Record<string, { dot: string; color: string; bg: string }> = {
  green: { dot: '🟢', color: '#15803d', bg: '#dcfce7' },
  amber: { dot: '🟡', color: '#92400e', bg: '#fef3c7' },
  red:   { dot: '🔴', color: '#dc2626', bg: '#fee2e2' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getName(v: string | LocalizedText | undefined, isAr: boolean): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return isAr ? v.ar : v.en;
}

function formatDate(d: any, isAr: boolean): string {
  if (!d) return '—';
  try {
    const date = d.toDate ? d.toDate() : new Date(d);
    return date.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch { return '—'; }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportViewPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const reportId = params.reportId as string;
  const isAr     = locale === 'ar';
  const dir      = isAr ? 'rtl' : 'ltr';

  const [report,       setReport]      = useState<Report | null>(null);
  const [client,       setClient]      = useState<Client | null>(null);
  const [projects,     setProjects]    = useState<Project[]>([]);
  const [deliverables, setDeliverables]= useState<Deliverable[]>([]);
  const [decisions,    setDecisions]   = useState<Decision[]>([]);
  const [risks,        setRisks]       = useState<Risk[]>([]);
  const [loading,      setLoading]     = useState(true);
  const [error,        setError]       = useState('');
  const [saving,       setSaving]      = useState(false);
  const [actionError,  setActionError] = useState('');

  // Which section is being edited
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editContent,      setEditContent]      = useState('');

  const load = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError('');
    try {
      const r = await getReport(profile.orgId, reportId);
      if (!r) { setError(isAr ? 'التقرير غير موجود' : 'Report not found'); return; }
      setReport(r);

      const [c, p] = await Promise.all([
        getClient(profile.orgId, r.clientId),
        getProjectsByClient(profile.orgId, r.clientId),
      ]);
      setClient(c);
      setProjects(p.filter(pr => pr.status !== 'cancelled'));

      // All deliverables for this client's projects
      const allDels = await Promise.all(p.map(pr => getDeliverablesByProject(profile.orgId, pr.id)));
      setDeliverables(allDels.flat());

      // Decisions for this client
      const decSnap = await getDocs(query(
        collection(db, COLLECTIONS.decisions(profile.orgId)),
        where('isDeleted', '==', false),
        orderBy('createdAt', 'desc')
      ));
      setDecisions(decSnap.docs.map(d => ({ id: d.id, ...d.data() } as Decision)));

      // Risks (open)
      const riskSnap = await getDocs(query(
        collection(db, COLLECTIONS.risks(profile.orgId)),
        where('isDeleted', '==', false),
        where('status', '==', 'open'),
        orderBy('createdAt', 'desc')
      ));
      setRisks(riskSnap.docs.map(d => ({ id: d.id, ...d.data() } as Risk)));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile, reportId, isAr]);

  useEffect(() => {
    if (!isLoading && user && profile) load();
  }, [isLoading, user, profile, load]);

  // ── Edit section ──────────────────────────────────────────────────────────

  function startEdit(section: ReportSection) {
    setEditingSectionId(section.id);
    setEditContent(section.content ?? '');
  }

  async function saveEdit() {
    if (!report || !editingSectionId) return;
    setSaving(true);
    try {
      await updateSectionContent(profile!.orgId, reportId, editingSectionId, editContent, user!.uid, report.sections);
      setReport(r => r ? {
        ...r,
        sections: r.sections.map(s => s.id === editingSectionId ? { ...s, content: editContent } : s),
      } : r);
      setEditingSectionId(null);
    } finally {
      setSaving(false);
    }
  }

  // ── Status actions ────────────────────────────────────────────────────────

  async function doAction(fn: () => Promise<void>) {
    setSaving(true);
    setActionError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setActionError(String(e));
    } finally {
      setSaving(false);
    }
  }

  // ── Guards ────────────────────────────────────────────────────────────────

  if (isLoading || loading) return <Spinner isAr={isAr} />;
  if (error || !report) return (
    <div dir={dir} style={{ padding: 40, textAlign: 'center', color: '#dc2626' }}>
      <p>{error || (isAr ? 'لم يُعثر على التقرير' : 'Report not found')}</p>
      <button onClick={() => router.push('/reports')} style={{ marginTop: 16, ...btnSec }}>
        {isAr ? '← التقارير' : '← Reports'}
      </button>
    </div>
  );

  const isReadOnly = report.status === 'delivered' || report.status === 'acknowledged';
  const sm = STATUS_META[report.status];
  const pendingDecs = decisions.filter(d => d.status === 'pending');
  const redProjects = projects.filter(p => p.ragStatus === 'red');
  const highRisks   = risks.filter(r => r.riskLevel === 'critical' || r.riskLevel === 'high');

  return (
    <div dir={dir} style={{ maxWidth: 860, margin: '0 auto', padding: '24px 32px' }}>

      {/* Action bar — above report */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <button onClick={() => router.push('/reports')} style={{ ...btnSec, fontSize: 12 }}>
          ← {isAr ? 'التقارير' : 'Reports'}
        </button>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {actionError && <span style={{ fontSize: 11, color: '#dc2626' }}>{actionError}</span>}
          {/* Draft → Submit for Approval */}
          {report.status === 'draft' && (
            <button onClick={() => doAction(() => submitForPMOApproval(profile!.orgId, reportId, user!.uid))}
              disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
              {isAr ? 'تقديم للاعتماد' : 'Submit for Approval'}
            </button>
          )}
          {/* Pending → Approve + Deliver  */}
          {report.status === 'pending_pmo_approval' && (
            <>
              <button onClick={() => doAction(() => approveReport(profile!.orgId, reportId, user!.uid))}
                disabled={saving} style={{ ...btnPri, opacity: saving ? 0.6 : 1 }}>
                {isAr ? 'اعتماد' : 'Approve'}
              </button>
              <button onClick={() => doAction(() => returnToDraft(profile!.orgId, reportId, user!.uid))}
                disabled={saving} style={btnSec}>
                {isAr ? 'إعادة للمسودة' : 'Return to Draft'}
              </button>
            </>
          )}
          {/* Approved (pending) → Deliver */}
          {report.status === 'pending_pmo_approval' && report.approvedBy && (
            <button onClick={() => doAction(() => deliverReport(profile!.orgId, reportId, user!.uid, report))}
              disabled={saving} style={{ ...btnPri, background: '#15803d', opacity: saving ? 0.6 : 1 }}>
              {isAr ? 'تسليم للعميل' : 'Deliver to Client'}
            </button>
          )}
          {/* Delivered → Acknowledge */}
          {report.status === 'delivered' && (
            <button onClick={() => doAction(() => acknowledgeReport(profile!.orgId, reportId, user!.uid))}
              disabled={saving} style={btnPri}>
              {isAr ? 'تم الاطلاع' : 'Mark Acknowledged'}
            </button>
          )}
          {/* Print */}
          <button onClick={() => window.print()} style={btnSec}>
            🖨 {isAr ? 'طباعة' : 'Print'}
          </button>
        </div>
      </div>

      {/* Read-only notice */}
      {isReadOnly && (
        <div style={{
          padding: '8px 14px', background: '#dbeafe', borderRadius: 8, fontSize: 12,
          color: '#1d4ed8', marginBottom: 16, display: 'flex', gap: 8, alignItems: 'center',
        }}>
          🔒 {isAr ? 'هذا التقرير مُسلَّم — القراءة فقط' : 'This report is delivered — read only'}
        </div>
      )}

      {/* ══════════════════════════════════════════
          REPORT BODY  (print-friendly)
          ══════════════════════════════════════════ */}
      <div id="report-body" style={{ fontFamily: "'Noto Kufi Arabic', 'Plus Jakarta Sans', sans-serif" }}>

        {/* Report header */}
        <div style={{
          padding: '28px 32px', background: 'var(--color-navy, #0f1f3d)',
          borderRadius: '12px 12px 0 0', color: '#fff', marginBottom: 0,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {isAr ? 'تقرير حالة المشروع' : 'Project Status Report'}
              </div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.3 }}>
                {getName(report.title, isAr)}
              </h1>
            </div>
            <span style={{
              fontSize: 11, padding: '4px 12px', borderRadius: 20, fontWeight: 700,
              background: `${sm.color}30`, color: sm.bg === '#f1f5f9' ? '#fff' : sm.bg,
              border: `1px solid ${sm.color}40`,
            }}>
              {isAr ? sm.ar : sm.en}
            </span>
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 20, fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>
            <span>🏢 {getName(report.clientName, isAr)}</span>
            <span>📅 {formatDate(report.generatedAt, isAr)}</span>
            {report.deliveredAt && <span>✓ {isAr ? 'سُلِّم:' : 'Delivered:'} {formatDate(report.deliveredAt, isAr)}</span>}
          </div>
        </div>

        {/* Sections */}
        <div style={{ border: '1px solid var(--color-border, #e2e8f0)', borderTop: 'none', borderRadius: '0 0 12px 12px', overflow: 'hidden' }}>
          {report.sections.map((section, idx) => (
            <ReportSectionRenderer
              key={section.id}
              section={section}
              idx={idx}
              isAr={isAr}
              isReadOnly={isReadOnly}
              isEditing={editingSectionId === section.id}
              editContent={editContent}
              onEditContent={setEditContent}
              onStartEdit={() => startEdit(section)}
              onSaveEdit={saveEdit}
              onCancelEdit={() => setEditingSectionId(null)}
              saving={saving}
              // Live data
              decisions={pendingDecs}
              projects={projects}
              deliverables={deliverables}
              risks={highRisks}
              redProjects={redProjects}
            />
          ))}
        </div>

        {/* Report footer */}
        <div style={{ marginTop: 20, padding: '16px 24px', background: '#f8fafc', borderRadius: 8, fontSize: 11, color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
          <span>{isAr ? 'تم إنشاؤه بواسطة PMO Platform' : 'Generated by PMO Platform'}</span>
          <span>{formatDate(report.generatedAt, isAr)}</span>
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #report-body, #report-body * { visibility: visible; }
          #report-body { position: absolute; inset: 0; }
        }
      `}</style>
    </div>
  );
}

// ─── Section Renderer ─────────────────────────────────────────────────────────

function ReportSectionRenderer({ section, idx, isAr, isReadOnly, isEditing, editContent, onEditContent, onStartEdit, onSaveEdit, onCancelEdit, saving, decisions, projects, deliverables, risks, redProjects }: {
  section:       ReportSection;
  idx:           number;
  isAr:          boolean;
  isReadOnly:    boolean;
  isEditing:     boolean;
  editContent:   string;
  onEditContent: (v: string) => void;
  onStartEdit:   () => void;
  onSaveEdit:    () => void;
  onCancelEdit:  () => void;
  saving:        boolean;
  decisions:     Decision[];
  projects:      Project[];
  deliverables:  Deliverable[];
  risks:         Risk[];
  redProjects:   Project[];
}) {
  const title = isAr ? section.title.ar : section.title.en;
  const isEven = idx % 2 === 0;

  return (
    <div style={{
      padding: '24px 32px',
      borderBottom: '1px solid var(--color-border, #e2e8f0)',
      background: isEven ? '#fff' : '#fafbfc',
    }}>
      {/* Section header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-navy, #0f1f3d)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{
            width: 24, height: 24, borderRadius: '50%',
            background: 'var(--color-navy, #0f1f3d)', color: '#fff',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 11, fontWeight: 800, flexShrink: 0,
          }}>
            {idx + 1}
          </span>
          {title}
        </h2>
        {section.editable && !isReadOnly && !isEditing && (
          <button onClick={onStartEdit} style={{ ...btnSec, padding: '4px 10px', fontSize: 11 }}>
            ✏️ {isAr ? 'تعديل' : 'Edit'}
          </button>
        )}
        {isEditing && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={onSaveEdit} disabled={saving} style={{ ...btnPri, padding: '4px 10px', fontSize: 11 }}>
              {saving ? '...' : (isAr ? 'حفظ' : 'Save')}
            </button>
            <button onClick={onCancelEdit} style={{ ...btnSec, padding: '4px 10px', fontSize: 11 }}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        )}
      </div>

      {/* Section content by type */}
      {section.type === 'decisions_required' && (
        <DecisionsSection decisions={decisions} isAr={isAr} />
      )}
      {section.type === 'executive_summary' && (
        <ExecutiveSummarySection
          content={isEditing ? editContent : (section.content ?? '')}
          isEditing={isEditing}
          onChange={onEditContent}
          isAr={isAr}
        />
      )}
      {section.type === 'project_status' && (
        <ProjectStatusSection projects={projects} redProjects={redProjects} isAr={isAr} />
      )}
      {section.type === 'deliverables_status' && (
        <DeliverablesSection deliverables={deliverables} isAr={isAr} />
      )}
      {section.type === 'upcoming_milestones' && (
        <PlaceholderSection
          icon="🗓"
          title={isAr ? 'المعالم القادمة' : 'Upcoming Milestones'}
          message={isAr
            ? 'سيتم إضافة المعالم الزمنية في الإصدار القادم'
            : 'Milestone tracking will be available in the next release'}
          isAr={isAr}
        />
      )}
      {section.type === 'risks_attention' && (
        <RisksSection risks={risks} isAr={isAr} />
      )}
    </div>
  );
}

// ─── Section sub-components ───────────────────────────────────────────────────

function DecisionsSection({ decisions, isAr }: { decisions: Decision[]; isAr: boolean }) {
  if (decisions.length === 0) return (
    <div style={{ padding: '12px 16px', background: '#f0fdf4', borderRadius: 8, fontSize: 13, color: '#15803d' }}>
      ✓ {isAr ? 'لا توجد قرارات معلقة تتطلب تصرفاً من العميل' : 'No pending decisions require client action'}
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {decisions.map(d => {
        const overdue = d.requiredByDate && new Date(d.requiredByDate as any) < new Date();
        return (
          <div key={d.id} style={{
            padding: '12px 16px', background: overdue ? '#fff5f5' : '#fffbeb',
            border: `1px solid ${overdue ? '#fca5a5' : '#fbbf24'}`,
            borderRadius: 8,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-navy)' }}>{d.title}</span>
              {overdue && <span style={{ fontSize: 10, color: '#dc2626', fontWeight: 700 }}>{isAr ? 'متأخر' : 'OVERDUE'}</span>}
            </div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{d.impact}</div>
          </div>
        );
      })}
    </div>
  );
}

function ExecutiveSummarySection({ content, isEditing, onChange, isAr }: {
  content: string; isEditing: boolean; onChange: (v: string) => void; isAr: boolean;
}) {
  if (isEditing) return (
    <textarea
      value={content}
      onChange={e => onChange(e.target.value)}
      rows={8}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        width: '100%', padding: '12px 14px', fontSize: 13, lineHeight: 1.7,
        border: '1px solid var(--color-gold, #c9983a)', borderRadius: 8,
        resize: 'vertical', outline: 'none', boxSizing: 'border-box',
        background: '#fffbeb',
      }}
      placeholder={isAr ? 'اكتب الملخص التنفيذي هنا...' : 'Write the executive summary here...'}
      autoFocus
    />
  );
  return content ? (
    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.8, color: '#374151', whiteSpace: 'pre-wrap' }}>
      {content}
    </p>
  ) : (
    <p style={{ margin: 0, fontSize: 13, color: '#94a3b8', fontStyle: 'italic' }}>
      {isAr ? 'لم يُكتب ملخص تنفيذي بعد — اضغط تعديل لإضافته' : 'No executive summary yet — click Edit to add one'}
    </p>
  );
}

function ProjectStatusSection({ projects, redProjects, isAr }: {
  projects: Project[]; redProjects: Project[]; isAr: boolean;
}) {
  if (projects.length === 0) return (
    <p style={{ fontSize: 13, color: '#94a3b8' }}>
      {isAr ? 'لا توجد مشاريع مرتبطة بهذا العميل' : 'No projects linked to this client'}
    </p>
  );

  const STATUS_AR: Record<string, string> = {
    active: 'نشط', planned: 'مخطط', on_hold: 'في الانتظار', delayed: 'متأخر', completed: 'مكتمل',
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {projects.map(p => {
        const rag = RAG_META[p.ragStatus ?? 'green'];
        const pct = p.progressPercentage ?? 0;
        const statusLabel = isAr ? (STATUS_AR[p.status] ?? p.status) : p.status;
        const name = typeof p.name === 'string' ? p.name : (isAr ? p.name.ar : p.name.en);

        return (
          <div key={p.id} style={{
            padding: '14px 16px', background: '#fff',
            border: `1px solid ${p.ragStatus === 'red' ? '#fca5a5' : 'var(--color-border, #e2e8f0)'}`,
            borderInlineStart: `4px solid ${rag.color}`,
            borderRadius: 8,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 16 }}>{rag.dot}</span>
                  <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-navy)' }}>{name}</span>
                  <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: '#f1f5f9', color: '#475569' }}>
                    {statusLabel}
                  </span>
                </div>
                {/* BR-R04: Red projects must show ragReason */}
                {p.ragStatus === 'red' && p.ragReason && (
                  <div style={{ fontSize: 11, color: '#dc2626', padding: '4px 8px', background: '#fee2e2', borderRadius: 4, marginBottom: 4 }}>
                    ⚠️ {p.ragReason}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'end', flexShrink: 0 }}>
                <div style={{
                  fontSize: 18, fontWeight: 800,
                  color: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                }}>
                  {pct}%
                </div>
              </div>
            </div>
            {/* Progress bar */}
            <div style={{ height: 4, background: '#e2e8f4', borderRadius: 2, overflow: 'hidden', marginTop: 6 }}>
              <div style={{
                height: '100%', borderRadius: 2,
                background: pct >= 70 ? '#15803d' : pct >= 40 ? '#d97706' : '#dc2626',
                width: `${pct}%`,
              }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DeliverablesSection({ deliverables, isAr }: { deliverables: Deliverable[]; isAr: boolean }) {
  if (deliverables.length === 0) return (
    <p style={{ fontSize: 13, color: '#94a3b8' }}>
      {isAr ? 'لا توجد تسليمات مسجلة' : 'No deliverables registered'}
    </p>
  );

  const STATUS_LABEL_AR: Record<string, string> = {
    defined: 'محدد', in_progress: 'قيد التنفيذ', ready_for_review: 'جاهز للمراجعة',
    under_client_review: 'مراجعة العميل', accepted: 'مقبول', rejected: 'مرفوض',
  };
  const STATUS_COLOR: Record<string, string> = {
    defined: '#475569', in_progress: '#1d4ed8', ready_for_review: '#d97706',
    under_client_review: '#7c3aed', accepted: '#15803d', rejected: '#dc2626',
  };

  const accepted = deliverables.filter(d => d.status === 'accepted').length;
  const pending  = deliverables.filter(d => !['accepted', 'rejected'].includes(d.status)).length;

  return (
    <div>
      {/* Summary */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 12, fontSize: 12 }}>
        <span style={{ color: '#15803d', fontWeight: 600 }}>✓ {accepted} {isAr ? 'مقبول' : 'Accepted'}</span>
        <span style={{ color: '#d97706', fontWeight: 600 }}>⏳ {pending} {isAr ? 'جارٍ' : 'In Progress'}</span>
        <span style={{ color: '#94a3b8' }}>{isAr ? 'الإجمالي:' : 'Total:'} {deliverables.length}</span>
      </div>

      <div style={{ display: 'grid', gap: 6 }}>
        {deliverables.slice(0, 8).map(d => (
          <div key={d.id} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '8px 12px',
            background: d.status === 'accepted' ? '#f0fdf4' : '#fff',
            border: '1px solid var(--color-border, #e2e8f0)', borderRadius: 6, fontSize: 12,
          }}>
            <span style={{ color: 'var(--color-navy)' }}>
              {getName(d.name, isAr)}
            </span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
              {d.dueDate && (
                <span style={{ color: '#94a3b8', fontSize: 10 }}>
                  📅 {new Date(d.dueDate).toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { day: 'numeric', month: 'short' })}
                </span>
              )}
              <span style={{
                fontSize: 10, padding: '1px 6px', borderRadius: 10, fontWeight: 600,
                color: STATUS_COLOR[d.status] ?? '#64748b',
                background: `${STATUS_COLOR[d.status] ?? '#64748b'}15`,
              }}>
                {isAr ? (STATUS_LABEL_AR[d.status] ?? d.status) : d.status.replace('_', ' ')}
              </span>
              {d.version > 1 && (
                <span style={{ fontSize: 9, color: '#94a3b8' }}>v{d.version}</span>
              )}
            </div>
          </div>
        ))}
        {deliverables.length > 8 && (
          <p style={{ fontSize: 11, color: '#94a3b8', margin: '4px 0 0', textAlign: 'center' }}>
            {isAr ? `+ ${deliverables.length - 8} تسليمات أخرى` : `+ ${deliverables.length - 8} more deliverables`}
          </p>
        )}
      </div>
    </div>
  );
}

function RisksSection({ risks, isAr }: { risks: Risk[]; isAr: boolean }) {
  if (risks.length === 0) return (
    <div style={{ padding: '12px 16px', background: '#f0fdf4', borderRadius: 8, fontSize: 13, color: '#15803d' }}>
      ✓ {isAr ? 'لا توجد مخاطر عالية أو حرجة في الوقت الحالي' : 'No high or critical risks at this time'}
    </div>
  );
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {risks.slice(0, 5).map(r => {
        const desc = r.description
          ? (typeof r.description === 'string' ? r.description : (isAr ? r.description.ar : r.description.en))
          : r.title ?? '—';
        const levelColor = r.riskLevel === 'critical' ? '#dc2626' : '#ea580c';
        return (
          <div key={r.id} style={{
            padding: '10px 14px', background: '#fff5f5',
            border: '1px solid #fca5a5', borderRadius: 8, fontSize: 12,
          }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span style={{
                padding: '1px 7px', borderRadius: 4, fontSize: 10, fontWeight: 700,
                background: levelColor, color: '#fff', flexShrink: 0,
              }}>
                {(r.riskLevel ?? 'high').toUpperCase()}
              </span>
              <span style={{ color: '#374151', lineHeight: 1.5 }}>{desc}</span>
            </div>
            {r.mitigation && (
              <div style={{ marginTop: 5, fontSize: 11, color: '#64748b' }}>
                {isAr ? '↳ التخفيف:' : '↳ Mitigation:'}
                {' '}
                {typeof r.mitigation === 'string' ? r.mitigation : (isAr ? r.mitigation.ar : r.mitigation.en)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PlaceholderSection({ icon, title, message, isAr }: {
  icon: string; title: string; message: string; isAr: boolean;
}) {
  return (
    <div style={{
      padding: '20px', textAlign: 'center', background: '#f8fafc',
      borderRadius: 8, border: '1px dashed var(--color-border)',
    }}>
      <span style={{ fontSize: 24 }}>{icon}</span>
      <p style={{ margin: '8px 0 0', fontSize: 12, color: '#94a3b8' }}>{message}</p>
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

// ─── Styles ───────────────────────────────────────────────────────────────────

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
