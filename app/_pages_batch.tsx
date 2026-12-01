'use client';

/**
 * Demo-data pages — UI v2. Initiatives (cards + progress rows), Portfolio
 * (ref 2 donut with callouts), Decisions (table), Lessons (cards with impact
 * chips), Resources (ref 5 stacked bar + ref 6 person progress), Settings
 * (form sections). See docs/ui-v2/references.md.
 *
 * These pages still show illustrative data, not Firestore records; the banner
 * on each page says so.
 */

import React from 'react';
import {
  Plus, FlaskConical, Target, Wallet, TrendingUp, Layers, Star, Gavel, Lightbulb, Search, Pin, Users, AlertOctagon,
  Gauge as GaugeIcon, Building2, ShieldCheck, KeyRound, Check,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  PageHeader, Card, CardHead, Button, Chip, Stagger, Rise, KpiCard, StatusChip, DataTable, ProgressRow, Donut, StackedBar,
  Legend, PersonProgress, Alert, FormSection, BCG, PRIORITY, C, cn,
  type Column, type Lang, type StatusMeta, type Tone,
} from '@/components/nq';

const m = (ar: string, en: string, tone: Tone): StatusMeta => ({ ar, en, tone });

/* ─────────────────────────────────────────────────────────────────────
   DemoDataBanner — displayed on every page that renders hardcoded
   demo data instead of live Firestore records. Prevents operational
   confusion between demo content and real client data.
   Remove or replace with Firestore integration per sprint roadmap.
───────────────────────────────────────────────────────────────────── */
function DemoDataBanner({ lang }: { lang: Lang }) {
  const isAr = lang === 'ar';
  return (
    <Alert tone="warn" className="mb-5" icon={<FlaskConical className="size-4" />}>
      <strong>
        {isAr
          ? 'بيانات توضيحية: تعرض هذه الصفحة بيانات تجريبية وليست بيانات تشغيلية حقيقية'
          : 'Demo data — this page displays illustrative data, not live operational records'}
      </strong>
    </Alert>
  );
}

function useLangV2(): Lang {
  return useAuth().locale;
}

const SAR = (lang: Lang) => (lang === 'ar' ? 'ر.س' : 'SAR');
const mil = (n: number) => (n / 1_000_000).toFixed(0);

// ── Initiatives ──────────────────────────────────────────────────────────────

const INITIATIVES = [
  { id:'I01', name:{ ar:'مبادرة التحول الرقمي الشاملة',    en:'Comprehensive Digital Transformation Initiative' }, objective:'O1', budget:570_000_000, spent:285_000_000, start:'2024-01', end:'2026-12', status:'active', priority:'critical', owner:'أ. محمد العمري',    projectCount:3, color:C.brand  },
  { id:'I02', name:{ ar:'مبادرة تحسين تجربة المستفيدين',   en:'Beneficiary Experience Improvement Initiative'   }, objective:'O2', budget:292_000_000, spent:127_000_000, start:'2024-03', end:'2025-12', status:'active', priority:'high',     owner:'أ. سارة الزهراني', projectCount:2, color:C.ok     },
  { id:'I03', name:{ ar:'مبادرة حوكمة البيانات الوطنية',  en:'National Data Governance Initiative'              }, objective:'O3', budget:308_000_000, spent:98_000_000,  start:'2024-06', end:'2026-06', status:'active', priority:'high',     owner:'أ. خالد الشمري',  projectCount:2, color:C.violet },
  { id:'I04', name:{ ar:'مبادرة تطوير الكفاءات البشرية',   en:'Human Capabilities Development Initiative'       }, objective:'O5', budget:80_000_000,  spent:22_000_000,  start:'2024-09', end:'2025-09', status:'active', priority:'medium',   owner:'أ. نورة القحطاني',projectCount:1, color:C.warn   },
];

const INITIATIVE_STATUS: Record<string, StatusMeta> = {
  active:    m('نشطة', 'Active', 'ok'),
  planned:   m('مخططة', 'Planned', 'neutral'),
  completed: m('مكتملة', 'Completed', 'info'),
  cancelled: m('ملغاة', 'Cancelled', 'bad'),
};

export function InitiativesPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';

  const totalBudget = INITIATIVES.reduce((s, i) => s + i.budget, 0);
  const totalSpent  = INITIATIVES.reduce((s, i) => s + i.spent, 0);
  const projects    = INITIATIVES.reduce((s, i) => s + i.projectCount, 0);

  return (
    <AppShell pageTitle={{ ar:'المبادرات الاستراتيجية', en:'Strategic Initiatives' }}>
      <PageHeader
        title={isAr ? 'المبادرات الاستراتيجية' : 'Strategic initiatives'}
        subtitle={isAr
          ? `${INITIATIVES.length} مبادرات · إجمالي الميزانية: ${mil(totalBudget)} مليون ${SAR(lang)}`
          : `${INITIATIVES.length} initiatives · Total budget: ${mil(totalBudget)}M SAR`}
        actions={<Button icon={<Plus className="size-4" />}>{isAr ? 'مبادرة جديدة' : 'New initiative'}</Button>}
      />
      <DemoDataBanner lang={lang} />

      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? 'المبادرات' : 'Initiatives'} value={INITIATIVES.length} icon={<Target className="size-4" />} />
        <KpiCard label={isAr ? 'الميزانية (مليون)' : 'Budget (M)'} value={Number(mil(totalBudget))} unit={SAR(lang)} icon={<Wallet className="size-4" />} />
        <KpiCard label={isAr ? 'المنصرف (مليون)' : 'Spent (M)'} value={Number(mil(totalSpent))} unit={SAR(lang)} icon={<TrendingUp className="size-4" />} />
        <KpiCard label={isAr ? 'المشاريع المرتبطة' : 'Linked projects'} value={projects} icon={<Layers className="size-4" />} />
      </Stagger>

      <Stagger className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {INITIATIVES.map(ini => {
          const pct = Math.round(ini.spent / ini.budget * 100);
          return (
            <Rise key={ini.id}>
              <Card className="h-full">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="min-w-0">
                    <div className="num text-[11px] text-ink-3">{ini.id}</div>
                    <div className="font-semibold text-[15px] mt-1 leading-snug">{isAr ? ini.name.ar : ini.name.en}</div>
                    <div className="text-[12px] text-ink-3 mt-1">
                      {isAr ? 'الهدف' : 'Objective'}: <span className="num font-medium text-ink-2">{ini.objective}</span>
                      {' · '}{isAr ? `${ini.projectCount} مشاريع` : `${ini.projectCount} projects`}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <StatusChip map={INITIATIVE_STATUS} value={ini.status} lang={lang} size="xs" />
                    <StatusChip map={PRIORITY} value={ini.priority} lang={lang} size="xs" dot={false} />
                  </div>
                </div>

                <div className="grid grid-cols-3 rounded-inner bg-surface-2 p-3 mb-4">
                  {([
                    [isAr ? 'الميزانية' : 'Budget', `${mil(ini.budget)}${isAr ? ' م' : 'M'}`],
                    [isAr ? 'المنصرف' : 'Spent', `${mil(ini.spent)}${isAr ? ' م' : 'M'}`],
                    [isAr ? 'المالك' : 'Owner', ini.owner.replace('أ. ', '')],
                  ] as [string, string][]).map(([l, v], i) => (
                    <div key={l} className={cn('px-2 text-center min-w-0', i > 0 && 'border-s border-line')}>
                      <div className="text-[11px] text-ink-3">{l}</div>
                      <div className="text-[13px] font-medium mt-0.5 truncate num">{v}</div>
                    </div>
                  ))}
                </div>

                <ProgressRow label={isAr ? 'استهلاك الميزانية' : 'Budget usage'} value={pct} color={ini.color} />

                <div className="mt-3 text-[11.5px] text-ink-3 num" dir="ltr">{ini.start} → {ini.end}</div>
              </Card>
            </Rise>
          );
        })}
      </Stagger>
    </AppShell>
  );
}

// ── Portfolio ────────────────────────────────────────────────────────────────

const BCG_DATA = [
  { category:'star',          count:5, budget:495_000_000, descAr:'إمكانات عالية ونمو قوي',  descEn:'High potential and strong growth', color:C.accent },
  { category:'question_mark', count:4, budget:263_000_000, descAr:'تحتاج إلى قرار استثماري', descEn:'Investment decision needed',       color:C.violet },
  { category:'cash_cow',      count:6, budget:181_000_000, descAr:'مستقرة وتحقق عائدًا ثابتًا', descEn:'Stable with steady returns',     color:C.ok     },
  { category:'dog',           count:3, budget:60_000_000,  descAr:'تتطلب إعادة تقييم أو إيقافًا', descEn:'Reassess or discontinue',       color:C.ink3   },
];
const TOTAL_BCG_BUDGET = BCG_DATA.reduce((s, b) => s + b.budget, 0);

export function PortfolioPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';
  const totalCount = BCG_DATA.reduce((s, b) => s + b.count, 0);
  const pctOf = (b: typeof BCG_DATA[number]) => Math.round((b.budget / TOTAL_BCG_BUDGET) * 100);

  return (
    <AppShell pageTitle={{ ar:'تحليل المحفظة', en:'Portfolio Analysis' }}>
      <PageHeader
        title={isAr ? 'تحليل المحفظة' : 'Portfolio analysis'}
        subtitle={isAr ? 'توزيع مشاريع المحفظة وميزانيتها حسب مصفوفة BCG.' : 'How the portfolio projects and budget split across the BCG matrix.'}
      />
      <DemoDataBanner lang={lang} />

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        {/* Donut with callouts (ref 2) */}
        <Rise className="xl:col-span-5">
          <Card className="h-full">
            <CardHead title={isAr ? 'توزيع ميزانية المحفظة حسب تصنيف BCG' : 'Portfolio budget distribution by BCG category'} />
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <Donut size={200} stroke={30} segments={BCG_DATA.map(b => ({ value: b.budget, color: b.color, label: BCG[b.category][lang] }))}>
                <div>
                  <div className="num text-[30px] font-light leading-none">{mil(TOTAL_BCG_BUDGET)}</div>
                  <div className="text-[11px] text-ink-3 mt-1">{isAr ? `مليون ${SAR(lang)}` : 'M SAR'}</div>
                </div>
              </Donut>
              <ul className="flex-1 w-full space-y-2">
                {BCG_DATA.map(b => (
                  <li key={b.category} className="flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3 py-2">
                    <span className="size-2.5 rounded-full shrink-0" style={{ background: b.color }} />
                    <span className="text-[12.5px] flex-1 truncate">{BCG[b.category][lang]}</span>
                    <span className="num text-[11.5px] text-ink-3">{mil(b.budget)}{isAr ? ' م' : 'M'}</span>
                    <span className="num grid place-items-center h-6 min-w-[44px] px-2 rounded-full bg-night text-white text-[11px]">{pctOf(b)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </Rise>

        <div className="xl:col-span-7 grid grid-cols-2 gap-4">
          <KpiCard tone="feature" label={isAr ? 'مشاريع المحفظة' : 'Portfolio projects'} value={totalCount} icon={<Layers className="size-4" />} />
          <KpiCard label={isAr ? 'الميزانية (مليون)' : 'Budget (M)'} value={Number(mil(TOTAL_BCG_BUDGET))} unit={SAR(lang)} icon={<Wallet className="size-4" />} />
          <Rise className="col-span-2">
            <Card>
              <CardHead title={isAr ? 'عدد المشاريع حسب التصنيف' : 'Projects per category'} />
              <div className="space-y-3">
                {BCG_DATA.map(b => <ProgressRow key={b.category} label={BCG[b.category][lang]} value={b.count} max={totalCount} count={b.count} color={b.color} />)}
              </div>
            </Card>
          </Rise>
        </div>
      </Stagger>

      <Stagger className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {BCG_DATA.map(b => (
          <Rise key={b.category}>
            <Card className="h-full">
              <div className="flex items-center justify-between gap-2">
                <StatusChip map={BCG} value={b.category} lang={lang} />
                <span className="num text-[34px] font-light leading-none">{b.count}</span>
              </div>
              <p className="text-[12.5px] text-ink-3 mt-3 mb-4">{isAr ? b.descAr : b.descEn}</p>
              <ProgressRow label={isAr ? 'حصة الميزانية' : 'Budget share'} value={b.budget} max={TOTAL_BCG_BUDGET} color={b.color}
                count={`${mil(b.budget)}${isAr ? ' م' : 'M'}`} />
            </Card>
          </Rise>
        ))}
      </Stagger>
    </AppShell>
  );
}

// ── Decisions ────────────────────────────────────────────────────────────────

const DECISIONS = [
  { id:'D01', date:'2024-11-10', project:'P01', decision:{ ar:'اعتماد منهجية Agile Scrum كإطار تطوير رئيسي',                en:'Adopt Agile Scrum as the primary development framework'      }, type:'architectural', impact:'high',   approver:'لجنة البنية' },
  { id:'D02', date:'2024-10-05', project:'P02', decision:{ ar:'تأجيل تكامل الهوية مع منصة نفاذ إلى الربع الثاني',          en:'Defer identity integration with Nafath to Q2'                 }, type:'tactical',      impact:'medium', approver:'مدير PMO'    },
  { id:'D03', date:'2024-09-20', project:'P04', decision:{ ar:'إضافة وحدة Machine Learning لتحليل البيانات',               en:'Add Machine Learning module for data analysis'                }, type:'strategic',     impact:'high',   approver:'المدير التنفيذي' },
  { id:'D04', date:'2024-08-15', project:'P03', decision:{ ar:'نقل قاعدة البيانات من PostgreSQL إلى Firestore',             en:'Migrate database from PostgreSQL to Firestore'                }, type:'architectural', impact:'medium', approver:'لجنة التقنية' },
];
type DemoDecision = typeof DECISIONS[number];

const DECISION_TYPES: Record<string, StatusMeta> = {
  strategic:     m('استراتيجي', 'Strategic', 'brand'),
  tactical:      m('تكتيكي', 'Tactical', 'violet'),
  architectural: m('معماري', 'Architectural', 'warn'),
  operational:   m('تشغيلي', 'Operational', 'ok'),
};

export function DecisionsPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';

  const columns: Column<DemoDecision>[] = [
    { key: 'id', header: isAr ? 'المعرّف' : 'ID', width: '70px', sort: d => d.id, cell: d => <span className="num text-[12px] text-ink-3">{d.id}</span> },
    { key: 'date', header: isAr ? 'التاريخ' : 'Date', hideBelow: 'md', sort: d => d.date, cell: d => <span className="num text-ink-2 text-[12.5px]">{d.date}</span> },
    { key: 'project', header: isAr ? 'المشروع' : 'Project', hideBelow: 'lg', sort: d => d.project, cell: d => <Chip tone="brand" size="xs"><span className="num">{d.project}</span></Chip> },
    { key: 'decision', header: isAr ? 'القرار' : 'Decision', sort: d => (isAr ? d.decision.ar : d.decision.en), cell: d => <div className="font-medium min-w-[220px] max-w-[360px]">{isAr ? d.decision.ar : d.decision.en}</div> },
    { key: 'type', header: isAr ? 'النوع' : 'Type', sort: d => d.type, cell: d => <StatusChip map={DECISION_TYPES} value={d.type} lang={lang} size="xs" dot={false} /> },
    { key: 'impact', header: isAr ? 'الأثر' : 'Impact', sort: d => ({ high: 0, medium: 1, low: 2 } as Record<string, number>)[d.impact], cell: d => <StatusChip map={PRIORITY} value={d.impact} lang={lang} size="xs" /> },
    { key: 'approver', header: isAr ? 'المعتمِد' : 'Approver', hideBelow: 'md', sort: d => d.approver, cell: d => <span className="text-ink-2">{d.approver}</span> },
  ];

  return (
    <AppShell pageTitle={{ ar:'سجل القرارات', en:'Decision Log' }}>
      <PageHeader
        title={isAr ? 'سجل القرارات' : 'Decision log'}
        subtitle={isAr ? `${DECISIONS.length} قرارات مسجلة` : `${DECISIONS.length} decisions recorded`}
        actions={<Button icon={<Plus className="size-4" />}>{isAr ? 'تسجيل قرار' : 'Record decision'}</Button>}
      />
      <DemoDataBanner lang={lang} />
      <Rise>
        <Card>
          <CardHead title={isAr ? 'القرارات' : 'Decisions'} icon={<Gavel className="size-4" />} />
          <DataTable lang={lang} rows={DECISIONS} columns={columns} rowKey={d => d.id} initialSort={{ key: 'date', dir: 'desc' }} />
        </Card>
      </Rise>
    </AppShell>
  );
}

// ── Lessons learned ──────────────────────────────────────────────────────────

const LESSONS = [
  { id:'L01', project:'P03', phase:{ ar:'التنفيذ', en:'Execution' }, what:{ ar:'تأخر اختبار قبول المستخدم بسبب عدم إشراكه مبكرًا', en:'UAT delayed due to late user involvement' }, rootCause:{ ar:'إغفال التخطيط للاختبار المشترك', en:'Shared testing planning phase overlooked' }, recommendation:{ ar:'إشراك فريق المستخدمين النهائيين منذ مرحلة التصميم', en:'Involve end team from design phase' }, category:'planning', impact:'high' },
  { id:'L02', project:'P01', phase:{ ar:'التخطيط', en:'Planning'  }, what:{ ar:'تضارب المتطلبات بين وحدات تنظيمية مختلفة',            en:'Requirements conflict between org units'  }, rootCause:{ ar:'غياب جلسات توحيد المتطلبات المشتركة',    en:'No joint requirements alignment sessions' }, recommendation:{ ar:'عقد ورشة عمل إلزامية لتوحيد المتطلبات قبل التأطير', en:'Mandatory requirements workshop before framing' }, category:'stakeholder', impact:'medium' },
  { id:'L03', project:'P02', phase:{ ar:'التنفيذ', en:'Execution' }, what:{ ar:'اكتشاف ثغرة أمنية في واجهة API في وقت متأخر',        en:'API security vulnerability discovered late'}, rootCause:{ ar:'عدم إجراء مراجعة أمنية أثناء التطوير',    en:'No security review during development'    }, recommendation:{ ar:'اعتماد DevSecOps جزءًا من مسار التطوير', en:'Adopt DevSecOps as part of dev pipeline' }, category:'technology', impact:'high' },
];

const LESSON_CAT: Record<string, { ar: string; en: string }> = {
  planning:    { ar:'تخطيط',        en:'Planning'    },
  execution:   { ar:'تنفيذ',        en:'Execution'   },
  governance:  { ar:'حوكمة',        en:'Governance'  },
  risk:        { ar:'مخاطر',        en:'Risk'        },
  stakeholder: { ar:'أصحاب المصلحة', en:'Stakeholders'},
  technology:  { ar:'تقنية',        en:'Technology'  },
};

export function LessonsPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';

  return (
    <AppShell pageTitle={{ ar:'الدروس المستفادة', en:'Lessons Learned' }}>
      <PageHeader
        title={isAr ? 'الدروس المستفادة' : 'Lessons learned'}
        subtitle={isAr ? `${LESSONS.length} دروس مسجلة` : `${LESSONS.length} lessons recorded`}
        actions={<Button icon={<Plus className="size-4" />}>{isAr ? 'تسجيل درس' : 'Record lesson'}</Button>}
      />
      <DemoDataBanner lang={lang} />

      <Stagger className="space-y-4">
        {LESSONS.map(l => {
          const cat = LESSON_CAT[l.category];
          return (
            <Rise key={l.id}>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num text-[12px] text-ink-3">{l.id}</span>
                    <Chip tone="brand" size="xs"><span className="num">{l.project}</span></Chip>
                    <Chip size="xs">{isAr ? l.phase.ar : l.phase.en}</Chip>
                    <Chip size="xs">{isAr ? cat.ar : cat.en}</Chip>
                  </div>
                  <Chip tone={PRIORITY[l.impact]?.tone ?? 'neutral'} dot>
                    {isAr ? `أثر ${PRIORITY[l.impact]?.ar ?? l.impact}` : `${PRIORITY[l.impact]?.en ?? l.impact} impact`}
                  </Chip>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    { icon: <Pin className="size-3.5" />, label: isAr ? 'ما حدث' : 'What happened', text: isAr ? l.what.ar : l.what.en, cls: 'bg-surface-2' },
                    { icon: <Search className="size-3.5" />, label: isAr ? 'السبب الجذري' : 'Root cause', text: isAr ? l.rootCause.ar : l.rootCause.en, cls: 'bg-surface-2' },
                    { icon: <Lightbulb className="size-3.5" />, label: isAr ? 'التوصية' : 'Recommendation', text: isAr ? l.recommendation.ar : l.recommendation.en, cls: 'bg-accent/40' },
                  ].map(s => (
                    <div key={s.label} className={cn('rounded-inner px-4 py-3', s.cls)}>
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-3 mb-1.5">{s.icon}{s.label}</div>
                      <div className="text-[13px] leading-relaxed text-ink">{s.text}</div>
                    </div>
                  ))}
                </div>
              </Card>
            </Rise>
          );
        })}
      </Stagger>
    </AppShell>
  );
}

// ── Resources ────────────────────────────────────────────────────────────────

const RESOURCES = [
  { id:'RES01', name:'م. أحمد الغامدي', role:'مطور رئيسي',   dept:'التقنية', projects:['P01','P04'], capacity:100, load:120 },
  { id:'RES02', name:'م. فاطمة السلمي', role:'مصممة UX',      dept:'التقنية', projects:['P02'],       capacity:100, load:80  },
  { id:'RES03', name:'م. يوسف الشريف', role:'مدير مشروع',     dept:'PMO',     projects:['P01','P02'], capacity:100, load:95  },
  { id:'RES04', name:'م. دينا القرني',  role:'محللة أعمال',   dept:'الأعمال', projects:['P03'],       capacity:100, load:65  },
  { id:'RES05', name:'م. سالم الجهني', role:'مهندس DevOps',   dept:'التقنية', projects:['P01','P06'], capacity:100, load:110 },
];
type DemoResource = typeof RESOURCES[number];

export function ResourcesPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';

  const allocated = RESOURCES.reduce((s, r) => s + Math.min(r.load, r.capacity), 0);
  const over      = RESOURCES.reduce((s, r) => s + Math.max(0, r.load - r.capacity), 0);
  const free      = RESOURCES.reduce((s, r) => s + Math.max(0, r.capacity - r.load), 0);
  const overloaded = RESOURCES.filter(r => r.load > r.capacity).length;
  const avgLoad   = Math.round(RESOURCES.reduce((s, r) => s + r.load, 0) / RESOURCES.length);

  const columns: Column<DemoResource>[] = [
    { key: 'name', header: isAr ? 'الاسم' : 'Name', sort: r => r.name, cell: r => <span className="font-medium">{r.name}</span> },
    { key: 'role', header: isAr ? 'الدور' : 'Role', hideBelow: 'md', sort: r => r.role, cell: r => <span className="text-ink-2">{r.role}</span> },
    { key: 'dept', header: isAr ? 'الإدارة' : 'Department', hideBelow: 'lg', sort: r => r.dept, cell: r => <Chip size="xs">{r.dept}</Chip> },
    { key: 'projects', header: isAr ? 'المشاريع' : 'Projects', hideBelow: 'md', cell: r => <div className="flex flex-wrap gap-1">{r.projects.map(p => <Chip key={p} tone="brand" size="xs"><span className="num">{p}</span></Chip>)}</div> },
    {
      key: 'load', header: isAr ? 'الحمل الفعلي' : 'Actual load', sort: r => r.load,
      cell: r => (
        <div className="flex items-center gap-2 min-w-[130px]">
          <div className="h-2 flex-1 rounded-full bg-surface-3 overflow-hidden">
            <div className={cn('h-full rounded-full', r.load > r.capacity ? 'bg-bad' : r.load >= 90 ? 'bg-warn' : 'bg-ok')} style={{ width: `${Math.min(r.load, 100)}%` }} />
          </div>
          <span className={cn('num text-[12.5px] font-medium w-10 text-end', r.load > r.capacity ? 'text-bad' : 'text-ink')}>{r.load}%</span>
        </div>
      ),
    },
    { key: 'cap', header: isAr ? 'السعة' : 'Capacity', hideBelow: 'lg', sort: r => r.capacity, cell: r => <span className="num text-ink-2">{r.capacity}%</span> },
    {
      key: 'var', header: isAr ? 'الفرق' : 'Variance', sort: r => r.capacity - r.load,
      cell: r => { const v = r.capacity - r.load; return <span className={cn('num font-medium', v < 0 ? 'text-bad' : 'text-ok')} dir="ltr">{v >= 0 ? '+' : ''}{v}%</span>; },
    },
    {
      key: 'status', header: isAr ? 'الحالة' : 'Status', sort: r => (r.load > r.capacity ? 0 : 1),
      cell: r => r.capacity - r.load < 0
        ? <Chip tone="bad" size="xs" dot>{isAr ? 'تجاوز السعة' : 'Overloaded'}</Chip>
        : <Chip tone="ok" size="xs" dot>{isAr ? 'طبيعي' : 'Normal'}</Chip>,
    },
  ];

  return (
    <AppShell pageTitle={{ ar:'سعة الموارد', en:'Resource Capacity' }}>
      <PageHeader
        title={isAr ? 'سعة الموارد' : 'Resource capacity'}
        subtitle={isAr ? 'الحمل التشغيلي لكل مورد مقارنةً بسعته.' : 'Each resource’s workload against its capacity.'}
      />
      <DemoDataBanner lang={lang} />

      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <KpiCard tone="feature" label={isAr ? 'الموارد' : 'Resources'} value={RESOURCES.length} icon={<Users className="size-4" />} />
        <KpiCard label={isAr ? 'متوسط الحمل' : 'Average load'} value={avgLoad} format={n => `${n}%`} icon={<GaugeIcon className="size-4" />} />
        <KpiCard label={isAr ? 'تجاوزوا السعة' : 'Overloaded'} value={overloaded} icon={<AlertOctagon className="size-4" />} />
        <KpiCard label={isAr ? 'السعة المتاحة' : 'Free capacity'} value={free} format={n => `${n}%`} icon={<Star className="size-4" />} hint={isAr ? 'مجموع النسب غير المستغلة' : 'Sum of unused percentages'} />
      </Stagger>

      {/* Capacity vs allocated (ref 5) */}
      <Rise className="mb-4">
        <Card>
          <CardHead title={isAr ? 'توزيع الطاقة' : 'Capacity split'} subtitle={isAr ? 'المخصص ضمن السعة، والتجاوز، والسعة المتاحة' : 'Allocated within capacity, over-allocation and free capacity'} />
          <StackedBar segments={[
            { value: allocated, color: C.brand, label: isAr ? 'مخصص' : 'Allocated' },
            { value: over, color: C.bad, label: isAr ? 'تجاوز' : 'Over' },
            { value: free, hatch: true, label: isAr ? 'متاح' : 'Free' },
          ]} />
          <Legend className="mt-3" items={[
            { label: isAr ? 'مخصص ضمن السعة' : 'Allocated', color: C.brand, value: `${allocated}%` },
            { label: isAr ? 'تجاوز السعة' : 'Over capacity', color: C.bad, value: `${over}%` },
            { label: isAr ? 'سعة متاحة' : 'Free', hatch: true, value: `${free}%` },
          ]} />
        </Card>
      </Rise>

      {/* People (ref 6) */}
      <Stagger className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 mb-4">
        {RESOURCES.map(r => (
          <Rise key={r.id}>
            <PersonProgress name={r.name} role={r.role} title={isAr ? 'الحمل الفعلي' : 'Actual load'} value={r.load}
              right={r.load > r.capacity ? <Chip tone="bad" size="xs">{isAr ? 'تجاوز' : 'Over'}</Chip> : undefined} />
          </Rise>
        ))}
      </Stagger>

      <Rise>
        <Card>
          <CardHead title={isAr ? 'مصفوفة الموارد والحمل التشغيلي' : 'Resource & workload matrix'} />
          <DataTable lang={lang} rows={RESOURCES} columns={columns} rowKey={r => r.id} initialSort={{ key: 'load', dir: 'desc' }} />
        </Card>
      </Rise>
    </AppShell>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────

const ROLES_DEF = [
  { role:'platform_admin',   label:{ ar:'مدير المنصة',    en:'Platform Admin'    }, permissions:{ ar:['جميع الصلاحيات'],                            en:['All permissions']                          }},
  { role:'org_admin',        label:{ ar:'مدير المنظمة',   en:'Org Admin'         }, permissions:{ ar:['إدارة المستخدمين','الإعدادات'],               en:['Manage users','Settings']                  }},
  { role:'pmo_director',     label:{ ar:'مدير PMO',       en:'PMO Director'      }, permissions:{ ar:['قراءة جميع الوحدات وتحريرها'],                en:['Read & write all modules']                 }},
  { role:'project_manager',  label:{ ar:'مدير مشروع',    en:'Project Manager'   }, permissions:{ ar:['إدارة مشاريعه فقط'],                          en:['Manage own projects only']                 }},
  { role:'team_member',      label:{ ar:'عضو فريق',       en:'Team Member'       }, permissions:{ ar:['قراءة المهام وتحديثها'],                       en:['Read & update tasks']                      }},
  { role:'executive_viewer', label:{ ar:'عرض تنفيذي',    en:'Executive Viewer'  }, permissions:{ ar:['قراءة فقط'],                                   en:['Read only']                                }},
  { role:'consultant',       label:{ ar:'مستشار خارجي',  en:'External Consultant'}, permissions:{ ar:['قراءة محدودة'],                               en:['Limited read access']                      }},
];

export function SettingsPage() {
  const lang = useLangV2();
  const isAr = lang === 'ar';

  const orgFields: [string, string][] = isAr
    ? [['اسم المنظمة', 'وزارة الرقمنة'], ['القطاع', 'حكومي'], ['الدولة', 'المملكة العربية السعودية'], ['الاشتراك', 'Government Enterprise'], ['NORA Score', '82/100']]
    : [['Organization', 'Ministry of Digitization'], ['Sector', 'Government'], ['Country', 'Saudi Arabia'], ['Subscription', 'Government Enterprise'], ['NORA Score', '82/100']];

  const complianceItems = [
    { label:'NORA 2.0',  status:true,  score:'82%'      },
    { label:'PDPL',      status:true,  score:'90%'      },
    { label:'NCA ECC',   status:true,  score:'85%'      },
    { label:'NDMO',      status:false, score:isAr ? 'يتطلب فحصًا' : 'Review required' },
    { label:'TOGAF ADM', status:true,  score:'Phase D'  },
  ];

  return (
    <AppShell pageTitle={{ ar:'الإعدادات والإدارة', en:'Settings & Admin' }}>
      <PageHeader
        title={isAr ? 'الإعدادات والإدارة' : 'Settings & admin'}
        subtitle={isAr ? 'بيانات المنظمة وحالة الامتثال ونموذج الصلاحيات.' : 'Organization details, compliance status and the permissions model.'}
      />
      <DemoDataBanner lang={lang} />

      <Stagger className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Rise>
          <FormSection className="h-full" title={<span className="inline-flex items-center gap-2"><Building2 className="size-4 text-brand" />{isAr ? 'بيانات المنظمة' : 'Organization info'}</span>}>
            <dl className="divide-y divide-line">
              {orgFields.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[13px] text-ink-3">{label}</dt>
                  <dd className="text-[13px] font-medium text-ink text-end">{value}</dd>
                </div>
              ))}
            </dl>
          </FormSection>
        </Rise>

        <Rise>
          <FormSection className="h-full" title={<span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-brand" />{isAr ? 'الامتثال والحوكمة' : 'Compliance & governance'}</span>}>
            <ul className="space-y-2">
              {complianceItems.map(c => (
                <li key={c.label} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-[13px] font-medium">
                    <span className={cn('size-2 rounded-full', c.status ? 'bg-ok' : 'bg-warn')} />{c.label}
                  </span>
                  <Chip tone={c.status ? 'ok' : 'warn'} size="xs"><span className="num">{c.score}</span></Chip>
                </li>
              ))}
            </ul>
          </FormSection>
        </Rise>
      </Stagger>

      <Rise>
        <FormSection title={<span className="inline-flex items-center gap-2"><KeyRound className="size-4 text-brand" />{isAr ? 'نموذج الصلاحيات (RBAC)' : 'Permissions model (RBAC)'}</span>}>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {ROLES_DEF.map(r => (
              <div key={r.role} className="rounded-inner bg-surface-2 border border-line/60 p-4">
                <div className="font-semibold text-[14px]">{isAr ? r.label.ar : r.label.en}</div>
                <div dir="ltr" className="num text-[11px] text-ink-3 mt-1 mb-3 text-start">{r.role}</div>
                <ul className="space-y-1">
                  {(isAr ? r.permissions.ar : r.permissions.en).map((p, i) => (
                    <li key={i} className="flex items-center gap-1.5 text-[12.5px] text-ink-2"><Check className="size-3.5 text-ok shrink-0" />{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </FormSection>
      </Rise>
    </AppShell>
  );
}

