'use client';
import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useLang } from '@/lib/hooks/useLang';

/* ─────────────────────────────────────────────────────────────────────
   DemoDataBanner — displayed on every page that renders hardcoded
   demo data instead of live Firestore records. Prevents operational
   confusion between demo content and real client data.
   Remove or replace with Firestore integration per sprint roadmap.
───────────────────────────────────────────────────────────────────── */
function DemoDataBanner({ lang }: { lang: 'ar' | 'en' }) {
  const isAr = lang === 'ar';
  return (
    <div style={{
      display:      'flex',
      alignItems:   'center',
      gap:          10,
      padding:      '9px 16px',
      background:   '#fefce8',
      border:       '1px solid #fde047',
      borderRadius: 10,
      fontSize:     12,
      fontWeight:   600,
      color:        '#713f12',
      direction:    isAr ? 'rtl' : 'ltr',
    }}>
      <span style={{ fontSize: 15, flexShrink: 0 }}>🔬</span>
      <span>
        {isAr
          ? 'بيانات توضيحية — هذه الصفحة تعرض بيانات تجريبية وليست بيانات تشغيلية حقيقية'
          : 'Demo data — this page displays illustrative data, not live operational records'}
      </span>
    </div>
  );
}

const INITIATIVES = [
  { id:'I01', name:{ ar:'مبادرة التحول الرقمي الشاملة',    en:'Comprehensive Digital Transformation Initiative' }, objective:'O1', budget:570_000_000, spent:285_000_000, start:'2024-01', end:'2026-12', status:'active', priority:'critical', owner:'أ. محمد العمري',    projectCount:3, color:'#2d5aff' },
  { id:'I02', name:{ ar:'مبادرة تحسين تجربة المستفيدين',   en:'Beneficiary Experience Improvement Initiative'   }, objective:'O2', budget:292_000_000, spent:127_000_000, start:'2024-03', end:'2025-12', status:'active', priority:'high',     owner:'أ. سارة الزهراني', projectCount:2, color:'#059669' },
  { id:'I03', name:{ ar:'مبادرة حوكمة البيانات الوطنية',  en:'National Data Governance Initiative'              }, objective:'O3', budget:308_000_000, spent:98_000_000,  start:'2024-06', end:'2026-06', status:'active', priority:'high',     owner:'أ. خالد الشمري',  projectCount:2, color:'#8b5cf6' },
  { id:'I04', name:{ ar:'مبادرة تطوير الكفاءات البشرية',   en:'Human Capabilities Development Initiative'       }, objective:'O5', budget:80_000_000,  spent:22_000_000,  start:'2024-09', end:'2025-09', status:'active', priority:'medium',   owner:'أ. نورة القحطاني',projectCount:1, color:'#c9983a' },
];

const INITIATIVE_STATUS_CFG: Record<string,{ar:string;en:string;color:string;bg:string}> = {
  active:   { ar:'نشطة',   en:'Active',    color:'#059669', bg:'#d1fae5' },
  planned:  { ar:'مخططة',  en:'Planned',   color:'#9ca3af', bg:'#f3f4f6' },
  completed:{ ar:'مكتملة', en:'Completed', color:'#2563eb', bg:'#dbeafe' },
  cancelled:{ ar:'ملغاة',  en:'Cancelled', color:'#dc2626', bg:'#fee2e2' },
};

// ── Initiatives Page ──────────────────────────────────────────────────────────
export function InitiativesPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: {
      counter:   (n: number, total: string) => `${n} مبادرات · إجمالي الميزانية: ${total}M SAR`,
      addBtn:    '+ مبادرة جديدة',
      objective: 'الهدف',
      projects:  (n: number) => `${n} مشاريع`,
      budget:    'الميزانية',
      spent:     'المنصرف',
      owner:     'المالك',
      budgetUsage: 'استهلاك الميزانية',
    },
    en: {
      counter:   (n: number, total: string) => `${n} initiatives · Total budget: ${total}M SAR`,
      addBtn:    '+ New Initiative',
      objective: 'Objective',
      projects:  (n: number) => `${n} projects`,
      budget:    'Budget',
      spent:     'Spent',
      owner:     'Owner',
      budgetUsage: 'Budget Usage',
    },
  }[lang];

  const totalBudget = (INITIATIVES.reduce((s, i) => s + i.budget, 0) / 1_000_000).toFixed(0);

  return (
    <AppShell pageTitle={{ ar:'المبادرات الاستراتيجية', en:'Strategic Initiatives' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ fontSize:14, color:'var(--color-text-muted)' }}>
            {t.counter(INITIATIVES.length, totalBudget)}
          </div>
          <button className="btn btn-primary">{t.addBtn}</button>
        </div>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
          {INITIATIVES.map(ini => {
            const pct = Math.round(ini.spent / ini.budget * 100);
            const st  = INITIATIVE_STATUS_CFG[ini.status];
            return (
              <div key={ini.id} className="card" style={{ padding:22, borderInlineStart:`4px solid ${ini.color}` }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:12 }}>
                  <div>
                    <div style={{ fontSize:11, fontFamily:'monospace', fontWeight:700, color:'var(--color-text-muted)' }}>{ini.id}</div>
                    <div style={{ fontSize:15, fontWeight:700, marginTop:4 }}>
                      {lang === 'ar' ? ini.name.ar : ini.name.en}
                    </div>
                    <div style={{ fontSize:12, color:'var(--color-text-muted)', marginTop:2 }}>
                      {t.objective}: <span style={{ color:ini.color, fontWeight:600 }}>{ini.objective}</span>
                      {' · '}{t.projects(ini.projectCount)}
                    </div>
                  </div>
                  <span style={{ background:st.bg, color:st.color, borderRadius:99, padding:'3px 10px', fontSize:12, fontWeight:600, alignSelf:'flex-start' }}>
                    {lang === 'ar' ? st.ar : st.en}
                  </span>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, padding:'10px 0', borderTop:'1px solid var(--color-border)', borderBottom:'1px solid var(--color-border)', marginBottom:14 }}>
                  {([
                    [t.budget, `${(ini.budget/1_000_000).toFixed(0)}M`],
                    [t.spent,  `${(ini.spent/1_000_000).toFixed(0)}M`],
                    [t.owner,  ini.owner.replace('أ. ','')],
                  ] as [string, string][]).map(([l, v]) => (
                    <div key={l} style={{ textAlign:'center' }}>
                      <div style={{ fontSize:11, color:'var(--color-text-muted)', marginBottom:3 }}>{l}</div>
                      <div style={{ fontSize:13, fontWeight:700 }}>{v}</div>
                    </div>
                  ))}
                </div>

                <div>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:5, fontSize:12 }}>
                    <span style={{ color:'var(--color-text-muted)' }}>{t.budgetUsage}</span>
                    <span style={{ fontWeight:700, color:ini.color }}>{pct}%</span>
                  </div>
                  <div className="progress-bar" style={{ height:6 }}>
                    <div style={{ width:`${pct}%`, height:'100%', borderRadius:3, background:ini.color }} />
                  </div>
                </div>

                <div style={{ marginTop:10, fontSize:11, color:'var(--color-text-muted)' }}>
                  {ini.start} → {ini.end}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

// ── Portfolio Page ────────────────────────────────────────────────────────────
const BCG_DATA = [
  { category:'star',          count:5, budget:495_000_000, ar:'⭐ النجوم',            en:'⭐ Stars',           color:'#f59e0b', bg:'#fef3c7', descAr:'إمكانية عالية ونمو قوي',   descEn:'High potential and strong growth'   },
  { category:'question_mark', count:4, budget:263_000_000, ar:'❓ علامات الاستفهام',   en:'❓ Question Marks',  color:'#8b5cf6', bg:'#ede9fe', descAr:'تحتاج قرار استثمار',        descEn:'Investment decision needed'         },
  { category:'cash_cow',      count:6, budget:181_000_000, ar:'🐄 البقرات الحلوب',    en:'🐄 Cash Cows',       color:'#10b981', bg:'#d1fae5', descAr:'ثابتة وتولد عائداً',       descEn:'Stable with steady returns'         },
  { category:'dog',           count:3, budget:60_000_000,  ar:'🐕 المتدنية',           en:'🐕 Dogs',            color:'#6b7280', bg:'#f3f4f6', descAr:'إعادة تقييم أو إيقاف',     descEn:'Reassess or discontinue'            },
];
const TOTAL_BCG_BUDGET = BCG_DATA.reduce((s, b) => s + b.budget, 0);

export function PortfolioPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: { budget:'الميزانية', chartTitle:'توزيع ميزانية المحفظة حسب تصنيف BCG' },
    en: { budget:'Budget',    chartTitle:'Portfolio Budget Distribution by BCG Category' },
  }[lang];

  return (
    <AppShell pageTitle={{ ar:'تحليل المحفظة', en:'Portfolio Analysis' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
          {BCG_DATA.map(b => (
            <div key={b.category} className="card" style={{ padding:22 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
                <div style={{ fontSize:17, fontWeight:700 }}>{lang === 'ar' ? b.ar : b.en}</div>
                <div style={{ fontSize:28, fontWeight:800, color:b.color }}>{b.count}</div>
              </div>
              <div style={{ fontSize:13, color:'var(--color-text-muted)', marginBottom:14 }}>
                {lang === 'ar' ? b.descAr : b.descEn}
              </div>
              <div className="progress-bar" style={{ height:8 }}>
                <div style={{ width:`${(b.budget/TOTAL_BCG_BUDGET)*100}%`, height:'100%', borderRadius:4, background:b.color }} />
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', marginTop:6, fontSize:12 }}>
                <span style={{ color:'var(--color-text-muted)' }}>{t.budget}</span>
                <span style={{ fontWeight:700, color:b.color }}>
                  {(b.budget/1_000_000).toFixed(0)}M SAR ({(b.budget/TOTAL_BCG_BUDGET*100).toFixed(0)}%)
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="card" style={{ padding:24 }}>
          <div style={{ fontSize:15, fontWeight:700, marginBottom:16 }}>{t.chartTitle}</div>
          <div style={{ display:'flex', height:16, borderRadius:8, overflow:'hidden', gap:2 }}>
            {BCG_DATA.map(b => (
              <div key={b.category} style={{ width:`${(b.budget/TOTAL_BCG_BUDGET)*100}%`, background:b.color, borderRadius:4 }}
                title={lang === 'ar' ? b.ar : b.en} />
            ))}
          </div>
          <div style={{ display:'flex', gap:16, marginTop:12, flexWrap:'wrap' }}>
            {BCG_DATA.map(b => (
              <div key={b.category} style={{ display:'flex', alignItems:'center', gap:6, fontSize:12 }}>
                <div style={{ width:10, height:10, borderRadius:3, background:b.color }} />
                <span>{lang === 'ar' ? b.ar : b.en}</span>
                <strong style={{ color:b.color }}>{(b.budget/TOTAL_BCG_BUDGET*100).toFixed(0)}%</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

// ── Decisions Page ────────────────────────────────────────────────────────────
const DECISIONS = [
  { id:'D01', date:'2024-11-10', project:'P01', decision:{ ar:'اعتماد منهجية Agile Scrum كإطار تطوير رئيسي',                en:'Adopt Agile Scrum as the primary development framework'      }, type:'architectural', impact:'high',   approver:'لجنة البنية' },
  { id:'D02', date:'2024-10-05', project:'P02', decision:{ ar:'تأجيل تكامل الهوية مع منصة نفاذ إلى الربع الثاني',          en:'Defer identity integration with Nafath to Q2'                 }, type:'tactical',      impact:'medium', approver:'مدير PMO'    },
  { id:'D03', date:'2024-09-20', project:'P04', decision:{ ar:'إضافة وحدة Machine Learning لتحليل البيانات',               en:'Add Machine Learning module for data analysis'                }, type:'strategic',     impact:'high',   approver:'المدير التنفيذي' },
  { id:'D04', date:'2024-08-15', project:'P03', decision:{ ar:'نقل قاعدة البيانات من PostgreSQL إلى Firestore',             en:'Migrate database from PostgreSQL to Firestore'                }, type:'architectural', impact:'medium', approver:'لجنة التقنية' },
];
const DECISION_TYPES: Record<string,{ar:string;en:string;color:string}> = {
  strategic:    { ar:'استراتيجي', en:'Strategic',     color:'#2d5aff' },
  tactical:     { ar:'تكتيكي',   en:'Tactical',      color:'#8b5cf6' },
  architectural:{ ar:'معماري',   en:'Architectural', color:'#c9983a' },
  operational:  { ar:'تشغيلي',   en:'Operational',   color:'#059669' },
};

export function DecisionsPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: {
      counter: (n: number) => `${n} قرارات مسجلة`,
      addBtn:  '+ تسجيل قرار',
      thId:     'المعرف', thDate:'التاريخ', thProject:'المشروع',
      thDecision:'القرار', thType:'النوع',   thImpact:'الأثر', thApprover:'المعتمِد',
      impactLabels: { high:'عالي', medium:'متوسط', low:'منخفض' } as Record<string,string>,
    },
    en: {
      counter: (n: number) => `${n} decisions recorded`,
      addBtn:  '+ Record Decision',
      thId:     'ID',        thDate:'Date',    thProject:'Project',
      thDecision:'Decision', thType:'Type',    thImpact:'Impact', thApprover:'Approver',
      impactLabels: { high:'High', medium:'Medium', low:'Low' } as Record<string,string>,
    },
  }[lang];

  const impactColors: Record<string,string> = { high:'#dc2626', medium:'#d97706', low:'#059669' };

  return (
    <AppShell pageTitle={{ ar:'سجل القرارات', en:'Decision Log' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div style={{ display:'flex', justifyContent:'space-between' }}>
          <div style={{ fontSize:14, color:'var(--color-text-muted)' }}>{t.counter(DECISIONS.length)}</div>
          <button className="btn btn-primary">{t.addBtn}</button>
        </div>
        <div className="card" style={{ overflow:'hidden' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.thId}</th><th>{t.thDate}</th><th>{t.thProject}</th>
                <th>{t.thDecision}</th><th>{t.thType}</th><th>{t.thImpact}</th><th>{t.thApprover}</th>
              </tr>
            </thead>
            <tbody>
              {DECISIONS.map(d => {
                const dt = DECISION_TYPES[d.type];
                return (
                  <tr key={d.id}>
                    <td><span style={{ fontFamily:'monospace', fontSize:12, fontWeight:700, color:'var(--color-text-muted)' }}>{d.id}</span></td>
                    <td style={{ fontSize:13 }}>{d.date}</td>
                    <td><span style={{ background:'#f0f4ff', color:'#2d5aff', borderRadius:6, padding:'2px 8px', fontSize:12, fontWeight:600 }}>{d.project}</span></td>
                    <td style={{ maxWidth:280, fontSize:14, fontWeight:600 }}>
                      {lang === 'ar' ? d.decision.ar : d.decision.en}
                    </td>
                    <td>
                      <span style={{ background:`${dt.color}18`, color:dt.color, borderRadius:99, padding:'3px 10px', fontSize:12, fontWeight:600 }}>
                        {lang === 'ar' ? dt.ar : dt.en}
                      </span>
                    </td>
                    <td>
                      <span style={{ color:impactColors[d.impact], fontWeight:700, fontSize:13 }}>
                        {t.impactLabels[d.impact]}
                      </span>
                    </td>
                    <td style={{ fontSize:13 }}>{d.approver}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

// ── Lessons Learned Page ──────────────────────────────────────────────────────
const LESSONS = [
  { id:'L01', project:'P03', phase:{ ar:'التنفيذ', en:'Execution' }, what:{ ar:'تأخر اختبار قبول المستخدم بسبب عدم إشراكه مبكراً', en:'UAT delayed due to late user involvement' }, rootCause:{ ar:'إغفال مرحلة التخطيط للاختبار المشترك', en:'Shared testing planning phase overlooked' }, recommendation:{ ar:'إشراك الفريق النهائي من مرحلة التصميم', en:'Involve end team from design phase' }, category:'planning', impact:'high' },
  { id:'L02', project:'P01', phase:{ ar:'التخطيط', en:'Planning'  }, what:{ ar:'تضارب متطلبات بين وحدات تنظيمية مختلفة',            en:'Requirements conflict between org units'  }, rootCause:{ ar:'غياب جلسات توحيد المتطلبات المشتركة',    en:'No joint requirements alignment sessions' }, recommendation:{ ar:'إلزامية ورشة عمل لتوحيد المتطلبات قبل الإطار', en:'Mandatory requirements workshop before framing' }, category:'stakeholder', impact:'medium' },
  { id:'L03', project:'P02', phase:{ ar:'التنفيذ', en:'Execution' }, what:{ ar:'ثغرة أمنية في واجهة API تم اكتشافها متأخراً',        en:'API security vulnerability discovered late'}, rootCause:{ ar:'عدم إجراء مراجعة أمنية خلال التطوير',    en:'No security review during development'    }, recommendation:{ ar:'اعتماد DevSecOps كجزء من pipeline التطوير', en:'Adopt DevSecOps as part of dev pipeline' }, category:'technology', impact:'high' },
];
const LESSON_IMPACT_CFG: Record<string,{ar:string;en:string;color:string}> = {
  high:  { ar:'عالي',  en:'High',   color:'#dc2626' },
  medium:{ ar:'متوسط', en:'Medium', color:'#d97706' },
  low:   { ar:'منخفض', en:'Low',    color:'#059669' },
};
const LESSON_CAT: Record<string,{ar:string;en:string}> = {
  planning:    { ar:'تخطيط',          en:'Planning'    },
  execution:   { ar:'تنفيذ',          en:'Execution'   },
  governance:  { ar:'حوكمة',          en:'Governance'  },
  risk:        { ar:'مخاطر',          en:'Risk'        },
  stakeholder: { ar:'أصحاب مصلحة',   en:'Stakeholders'},
  technology:  { ar:'تقنية',          en:'Technology'  },
};

export function LessonsPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: {
      counter: (n: number) => `${n} دروس مسجلة`,
      addBtn:  '+ تسجيل درس',
      impact:  (l: string) => `أثر ${l}`,
      what:    'ما حدث', rootCause:'السبب الجذري', recommendation:'التوصية',
    },
    en: {
      counter: (n: number) => `${n} lessons recorded`,
      addBtn:  '+ Record Lesson',
      impact:  (l: string) => `${l} impact`,
      what:    'What Happened', rootCause:'Root Cause', recommendation:'Recommendation',
    },
  }[lang];

  return (
    <AppShell pageTitle={{ ar:'الدروس المستفادة', en:'Lessons Learned' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div style={{ display:'flex', justifyContent:'space-between' }}>
          <div style={{ fontSize:14, color:'var(--color-text-muted)' }}>{t.counter(LESSONS.length)}</div>
          <button className="btn btn-primary">{t.addBtn}</button>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          {LESSONS.map(l => {
            const imp = LESSON_IMPACT_CFG[l.impact];
            const cat = LESSON_CAT[l.category];
            return (
              <div key={l.id} className="card" style={{ padding:22 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:14 }}>
                  <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
                    <span style={{ fontFamily:'monospace', fontSize:12, fontWeight:700, color:'var(--color-text-muted)' }}>{l.id}</span>
                    <span style={{ background:'#f0f4ff', color:'#2d5aff', borderRadius:6, padding:'2px 8px', fontSize:12, fontWeight:600 }}>{l.project}</span>
                    <span style={{ background:'#f3f4f6', color:'#374151', borderRadius:6, padding:'2px 8px', fontSize:12 }}>
                      {lang === 'ar' ? l.phase.ar : l.phase.en}
                    </span>
                    <span style={{ background:'#f3f4f6', color:'#374151', borderRadius:6, padding:'2px 8px', fontSize:12 }}>
                      {lang === 'ar' ? cat.ar : cat.en}
                    </span>
                  </div>
                  <span style={{ color:imp.color, fontWeight:700, fontSize:13 }}>
                    {t.impact(lang === 'ar' ? imp.ar : imp.en)}
                  </span>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14 }}>
                  {[
                    { icon:'📌', label:t.what,           text: lang === 'ar' ? l.what.ar           : l.what.en           },
                    { icon:'🔍', label:t.rootCause,       text: lang === 'ar' ? l.rootCause.ar      : l.rootCause.en      },
                    { icon:'💡', label:t.recommendation,  text: lang === 'ar' ? l.recommendation.ar : l.recommendation.en },
                  ].map(s => (
                    <div key={s.label} style={{ background:'var(--color-bg)', borderRadius:8, padding:'12px 14px' }}>
                      <div style={{ fontSize:12, fontWeight:700, color:'var(--color-text-muted)', marginBottom:6 }}>{s.icon} {s.label}</div>
                      <div style={{ fontSize:13, lineHeight:1.6 }}>{s.text}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

// ── Resources Page ────────────────────────────────────────────────────────────
const RESOURCES = [
  { id:'RES01', name:'م. أحمد الغامدي', role:'مطور رئيسي',   dept:'التقنية', projects:['P01','P04'], capacity:100, load:120, color:'#dc2626' },
  { id:'RES02', name:'م. فاطمة السلمي', role:'مصممة UX',      dept:'التقنية', projects:['P02'],       capacity:100, load:80,  color:'#059669' },
  { id:'RES03', name:'م. يوسف الشريف', role:'مدير مشروع',     dept:'PMO',     projects:['P01','P02'], capacity:100, load:95,  color:'#d97706' },
  { id:'RES04', name:'م. دينا القرني',  role:'محللة أعمال',   dept:'الأعمال', projects:['P03'],       capacity:100, load:65,  color:'#059669' },
  { id:'RES05', name:'م. سالم الجهني', role:'مهندس DevOps',   dept:'التقنية', projects:['P01','P06'], capacity:100, load:110, color:'#ea580c' },
];

export function ResourcesPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: {
      matrixTitle: '🧑‍💼 مصفوفة الموارد والحمل التشغيلي',
      thName:'الاسم', thRole:'الدور', thDept:'الإدارة', thProjects:'المشاريع',
      thLoad:'الحمل الفعلي', thCapacity:'السعة', thVariance:'الفرق', thStatus:'الحالة',
      overloaded: '⚠️ تجاوز',
      normal:     '✓ طبيعي',
    },
    en: {
      matrixTitle: '🧑‍💼 Resource & Workload Matrix',
      thName:'Name', thRole:'Role', thDept:'Department', thProjects:'Projects',
      thLoad:'Actual Load', thCapacity:'Capacity', thVariance:'Variance', thStatus:'Status',
      overloaded: '⚠️ Overloaded',
      normal:     '✓ Normal',
    },
  }[lang];

  return (
    <AppShell pageTitle={{ ar:'سعة الموارد', en:'Resource Capacity' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div className="card" style={{ overflow:'hidden' }}>
          <div style={{ padding:'16px 24px', borderBottom:'1px solid var(--color-border)', fontSize:15, fontWeight:700 }}>
            {t.matrixTitle}
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.thName}</th><th>{t.thRole}</th><th>{t.thDept}</th>
                <th>{t.thProjects}</th><th>{t.thLoad}</th>
                <th>{t.thCapacity}</th><th>{t.thVariance}</th><th>{t.thStatus}</th>
              </tr>
            </thead>
            <tbody>
              {RESOURCES.map(r => {
                const variance   = r.capacity - r.load;
                const overloaded = variance < 0;
                return (
                  <tr key={r.id}>
                    <td style={{ fontWeight:600 }}>{r.name}</td>
                    <td style={{ fontSize:13 }}>{r.role}</td>
                    <td><span style={{ background:'#f0f4f8', borderRadius:6, padding:'2px 8px', fontSize:12 }}>{r.dept}</span></td>
                    <td>
                      <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
                        {r.projects.map(p => (
                          <span key={p} style={{ background:'#f0f4ff', color:'#2d5aff', borderRadius:5, padding:'1px 7px', fontSize:11, fontWeight:600 }}>{p}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:120 }}>
                        <div style={{ flex:1, height:8, background:'#f0f4f8', borderRadius:4 }}>
                          <div style={{ width:`${Math.min(r.load, 120)}%`, height:'100%', borderRadius:4, background:r.color }} />
                        </div>
                        <span style={{ fontSize:13, fontWeight:700, color:r.color }}>{r.load}%</span>
                      </div>
                    </td>
                    <td style={{ fontSize:13 }}>{r.capacity}%</td>
                    <td>
                      <span style={{ fontWeight:700, fontSize:13, color: variance < 0 ? '#dc2626' : '#059669' }}>
                        {variance >= 0 ? '+' : ''}{variance}%
                      </span>
                    </td>
                    <td>
                      <span style={{ background: overloaded ? '#fee2e2' : '#d1fae5', color: overloaded ? '#dc2626' : '#059669', borderRadius:99, padding:'3px 10px', fontSize:12, fontWeight:600 }}>
                        {overloaded ? t.overloaded : t.normal}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

// ── Settings Page ─────────────────────────────────────────────────────────────
const ROLES_DEF = [
  { role:'platform_admin',   label:{ ar:'مدير المنصة',    en:'Platform Admin'    }, permissions:{ ar:['كل الصلاحيات'],                               en:['All permissions']                          }},
  { role:'org_admin',        label:{ ar:'مدير المنظمة',   en:'Org Admin'         }, permissions:{ ar:['إدارة المستخدمين','الإعدادات'],               en:['Manage users','Settings']                  }},
  { role:'pmo_director',     label:{ ar:'مدير PMO',       en:'PMO Director'      }, permissions:{ ar:['قراءة وكتابة جميع الوحدات'],                   en:['Read & write all modules']                 }},
  { role:'project_manager',  label:{ ar:'مدير مشروع',    en:'Project Manager'   }, permissions:{ ar:['إدارة مشاريعه فقط'],                          en:['Manage own projects only']                 }},
  { role:'team_member',      label:{ ar:'عضو فريق',       en:'Team Member'       }, permissions:{ ar:['قراءة وتحديث المهام'],                         en:['Read & update tasks']                      }},
  { role:'executive_viewer', label:{ ar:'عرض تنفيذي',    en:'Executive Viewer'  }, permissions:{ ar:['قراءة فقط'],                                   en:['Read only']                                }},
  { role:'consultant',       label:{ ar:'مستشار خارجي',  en:'External Consultant'}, permissions:{ ar:['قراءة محدودة'],                               en:['Limited read access']                      }},
];

export function SettingsPage() {
  const lang = useLang();
  const dir  = lang === 'ar' ? 'rtl' : 'ltr';

  const t = {
    ar: {
      orgSection:   '🏢 بيانات المنظمة',
      compSection:  '🛡️ الامتثال والحوكمة',
      rbacSection:  '🔐 نموذج الصلاحيات (RBAC)',
      checkRequired:'فحص مطلوب',
      orgFields: [
        ['اسم المنظمة', 'وزارة الرقمنة'],
        ['القطاع',      'حكومي'],
        ['الدولة',      'المملكة العربية السعودية'],
        ['الاشتراك',    'Government Enterprise'],
        ['NORA Score',  '82/100'],
      ] as [string, string][],
    },
    en: {
      orgSection:   '🏢 Organization Info',
      compSection:  '🛡️ Compliance & Governance',
      rbacSection:  '🔐 Permissions Model (RBAC)',
      checkRequired:'Review required',
      orgFields: [
        ['Organization',  'Ministry of Digitization'],
        ['Sector',        'Government'],
        ['Country',       'Saudi Arabia'],
        ['Subscription',  'Government Enterprise'],
        ['NORA Score',    '82/100'],
      ] as [string, string][],
    },
  }[lang];

  const complianceItems = [
    { label:'NORA 2.0',              status:true,  score:'82%'            },
    { label:'PDPL',                  status:true,  score:'90%'            },
    { label:'NCA ECC',               status:true,  score:'85%'            },
    { label:'NDMO',                  status:false, score:t.checkRequired  },
    { label:'TOGAF ADM',             status:true,  score:'Phase D'        },
  ];

  return (
    <AppShell pageTitle={{ ar:'الإعدادات والإدارة', en:'Settings & Admin' }}>
      <div style={{ display:'flex', flexDirection:'column', gap:20 }} dir={dir}>
        <DemoDataBanner lang={lang} />
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>

          {/* Org Info */}
          <div className="card" style={{ padding:24 }}>
            <div style={{ fontSize:15, fontWeight:700, marginBottom:16 }}>{t.orgSection}</div>
            <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
              {t.orgFields.map(([label, value]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'8px 0', borderBottom:'1px solid var(--color-border)' }}>
                  <span style={{ fontSize:13, color:'var(--color-text-muted)' }}>{label}</span>
                  <span style={{ fontSize:13, fontWeight:600 }}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Compliance */}
          <div className="card" style={{ padding:24 }}>
            <div style={{ fontSize:15, fontWeight:700, marginBottom:16 }}>{t.compSection}</div>
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {complianceItems.map(c => (
                <div key={c.label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 12px', background:'var(--color-bg)', borderRadius:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <div style={{ width:8, height:8, borderRadius:'50%', background: c.status ? '#059669' : '#d97706' }} />
                    <span style={{ fontSize:13, fontWeight:600 }}>{c.label}</span>
                  </div>
                  <span style={{ fontSize:12, color: c.status ? '#059669' : '#d97706', fontWeight:600 }}>{c.score}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RBAC Roles */}
        <div className="card" style={{ padding:24 }}>
          <div style={{ fontSize:15, fontWeight:700, marginBottom:16 }}>{t.rbacSection}</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px,1fr))', gap:12 }}>
            {ROLES_DEF.map(r => (
              <div key={r.role} style={{ background:'var(--color-bg)', borderRadius:10, padding:'14px 16px' }}>
                <div style={{ fontSize:14, fontWeight:700, marginBottom:8 }}>
                  {lang === 'ar' ? r.label.ar : r.label.en}
                </div>
                <div style={{ fontFamily:'monospace', fontSize:11, color:'var(--color-text-muted)', marginBottom:10 }}>{r.role}</div>
                {(lang === 'ar' ? r.permissions.ar : r.permissions.en).map((p, i) => (
                  <div key={i} style={{ fontSize:12, color:'var(--color-text-secondary)', display:'flex', alignItems:'center', gap:6 }}>
                    <span style={{ color:'#059669' }}>✓</span>{p}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

      </div>
    </AppShell>
  );
}
