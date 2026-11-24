/**
 * Seed Data — Foundation Model (v2)
 * Clients, Stakeholders, ClientGoals, Decisions
 *
 * Context: Saudi PMO Consulting Platform
 * 3 realistic clients covering government, semi-gov, and healthcare sectors
 */

import type {
  Client, Stakeholder, ClientGoal, Decision,
  LocalizedText, CommunicationPreference,
} from '../lib/types';

// ─── Types for seed (before Firebase write) ──────────────────────────────────

export type SeedClient = Omit<Client,
  'id' | 'orgId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'isDeleted'
> & { ref: string };

export type SeedStakeholder = Omit<Stakeholder,
  'id' | 'clientId' | 'orgId' | 'createdAt' | 'updatedAt'
> & { clientRef: string };

export type SeedGoal = Omit<ClientGoal,
  'id' | 'orgId' | 'clientId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'isDeleted' | 'ownerStakeholderId'
> & { clientRef: string; ownerStakeholderRef: string; ownerStakeholderId?: string };

export type SeedDecision = Omit<Decision,
  'id' | 'orgId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'isDeleted'
>;

// ─── Helper ──────────────────────────────────────────────────────────────────

const defaultComm = (
  channel: CommunicationPreference['channel'] = 'email',
  frequency: CommunicationPreference['frequency'] = 'weekly'
): CommunicationPreference => ({ channel, frequency });

// ─── CLIENTS ─────────────────────────────────────────────────────────────────

export const SEED_CLIENTS: SeedClient[] = [

  // ── Client 1: وزارة الصحة ──────────────────────────────────────────────
  {
    ref: 'C01',
    name: { ar: 'وزارة الصحة', en: 'Ministry of Health' },
    type: 'government',
    sector: 'healthcare',
    status: 'active',
    relationshipHealth: 'green',
    strategicPriorities: [
      { ar: 'رقمنة الخدمات الصحية بنسبة 95% بحلول 2026', en: 'Digitise 95% of health services by 2026' },
      { ar: 'تحقيق معايير الاعتماد الدولي JCI في 12 مستشفى', en: 'Achieve JCI international accreditation in 12 hospitals' },
      { ar: 'خفض معدل الأخطاء الطبية بنسبة 40%',           en: 'Reduce medical errors by 40%' },
    ],
    painPoints: [
      { ar: 'تشتت الأنظمة الصحية وضعف التكامل بينها',      en: 'Fragmented health systems with poor integration' },
      { ar: 'ارتفاع معدل الانتظار في المستشفيات الحكومية',  en: 'High waiting times in government hospitals' },
      { ar: 'محدودية التحليلات الصحية في دعم القرار',       en: 'Limited health analytics for decision support' },
    ],
    successCriteria: [
      { ar: 'خفض متوسط وقت الانتظار إلى أقل من 15 دقيقة',  en: 'Reduce average wait time to under 15 minutes' },
      { ar: 'وصول نسبة رضا المرضى إلى 90%',                en: 'Reach 90% patient satisfaction rate' },
      { ar: 'تكامل 100% للسجلات الطبية الإلكترونية',       en: '100% integration of electronic medical records' },
    ],
    communicationPreference: defaultComm('teams', 'weekly'),
    activeProjectsCount:   2,
    goalsCount:            2,
    openRisksCount:        1,
    pendingDecisionsCount: 1,
  },

  // ── Client 2: هيئة الزكاة والضريبة والجمارك ───────────────────────────
  {
    ref: 'C02',
    name: { ar: 'هيئة الزكاة والضريبة والجمارك', en: 'Zakat, Tax and Customs Authority (ZATCA)' },
    type: 'government',
    sector: 'finance',
    status: 'active',
    relationshipHealth: 'amber',
    strategicPriorities: [
      { ar: 'أتمتة 90% من عمليات التحقق الضريبي', en: 'Automate 90% of tax verification operations' },
      { ar: 'خفض نسبة التهرب الضريبي بمقدار النصف', en: 'Halve the tax evasion rate' },
      { ar: 'تحسين تجربة دافعي الضرائب رقمياً',    en: 'Improve digital taxpayer experience' },
    ],
    painPoints: [
      { ar: 'حجم التعاملات الضخم يُثقل العمليات اليدوية',  en: 'Massive transaction volume burdens manual operations' },
      { ar: 'صعوبة اكتشاف الغش والتهرب الضريبي',          en: 'Difficulty detecting tax fraud and evasion' },
      { ar: 'تأخر في الربط مع الأنظمة الحكومية الأخرى',   en: 'Delays in integration with other government systems' },
    ],
    successCriteria: [
      { ar: 'تقليل وقت معالجة الإقرارات إلى أقل من 24 ساعة', en: 'Reduce declaration processing to under 24 hours' },
      { ar: 'اكتشاف 95% من حالات الغش بالذكاء الاصطناعي',  en: 'Detect 95% of fraud cases using AI' },
    ],
    communicationPreference: defaultComm('email', 'bi_weekly'),
    activeProjectsCount:   1,
    goalsCount:            2,
    openRisksCount:        2,
    pendingDecisionsCount: 2,
  },

  // ── Client 3: شركة أرامكو السعودية ────────────────────────────────────
  {
    ref: 'C03',
    name: { ar: 'أرامكو السعودية', en: 'Saudi Aramco' },
    type: 'semi_gov',
    sector: 'energy',
    status: 'active',
    relationshipHealth: 'green',
    strategicPriorities: [
      { ar: 'رفع المحتوى المحلي في سلسلة التوريد إلى 75%', en: 'Raise local content in supply chain to 75%' },
      { ar: 'تحقيق الحياد الكربوني في العمليات بحلول 2035', en: 'Achieve carbon neutrality in operations by 2035' },
      { ar: 'تطوير منظومة إدارة المشاريع الرأسمالية',      en: 'Develop capital projects management system' },
    ],
    painPoints: [
      { ar: 'تعقيد إدارة المشاريع الرأسمالية المتعددة',   en: 'Complexity of managing multiple capital projects' },
      { ar: 'ضعف الرؤية الموحدة لأداء المحفظة الاستثمارية', en: 'Weak unified view of investment portfolio performance' },
    ],
    successCriteria: [
      { ar: 'توحيد منصة إدارة المشاريع في جميع الإدارات', en: 'Unify project management platform across all divisions' },
      { ar: 'خفض تجاوز ميزانية المشاريع إلى أقل من 5%',  en: 'Reduce project budget overrun to under 5%' },
    ],
    communicationPreference: defaultComm('zoom', 'monthly'),
    activeProjectsCount:   1,
    goalsCount:            2,
    openRisksCount:        0,
    pendingDecisionsCount: 1,
  },
];

// ─── STAKEHOLDERS ─────────────────────────────────────────────────────────────

export const SEED_STAKEHOLDERS: SeedStakeholder[] = [

  // ── Ministry of Health ──
  {
    clientRef: 'C01', name: 'د. فيصل العمري', role: 'وكيل وزارة الصحة للتحول الرقمي',
    email: 'f.omari@moh.gov.sa', phone: '+966-11-XXX-XXXX',
    stakeholderType: 'decision_maker', authorityLevel: 'high',
    communicationPreference: defaultComm('teams', 'weekly'),
    isDecisionMaker: true, isActive: true,
  },
  {
    clientRef: 'C01', name: 'م. سارة القحطاني', role: 'مدير مشاريع الصحة الرقمية',
    email: 's.qahtani@moh.gov.sa',
    stakeholderType: 'technical_contact', authorityLevel: 'medium',
    communicationPreference: defaultComm('email', 'weekly'),
    isDecisionMaker: false, isActive: true,
  },

  // ── ZATCA ──
  {
    clientRef: 'C02', name: 'أ. محمد الشهراني', role: 'نائب الرئيس للتحول الرقمي',
    email: 'm.shahrani@zatca.gov.sa',
    stakeholderType: 'sponsor', authorityLevel: 'high',
    communicationPreference: defaultComm('email', 'bi_weekly'),
    isDecisionMaker: true, isActive: true,
  },
  {
    clientRef: 'C02', name: 'أ. نورة الزهراني', role: 'مدير إدارة المشاريع',
    email: 'n.zahrani@zatca.gov.sa',
    stakeholderType: 'reviewer', authorityLevel: 'medium',
    communicationPreference: defaultComm('whatsapp', 'weekly'),
    isDecisionMaker: false, isActive: true,
  },

  // ── Aramco ──
  {
    clientRef: 'C03', name: 'Eng. Khalid Al-Falih', role: 'VP Capital Projects',
    email: 'k.alfalih@aramco.com',
    stakeholderType: 'decision_maker', authorityLevel: 'high',
    communicationPreference: defaultComm('zoom', 'monthly'),
    isDecisionMaker: true, isActive: true,
  },
  {
    clientRef: 'C03', name: 'Eng. Lara Mansour', role: 'PMO Director',
    email: 'l.mansour@aramco.com',
    stakeholderType: 'sponsor', authorityLevel: 'high',
    communicationPreference: defaultComm('teams', 'weekly'),
    isDecisionMaker: false, isActive: true,
  },
];

// ─── CLIENT GOALS ─────────────────────────────────────────────────────────────

export const SEED_GOALS: SeedGoal[] = [

  // ── Ministry of Health ──
  {
    clientRef: 'C01',
    ownerStakeholderRef: 'C01-S1',
    name:        { ar: 'رقمنة الخدمات الصحية',       en: 'Digitalise Health Services' },
    description: { ar: 'رقمنة جميع خدمات العيادات الخارجية والطوارئ والمختبرات',
                   en: 'Digitalise all outpatient, emergency, and lab services' },
    kpiName:     { ar: 'نسبة الخدمات الصحية المرقمنة', en: 'Health services digitisation rate' },
    targetValue: 95, currentValue: 62, unit: '%',
    progressPercentage: 65,
    priority: 'critical', status: 'active', linkedProjectIds: [],
  },
  {
    clientRef: 'C01',
    ownerStakeholderRef: 'C01-S1',
    name:        { ar: 'تحسين تجربة المرضى',           en: 'Improve Patient Experience' },
    description: { ar: 'خفض وقت الانتظار ورفع مؤشر رضا المرضى عبر الحلول الرقمية',
                   en: 'Reduce wait times and improve satisfaction via digital solutions' },
    kpiName:     { ar: 'متوسط وقت انتظار المرضى (دقيقة)', en: 'Average patient wait time (minutes)' },
    targetValue: 15, currentValue: 42, unit: 'min',
    progressPercentage: 28,
    priority: 'high', status: 'active', linkedProjectIds: [],
  },

  // ── ZATCA ──
  {
    clientRef: 'C02',
    ownerStakeholderRef: 'C02-S1',
    name:        { ar: 'أتمتة التحقق الضريبي',          en: 'Automate Tax Verification' },
    description: { ar: 'أتمتة عمليات التحقق من الإقرارات الضريبية باستخدام الذكاء الاصطناعي',
                   en: 'Automate tax declaration verification using AI' },
    kpiName:     { ar: 'نسبة الإقرارات المعالجة آلياً', en: 'Auto-processed declarations rate' },
    targetValue: 90, currentValue: 45, unit: '%',
    progressPercentage: 50,
    priority: 'critical', status: 'active', linkedProjectIds: [],
  },
  {
    clientRef: 'C02',
    ownerStakeholderRef: 'C02-S1',
    name:        { ar: 'تحسين اكتشاف التهرب الضريبي',   en: 'Improve Tax Fraud Detection' },
    description: { ar: 'رفع دقة وسرعة اكتشاف حالات التهرب الضريبي',
                   en: 'Increase accuracy and speed of tax evasion detection' },
    kpiName:     { ar: 'نسبة اكتشاف حالات الغش',       en: 'Fraud detection rate' },
    targetValue: 95, currentValue: 58, unit: '%',
    progressPercentage: 61,
    priority: 'high', status: 'active', linkedProjectIds: [],
  },

  // ── Aramco ──
  {
    clientRef: 'C03',
    ownerStakeholderRef: 'C03-S2',
    name:        { ar: 'توحيد إدارة المشاريع الرأسمالية', en: 'Unify Capital Projects Management' },
    description: { ar: 'إنشاء منصة موحدة لإدارة كل المشاريع الرأسمالية',
                   en: 'Build a unified platform for all capital project management' },
    kpiName:     { ar: 'عدد الإدارات المنضمة للمنصة الموحدة', en: 'Divisions on unified platform' },
    targetValue: 12, currentValue: 4, unit: 'divisions',
    progressPercentage: 33,
    priority: 'critical', status: 'active', linkedProjectIds: [],
  },
  {
    clientRef: 'C03',
    ownerStakeholderRef: 'C03-S2',
    name:        { ar: 'خفض تجاوزات ميزانية المشاريع',  en: 'Reduce Project Budget Overruns' },
    description: { ar: 'تطبيق ضوابط مالية صارمة وتحسين دقة التخطيط',
                   en: 'Apply strict financial controls and improve planning accuracy' },
    kpiName:     { ar: 'متوسط تجاوز الميزانية',        en: 'Average budget overrun' },
    targetValue: 5, currentValue: 14, unit: '%',
    progressPercentage: 40,
    priority: 'high', status: 'active', linkedProjectIds: [],
  },
];

// ─── DECISIONS ────────────────────────────────────────────────────────────────

export const SEED_DECISIONS: SeedDecision[] = [
  {
    title: 'اعتماد ميزانية مرحلة التوسع — مشروع الصحة الرقمية',
    context: 'المرحلة الثانية من مشروع التحول الرقمي تتطلب ميزانية إضافية بقيمة 12 مليون ريال لتغطية التوسع في 4 مستشفيات جديدة',
    options: ['اعتماد الميزانية كاملاً', 'اعتماد 50% والمراجعة ربع السنوية', 'تأجيل القرار للنصف الثاني'],
    recommendation: 'اعتماد الميزانية كاملاً لضمان الجدول الزمني',
    approver: 'system',
    requiredByDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) as any,
    impact: 'تأخير 3 أشهر إذا لم يُعتمد في الموعد',
    status: 'pending',
  },
  {
    title: 'اختيار مزود خدمة الحوسبة السحابية لـ ZATCA',
    context: 'يجب الاختيار بين 3 مزودين رئيسيين: AWS GovCloud, Microsoft Azure Government, STC Cloud',
    options: ['AWS GovCloud', 'Microsoft Azure Government', 'STC Cloud'],
    recommendation: 'STC Cloud لضمان الامتثال للوائح البيانات المحلية',
    approver: 'system',
    requiredByDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) as any,
    impact: 'يؤثر على جدول التشغيل وتكاليف الامتثال',
    status: 'pending',
  },
  {
    title: 'الموافقة على خارطة طريق توحيد منصة أرامكو',
    context: 'تقرير المرحلة الأولى يوصي بتوسيع النطاق من 4 إلى 8 إدارات في الربع الثالث',
    options: ['التوسع الكامل Q3', 'التوسع التدريجي Q3-Q4', 'الانتظار حتى اكتمال التقييم'],
    recommendation: 'التوسع التدريجي Q3-Q4 لتقليل المخاطر',
    approver: 'system',
    requiredByDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000) as any,
    impact: 'يؤثر على جدول 8 مشاريع فرعية',
    status: 'pending',
  },
];
