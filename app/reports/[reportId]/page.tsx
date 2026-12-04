'use client';

/**
 * Report detail — UI v2. Sections as cards, print-friendly, with a
 * planned-vs-actual budget compare slider (ref 11) when the projects carry
 * both numbers. See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Printer, Send, BadgeCheck, Undo2, Truck, Eye, Lock, Pencil, Save, X, Building2, CalendarDays, CheckCircle2,
  TriangleAlert, CalendarClock, Gavel, PackageCheck, FolderKanban, ShieldAlert, FileText,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  getReport, updateSectionContent, submitForPMOApproval,
  approveReport, deliverReport, acknowledgeReport, returnToDraft,
} from '@/lib/services/reportService';
import { getClient } from '@/lib/services/clientService';
import { getProjectsByClient } from '@/lib/services/projectService';
import { getDeliverablesByProject } from '@/lib/services/deliverableService';
import {
  collection, getDocs, query, where, orderBy,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import type {
  Report, ReportSection,
  Client, Project, Deliverable, Decision, Risk,
} from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  Breadcrumbs, Button, Card, Chip, StatusChip, Stagger, Rise, Alert, Textarea, ErrorState, PageSkeleton,
  StatStrip, SplitProgress, CompareSlider, Legend, HeroChip,
  REPORT_STATUS, RAG, PROJECT_STATUS, DELIVERABLE_STATUS, PRIORITY, C,
  tx, fmtDate, fmtBudget, fmtNum, cn, motion, EASE, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'التقرير', en: 'Report' };

export default function ReportViewPage() {
  const params   = useParams();
  const router   = useRouter();
  const { user, profile, isLoading, locale } = useAuth();
  const reportId = params.reportId as string;
  const lang: Lang = locale;
  const isAr     = lang === 'ar';

  const [report,       setReport]       = useState<Report | null>(null);
  const [client,       setClient]       = useState<Client | null>(null);
  const [projects,     setProjects]     = useState<Project[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [decisions,    setDecisions]    = useState<Decision[]>([]);
  const [risks,        setRisks]        = useState<Risk[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [saving,       setSaving]       = useState(false);
  const [actionError,  setActionError]  = useState('');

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

  const ready = !isLoading && !loading;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {!ready && <PageSkeleton kpis={0} panels={2} />}

      {ready && (error || !report) && (
        <div className="space-y-4">
          <ErrorState lang={lang} message={error || (isAr ? 'لم يُعثر على التقرير' : 'Report not found')} onRetry={load} />
          <Button variant="secondary" onClick={() => router.push('/reports')}>{isAr ? 'العودة إلى التقارير' : 'Back to reports'}</Button>
        </div>
      )}

      {ready && !error && report && (() => {
        const isReadOnly  = report.status === 'delivered' || report.status === 'acknowledged';
        const pendingDecs = decisions.filter(d => d.status === 'pending');
        const redProjects = projects.filter(p => p.ragStatus === 'red');
        const highRisks   = risks.filter(r => r.riskLevel === 'critical' || r.riskLevel === 'high');

        return (
          <>
            {/* Action bar (not printed) */}
            <Rise className="flex flex-wrap items-center justify-between gap-3 mb-5 print:hidden">
              <Breadcrumbs items={[
                { label: isAr ? 'التقارير' : 'Reports', href: '/reports' },
                ...(client ? [{ label: tx(client.name, lang), href: `/clients/${report.clientId}` }] : []),
                { label: tx(report.title, lang) || (isAr ? 'التقرير' : 'Report') },
              ]} />
              <div className="flex flex-wrap items-center gap-2">
                {report.status === 'draft' && (
                  <Button loading={saving} icon={<Send className="size-4" />}
                    onClick={() => doAction(() => submitForPMOApproval(profile!.orgId, reportId, user!.uid))}>
                    {isAr ? 'تقديم للاعتماد' : 'Submit for approval'}
                  </Button>
                )}
                {report.status === 'pending_pmo_approval' && (
                  <>
                    <Button loading={saving} icon={<BadgeCheck className="size-4" />}
                      onClick={() => doAction(() => approveReport(profile!.orgId, reportId, user!.uid))}>
                      {isAr ? 'اعتماد' : 'Approve'}
                    </Button>
                    <Button variant="secondary" disabled={saving} icon={<Undo2 className="size-4" />}
                      onClick={() => doAction(() => returnToDraft(profile!.orgId, reportId, user!.uid))}>
                      {isAr ? 'إعادة إلى المسودة' : 'Return to draft'}
                    </Button>
                  </>
                )}
                {report.status === 'pending_pmo_approval' && report.approvedBy && (
                  <Button variant="accent" loading={saving} icon={<Truck className="size-4" />}
                    onClick={() => doAction(() => deliverReport(profile!.orgId, reportId, user!.uid, report))}>
                    {isAr ? 'تسليم للعميل' : 'Deliver to client'}
                  </Button>
                )}
                {report.status === 'delivered' && (
                  <Button loading={saving} icon={<Eye className="size-4" />}
                    onClick={() => doAction(() => acknowledgeReport(profile!.orgId, reportId, user!.uid))}>
                    {isAr ? 'تأكيد الاطلاع' : 'Mark acknowledged'}
                  </Button>
                )}
                <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>{isAr ? 'طباعة' : 'Print'}</Button>
              </div>
            </Rise>

            {actionError && <Alert tone="bad" className="mb-4 print:hidden">{actionError}</Alert>}

            {isReadOnly && (
              <Alert tone="info" icon={<Lock className="size-4" />} className="mb-4 print:hidden">
                {isAr ? 'تم تسليم هذا التقرير، وهو متاح للقراءة فقط.' : 'This report has been delivered and is read only.'}
              </Alert>
            )}

            {/* ═══ Report body (print-friendly) ═══ */}
            <div id="report-body" className="max-w-4xl mx-auto">
              <Rise>
                <section className="relative overflow-hidden rounded-card texture-night text-white px-6 sm:px-8 py-7 mb-4 shadow-lift print:shadow-none">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-white/55 mb-1.5">{isAr ? 'تقرير حالة المشروع' : 'Project status report'}</div>
                      <h1 className="text-[24px] sm:text-[28px] font-semibold leading-tight">{tx(report.title, lang)}</h1>
                    </div>
                    <span className="inline-flex items-center h-7 px-3 rounded-full bg-white text-night text-[12px] font-medium">{REPORT_STATUS[report.status]?.[lang] ?? report.status}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-5">
                    <HeroChip icon={<Building2 className="size-3.5" />}>{tx(report.clientName, lang)}</HeroChip>
                    <HeroChip icon={<CalendarDays className="size-3.5" />}>{fmtDate(report.generatedAt, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</HeroChip>
                    {report.deliveredAt && <HeroChip icon={<CheckCircle2 className="size-3.5" />}>{isAr ? 'سُلِّم:' : 'Delivered:'} {fmtDate(report.deliveredAt, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</HeroChip>}
                  </div>
                </section>
              </Rise>

              <Stagger className="space-y-4">
                {report.sections.map((section, idx) => (
                  <ReportSectionCard
                    key={section.id}
                    section={section}
                    idx={idx}
                    lang={lang}
                    isReadOnly={isReadOnly}
                    isEditing={editingSectionId === section.id}
                    editContent={editContent}
                    onEditContent={setEditContent}
                    onStartEdit={() => startEdit(section)}
                    onSaveEdit={saveEdit}
                    onCancelEdit={() => setEditingSectionId(null)}
                    saving={saving}
                    decisions={pendingDecs}
                    projects={projects}
                    deliverables={deliverables}
                    risks={highRisks}
                    redProjects={redProjects}
                  />
                ))}
              </Stagger>

              <div className="mt-4 flex justify-between gap-3 rounded-inner bg-surface-2 px-5 py-3 text-[11.5px] text-ink-3">
                <span>{isAr ? 'أُنشئ بواسطة نسق PMO' : 'Generated by Nasaq PMO'}</span>
                <span className="num">{fmtDate(report.generatedAt, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </div>
            </div>

            {/* Print: only the report body */}
            <style>{`
              @media print {
                body * { visibility: hidden; }
                #report-body, #report-body * { visibility: visible; }
                #report-body { position: absolute; inset: 0; max-width: none; }
              }
            `}</style>
          </>
        );
      })()}
    </AppShell>
  );
}

// ─── Section card ────────────────────────────────────────────────────────────

const SECTION_ICON: Record<string, React.ReactNode> = {
  executive_summary:   <FileText className="size-4" />,
  decisions_required:  <Gavel className="size-4" />,
  project_status:      <FolderKanban className="size-4" />,
  deliverables_status: <PackageCheck className="size-4" />,
  upcoming_milestones: <CalendarClock className="size-4" />,
  risks_attention:     <ShieldAlert className="size-4" />,
};

function ReportSectionCard({ section, idx, lang, isReadOnly, isEditing, editContent, onEditContent, onStartEdit, onSaveEdit, onCancelEdit, saving, decisions, projects, deliverables, risks, redProjects }: {
  section:       ReportSection;
  idx:           number;
  lang:          Lang;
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
  const isAr = lang === 'ar';
  return (
    <Rise>
      <Card className="print:shadow-none print:break-inside-avoid">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span className="num grid place-items-center size-7 rounded-full bg-night text-white text-[12px] shrink-0">{idx + 1}</span>
            <span className="text-ink-3">{SECTION_ICON[section.type]}</span>
            {tx(section.title, lang)}
          </h2>
          {section.editable && !isReadOnly && !isEditing && (
            <Button size="sm" variant="secondary" icon={<Pencil className="size-3" />} onClick={onStartEdit} className="print:hidden">{isAr ? 'تعديل' : 'Edit'}</Button>
          )}
          {isEditing && (
            <div className="flex gap-1.5 print:hidden">
              <Button size="sm" loading={saving} icon={<Save className="size-3" />} onClick={onSaveEdit}>{isAr ? 'حفظ' : 'Save'}</Button>
              <Button size="sm" variant="ghost" icon={<X className="size-3" />} onClick={onCancelEdit}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
            </div>
          )}
        </div>

        {section.type === 'decisions_required' && <DecisionsSection decisions={decisions} lang={lang} />}
        {section.type === 'executive_summary' && (
          <ExecutiveSummarySection content={isEditing ? editContent : (section.content ?? '')} isEditing={isEditing} onChange={onEditContent} lang={lang} />
        )}
        {section.type === 'project_status' && <ProjectStatusSection projects={projects} redProjects={redProjects} lang={lang} />}
        {section.type === 'deliverables_status' && <DeliverablesSection deliverables={deliverables} lang={lang} />}
        {section.type === 'upcoming_milestones' && (
          <div className="rounded-inner border border-dashed border-line-strong bg-surface-2 px-5 py-6 text-center">
            <CalendarClock className="size-6 mx-auto text-ink-3" />
            <p className="text-[12.5px] text-ink-3 mt-2">
              {isAr ? 'ستتوفر متابعة المعالم الزمنية في الإصدار القادم.' : 'Milestone tracking will be available in the next release.'}
            </p>
          </div>
        )}
        {section.type === 'risks_attention' && <RisksSection risks={risks} lang={lang} />}
      </Card>
    </Rise>
  );
}

// ─── Section bodies ──────────────────────────────────────────────────────────

function OkNote({ children }: { children: React.ReactNode }) {
  return <Alert tone="ok" icon={<CheckCircle2 className="size-4" />}>{children}</Alert>;
}

function DecisionsSection({ decisions, lang }: { decisions: Decision[]; lang: Lang }) {
  const isAr = lang === 'ar';
  if (decisions.length === 0) return <OkNote>{isAr ? 'لا توجد قرارات معلقة تتطلب إجراءً من العميل.' : 'No pending decisions require client action.'}</OkNote>;
  return (
    <div className="space-y-2">
      {decisions.map(d => {
        const overdue = d.requiredByDate && new Date(d.requiredByDate as unknown as string) < new Date();
        return (
          <div key={d.id} className={cn('rounded-inner border px-4 py-3', overdue ? 'bg-bad/5 border-bad/25' : 'bg-warn/5 border-warn/25')}>
            <div className="flex items-start justify-between gap-3">
              <span className="font-medium text-[13.5px]">{d.title}</span>
              {overdue && <Chip tone="bad" size="xs">{isAr ? 'متأخر' : 'Overdue'}</Chip>}
            </div>
            {d.impact && <div className="text-[12px] text-ink-3 mt-1">{d.impact}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ExecutiveSummarySection({ content, isEditing, onChange, lang }: {
  content: string; isEditing: boolean; onChange: (v: string) => void; lang: Lang;
}) {
  const isAr = lang === 'ar';
  if (isEditing) return (
    <Textarea value={content} onChange={e => onChange(e.target.value)} rows={8} dir={isAr ? 'rtl' : 'ltr'} autoFocus
      className="bg-accent/10 border-brand/40"
      placeholder={isAr ? 'اكتب الملخص التنفيذي هنا…' : 'Write the executive summary here…'} />
  );
  return content
    ? <p className="text-[13.5px] leading-[1.9] text-ink-2 whitespace-pre-wrap">{content}</p>
    : <p className="text-[13px] text-ink-3">{isAr ? 'لم يُكتب ملخص تنفيذي بعد. اضغط «تعديل» لإضافته.' : 'No executive summary yet. Click Edit to add one.'}</p>;
}

function ProjectStatusSection({ projects, redProjects, lang }: { projects: Project[]; redProjects: Project[]; lang: Lang }) {
  const isAr = lang === 'ar';
  if (projects.length === 0) return <p className="text-[13px] text-ink-3">{isAr ? 'لا توجد مشاريع مرتبطة بهذا العميل.' : 'No projects linked to this client.'}</p>;

  const avg = Math.round(projects.reduce((s, p) => s + (p.progressPercentage ?? 0), 0) / projects.length);
  // Planned vs actual: only projects that carry both numbers
  const costed = projects.filter(p => (p.budget ?? 0) > 0 && typeof p.actualCost === 'number');

  return (
    <div className="space-y-4">
      <StatStrip items={[
        { label: isAr ? 'المشاريع' : 'Projects', value: fmtNum(projects.length, lang) },
        { label: isAr ? 'متوسط الإنجاز' : 'Avg. progress', value: `${fmtNum(avg, lang)}%` },
        { label: isAr ? 'متعثرة' : 'Off track', value: <span className={cn(redProjects.length > 0 && 'text-bad')}>{fmtNum(redProjects.length, lang)}</span> },
      ]} />

      <div className="space-y-2.5">
        {projects.map(p => {
          const pct = p.progressPercentage ?? 0;
          const bar = p.ragStatus === 'red' ? 'bg-bad' : p.ragStatus === 'amber' ? 'bg-warn' : 'bg-ok';
          return (
            <div key={p.id} className={cn('rounded-inner border bg-surface-2 px-4 py-3 border-s-4', p.ragStatus === 'red' ? 'border-bad/30 border-s-bad' : p.ragStatus === 'amber' ? 'border-line border-s-warn' : 'border-line border-s-ok')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[13.5px]">{tx(p.name, lang)}</span>
                    <StatusChip map={RAG} value={p.ragStatus ?? 'green'} lang={lang} size="xs" />
                    <StatusChip map={PROJECT_STATUS} value={p.status} lang={lang} size="xs" dot={false} />
                  </div>
                  {/* BR-R04: Red projects must show ragReason */}
                  {p.ragStatus === 'red' && p.ragReason && (
                    <div className="flex items-start gap-1.5 text-[12px] text-bad mt-1.5"><TriangleAlert className="size-3.5 mt-0.5 shrink-0" />{p.ragReason}</div>
                  )}
                </div>
                <span className={cn('num text-[20px] font-light leading-none shrink-0', pct >= 70 ? 'text-ok' : pct >= 40 ? 'text-warn' : 'text-bad')}>{fmtNum(pct, lang)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden mt-2.5">
                <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, pct)}%` }} transition={{ duration: 0.8, ease: EASE }} className={cn('h-full rounded-full', bar)} />
              </div>
            </div>
          );
        })}
      </div>

      {costed.length > 0 && <BudgetCompare projects={costed} lang={lang} />}
    </div>
  );
}

/** Baseline (planned budget) vs current (actual cost), ref 11 before/after */
function BudgetCompare({ projects, lang }: { projects: Project[]; lang: Lang }) {
  const isAr = lang === 'ar';
  const rows = projects.slice(0, 5);
  const max = Math.max(1, ...rows.map(p => Math.max(p.budget ?? 0, p.actualCost ?? 0)));
  const totalBudget = rows.reduce((s, p) => s + (p.budget ?? 0), 0);
  const totalActual = rows.reduce((s, p) => s + (p.actualCost ?? 0), 0);
  const panel = (kind: 'planned' | 'actual') => (
    <div dir={isAr ? 'rtl' : 'ltr'} className={cn('h-full w-full px-5 pt-12 pb-4 flex flex-col justify-center gap-2.5', kind === 'planned' ? 'bg-surface-2' : 'bg-brand-soft')}>
      {rows.map(p => {
        const v = kind === 'planned' ? (p.budget ?? 0) : (p.actualCost ?? 0);
        return (
          <div key={p.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[11.5px]">
            <span className="truncate text-ink-2">{tx(p.name, lang)}</span>
            <span className="h-2.5 rounded-full bg-surface-3 overflow-hidden">
              <span className={cn('block h-full rounded-full', kind === 'planned' ? 'bg-ink-3/60' : 'bg-brand')} style={{ width: `${(v / max) * 100}%` }} />
            </span>
            <span className="num text-ink font-medium w-16 text-end">{fmtBudget(v, lang)}</span>
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="rounded-inner border border-line p-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-[13.5px] font-semibold">{isAr ? 'الميزانية المخططة مقابل التكلفة الفعلية' : 'Planned budget vs actual cost'}</div>
        <Legend items={[{ label: isAr ? 'المخطط' : 'Planned', color: 'rgb(var(--ink-3) / .6)' }, { label: isAr ? 'الفعلي' : 'Actual', color: C.brand }]} />
      </div>
      <CompareSlider height={Math.max(200, 70 + rows.length * 32)}
        beforeLabel={isAr ? 'المخطط' : 'Planned'} afterLabel={isAr ? 'الفعلي' : 'Actual'}
        before={panel('planned')} after={panel('actual')} />
      <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3 text-[12px] text-ink-3">
        <span>{isAr ? 'إجمالي المخطط:' : 'Total planned:'} <span className="num text-ink font-medium">{fmtBudget(totalBudget, lang)}</span></span>
        <span>{isAr ? 'إجمالي الفعلي:' : 'Total actual:'} <span className={cn('num font-medium', totalActual > totalBudget ? 'text-bad' : 'text-ink')}>{fmtBudget(totalActual, lang)}</span></span>
      </div>
    </div>
  );
}

function DeliverablesSection({ deliverables, lang }: { deliverables: Deliverable[]; lang: Lang }) {
  const isAr = lang === 'ar';
  if (deliverables.length === 0) return <p className="text-[13px] text-ink-3">{isAr ? 'لا توجد تسليمات مسجلة.' : 'No deliverables registered.'}</p>;

  const accepted = deliverables.filter(d => d.status === 'accepted').length;
  const pending  = deliverables.filter(d => !['accepted', 'rejected'].includes(d.status)).length;

  return (
    <div className="space-y-4">
      <SplitProgress
        a={{ label: isAr ? 'مقبولة' : 'Accepted', value: accepted }}
        b={{ label: isAr ? 'قيد العمل' : 'In progress', value: pending }} />
      <div className="text-[12px] text-ink-3">{isAr ? 'الإجمالي:' : 'Total:'} <span className="num text-ink font-medium">{fmtNum(deliverables.length, lang)}</span></div>

      <div className="space-y-1.5">
        {deliverables.slice(0, 8).map(d => (
          <div key={d.id} className={cn('flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2 text-[12.5px]', d.status === 'accepted' ? 'bg-ok/5' : 'bg-surface')}>
            <span className="truncate">{tx(d.name as unknown as { ar: string; en?: string }, lang)}</span>
            <div className="flex items-center gap-2 shrink-0">
              {d.dueDate && <span className="num text-[11px] text-ink-3">{fmtDate(d.dueDate, lang, { day: 'numeric', month: 'short' })}</span>}
              <StatusChip map={DELIVERABLE_STATUS} value={d.status} lang={lang} size="xs" />
              {d.version > 1 && <span className="num text-[10.5px] text-ink-3">v{d.version}</span>}
            </div>
          </div>
        ))}
        {deliverables.length > 8 && (
          <p className="text-[11.5px] text-ink-3 text-center pt-1">
            {isAr ? `و${fmtNum(deliverables.length - 8, lang)} تسليمات أخرى` : `+ ${deliverables.length - 8} more deliverables`}
          </p>
        )}
      </div>
    </div>
  );
}

function RisksSection({ risks, lang }: { risks: Risk[]; lang: Lang }) {
  const isAr = lang === 'ar';
  if (risks.length === 0) return <OkNote>{isAr ? 'لا توجد مخاطر عالية أو حرجة في الوقت الحالي.' : 'No high or critical risks at this time.'}</OkNote>;
  return (
    <div className="space-y-2">
      {risks.slice(0, 5).map(r => {
        const desc = r.description
          ? (typeof r.description === 'string' ? r.description : tx(r.description, lang))
          : r.title ?? '—';
        return (
          <div key={r.id} className="rounded-inner border border-bad/20 bg-bad/5 px-4 py-3 text-[12.5px]">
            <div className="flex items-start gap-2">
              <StatusChip map={PRIORITY} value={r.riskLevel ?? 'high'} lang={lang} size="xs" />
              <span className="text-ink-2 leading-relaxed">{desc}</span>
            </div>
            {r.mitigation && (
              <div className="mt-1.5 text-[12px] text-ink-3">
                {isAr ? 'إجراء المعالجة:' : 'Mitigation:'}{' '}
                {typeof r.mitigation === 'string' ? r.mitigation : tx(r.mitigation, lang)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

