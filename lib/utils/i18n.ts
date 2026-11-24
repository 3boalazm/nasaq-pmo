/**
 * i18n Utility — Arabic / English translations
 * Package 1: Added Clients, Goals, Requests, Charter keys
 */

export type TranslationKey =
  // Navigation
  | 'nav.home' | 'nav.myWork' | 'nav.notifications'
  | 'nav.clients' | 'nav.client360' | 'nav.clientGoals' | 'nav.stakeholders'
  | 'nav.intake' | 'nav.requests' | 'nav.prioritization' | 'nav.approvals'
  | 'nav.projects' | 'nav.allProjects' | 'nav.charter' | 'nav.tasks'
  | 'nav.timeline' | 'nav.deliverables'
  | 'nav.control' | 'nav.risks' | 'nav.issues' | 'nav.changeRequests'
  | 'nav.decisions' | 'nav.reporting' | 'nav.clientReports'
  | 'nav.executiveDashboard' | 'nav.portfolio' | 'nav.outcomes'
  | 'nav.knowledge' | 'nav.lessons' | 'nav.templates'
  | 'nav.administration' | 'nav.users' | 'nav.roles' | 'nav.settings' | 'nav.auditLogs'
  // Common
  | 'common.save' | 'common.cancel' | 'common.edit' | 'common.delete' | 'common.archive'
  | 'common.create' | 'common.submit' | 'common.approve' | 'common.reject' | 'common.defer'
  | 'common.search' | 'common.filter' | 'common.all' | 'common.actions'
  | 'common.status' | 'common.priority' | 'common.owner' | 'common.date' | 'common.notes'
  | 'common.name' | 'common.description' | 'common.type' | 'common.sector'
  | 'common.loading' | 'common.error' | 'common.retry' | 'common.comingSoon'
  | 'common.noData' | 'common.view' | 'common.back' | 'common.close'
  // Status labels
  | 'status.active' | 'status.inactive' | 'status.draft' | 'status.submitted'
  | 'status.underReview' | 'status.approved' | 'status.rejected' | 'status.deferred'
  | 'status.converted' | 'status.planned' | 'status.onHold' | 'status.delayed'
  | 'status.completed' | 'status.cancelled' | 'status.archived' | 'status.open'
  | 'status.mitigated' | 'status.accepted' | 'status.closed' | 'status.achieved'
  | 'status.pending' | 'status.decided'
  // Priority labels
  | 'priority.critical' | 'priority.high' | 'priority.medium' | 'priority.low'
  // Client module
  | 'client.title' | 'client.new' | 'client.search' | 'client.total'
  | 'client.name' | 'client.nameEn' | 'client.type' | 'client.sector'
  | 'client.status' | 'client.strategicPriorities' | 'client.painPoints'
  | 'client.successCriteria' | 'client.website' | 'client.notes'
  | 'client.activeProjects' | 'client.goalsCount' | 'client.openRisks'
  | 'client.pendingDecisions' | 'client.overview' | 'client.stakeholders'
  | 'client.goals' | 'client.projects' | 'client.empty' | 'client.emptyHint'
  // Client types
  | 'clientType.government' | 'clientType.semi_government' | 'clientType.private'
  | 'clientType.ngo' | 'clientType.other'
  // Sectors
  | 'sector.health' | 'sector.education' | 'sector.finance' | 'sector.infrastructure'
  | 'sector.technology' | 'sector.energy' | 'sector.retail' | 'sector.manufacturing'
  | 'sector.transport' | 'sector.other'
  // Stakeholder module
  | 'stakeholder.name' | 'stakeholder.nameEn' | 'stakeholder.role' | 'stakeholder.email'
  | 'stakeholder.phone' | 'stakeholder.authority' | 'stakeholder.channel'
  | 'stakeholder.frequency' | 'stakeholder.add' | 'stakeholder.empty'
  | 'stakeholder.decisionMaker' | 'stakeholder.influencer' | 'stakeholder.technical'
  // Goal module
  | 'goal.title' | 'goal.new' | 'goal.name' | 'goal.nameEn' | 'goal.description'
  | 'goal.priority' | 'goal.owner' | 'goal.ownerRole' | 'goal.targetDate'
  | 'goal.progress' | 'goal.kpis' | 'goal.status' | 'goal.linkedProjects'
  | 'goal.empty' | 'goal.emptyHint' | 'goal.noLinkedProjects' | 'goal.addKpi'
  | 'goal.kpiName' | 'goal.kpiUnit' | 'goal.kpiTarget' | 'goal.kpiCurrent'
  | 'goal.kpiBaseline' | 'goal.kpiFrequency'
  // Request module
  | 'request.title' | 'request.new' | 'request.clientName' | 'request.linkedGoals'
  | 'request.businessNeed' | 'request.expectedOutcome' | 'request.urgency'
  | 'request.estimatedValue' | 'request.estimatedSize' | 'request.sponsor'
  | 'request.priorityScore' | 'request.status' | 'request.empty' | 'request.emptyHint'
  | 'request.approve' | 'request.reject' | 'request.defer' | 'request.submit'
  | 'request.recall' | 'request.rationale' | 'request.deferUntil'
  | 'request.approvalRecord' | 'request.decidedBy' | 'request.decidedAt'
  // Dashboard
  | 'dashboard.welcome' | 'dashboard.decisionsRequired' | 'dashboard.redProjects'
  | 'dashboard.overdueDeliverables' | 'dashboard.escalatedIssues'
  | 'dashboard.totalProjects' | 'dashboard.activeProjects' | 'dashboard.totalClients'
  | 'dashboard.pendingRequests' | 'dashboard.openRisks' | 'dashboard.pendingDecisions'
  | 'dashboard.noActions' | 'dashboard.upcomingMilestones';

type Translations = Record<TranslationKey, string>;

const ar: Translations = {
  // Navigation
  'nav.home':              'الرئيسية',
  'nav.myWork':            'عملي',
  'nav.notifications':     'الإشعارات',
  'nav.clients':           'العملاء',
  'nav.client360':         'ملف العميل 360',
  'nav.clientGoals':       'أهداف العملاء',
  'nav.stakeholders':      'أصحاب المصلحة',
  'nav.intake':            'الإدخال',
  'nav.requests':          'طلبات المشاريع',
  'nav.prioritization':    'التحديد والترتيب',
  'nav.approvals':         'الاعتمادات',
  'nav.projects':          'المشاريع',
  'nav.allProjects':       'كل المشاريع',
  'nav.charter':           'الميثاق',
  'nav.tasks':             'المهام',
  'nav.timeline':          'الجدول الزمني',
  'nav.deliverables':      'التسليمات',
  'nav.control':           'التحكم',
  'nav.risks':             'المخاطر',
  'nav.issues':            'المشكلات',
  'nav.changeRequests':    'طلبات التغيير',
  'nav.decisions':         'القرارات',
  'nav.reporting':         'التقارير',
  'nav.clientReports':     'تقارير العملاء',
  'nav.executiveDashboard':'لوحة القيادة',
  'nav.portfolio':         'المحفظة',
  'nav.outcomes':          'النتائج والفوائد',
  'nav.knowledge':         'المعرفة',
  'nav.lessons':           'الدروس المستفادة',
  'nav.templates':         'النماذج',
  'nav.administration':    'الإدارة',
  'nav.users':             'المستخدمون',
  'nav.roles':             'الأدوار والصلاحيات',
  'nav.settings':          'الإعدادات',
  'nav.auditLogs':         'سجل التدقيق',
  // Common
  'common.save':           'حفظ',
  'common.cancel':         'إلغاء',
  'common.edit':           'تعديل',
  'common.delete':         'حذف',
  'common.archive':        'أرشفة',
  'common.create':         'إنشاء',
  'common.submit':         'إرسال',
  'common.approve':        'اعتماد',
  'common.reject':         'رفض',
  'common.defer':          'تأجيل',
  'common.search':         'بحث',
  'common.filter':         'تصفية',
  'common.all':            'الكل',
  'common.actions':        'إجراءات',
  'common.status':         'الحالة',
  'common.priority':       'الأولوية',
  'common.owner':          'المسؤول',
  'common.date':           'التاريخ',
  'common.notes':          'ملاحظات',
  'common.name':           'الاسم',
  'common.description':    'الوصف',
  'common.type':           'النوع',
  'common.sector':         'القطاع',
  'common.loading':        'جار التحميل...',
  'common.error':          'حدث خطأ',
  'common.retry':          'إعادة المحاولة',
  'common.comingSoon':     'قريباً',
  'common.noData':         'لا توجد بيانات',
  'common.view':           'عرض',
  'common.back':           'رجوع',
  'common.close':          'إغلاق',
  // Status
  'status.active':         'نشط',
  'status.inactive':       'غير نشط',
  'status.draft':          'مسودة',
  'status.submitted':      'مُرسل',
  'status.underReview':    'قيد المراجعة',
  'status.approved':       'معتمد',
  'status.rejected':       'مرفوض',
  'status.deferred':       'مؤجل',
  'status.converted':      'تحوّل لمشروع',
  'status.planned':        'مخطط',
  'status.onHold':         'في الانتظار',
  'status.delayed':        'متأخر',
  'status.completed':      'مكتمل',
  'status.cancelled':      'ملغى',
  'status.archived':       'مؤرشف',
  'status.open':           'مفتوح',
  'status.mitigated':      'مُخفَّف',
  'status.accepted':       'مقبول',
  'status.closed':         'مغلق',
  'status.achieved':       'محقق',
  'status.pending':        'قيد الانتظار',
  'status.decided':        'تم اتخاذ قرار',
  // Priority
  'priority.critical':     'حرج',
  'priority.high':         'عالي',
  'priority.medium':       'متوسط',
  'priority.low':          'منخفض',
  // Client
  'client.title':          'العملاء',
  'client.new':            'عميل جديد',
  'client.search':         'البحث عن عميل...',
  'client.total':          'إجمالي العملاء',
  'client.name':           'اسم العميل',
  'client.nameEn':         'الاسم بالإنجليزية',
  'client.type':           'نوع العميل',
  'client.sector':         'القطاع',
  'client.status':         'الحالة',
  'client.strategicPriorities': 'الأولويات الاستراتيجية',
  'client.painPoints':     'نقاط الألم',
  'client.successCriteria':'معايير النجاح',
  'client.website':        'الموقع الإلكتروني',
  'client.notes':          'ملاحظات',
  'client.activeProjects': 'المشاريع النشطة',
  'client.goalsCount':     'الأهداف',
  'client.openRisks':      'المخاطر المفتوحة',
  'client.pendingDecisions':'قرارات معلقة',
  'client.overview':       'نظرة عامة',
  'client.stakeholders':   'أصحاب المصلحة',
  'client.goals':          'الأهداف',
  'client.projects':       'المشاريع',
  'client.empty':          'لا يوجد عملاء حتى الآن',
  'client.emptyHint':      'ابدأ بإضافة أول عميل لتتمكن من إنشاء الأهداف والمشاريع',
  // Client types
  'clientType.government':     'حكومي',
  'clientType.semi_government':'شبه حكومي',
  'clientType.private':        'خاص',
  'clientType.ngo':            'منظمة غير ربحية',
  'clientType.other':          'أخرى',
  // Sectors
  'sector.health':         'الصحة',
  'sector.education':      'التعليم',
  'sector.finance':        'المالية',
  'sector.infrastructure': 'البنية التحتية',
  'sector.technology':     'التقنية',
  'sector.energy':         'الطاقة',
  'sector.retail':         'التجزئة',
  'sector.manufacturing':  'التصنيع',
  'sector.transport':      'النقل',
  'sector.other':          'أخرى',
  // Stakeholder
  'stakeholder.name':      'الاسم',
  'stakeholder.nameEn':    'الاسم بالإنجليزية',
  'stakeholder.role':      'المسمى الوظيفي',
  'stakeholder.email':     'البريد الإلكتروني',
  'stakeholder.phone':     'رقم الهاتف',
  'stakeholder.authority': 'مستوى الصلاحية',
  'stakeholder.channel':   'قناة التواصل',
  'stakeholder.frequency': 'تكرار التواصل',
  'stakeholder.add':       'إضافة شخص',
  'stakeholder.empty':     'لا يوجد أشخاص مضافون',
  'stakeholder.decisionMaker': 'صاحب قرار',
  'stakeholder.influencer':    'مؤثر',
  'stakeholder.technical':     'جهة تقنية',
  // Goal
  'goal.title':            'الأهداف',
  'goal.new':              'هدف جديد',
  'goal.name':             'اسم الهدف',
  'goal.nameEn':           'الاسم بالإنجليزية',
  'goal.description':      'وصف الهدف',
  'goal.priority':         'الأولوية',
  'goal.owner':            'المسؤول (من جهة العميل)',
  'goal.ownerRole':        'المسمى الوظيفي',
  'goal.targetDate':       'تاريخ الإنجاز المستهدف',
  'goal.progress':         'نسبة التحقق',
  'goal.kpis':             'مؤشرات الأداء',
  'goal.status':           'الحالة',
  'goal.linkedProjects':   'المشاريع المرتبطة',
  'goal.empty':            'لا توجد أهداف لهذا العميل',
  'goal.emptyHint':        'الأهداف هي الأساس — كل مشروع يجب أن يرتبط بهدف',
  'goal.noLinkedProjects': 'لا توجد مشاريع مرتبطة بهذا الهدف',
  'goal.addKpi':           'إضافة مؤشر أداء',
  'goal.kpiName':          'اسم المؤشر',
  'goal.kpiUnit':          'الوحدة',
  'goal.kpiTarget':        'القيمة المستهدفة',
  'goal.kpiCurrent':       'القيمة الحالية',
  'goal.kpiBaseline':      'القيمة الأساسية',
  'goal.kpiFrequency':     'تكرار القياس',
  // Request
  'request.title':         'طلبات المشاريع',
  'request.new':           'طلب جديد',
  'request.clientName':    'العميل',
  'request.linkedGoals':   'الأهداف المرتبطة',
  'request.businessNeed':  'الحاجة التجارية',
  'request.expectedOutcome':'النتيجة المتوقعة',
  'request.urgency':       'مستوى الإلحاح',
  'request.estimatedValue':'القيمة المقدرة (ريال)',
  'request.estimatedSize': 'حجم المشروع المقدر',
  'request.sponsor':       'الراعي',
  'request.priorityScore': 'درجة الأولوية',
  'request.status':        'الحالة',
  'request.empty':         'لا توجد طلبات مشاريع',
  'request.emptyHint':     'أرسل طلباً لبدء مشروع مرتبط بهدف العميل',
  'request.approve':       'اعتماد الطلب',
  'request.reject':        'رفض الطلب',
  'request.defer':         'تأجيل الطلب',
  'request.submit':        'إرسال للمراجعة',
  'request.recall':        'سحب الطلب',
  'request.rationale':     'المبرر / السبب',
  'request.deferUntil':    'التأجيل حتى',
  'request.approvalRecord':'سجل القرار',
  'request.decidedBy':     'القرار بواسطة',
  'request.decidedAt':     'تاريخ القرار',
  // Dashboard
  'dashboard.welcome':         'مرحباً',
  'dashboard.decisionsRequired':'قرارات تتطلب إجراءً',
  'dashboard.redProjects':     'مشاريع بحالة حرجة',
  'dashboard.overdueDeliverables':'تسليمات متأخرة',
  'dashboard.escalatedIssues': 'مشكلات مُصعَّدة',
  'dashboard.totalProjects':   'إجمالي المشاريع',
  'dashboard.activeProjects':  'المشاريع النشطة',
  'dashboard.totalClients':    'إجمالي العملاء',
  'dashboard.pendingRequests': 'طلبات معلقة',
  'dashboard.openRisks':       'مخاطر مفتوحة',
  'dashboard.pendingDecisions':'قرارات معلقة',
  'dashboard.noActions':       'لا توجد إجراءات معلقة — كل شيء في موعده',
  'dashboard.upcomingMilestones':'محطات قادمة',
};

const en: Translations = {
  // Navigation
  'nav.home':              'Home',
  'nav.myWork':            'My Work',
  'nav.notifications':     'Notifications',
  'nav.clients':           'Clients',
  'nav.client360':         'Client 360',
  'nav.clientGoals':       'Client Goals',
  'nav.stakeholders':      'Stakeholders',
  'nav.intake':            'Intake',
  'nav.requests':          'Project Requests',
  'nav.prioritization':    'Prioritization',
  'nav.approvals':         'Approvals',
  'nav.projects':          'Projects',
  'nav.allProjects':       'All Projects',
  'nav.charter':           'Charter',
  'nav.tasks':             'Tasks',
  'nav.timeline':          'Timeline',
  'nav.deliverables':      'Deliverables',
  'nav.control':           'Control',
  'nav.risks':             'Risks',
  'nav.issues':            'Issues',
  'nav.changeRequests':    'Change Requests',
  'nav.decisions':         'Decisions',
  'nav.reporting':         'Reporting',
  'nav.clientReports':     'Client Reports',
  'nav.executiveDashboard':'Executive Dashboard',
  'nav.portfolio':         'Portfolio',
  'nav.outcomes':          'Outcomes & Benefits',
  'nav.knowledge':         'Knowledge',
  'nav.lessons':           'Lessons Learned',
  'nav.templates':         'Templates',
  'nav.administration':    'Administration',
  'nav.users':             'Users',
  'nav.roles':             'Roles & Permissions',
  'nav.settings':          'Settings',
  'nav.auditLogs':         'Audit Logs',
  // Common
  'common.save':           'Save',
  'common.cancel':         'Cancel',
  'common.edit':           'Edit',
  'common.delete':         'Delete',
  'common.archive':        'Archive',
  'common.create':         'Create',
  'common.submit':         'Submit',
  'common.approve':        'Approve',
  'common.reject':         'Reject',
  'common.defer':          'Defer',
  'common.search':         'Search',
  'common.filter':         'Filter',
  'common.all':            'All',
  'common.actions':        'Actions',
  'common.status':         'Status',
  'common.priority':       'Priority',
  'common.owner':          'Owner',
  'common.date':           'Date',
  'common.notes':          'Notes',
  'common.name':           'Name',
  'common.description':    'Description',
  'common.type':           'Type',
  'common.sector':         'Sector',
  'common.loading':        'Loading...',
  'common.error':          'An error occurred',
  'common.retry':          'Retry',
  'common.comingSoon':     'Coming Soon',
  'common.noData':         'No data available',
  'common.view':           'View',
  'common.back':           'Back',
  'common.close':          'Close',
  // Status
  'status.active':         'Active',
  'status.inactive':       'Inactive',
  'status.draft':          'Draft',
  'status.submitted':      'Submitted',
  'status.underReview':    'Under Review',
  'status.approved':       'Approved',
  'status.rejected':       'Rejected',
  'status.deferred':       'Deferred',
  'status.converted':      'Converted to Project',
  'status.planned':        'Planned',
  'status.onHold':         'On Hold',
  'status.delayed':        'Delayed',
  'status.completed':      'Completed',
  'status.cancelled':      'Cancelled',
  'status.archived':       'Archived',
  'status.open':           'Open',
  'status.mitigated':      'Mitigated',
  'status.accepted':       'Accepted',
  'status.closed':         'Closed',
  'status.achieved':       'Achieved',
  'status.pending':        'Pending',
  'status.decided':        'Decided',
  // Priority
  'priority.critical':     'Critical',
  'priority.high':         'High',
  'priority.medium':       'Medium',
  'priority.low':          'Low',
  // Client
  'client.title':          'Clients',
  'client.new':            'New Client',
  'client.search':         'Search clients...',
  'client.total':          'Total Clients',
  'client.name':           'Client Name',
  'client.nameEn':         'Name in English',
  'client.type':           'Client Type',
  'client.sector':         'Sector',
  'client.status':         'Status',
  'client.strategicPriorities': 'Strategic Priorities',
  'client.painPoints':     'Pain Points',
  'client.successCriteria':'Success Criteria',
  'client.website':        'Website',
  'client.notes':          'Notes',
  'client.activeProjects': 'Active Projects',
  'client.goalsCount':     'Goals',
  'client.openRisks':      'Open Risks',
  'client.pendingDecisions':'Pending Decisions',
  'client.overview':       'Overview',
  'client.stakeholders':   'Stakeholders',
  'client.goals':          'Goals',
  'client.projects':       'Projects',
  'client.empty':          'No clients yet',
  'client.emptyHint':      'Start by adding your first client to create goals and projects',
  // Client types
  'clientType.government':     'Government',
  'clientType.semi_government':'Semi-Government',
  'clientType.private':        'Private',
  'clientType.ngo':            'NGO',
  'clientType.other':          'Other',
  // Sectors
  'sector.health':         'Health',
  'sector.education':      'Education',
  'sector.finance':        'Finance',
  'sector.infrastructure': 'Infrastructure',
  'sector.technology':     'Technology',
  'sector.energy':         'Energy',
  'sector.retail':         'Retail',
  'sector.manufacturing':  'Manufacturing',
  'sector.transport':      'Transport',
  'sector.other':          'Other',
  // Stakeholder
  'stakeholder.name':      'Name',
  'stakeholder.nameEn':    'Name (English)',
  'stakeholder.role':      'Job Title',
  'stakeholder.email':     'Email',
  'stakeholder.phone':     'Phone',
  'stakeholder.authority': 'Authority Level',
  'stakeholder.channel':   'Communication Channel',
  'stakeholder.frequency': 'Communication Frequency',
  'stakeholder.add':       'Add Person',
  'stakeholder.empty':     'No stakeholders added yet',
  'stakeholder.decisionMaker': 'Decision Maker',
  'stakeholder.influencer':    'Influencer',
  'stakeholder.technical':     'Technical Contact',
  // Goal
  'goal.title':            'Goals',
  'goal.new':              'New Goal',
  'goal.name':             'Goal Name',
  'goal.nameEn':           'Name in English',
  'goal.description':      'Goal Description',
  'goal.priority':         'Priority',
  'goal.owner':            'Owner (Client Side)',
  'goal.ownerRole':        'Job Title',
  'goal.targetDate':       'Target Achievement Date',
  'goal.progress':         'Achievement %',
  'goal.kpis':             'KPIs',
  'goal.status':           'Status',
  'goal.linkedProjects':   'Linked Projects',
  'goal.empty':            'No goals defined for this client',
  'goal.emptyHint':        'Goals are the foundation — every project must link to a goal',
  'goal.noLinkedProjects': 'No projects linked to this goal',
  'goal.addKpi':           'Add KPI',
  'goal.kpiName':          'KPI Name',
  'goal.kpiUnit':          'Unit',
  'goal.kpiTarget':        'Target Value',
  'goal.kpiCurrent':       'Current Value',
  'goal.kpiBaseline':      'Baseline Value',
  'goal.kpiFrequency':     'Measurement Frequency',
  // Request
  'request.title':         'Project Requests',
  'request.new':           'New Request',
  'request.clientName':    'Client',
  'request.linkedGoals':   'Linked Goals',
  'request.businessNeed':  'Business Need',
  'request.expectedOutcome':'Expected Outcome',
  'request.urgency':       'Urgency',
  'request.estimatedValue':'Estimated Value (SAR)',
  'request.estimatedSize': 'Estimated Size',
  'request.sponsor':       'Sponsor',
  'request.priorityScore': 'Priority Score',
  'request.status':        'Status',
  'request.empty':         'No project requests yet',
  'request.emptyHint':     'Submit a request to start a project linked to a client goal',
  'request.approve':       'Approve Request',
  'request.reject':        'Reject Request',
  'request.defer':         'Defer Request',
  'request.submit':        'Submit for Review',
  'request.recall':        'Recall to Draft',
  'request.rationale':     'Rationale / Reason',
  'request.deferUntil':    'Defer Until',
  'request.approvalRecord':'Approval Record',
  'request.decidedBy':     'Decided By',
  'request.decidedAt':     'Decision Date',
  // Dashboard
  'dashboard.welcome':         'Welcome',
  'dashboard.decisionsRequired':'Decisions Required',
  'dashboard.redProjects':     'Red Projects',
  'dashboard.overdueDeliverables':'Overdue Deliverables',
  'dashboard.escalatedIssues': 'Escalated Issues',
  'dashboard.totalProjects':   'Total Projects',
  'dashboard.activeProjects':  'Active Projects',
  'dashboard.totalClients':    'Total Clients',
  'dashboard.pendingRequests': 'Pending Requests',
  'dashboard.openRisks':       'Open Risks',
  'dashboard.pendingDecisions':'Pending Decisions',
  'dashboard.noActions':       'No pending actions — everything is on track',
  'dashboard.upcomingMilestones':'Upcoming Milestones',
};

const translations: Record<string, Translations> = { ar, en };

export function t(key: TranslationKey, locale: string): string {
  return translations[locale]?.[key] ?? translations['ar'][key] ?? key;
}

export function getLocaleDir(locale: string): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
