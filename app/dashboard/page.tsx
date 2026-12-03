'use client';

/**
 * Home — UI v2. Built from refs 1, 2, 3, 7, 10, 13, 14, 15 (docs/ui-v2/references.md).
 * Every number comes from the org's own data; empty sources fall back to empty states.
 */

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus, Upload, FileText, FolderKanban, CircleCheckBig, Activity, AlertOctagon, ShieldAlert, Gavel,
  Inbox, PackageCheck, X, CalendarClock, Sparkles,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { openPalette } from '@/components/shell/useShellData';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  fetchExtendedDashboardData, fetchProjects, fetchRecentAuditLogs, fetchRisks, fetchGates,
} from '@/lib/services/pmoServices';
import { getDeliverables } from '@/lib/services/deliverableService';
import { getDecisions } from '@/lib/services/decisionService';
import { getActionItems, updateActionItemStatus } from '@/lib/services/actionItemService';
import { listUniversityEntities } from '@/lib/services/organizationService';
import type {
  ExtendedDashboardData, Project, AuditLog, Risk, GovernanceGate, Deliverable, Decision, ActionItem, UniversityEntity,
} from '@/lib/types';
import {
  Card, CardHead, Chip, Button, Stagger, Rise, KpiCard, HeadlineStats, DateChip, PageSkeleton, ErrorState,
  PillBars, Gauge, Legend, GlowTile, BriefCard, ApprovalCard, Agenda, Checklist, NextUpCard, QuickActions,
  EntityMap, BudgetCard, SplitProgress, AgentCard, Feed, AskBar, HeroBanner, StatusChip, CountUp,
  PROJECT_STATUS, RAG, DELIVERABLE_STATUS, C, tx, toDate, fmtNum, fmtBudget, relDays, daysUntil, cn, useLoad,
  type AgendaItem, type MapNode, type FeedItem, type Lang,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'الرئيسية', en: 'Home' };

interface Bundle {
  ext: ExtendedDashboardData | null;
  projects: Project[];
  logs: AuditLog[];
  risks: Risk[];
  gates: GovernanceGate[];
  deliverables: Deliverable[];
  decisions: Decision[];
  actions: ActionItem[];
  entities: UniversityEntity[];
}

async function loadAll(orgId: string): Promise<Bundle> {
  const r = await Promise.allSettled([
    fetchExtendedDashboardData(orgId), fetchProjects(orgId), fetchRecentAuditLogs(orgId, 200), fetchRisks(orgId),
    fetchGates(orgId), getDeliverables(orgId), getDecisions(orgId), getActionItems(orgId), listUniversityEntities(orgId),
  ]);
  const v = <T,>(i: number, d: T): T => (r[i].status === 'fulfilled' ? (r[i] as PromiseFulfilledResult<T>).value : d);
  if (r[0].status === 'rejected' && r[1].status === 'rejected') throw (r[1] as PromiseRejectedResult).reason;
  return {
    ext: v(0, null), projects: v(1, []), logs: v(2, []), risks: v(3, []), gates: v(4, []),
    deliverables: v(5, []), decisions: v(6, []), actions: v(7, []), entities: v(8, []),
  };
}

export default function DashboardPage() {
  const { profile, locale, user } = useAuth();
  const lang: Lang = locale;
  const [state, reload] = useLoad(profile?.orgId ? () => loadAll(profile.orgId) : null, [profile?.orgId]);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      {state.status === 'loading' && <PageSkeleton />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <Home data={state.data} lang={lang} name={profile?.displayName ?? ''} orgId={profile?.orgId ?? ''} userId={user?.uid ?? ''} />}
    </AppShell>
  );
}

const WEEKDAYS = { ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };

function Home({ data, lang, name, orgId, userId }: { data: Bundle; lang: Lang; name: string; orgId: string; userId: string }) {
  const router = useRouter();
  const isAr = lang === 'ar';
  const { ext, projects, logs, risks, gates, deliverables, decisions, entities } = data;
  const [actions, setActions] = useState(data.actions);
  const [bannerOff, setBannerOff] = useState(() => { try { return localStorage.getItem('nq_home_banner') === '0'; } catch { return false; } });

  const money = (n: number) => fmtBudget(n, lang);
  const pName = (id?: string) => { const p = projects.find(x => x.id === id); return p ? tx(p.name, lang) : ''; };

  /* ── numbers ── */
  const total = ext?.totalProjects ?? projects.length;
  const active = ext?.activeProjects ?? projects.filter(p => p.status === 'active').length;
  const completed = ext?.completedProjects ?? projects.filter(p => p.status === 'completed').length;
  const delayed = ext?.delayedProjects ?? projects.filter(p => p.status === 'delayed').length;
  const onHold = ext?.onHoldProjects ?? projects.filter(p => p.status === 'on_hold').length;
  const planned = projects.filter(p => p.status === 'planned').length;
  const pendingDecisions = decisions.filter(d => d.status === 'pending');
  const overdueDecisions = pendingDecisions.filter(d => (daysUntil(d.requiredByDate) ?? 1) < 0);
  const reviewQueue = deliverables.filter(d => d.status === 'ready_for_review' || d.status === 'under_client_review');
  const openRisks = risks.filter(r => r.status === 'open');
  const criticalOpen = openRisks.filter(r => r.riskLevel === 'critical' || r.riskLevel === 'high');
  const budget = ext?.totalBudgetSAR ?? projects.reduce((s, p) => s + (p.budget ?? 0), 0);
  const spent = ext?.totalActualCostSAR ?? projects.reduce((s, p) => s + (p.actualCost ?? 0), 0);
  const burn = budget > 0 ? Math.round((spent / budget) * 100) : 0;
  const health = Math.round(ext?.portfolioHealthScore ?? 0);

  /* ── greeting (refs 7, 10, 15) ── */
  const h = new Date().getHours();
  const hello = isAr ? (h < 12 ? 'صباح الخير' : 'مساء الخير') : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = name.split(/\s+/)[0] || '';
  const summary = isAr
    ? `لديك ${fmtNum(pendingDecisions.length, lang)} قرارات معلقة · ${fmtNum(reviewQueue.length, lang)} تسليمات بانتظار المراجعة`
    : `${pendingDecisions.length} pending decisions · ${reviewQueue.length} deliverables awaiting review`;

  /* ── brief: the three most pressing things, computed (ref 15) ── */
  const brief = useMemo(() => {
    const out: React.ReactNode[] = [];
    const em = (s: React.ReactNode) => <span className="text-brand dark:text-brand-strong">{s}</span>;
    if (overdueDecisions.length) out.push(isAr ? <>{em(`${fmtNum(overdueDecisions.length, lang)} قرارات`)} تجاوزت موعدها</> : <>{em(`${overdueDecisions.length} decisions`)} are past due</>);
    if (delayed) out.push(isAr ? <>{em(`${fmtNum(delayed, lang)} مشاريع`)} متأخرة عن الخطة</> : <>{em(`${delayed} projects`)} are behind plan</>);
    if (reviewQueue.length) out.push(isAr ? <>{em(`${fmtNum(reviewQueue.length, lang)} تسليمات`)} تنتظر مراجعتك</> : <>{em(`${reviewQueue.length} deliverables`)} wait for your review</>);
    if (criticalOpen.length && out.length < 3) out.push(isAr ? <>{em(`${fmtNum(criticalOpen.length, lang)} مخاطر`)} عالية أو حرجة ما زالت مفتوحة</> : <>{em(`${criticalOpen.length} high or critical risks`)} are still open</>);
    if (!out.length) return isAr ? <>كل شيء على المسار اليوم. {em(`${fmtNum(active, lang)} مشاريع نشطة`)} بدون عوائق مسجّلة.</> : <>All on track today. {em(`${active} active projects`)} with nothing flagged.</>;
    const n = out.slice(0, 3);
    const lead = isAr ? `${['شيء واحد يحتاجك', 'شيئان يحتاجانك', 'ثلاثة أشياء تحتاجك'][n.length - 1]} اليوم: ` : `${['One thing needs', 'Two things need', 'Three things need'][n.length - 1]} you today: `;
    return <>{lead}{n.map((x, i) => <React.Fragment key={i}>{i > 0 && (isAr ? '، و' : i === n.length - 1 ? ', and ' : ', ')}{x}</React.Fragment>)}.</>;
  }, [overdueDecisions.length, delayed, reviewQueue.length, criticalOpen.length, active, isAr, lang]);

  /* ── weekly activity from the audit log, future days hatched (ref 1) ── */
  const week = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const start = new Date(today); start.setDate(today.getDate() - today.getDay());
    const vals = Array(7).fill(0);
    for (const l of logs) {
      const d = toDate(l.timestamp); if (!d) continue;
      const diff = Math.floor((d.getTime() - start.getTime()) / 86400000);
      if (diff >= 0 && diff < 7) vals[diff]++;
    }
    return vals.map((v, i) => ({ label: WEEKDAYS[lang][i], value: v, future: i > today.getDay(), tip: isAr ? `${fmtNum(v, lang)} تحديث` : `${v} updates` }));
  }, [logs, lang, isAr]);
  const todayIdx = new Date().getDay();
  const weekTotal = week.reduce((s, d) => s + d.value, 0);

  /* ── agenda: due in the next 14 days (ref 10) ── */
  const agenda: AgendaItem[] = useMemo(() => {
    const rows: (AgendaItem & { at: number })[] = [];
    const push = (id: string, date: unknown, title: string, meta: string, color: string, href: string) => {
      const d = toDate(date); const n = daysUntil(date);
      if (!d || n == null || n < -3 || n > 14) return;
      rows.push({
        id, at: d.getTime(), title, meta, color, href, current: n === 0,
        time: d.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' }),
        sub: relDays(date, lang),
      });
    };
    projects.forEach(p => p.status !== 'completed' && p.status !== 'cancelled' && push('p' + p.id, p.endDate, tx(p.name, lang), isAr ? 'نهاية المشروع' : 'Project end', C.brand, `/projects/${p.id}`));
    deliverables.forEach(d => d.status !== 'accepted' && push('d' + d.id, d.dueDate, tx(d.name, lang), pName(d.projectId) || (isAr ? 'تسليم' : 'Deliverable'), C.violet, '/deliverables'));
    pendingDecisions.forEach(d => push('c' + d.id, d.requiredByDate, isAr ? d.title : d.titleEn || d.title, isAr ? 'قرار مطلوب' : 'Decision due', C.warn, '/decisions'));
    gates.forEach(g => g.decision === 'pending' && push('g' + g.id, g.reviewDate, tx(g.gateLabel, lang), pName(g.projectId) || (isAr ? 'بوابة حوكمة' : 'Gate review'), C.info, '/governance'));
    return rows.sort((a, b) => a.at - b.at).slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, deliverables, pendingDecisions, gates, lang]);

  /* ── next governance gate (refs 1, 10) ── */
  const nextGate = useMemo(() => gates
    .filter(g => g.decision === 'pending' && toDate(g.reviewDate))
    .sort((a, b) => toDate(a.reviewDate)!.getTime() - toDate(b.reviewDate)!.getTime())
    .find(g => (daysUntil(g.reviewDate) ?? -1) >= 0) ?? null, [gates]);

  /* ── entity map (refs 2, 14, 16) ── */
  const mapNodes: MapNode[] = useMemo(() => {
    const byEntity = new Map<string, Project[]>();
    for (const p of projects) {
      const id = p.requestingEntityId || p.owningDepartmentId || p.organizationEntityId;
      if (!id) continue;
      byEntity.set(id, [...(byEntity.get(id) ?? []), p]);
    }
    return entities.filter(e => e.isActive !== false).map(e => {
      const ps = byEntity.get(e.id) ?? [];
      const bad = ps.filter(p => p.ragStatus === 'red' || p.status === 'delayed').length;
      const watch = ps.filter(p => p.ragStatus === 'amber' || p.status === 'on_hold').length;
      return {
        id: e.id, label: tx(e.name, lang), weight: ps.length, sub: e.code,
        health: ps.length === 0 ? 'none' : bad ? 'bad' : watch ? 'watch' : 'good',
        note: bad ? (isAr ? `${fmtNum(bad, lang)} بحاجة لانتباه` : `${bad} need attention`) : undefined,
        href: '/organization/structure',
      } as MapNode;
    }).filter(n => n.weight > 0 || entities.length <= 12).slice(0, 14);
  }, [entities, projects, lang, isAr]);

  /* ── Nasaq agents (ref 15) ── */
  const linked = projects.filter(p => (p as Project & { nasaq?: unknown }).nasaq) as (Project & { nasaq: { stage?: string; awaitingApproval?: string[]; progressPct?: number } })[];

  /* ── feed (ref 13) ── */
  const feed: FeedItem[] = logs.slice(0, 6).map(l => {
    const d = toDate(l.timestamp);
    const verb: Record<string, [string, string]> = { create: ['أنشأ', 'created'], update: ['حدّث', 'updated'], delete: ['حذف', 'deleted'], approve: ['اعتمد', 'approved'], reject: ['رفض', 'rejected'], login: ['سجّل الدخول', 'signed in'] };
    const [va, ve] = verb[l.action as string] ?? [String(l.action), String(l.action)];
    return {
      id: l.id,
      when: d ? d.toLocaleTimeString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '',
      whenSub: d ? d.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' }) : '',
      title: `${l.userDisplayName || l.userEmail || (isAr ? 'مستخدم' : 'A user')} ${isAr ? va : ve}`,
      tags: <Chip size="xs" tone="neutral">{String(l.entity ?? '')}</Chip>,
    };
  });

  const myActions = actions.filter(a => a.status !== 'cancelled').slice(0, 6);
  const toggleAction = async (id: string, done: boolean) => {
    const prev = actions;
    setActions(a => a.map(x => (x.id === id ? { ...x, status: (done ? 'done' : 'open') as ActionItem['status'] } : x)));
    try { await updateActionItemStatus(orgId, id, userId, done ? 'done' : 'open'); } catch { setActions(prev); }
  };

  const atRisk = (ext?.atRiskProjects ?? []).slice(0, 5);
  const delivAccepted = deliverables.filter(d => d.status === 'accepted').length;

  return (
    <div className="space-y-4">
      {/* A — hero banner (ref 3) */}
      {!bannerOff && (
        <div className="relative">
          <HeroBanner
            title={isAr ? 'نسق PMO يربط الهدف بالأثر' : 'Nasaq PMO links goals to impact'}
            highlight={isAr ? 'بالأثر' : 'impact'}
            body={isAr ? 'اربط مشاريعك بمحرك نسق ليتولى الوكلاء التنفيذ، وتعود النتائج هنا للمراجعة والاعتماد.' : 'Link projects to the Nasaq engine; agents execute and results come back here for review.'}
            action={<Button variant="dark" href="/projects" icon={<Sparkles className="size-4" />}>{isAr ? 'اختر مشروعًا للربط' : 'Pick a project to link'}</Button>}
          />
          <button type="button" aria-label="dismiss" onClick={() => { setBannerOff(true); try { localStorage.setItem('nq_home_banner', '0'); } catch { /* ignore */ } }}
            className="absolute top-3 end-3 grid place-items-center size-8 rounded-full bg-white/60 hover:bg-white text-night/70 transition-colors"><X className="size-4" /></button>
        </div>
      )}

      {/* B — greeting + headline numbers (refs 1, 7, 10) */}
      <Stagger className="flex flex-wrap items-end justify-between gap-5 pt-2">
        <Rise>
          <div className="flex flex-wrap items-center gap-2 mb-2"><DateChip lang={lang} /></div>
          <h1 className="text-[32px] sm:text-[38px] font-semibold tracking-tight leading-tight">{hello}{first && (isAr ? `، ${first}` : `, ${first}`)}</h1>
          <p className="text-ink-3 mt-1">{summary}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button href="/projects/new" icon={<Plus className="size-4" />}>{isAr ? 'مشروع جديد' : 'New project'}</Button>
            <Button variant="secondary" href="/projects/import" icon={<Upload className="size-4" />}>{isAr ? 'استيراد بيانات' : 'Import data'}</Button>
            <Button variant="dark" href="/reports" icon={<FileText className="size-4" />}>{isAr ? 'تقرير جديد' : 'New report'}</Button>
          </div>
        </Rise>
        <Rise>
          <HeadlineStats items={[
            { label: isAr ? 'عملاء نشطون' : 'Active clients', value: ext?.activeClients ?? 0 },
            { label: isAr ? 'مشاريع' : 'Projects', value: total },
            { label: isAr ? 'قرارات معلقة' : 'Pending decisions', value: pendingDecisions.length, badge: overdueDecisions.length ? <Chip tone="bad" size="xs">{fmtNum(overdueDecisions.length, lang)}</Chip> : undefined },
          ]} />
        </Rise>
      </Stagger>

      {/* C — brief + approvals (ref 15) */}
      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <BriefCard lang={lang} lines={brief} onAsk={() => openPalette()}
            chips={[
              { label: isAr ? 'ما المتعثر؟' : 'What is blocked?', href: '/projects?rag=red' },
              { label: isAr ? 'القرارات المعلقة' : 'Pending decisions', href: '/decisions' },
              { label: isAr ? 'التقرير الأسبوعي' : 'Weekly report', href: '/reports' },
            ]} />
        </div>
        <div className="xl:col-span-5">
          <ApprovalCard lang={lang} total={reviewQueue.length} href="/deliverables"
            items={reviewQueue.slice(0, 4).map(d => ({
              id: d.id, title: tx(d.name, lang), href: '/deliverables',
              meta: [pName(d.projectId), d.dueDate ? relDays(d.dueDate, lang) : ''].filter(Boolean).join(' · '),
              tag: DELIVERABLE_STATUS[d.status]?.[lang],
            }))} />
        </div>
      </Stagger>

      {/* D — KPIs (refs 1, 17, 18) */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="feature" label={isAr ? 'إجمالي المشاريع' : 'Total projects'} value={total} href="/projects" icon={<FolderKanban className="size-4" />}
          hint={isAr ? `منها ${fmtNum(planned, lang)} مخطط` : `incl. ${planned} planned`} />
        <KpiCard label={isAr ? 'مكتملة' : 'Completed'} value={completed} href="/projects?status=completed" icon={<CircleCheckBig className="size-4" />}
          hint={total ? (isAr ? `${fmtNum(Math.round((completed / total) * 100), lang)}% من المحفظة` : `${Math.round((completed / total) * 100)}% of portfolio`) : undefined} />
        <KpiCard label={isAr ? 'نشطة' : 'Running'} value={active} href="/projects?status=active" icon={<Activity className="size-4" />}
          hint={isAr ? `${fmtNum(onHold, lang)} موقوفة مؤقتًا` : `${onHold} on hold`} />
        <KpiCard label={isAr ? 'متأخرة' : 'Delayed'} value={delayed} href="/projects?status=delayed" icon={<AlertOctagon className="size-4" />}
          hint={isAr ? 'تحتاج خطة تعافٍ' : 'need a recovery plan'} />
      </Stagger>

      {/* E — activity, progress, glow tiles (refs 1, 15) */}
      <Stagger className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-4">
        <Rise className="xl:col-span-5">
          <Card className="h-full">
            <CardHead title={isAr ? 'نشاط الأسبوع' : 'This week'} subtitle={isAr ? `${fmtNum(weekTotal, lang)} تحديثًا في سجل التغييرات` : `${weekTotal} changes in the audit log`} />
            <PillBars data={week} highlight={todayIdx} height={170} />
          </Card>
        </Rise>
        <Rise className="xl:col-span-4">
          <Card className="h-full flex flex-col">
            <CardHead title={isAr ? 'تقدّم المحفظة' : 'Portfolio progress'} />
            <div className="flex-1 grid place-items-center">
              <Gauge segments={[
                { value: completed, color: C.strong, label: 'done' },
                { value: active + delayed + onHold, color: C.mid, label: 'running' },
                { value: Math.max(planned, total ? 0 : 1), hatch: true, label: 'planned' },
              ]}>
                <span className="num text-[44px] font-light leading-none"><CountUp value={total ? Math.round((completed / total) * 100) : 0} />%</span>
                <span className="text-[12px] text-ink-3 mt-1">{isAr ? 'مشاريع مكتملة' : 'projects completed'}</span>
              </Gauge>
            </div>
            <Legend className="justify-center mt-4" items={[
              { label: isAr ? 'مكتمل' : 'Completed', color: C.strong },
              { label: isAr ? 'جارٍ' : 'In progress', color: C.mid },
              { label: isAr ? 'مخطط' : 'Planned', hatch: true },
            ]} />
          </Card>
        </Rise>
        <div className="xl:col-span-3 grid grid-cols-2 xl:grid-cols-1 gap-4 lg:col-span-2 xl:col-auto">
          <GlowTile label={isAr ? 'صحة المحفظة' : 'Portfolio health'} value={health} tone="green" href="/portfolio"
            status={health >= 70 ? (isAr ? 'على المسار' : 'On track') : health >= 40 ? (isAr ? 'تحت المراقبة' : 'Watch') : (isAr ? 'بحاجة لتدخّل' : 'Needs action')} />
          <GlowTile label={isAr ? 'نسبة الصرف' : 'Budget burn'} value={burn} suffix="%" tone="orange" href="/projects"
            status={isAr ? `${money(spent)} من ${money(budget)}` : `${money(spent)} of ${money(budget)}`} />
        </div>
      </Stagger>

      {/* F — agenda, action items, next gate (refs 10, 18, 1, 3) */}
      <Stagger className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-4">
        <Rise className="xl:col-span-5">
          <Card className="h-full">
            <CardHead title={isAr ? 'الاستحقاقات القادمة' : 'Coming up'} subtitle={isAr ? 'نهايات مشاريع، تسليمات، قرارات وبوابات خلال أسبوعين' : 'Project ends, deliverables, decisions and gates in the next two weeks'}
              action={<CalendarClock className="size-4 text-ink-3" />} />
            <Agenda items={agenda} lang={lang} />
          </Card>
        </Rise>
        <Rise className="xl:col-span-4">
          <section className="h-full rounded-card texture-night text-white p-5 shadow-lift">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">{isAr ? 'بنود العمل' : 'Action items'}</h3>
              <span className="num text-[12px] text-white/60">{fmtNum(myActions.filter(a => a.status === 'done').length, lang)}/{fmtNum(myActions.length, lang)}</span>
            </div>
            <Checklist dark lang={lang} onToggle={toggleAction}
              items={myActions.map(a => ({
                id: a.id, title: tx(a.title, lang), done: a.status === 'done',
                meta: [a.responsible?.name, a.dueDate ? relDays(a.dueDate, lang) : ''].filter(Boolean).join(' · '),
              }))} />
          </section>
        </Rise>
        <div className="xl:col-span-3 flex flex-col gap-4 lg:col-span-2 xl:col-auto">
          <NextUpCard lang={lang}
            eyebrow={nextGate ? (isAr ? `البوابة القادمة · ${relDays(nextGate.reviewDate, lang)}` : `Next gate · ${relDays(nextGate.reviewDate, lang)}`) : (isAr ? 'لا توجد بوابة مجدولة' : 'No gate scheduled')}
            title={nextGate ? tx(nextGate.gateLabel, lang) : (isAr ? 'جدول مراجعات الحوكمة من صفحة الحوكمة' : 'Schedule gate reviews from Governance')}
            when={nextGate ? [pName(nextGate.projectId), nextGate.reviewer].filter(Boolean).join(' · ') : undefined}
            people={nextGate?.reviewer ? [nextGate.reviewer] : []}
            actions={<Button size="sm" variant="accent" href="/governance">{isAr ? 'افتح الحوكمة' : 'Open governance'}</Button>} />
          <Rise>
            <Card className="p-3">
              <QuickActions items={[
                { label: isAr ? 'مشروع' : 'Project', icon: <FolderKanban className="size-4" />, href: '/projects/new', primary: true },
                { label: isAr ? 'خطر' : 'Risk', icon: <ShieldAlert className="size-4" />, href: '/risks' },
                { label: isAr ? 'قرار' : 'Decision', icon: <Gavel className="size-4" />, href: '/decisions' },
                { label: isAr ? 'طلب' : 'Request', icon: <Inbox className="size-4" />, href: '/requests' },
              ]} />
            </Card>
          </Rise>
        </div>
      </Stagger>

      {/* G — entity map + budget (refs 2, 14, 16, 3) */}
      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Rise className="xl:col-span-8">
          <Card className="h-full">
            <CardHead title={isAr ? 'خريطة المنظمة' : 'Organization map'} subtitle={isAr ? 'كل جهة بحجم مشاريعها ولونها حسب صحتها' : 'Each unit sized by its projects, colored by health'}
              action={<Legend items={[{ label: isAr ? 'سليم' : 'Healthy', color: C.brand }, { label: isAr ? 'مراقبة' : 'Watch', color: C.warn }, { label: isAr ? 'متعثر' : 'Off track', color: C.bad }]} />} />
            <EntityMap nodes={mapNodes} lang={lang} height={340} />
          </Card>
        </Rise>
        <div className="xl:col-span-4 flex flex-col gap-4">
          <BudgetCard lang={lang} budget={budget} spent={spent} format={money} />
          <Rise>
            <Card>
              <CardHead title={isAr ? 'التسليمات' : 'Deliverables'} subtitle={isAr ? 'المقبولة مقابل الباقي' : 'Accepted vs the rest'} action={<PackageCheck className="size-4 text-ink-3" />} />
              <SplitProgress a={{ label: isAr ? 'مقبولة' : 'Accepted', value: delivAccepted }} b={{ label: isAr ? 'قيد العمل' : 'Open', value: deliverables.length - delivAccepted }} />
            </Card>
          </Rise>
        </div>
      </Stagger>

      {/* H — at-risk list + Nasaq agents + feed (refs 1, 15, 13) */}
      <Stagger className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-4">
        <Rise className="xl:col-span-4">
          <Card className="h-full">
            <CardHead title={isAr ? 'مشاريع تحت المراقبة' : 'Projects to watch'} action={<Button size="sm" variant="secondary" href="/projects/new" icon={<Plus className="size-3.5" />}>{isAr ? 'جديد' : 'New'}</Button>} />
            {atRisk.length === 0 ? <div className="text-[13px] text-ink-3 py-8 text-center">{isAr ? 'لا توجد مشاريع متعثرة' : 'No projects off track'}</div> : (
              <ul className="space-y-1">
                {atRisk.map((p, i) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => router.push(`/projects/${p.id}`)} className="w-full flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-surface-2 transition-colors text-start">
                      <span className={cn('grid place-items-center size-9 rounded-xl text-white text-[12px] num font-semibold', p.ragStatus === 'red' ? 'bg-bad' : 'bg-warn')}>{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium truncate">{tx(p.name, lang)}</span>
                        <span className="block text-[11px] text-ink-3 truncate">{p.ragReason || PROJECT_STATUS[p.status]?.[lang]}</span>
                      </span>
                      <StatusChip map={RAG} value={p.ragStatus} lang={lang} size="xs" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Rise>
        <Rise className="xl:col-span-4">
          <Card className="h-full">
            <CardHead title={isAr ? 'وكلاء نسق' : 'Nasaq agents'} subtitle={isAr ? `${fmtNum(linked.length, lang)} مشاريع مرتبطة بمحرك التنفيذ` : `${linked.length} projects on the engine`} />
            {linked.length === 0 ? <div className="text-[13px] text-ink-3 py-8 text-center">{isAr ? 'لم يُربط أي مشروع بنسق بعد' : 'No project is linked to Nasaq yet'}</div> : (
              <div className="grid grid-cols-2 gap-2">
                {linked.slice(0, 4).map(p => {
                  const wait = (p.nasaq.awaitingApproval ?? []).length;
                  return <AgentCard key={p.id} href={`/projects/${p.id}`} name={tx(p.name, lang)} sub={p.nasaq.stage}
                    tone={wait ? 'violet' : 'ok'} status={wait ? (isAr ? `${fmtNum(wait, lang)} بانتظار الاعتماد` : `${wait} awaiting approval`) : (isAr ? `يعمل · ${fmtNum(p.nasaq.progressPct ?? 0, lang)}%` : `Working · ${p.nasaq.progressPct ?? 0}%`)} />;
                })}
              </div>
            )}
          </Card>
        </Rise>
        <Rise className="xl:col-span-4 lg:col-span-2 xl:col-auto">
          <Card className="h-full">
            <CardHead title={isAr ? 'آخر التغييرات' : 'Latest changes'} />
            <Feed items={feed} lang={lang} />
          </Card>
        </Rise>
      </Stagger>

      {/* I — ask (ref 10) */}
      <Rise>
        <AskBar lang={lang} onAsk={q => openPalette(q)}
          suggestions={isAr ? ['المشاريع المتأخرة', 'القرارات المعلقة', 'تقارير العملاء'] : ['Delayed projects', 'Pending decisions', 'Client reports']} />
      </Rise>
    </div>
  );
}
