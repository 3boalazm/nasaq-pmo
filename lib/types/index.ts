/**
 * PMO Strategy Execution Platform — Core TypeScript Types
 * Single source of truth — verified against tsc --noEmit output
 *
 * Foundation Data Model (v2):
 * - LocalizedText       : bilingual {ar, en} — used everywhere
 * - Client              : root entity, bilingual, relationshipHealth RAG
 * - Stakeholder         : belongs to client, stakeholderType, isDecisionMaker
 * - ClientGoal          : bilingual, ownerStakeholderId, single KPI model
 * - Project             : requires clientId + linkedGoalIds, ragStatus
 * - StrategicObjective  : bilingual name/kpi, owner, priority, perspectiveLayer
 * - AuditLog            : uses 'entity' (not 'entityType') to match firebase/service.ts
 * - DashboardMetrics    : includes orgId + generatedAt to match pmoServices return
 * - UserRole            : includes platform_admin (used in AuthContext)
 * - UserProfile         : includes preferredLocale (used in AuthContext)
 */

// ─────────────────────────────────────────────
// PRIMITIVES
// ─────────────────────────────────────────────

export type Locale   = 'ar' | 'en';
export type Priority = 'critical' | 'high' | 'medium' | 'low';

/**
 * Bilingual text — the canonical type for all user-facing strings.
 * Every label, name, description visible in the UI must use this.
 */
export interface LocalizedText {
  ar: string;
  en: string;
}

/** RAG status — used for project health and client relationship health */
export type RAGStatus = 'red' | 'amber' | 'green';

/**
 * Communication preference — unified across Client and Stakeholder.
 * channel: preferred medium
 * frequency: how often
 * preferredLanguage: Arabic or English
 */
export interface CommunicationPreference {
  channel:           'email' | 'phone' | 'whatsapp' | 'teams' | 'zoom' | 'in_person';
  frequency:         'daily' | 'weekly' | 'bi_weekly' | 'monthly' | 'as_needed';
  preferredLanguage?: Locale;
}

export interface AuditFields {
  orgId:     string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted?: boolean;
}

// ─────────────────────────────────────────────
// USER & AUTH
// platform_admin required by AuthContext.tsx canWrite/isAdmin
// preferredLocale required by AuthContext.tsx locale derivation
// ─────────────────────────────────────────────

export type UserRole =
  | 'platform_admin'
  | 'org_admin'
  | 'pmo_director'
  | 'consultant'
  | 'project_manager'
  | 'team_member'
  | 'project_sponsor'
  | 'client_executive'
  | 'client_stakeholder';

export interface UserProfile {
  id:              string;
  email:           string;
  displayName:     string;
  displayNameEn?:  string;
  role:            UserRole;
  orgId:           string;
  locale:          Locale;
  preferredLocale?: Locale;      // used in AuthContext.tsx line 156
  avatarUrl?:      string;
  isActive:        boolean;
  createdAt:       Date;
  updatedAt:       Date;
}

// ─────────────────────────────────────────────
// AUDIT — AuditAction, AuditEntity, AuditLog
// firebase/service.ts imports all three
// AuditLog.entity matches service.ts writeAuditLog parameter name
// ─────────────────────────────────────────────

export type AuditAction =
  | 'create' | 'update' | 'delete'
  | 'approve' | 'reject' | 'login' | 'logout' | 'export';

export type AuditEntity =
  | 'project'       | 'risk'         | 'benefit'
  | 'governance_gate'| 'decision'    | 'initiative'
  | 'objective'     | 'lesson'       | 'resource'
  | 'client'        | 'goal'         | 'project_request'
  | 'charter'       | 'user'         | 'organization';

export interface AuditLog {
  id:               string;
  orgId:            string;
  userId:           string;
  userEmail?:       string;
  userDisplayName?: string;         // optional — not always set by service
  action:           AuditAction;
  entity:           AuditEntity;    // 'entity' not 'entityType' — matches service.ts
  entityId:         string;
  changes?:         Record<string, { before: unknown; after: unknown }>;
  details?:         Record<string, unknown>;
  timestamp:        Date;
}

// ─────────────────────────────────────────────
// CLIENT ENTITIES — Foundation Data Model
// Client is the root entity. Nothing exists without a client.
// ─────────────────────────────────────────────

/**
 * Client sector — aligned to Saudi market segments.
 * Includes legacy values (health, finance, etc.) for backward compat.
 */
export type ClientSector =
  | 'government'
  | 'semi_government'
  | 'private'
  | 'healthcare'
  | 'education'
  | 'other'
  // legacy aliases kept for existing pages/seed data
  | 'health'
  | 'finance'
  | 'infrastructure'
  | 'technology'
  | 'energy'
  | 'retail'
  | 'manufacturing'
  | 'transport';

/** @deprecated Use ClientSector */
export type SectorType = ClientSector;

/**
 * Client type — legal/organisational classification.
 * Maps to NORA entity categories.
 */
export type ClientType = 'government' | 'semi_gov' | 'private' | 'internal'
  | 'semi_government' | 'ngo' | 'other';  // legacy aliases

/**
 * Client lifecycle status.
 * draft → active → on_hold → archived
 */
export type ClientStatus = 'draft' | 'active' | 'on_hold' | 'archived';

export interface Client extends AuditFields {
  id:     string;

  /** Bilingual client name */
  name: LocalizedText;

  sector: ClientSector;
  type:   ClientType;
  status: ClientStatus;

  /**
   * Overall relationship health — RAG.
   * Computed from: latest project RAG + last report date + open decisions.
   */
  relationshipHealth: RAGStatus;

  /** Key things the client is trying to achieve — bilingual */
  strategicPriorities: LocalizedText[];

  /** Pain points we are solving — bilingual */
  painPoints: LocalizedText[];

  /** How we measure success for this client — bilingual */
  successCriteria: LocalizedText[];

  communicationPreference: CommunicationPreference;

  // ── Denormalised counters (updated by service layer) ──
  activeProjectsCount:   number;
  goalsCount:            number;
  openRisksCount:        number;
  pendingDecisionsCount: number;

  // ── Optional metadata ──
  website?: string;
  notes?:   string;

  // ── Backward compat — pages still use these string fields ──
  /** @deprecated Use name.en */
  nameEn?: string;
}

// ─────────────────────────────────────────────
// STAKEHOLDER
// Belongs to a client. Goal owners must be stakeholders.
// ─────────────────────────────────────────────

/**
 * Stakeholder type — replaces old AuthorityLevel enum.
 * Maps to actual PMO roles in a client organisation.
 */
export type StakeholderType =
  | 'decision_maker'
  | 'sponsor'
  | 'technical_contact'
  | 'reviewer'
  | 'other';

/** Authority level — used for escalation routing */
export type StakeholderAuthorityLevel = 'high' | 'medium' | 'low'
  | 'decision_maker' | 'influencer' | 'stakeholder' | 'technical_contact'; // legacy

/**
 * @deprecated Use StakeholderType
 * Kept for backward compat with existing pages/services that import AuthorityLevel.
 */
export type AuthorityLevel = 'decision_maker' | 'influencer' | 'stakeholder' | 'technical_contact';

/** @deprecated Use CommunicationPreference.channel */
export type CommunicationChannel   = CommunicationPreference['channel'];
/** @deprecated Use CommunicationPreference.frequency */
export type CommunicationFrequency = CommunicationPreference['frequency'];

export interface Stakeholder {
  id:       string;
  clientId: string;
  orgId:    string;

  name:   string;
  role:   string;
  email:  string;
  phone?: string;

  stakeholderType:  StakeholderType;
  authorityLevel:   StakeholderAuthorityLevel;

  communicationPreference: CommunicationPreference;

  isDecisionMaker: boolean;
  isActive:        boolean;

  createdAt: Date;
  updatedAt?: Date;

  // ── Backward compat ──
  /** @deprecated Use communicationPreference.channel */
  communicationChannel?:   CommunicationPreference['channel'];
  /** @deprecated Use communicationPreference.frequency */
  communicationFrequency?: CommunicationPreference['frequency'];
  /** @deprecated Use name (no bilingual split needed for person names) */
  nameEn?: string;
  roleEn?: string;
}

// ─────────────────────────────────────────────
// CLIENT GOALS
// Each goal has one KPI (simplified from multi-KPI model).
// ownerStakeholderId enforces: goal owner must be a client stakeholder.
// ─────────────────────────────────────────────

export type GoalStatus   = 'draft' | 'active' | 'under_review' | 'achieved' | 'cancelled';
export type GoalPriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * Client Goal — the strategic anchor for every project.
 * A project must link to at least one active ClientGoal.
 */
export interface ClientGoal extends AuditFields {
  id:       string;
  orgId:    string;
  clientId: string;

  /** Bilingual goal name */
  name:        LocalizedText;
  description: LocalizedText;

  /** KPI definition — one per goal (replaces multi-KPI array) */
  kpiName:    LocalizedText;
  targetValue:  number;
  currentValue: number;
  unit:         string;
  progressPercentage: number;

  priority: GoalPriority;

  /**
   * Must reference an active Stakeholder.id from the same client.
   * Enforced at the service layer.
   */
  ownerStakeholderId: string;

  status:          GoalStatus;
  linkedProjectIds: string[];

  targetDate?: Date;

  // ── Backward compat — existing pages use these ──
  /** @deprecated Use name.en */
  nameEn?: string;
  /** @deprecated Use ownerStakeholderId + stakeholder lookup */
  ownerName?: string;
  ownerRole?: string;
  /** @deprecated Use kpiName/targetValue/currentValue flat fields */
  kpis?: KPI[];
}

/**
 * Legacy KPI sub-object — kept for backward compat with existing pages
 * that read goal.kpis[]. New code should use the flat fields above.
 * @deprecated Use ClientGoal.kpiName / targetValue / currentValue
 */
export type KpiFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';
export interface KPI {
  id:           string;
  name:         string;
  nameEn:       string;
  unit:         string;
  targetValue:  number;
  currentValue: number;
  baseline:     number;
  frequency:    KpiFrequency;
}

// ─────────────────────────────────────────────
// PROJECT REQUESTS (Package 1)
// ─────────────────────────────────────────────

export type RequestStatus =
  | 'draft' | 'submitted' | 'under_review'
  | 'approved' | 'rejected' | 'deferred' | 'converted';

export type RequestUrgency = 'critical' | 'high' | 'medium' | 'low';
export type EstimatedSize  = 'small' | 'medium' | 'large' | 'extra_large';

export interface PriorityScore {
  urgency:            number;
  strategicAlignment: number;
  estimatedValue:     number;
  effortInverse:      number;
  total:              number;
}

export interface ApprovalRecord {
  decision:       'approved' | 'rejected' | 'deferred';
  decidedBy:      string;
  decidedByName:  string;
  decidedAt:      Date;
  rationale:      string;
  deferredUntil?: Date;
}

export interface ProjectRequest extends AuditFields {
  id:              string;
  clientId:        string;
  clientName:      string;
  linkedGoalIds:   string[];
  linkedGoalNames: string[];
  title:           string;
  titleEn:         string;
  businessNeed:    string;
  expectedOutcome: string;
  urgency:         RequestUrgency;
  estimatedValue:  number;
  estimatedSize:   EstimatedSize;
  sponsorName:     string;
  priorityScore:   PriorityScore;
  status:          RequestStatus;
  approvalRecord?:     ApprovalRecord;
  convertedProjectId?: string;

  // ── ICT PMO — IAU Extension (Sprint 1A) ──────────
  // All fields optional for full backward compatibility
  requestingEntityId?:       string;         // → UniversityEntity.id
  requestingEntityName?:     LocalizedText;
  deliveryType?:             ProjectDeliveryType;
  estimatedDurationBucket?:  'less_than_week' | 'one_to_four_weeks' | 'one_to_two_months' | 'more_than_two_months';
  preferredCommitteeId?:     string;         // → Committee.id

  // ── Sprint 2A — Demand Intake Context ─────────────────────────────────────
  // All fields optional — full backward compatibility with existing requests
  beneficiaryEntityId?:   string;         // → UniversityEntity.id (who benefits)
  organizationEntityId?:  string;         // generic org context link
  requestOwnerId?:        string;         // → UserProfile.id (person filing request)
  businessJustification?: string;         // detailed justification beyond businessNeed
  urgencyReason?:         string;         // context behind urgency level selected
  strategicObjectiveId?:  string;         // → StrategicObjective.id (strategic link)
  linkedProjectId?:       string;         // set by request→project conversion (Sprint 2B)
}

// ─────────────────────────────────────────────
// PROJECT CHARTER (Package 1)
// ─────────────────────────────────────────────

export type CharterStatus =
  | 'draft' | 'pending_internal' | 'pending_client' | 'approved' | 'rejected';

export interface CharterDeliverable {
  id:          string;
  name:        string;
  description: string;
}

export interface CharterSuccessCriterion {
  id:              string;
  description:     string;
  linkedGoalId?:   string;
  linkedGoalName?: string;
}

export interface ProjectCharter extends AuditFields {
  id:                  string;
  projectId:           string;
  clientId:            string;
  clientName:          string;
  sponsorName:         string;
  projectManagerName:  string;
  businessCase:        string;
  objectives:          string;
  inScope:             string[];
  outOfScope:          string[];
  deliverables:        CharterDeliverable[];
  successCriteria:     CharterSuccessCriterion[];
  startDate:           Date;
  endDate:             Date;
  budget:              number;
  budgetCurrency:      'SAR' | 'USD';
  status:              CharterStatus;
  internalApprovedBy?: string;
  internalApprovedAt?: Date;
  clientApprovedBy?:   string;
  clientApprovedAt?:   Date;
  rejectionReason?:    string;
}

// ─────────────────────────────────────────────
// CORE STATUS TYPES
// ─────────────────────────────────────────────

export type ProjectStatus    = 'planned' | 'active' | 'on_hold' | 'delayed' | 'completed' | 'cancelled';
export type InitiativeStatus = 'planned' | 'active' | 'completed' | 'cancelled';
export type ObjectiveStatus  = 'draft' | 'active' | 'review' | 'achieved' | 'cancelled';
export type RiskStatus       = 'open' | 'mitigated' | 'accepted' | 'closed';
export type RiskType         = 'strategic' | 'operational' | 'financial' | 'technical' | 'legal' | 'reputational';
export type BenefitStatus =
  | 'planned' | 'tracking' | 'achieved' | 'not_achieved'  // legacy values — kept for backward compat
  | 'in_progress' | 'realized' | 'partially_realized' | 'not_realized' | 'cancelled'; // Sprint 2E
export type BenefitType      = 'financial' | 'operational' | 'strategic' | 'social' | 'customer' | 'other';
export type GateStatus       = 'pending' | 'passed' | 'failed' | 'waived';
export type GateDecision     = 'approved' | 'pending' | 'rejected' | 'deferred';
export type BCGCategory      = 'star' | 'cash_cow' | 'question_mark' | 'dog';

/** BSC Balanced Scorecard perspective layer */
export type PerspectiveLayer = 'financial' | 'customer' | 'internal' | 'learning';

// ─────────────────────────────────────────────
// STRATEGIC SCORE
// 'overall' is always present — used by pages + pmoServices
// 7 dimension fields from seed.ts makeScore() are optional
// ─────────────────────────────────────────────

export interface StrategicScore {
  overall:              number;
  // 7-dimension breakdown (seed.ts makeScore)
  strategicAlignment?:   number;
  businessValue?:        number;
  riskReduction?:        number;
  regulatoryCompliance?: number;
  innovationImpact?:     number;
  resourceEfficiency?:   number;
  stakeholderBenefit?:   number;
}

// ─────────────────────────────────────────────
// STRATEGIC OBJECTIVES
// Used by: strategy/page.tsx, pmoServices.fetchObjectives()
// Bilingual name/kpi/description matches seed.ts exactly
// ─────────────────────────────────────────────

export interface StrategicObjective extends AuditFields {
  id:               string;
  ref:              string;
  name:             { ar: string; en: string };
  kpi:              { ar: string; en: string };
  description?:     { ar: string; en: string };
  weight:           number;
  owner:            string;
  priority:         Priority;
  status:           ObjectiveStatus;
  perspectiveLayer: PerspectiveLayer;
  target2030?:      string;
  progressPercentage?: number;
  linkedInitiatives?:  string[];
}

/** @deprecated Use StrategicObjective */
export type Objective = StrategicObjective;

// ─────────────────────────────────────────────
// INITIATIVES
// Bilingual name/description matches seed.ts
// linkedObjectiveId is the canonical field name (seed uses this)
// progressPercentage is optional (not in seed data)
// ─────────────────────────────────────────────

export interface Initiative extends AuditFields {
  id:                  string;
  ref?:                string;
  name:                { ar: string; en: string };
  description?:        { ar: string; en: string };
  linkedObjectiveId:   string;
  owner:               string;
  priority:            Priority;
  status:              InitiativeStatus;
  startDate?:          Date;
  endDate?:            Date;
  budget?:             number;
  progressPercentage?: number;
}

// ─────────────────────────────────────────────
// PROJECTS
// clientId + linkedGoalIds are the canonical required fields (new projects).
// For seed data backward compat, description/ragStatus/progressPercentage are optional.
// budget/completionPercentage kept as optional (seed uses them).
// ─────────────────────────────────────────────


// ── Sprint 1E: Project Classification Foundation ────────────────────────────

export type ProjectClassification =
  | 'client_engagement'
  | 'portfolio_project'
  | 'internal_initiative';

export type ProjectSource =
  | 'manual'
  | 'import'
  | 'seed'
  | 'system'
  | 'request'; // Sprint 2B — request-to-project conversion traceability

export type EngagementType =
  | 'implementation'
  | 'advisory'
  | 'internal'
  | 'operational'
  | 'strategic'
  | 'consulting'
  | 'assessment'
  | 'support'
  | 'training';

export type PortfolioCategory =
  | 'strategic'
  | 'operational'
  | 'compliance'
  | 'technology'
  | 'service_improvement';

export interface Project extends AuditFields {
  id:     string;
  orgId:  string;
  ref:    string;

  /** Bilingual project name */
  name: LocalizedText;

  /** Bilingual description */
  description?: LocalizedText;

  /**
   * Required for new projects — every project belongs to a client.
   * Optional only for legacy seed data.
   */
  clientId?: string;

  /**
   * Required for new projects — must link to at least one active ClientGoal.
   * Optional only for legacy seed data.
   */
  linkedGoalIds?: string[];

  status:   ProjectStatus;
  priority: Priority;

  /** RAG health — set manually by PM */
  ragStatus?:  RAGStatus;
  ragReason?:  string;

  progressPercentage?: number;
  completionPercentage?: number;  // legacy alias

  startDate?: Date;
  endDate?:   Date;

  /** Must reference a Stakeholder.id from the client organisation */
  sponsorStakeholderId?: string;

  /** UserProfile.id of the assigned PM */
  projectManagerId?: string;

  // ── Financial ──
  /** A decimal in MILLIONS of the currency (lib/optimization/money.ts). */
  budget?:     number;
  /** ISO 4217. Absent on projects created before it existed; a run then needs the organization to confirm one currency. */
  budgetCurrency?: string;
  actualCost?: number;
  /** Written only by applying an approved optimization run (lib/optimization/runs.ts). Does not change status. */
  portfolioDecision?: {
    runId: string;
    outcome: 'selected' | 'not_selected';
    decidedAt: Date;
    decidedBy: string;
  };

  // ── Portfolio classification ──
  bcgCategory?:    BCGCategory;
  strategicScore?: StrategicScore;
  noraScore?:      number;

  // ── Roadmap (quarter indices) ──
  start?: number;
  end?:   number;
  color?: string;
  completion?: number;

  // ── Legacy / seed ──
  linkedObjectiveId?:  string;
  linkedInitiativeId?: string;
  dependencies?: string[];
  tags?:         string[];

  // ── Backward compat — projects/page uses these ──
  clientName?: string;

  // ── ICT PMO — IAU Extension (Sprint 1A) ──────────
  // All fields optional for full backward compatibility
  requestingEntityId?:    string;   // → UniversityEntity.id
  requestingEntityName?:  LocalizedText;
  owningDepartmentId?:    string;   // → UniversityEntity.id
  executingDepartmentId?: string;   // → UniversityEntity.id
  deliveryType?:          ProjectDeliveryType;
  vendorId?:              string;   // → Vendor.id
  vendorName?:            string;   // denormalised for display
  slaId?:                 string;   // → ServiceLevelAgreement.id
  steeringCommitteeId?:   string;   // → Committee.id
  governanceCommitteeId?: string;   // → Committee.id
  projectOwnerId?:        string;   // → UserProfile.id (distinct from PM)
  pointOfContactId?:      string;   // → Stakeholder.id

  // ── Client Engagement / Platform Context (Sprint 1C) ─────────────
  // Distinguishes implementation/engagement projects from org portfolio projects.
  // All optional — backward compat with existing projects.
  organizationEntityId?: string;    // → UniversityEntity.id (general entity link)
  engagementType?:        EngagementType;
  projectContext?:        'client_engagement' | 'organization_portfolio' | 'internal_platform';
  dataReadinessStatus?:   'not_started' | 'partial' | 'ready_for_import' | 'imported' | 'validated';
  productionStatus?:      'local_only' | 'deployed_pending_review' | 'deployed_verified' | 'production_ready';
  sourceDataStatus?:      'not_available' | 'uploaded' | 'manually_entered' | 'imported';
  implementationPhase?:   string;
  implementationSprint?:  string;
  isTemplate?:            boolean;
  parentProjectId?:       string;   // → Project.id (for sub-projects or linked engagements)

  // ── Sprint 1E: Classification Foundation ───────────────────────────────────
  classification?:    ProjectClassification;
  source?:            ProjectSource;
  portfolioCategory?: PortfolioCategory;
}

// ─────────────────────────────────────────────
// RISKS
// category is optional (seed.ts uses it for classification)
// mitigation is bilingual in seed data
// ─────────────────────────────────────────────

export interface Risk extends AuditFields {
  id:          string;
  ref:         string;
  title?:      string;
  description: { ar: string; en: string };
  type:        RiskType;
  category?:   string;
  probability: number;
  impact:      number;
  riskLevel:   Priority;
  score:       number;
  owner:       string;
  mitigation?:     { ar: string; en: string };
  mitigationPlan?: string;    // legacy alias
  status:          RiskStatus;
  projectId?:      string;
  dueDate?:        Date;
}

// ─────────────────────────────────────────────
// BENEFITS
// reviewDate is used in seed.ts (replaces measurementDate)
// ─────────────────────────────────────────────

export interface Benefit extends AuditFields {
  id:                    string;
  ref:                   string;
  title?:                string;
  description:           { ar: string; en: string };
  owner:                 string;
  type:                  BenefitType;
  baseline:              number;
  target:                number;
  actual:                number;
  achievementPercentage: number;
  unit:                  string;
  status:                BenefitStatus;
  projectId?:            string;
  reviewDate?:           Date;
  measurementDate?:      Date;    // legacy alias

  // ── Sprint 2E — Benefits Realization Foundation (all optional) ──────────
  name?:                    string;         // preferred over description.ar for new records
  category?:                'financial' | 'operational' | 'customer' | 'compliance'
                           | 'risk_reduction' | 'capability' | 'other';
  baselineValue?:           number;         // maps to existing baseline
  targetValue?:             number;         // maps to existing target
  actualValue?:             number;         // maps to existing actual
  ownerId?:                 string;         // → UserProfile.id
  ownerName?:               string;         // display name
  requestId?:               string;         // → ProjectRequest.id (Sprint 2A traceability)
  strategicObjectiveId?:    string;         // → StrategicObjective.id
  plannedRealizationDate?:  Date;
  actualRealizationDate?:   Date;
  measurementMethod?:       string;
  evidenceIds?:             string[];
  notes?:                   string;
}

// ─────────────────────────────────────────────
// BENEFIT CHECKPOINT (Sprint 2E)
// Periodic measurement records for a Benefit
// ─────────────────────────────────────────────

export interface BenefitCheckpoint {
  id:            string;
  orgId:         string;
  benefitId:     string;
  checkpointDate: Date;
  actualValue?:  number;
  status?:       BenefitStatus;
  comment?:      string;
  evidenceIds?:  string[];
  createdAt?:    Date;
  updatedAt?:    Date;
  createdBy?:    string;
  updatedBy?:    string;
}

// ─────────────────────────────────────────────
// GOVERNANCE GATES
// ─────────────────────────────────────────────

export interface GovernanceGate extends AuditFields {
  id:               string;
  ref:              string;
  gateLabel:        { ar: string; en: string };
  title?:           string;
  projectId?:       string;
  gateNumber:       number;
  status:           GateStatus;
  decision:         GateDecision;
  reviewer:         string;
  decisionDate?:    Date;
  reviewDate?:      Date;
  criteria:         string[];
  requiredEvidence?: { ar: string; en: string };
  comments?:        string;
  notes?:           string;
}

// ─────────────────────────────────────────────
// DECISIONS
// ─────────────────────────────────────────────

export interface Decision extends AuditFields {
  id:                  string;
  title:               string;
  titleEn?:            string;
  context:             string;
  options:             string[];
  recommendation?:     string;
  approver:            string;
  requiredByDate?:     Date;
  impact:              string;
  status:              'pending' | 'decided' | 'deferred' | 'cancelled';
  decision?:           string;
  decidedBy?:          string;
  decidedAt?:          Date;
  decidedRationale?:   string;
  linkedProjectId?:    string;
  linkedProjectName?:  string;   // denormalised for display
  date?:               Date;
}

// ─────────────────────────────────────────────
// LESSONS LEARNED
// ─────────────────────────────────────────────

export interface LessonLearned extends AuditFields {
  id:             string;
  title:          string;
  description:    string;
  rootCause:      string;
  recommendation: string;
  impact:         Priority;
  projectId?:     string;
  tags?:          string[];
}

// ─────────────────────────────────────────────
// RESOURCES
// ─────────────────────────────────────────────

export interface Resource extends AuditFields {
  id:          string;
  name:        string;
  role:        string;
  capacity:    number;
  allocated:   number;
  projectIds?: string[];
}

// ─────────────────────────────────────────────
// DASHBOARD METRICS
// Must match pmoServices.fetchDashboardMetrics() return exactly
// orgId + generatedAt are present in return object
// ─────────────────────────────────────────────

export interface DashboardMetrics {
  orgId:        string;
  generatedAt:  Date;
  // Portfolio
  totalProjects:           number;
  activeProjects:          number;
  completedProjects:       number;
  delayedProjects:         number;
  onHoldProjects:          number;
  plannedProjects:         number;
  totalBudgetSAR:          number;
  totalActualCostSAR:      number;
  avgStrategicScore:       number;
  avgCompletionPercentage: number;
  portfolioHealthScore:    number;
  projectsByStatus:        Partial<Record<ProjectStatus, number>>;
  bcgDistribution:         Partial<Record<BCGCategory, number>>;
  // Risks
  totalRisks:    number;
  openRisks:     number;
  criticalRisks: number;
  highRisks:     number;
  // Benefits
  totalBenefits:                   number;
  avgBenefitAchievementPercentage: number;
  // Governance
  totalGates:   number;
  pendingGates: number;
  approvedGates: number;
  // Package 1 (optional — set by client-side aggregation when available)
  totalClients?:     number;
  activeClients?:    number;
  totalGoals?:       number;
  achievedGoals?:    number;
  pendingRequests?:  number;
  approvedRequests?: number;
  pendingDecisions?: number;
}

// ─────────────────────────────────────────────
// PAGE STATE PATTERN
// ─────────────────────────────────────────────

export type PageState<T> =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'data'; items: T[] };

// ─────────────────────────────────────────────
// DELIVERABLES
// ─────────────────────────────────────────────

export type DeliverableStatus =
  | 'defined'
  | 'in_progress'
  | 'ready_for_review'
  | 'under_client_review'
  | 'accepted'
  | 'rejected';

export interface AcceptanceCriteria {
  id:      string;
  text:    LocalizedText;
  checked: boolean;
}

export interface ClientSignOff {
  acceptedAt:   Date;
  acceptedBy:   string;   // stakeholder name
  acceptedById: string;   // stakeholderId
  role?:        string;
}

export interface Deliverable extends AuditFields {
  id:        string;
  orgId:     string;
  clientId:  string;
  projectId: string;

  name:        LocalizedText;
  description: LocalizedText;

  ownerId:                   string;   // UserProfile.id of responsible PM/consultant
  clientReviewerStakeholderId?: string; // Stakeholder.id who signs off

  dueDate?:  Date;
  status:    DeliverableStatus;

  acceptanceCriteria: AcceptanceCriteria[];

  version: number;   // starts at 1, increments on resubmission after rejection

  // Acceptance
  signOff?: ClientSignOff;

  // Rejection
  rejectionFeedback?: string;
}

/** Snapshot of a deliverable at a point in time (for version history) */
export interface DeliverableVersion {
  id:           string;
  deliverableId: string;
  version:      number;
  status:       DeliverableStatus;
  snapshot:     Partial<Deliverable>;
  createdAt:    Date;
  createdBy:    string;
}

// ─────────────────────────────────────────────
// CLIENT REPORTS
// ─────────────────────────────────────────────

export type ReportStatus =
  | 'draft'
  | 'pending_pmo_approval'
  | 'delivered'
  | 'acknowledged';

export type ReportSectionType =
  | 'decisions_required'   // always first, cannot be removed
  | 'executive_summary'    // manually editable
  | 'project_status'       // pulled from projects
  | 'deliverables_status'  // pulled from deliverables
  | 'upcoming_milestones'  // placeholder
  | 'risks_attention';     // placeholder or from risks

export interface ReportSection {
  id:       string;
  type:     ReportSectionType;
  title:    LocalizedText;
  editable: boolean;
  /** Manually authored content (used by executive_summary) */
  content?: string;
  /** Whether this section can be removed by the user */
  removable: boolean;
}

export interface Report extends AuditFields {
  id:         string;
  orgId:      string;
  clientId:   string;
  clientName: LocalizedText;
  title:      LocalizedText;
  status:     ReportStatus;
  sections:   ReportSection[];
  generatedAt: Date;
  generatedBy: string;      // userId
  approvedAt?:  Date;
  approvedBy?:  string;     // userId
  deliveredAt?: Date;
  notes?:       string;
}

// ─────────────────────────────────────────────
// EXTENDED DASHBOARD DATA
// Used by fetchExtendedDashboardData in pmoServices.ts
// All sub-types are exported so pages can reference them directly.
// ─────────────────────────────────────────────

export interface RAGDistribution {
  green: number;
  amber: number;
  red: number;
  none: number;   // projects that have no ragStatus set
}

export interface DeliverablePipeline {
  defined:             number;
  in_progress:         number;
  ready_for_review:    number;
  under_client_review: number;
  accepted:            number;
  rejected:            number;
  total:               number;
}

export interface ClientHealthDist {
  green: number;
  amber: number;
  red:   number;
}

export interface AtRiskProject {
  id:                   string;
  name:                 LocalizedText;
  ragStatus:            RAGStatus;
  ragReason?:           string;
  clientId?:            string;
  progressPercentage?:  number;
  status:               ProjectStatus;
}

export interface RecentReportSummary {
  id:          string;
  clientName:  LocalizedText;
  title:       LocalizedText;
  status:      ReportStatus;
  generatedAt: Date;
}

export interface ExtendedDashboardData {
  // ── Projects ──────────────────────────────
  totalProjects:           number;
  activeProjects:          number;
  delayedProjects:         number;
  completedProjects:       number;
  onHoldProjects:          number;
  avgCompletionPercentage: number;
  portfolioHealthScore:    number;
  totalBudgetSAR:          number;
  totalActualCostSAR:      number;
  ragDistribution:         RAGDistribution;
  atRiskProjects:          AtRiskProject[];
  // ── Deliverables ──────────────────────────
  deliverablePipeline:     DeliverablePipeline;
  // ── Clients ───────────────────────────────
  totalClients:            number;
  activeClients:           number;
  clientHealthDist:        ClientHealthDist;
  // ── Risks ─────────────────────────────────
  openRisks:               number;
  highRisks:               number;
  criticalRisks:           number;
  // ── Decisions ─────────────────────────────
  pendingDecisions:        number;
  overdueDecisions:        number;
  // ── Reports ───────────────────────────────
  recentReports:           RecentReportSummary[];
  // ── Requests ──────────────────────────────
  pendingRequests:         number;
}

// ─────────────────────────────────────────────
// RACI / ACTION ITEMS / TASKS
// ─────────────────────────────────────────────

/** RACI role — standard responsibility assignment matrix roles */
export type RACIRole = 'responsible' | 'accountable' | 'consulted' | 'informed';

/** Single RACI assignment — a named person with a role */
export interface RACIAssignment {
  role:    RACIRole;
  userId?: string;      // UserProfile.id if internal user
  name:    string;      // display name (Arabic)
  nameEn?: string;      // display name (English)
  email?:  string;
}

/** Status of an action item / task */
export type ActionItemStatus = 'open' | 'in_progress' | 'done' | 'cancelled';

/** Action Item (task) attached to a Decision, Project, or Deliverable.
 *  Carries a mini RACI matrix so every action has clear ownership.
 */
export interface ActionItem extends AuditFields {
  id:    string;
  orgId: string;
  ref?:  string;               // e.g. "AI-001"

  title:       LocalizedText;
  description?: LocalizedText;
  notes?:      string;

  // ── RACI ─────────────────────────────────
  responsible:  RACIAssignment;    // R — does the work
  accountable?: RACIAssignment;    // A — ultimately accountable
  consulted?:   RACIAssignment[];  // C — consulted beforehand
  informed?:    RACIAssignment[];  // I — informed afterwards

  // ── Tracking ─────────────────────────────
  status:     ActionItemStatus;
  priority:   Priority;
  dueDate?:   Date;
  completedAt?: Date;
  completedBy?: string;          // userId

  // ── Linkage ──────────────────────────────
  linkedDecisionId?:    string;
  linkedProjectId?:     string;
  linkedDeliverableId?: string;
}

// ─────────────────────────────────────────────
// ICT PMO — IAU MASTER DATA TYPES (Sprint 1A)
// University entities, vendors, SLAs, committees
// All extend AuditFields — stored under organizations/{orgId}/
// ─────────────────────────────────────────────

/**
 * Type of university organisational unit.
 * 'external_vendor' is intentionally excluded — vendors have their own collection.
 */
export type UniversityEntityType =
  | 'university'    // الجامعة كاملاً
  | 'center'        // مركز (مركز تقنية المعلومات)
  | 'college'       // كلية
  | 'deanship'      // عمادة
  | 'department'    // إدارة / قسم
  | 'unit'          // وحدة
  | 'committee'     // لجنة مؤسسية
  | 'other';

/**
 * University entity — represents any IAU organisational unit that
 * may submit project requests or own projects.
 */
export interface UniversityEntity extends AuditFields {
  id:     string;
  ref:    string;              // e.g. "ENT-001"
  name:   LocalizedText;
  type:   UniversityEntityType;
  code?:  string;              // short code (e.g. "CITC", "CIS")
  parentEntityId?: string;     // hierarchical parent → UniversityEntity.id
  headName?: string;           // name of the unit head
  email?:  string;
  phone?:  string;
  description?: LocalizedText;
  isActive: boolean;
}

/** Vendor operational status */
export type VendorStatus = 'active' | 'inactive' | 'blacklisted';

/**
 * External vendor — company that delivers external or hybrid projects.
 */
export interface Vendor extends AuditFields {
  id:     string;
  ref:    string;              // e.g. "VND-001"
  name:   LocalizedText;
  cr?:    string;              // رقم السجل التجاري
  vatNo?: string;              // الرقم الضريبي
  contactName?: string;
  email?:  string;
  phone?:  string;
  status:  VendorStatus;
  categories: string[];        // e.g. ['software', 'infrastructure', 'consulting']
  activeContractsCount: number;
  notes?:  string;
  isActive: boolean;
}

/** SLA lifecycle status */
export type SLAStatus = 'active' | 'expired' | 'draft' | 'terminated';

/**
 * Service Level Agreement — binds a vendor or project to measurable commitments.
 * responseTimeHours / resolutionTimeHours are numeric for dashboard calculations.
 */
export interface ServiceLevelAgreement extends AuditFields {
  id:     string;
  ref:    string;              // e.g. "SLA-001"
  title:  LocalizedText;
  vendorId?:  string;          // → Vendor.id
  projectId?: string;          // → Project.id
  startDate?: Date;
  endDate?:   Date;
  status:     SLAStatus;
  responseTimeHours:   number; // numeric — used in dashboard SLA breach calculations
  resolutionTimeHours: number; // numeric — used in dashboard SLA breach calculations
  uptimeTarget?:   number;     // percentage, e.g. 99.9
  penaltyClause?:  string;
  notes?:          string;
  isActive: boolean;
}

/** Type of governance or management committee */
export type CommitteeType =
  | 'steering'       // لجنة التوجيه
  | 'executive'      // لجنة تنفيذية
  | 'governance'     // لجنة الحوكمة
  | 'technical'      // لجنة تقنية
  | 'evaluation'     // لجنة التقييم
  | 'pmo_review'     // مراجعة PMO
  | 'procurement';   // لجنة المشتريات

/**
 * Committee — governance body linked to projects and decisions.
 */
export interface Committee extends AuditFields {
  id:     string;
  ref:    string;              // e.g. "CMT-001"
  name:   LocalizedText;
  type:   CommitteeType;
  chairUserId?:      string;   // → UserProfile.id
  chairName?:        string;   // denormalised for display
  memberUserIds?:    string[]; // → UserProfile.id[]
  externalMembers?:  string[]; // names of non-platform members
  meetingFrequency:  'weekly' | 'bi_weekly' | 'monthly' | 'quarterly' | 'as_needed';
  isActive: boolean;
}

/**
 * Project delivery mode — determines resourcing and vendor requirements.
 * internal  → delivered entirely by ICT center staff
 * external  → delivered by an external vendor
 * hybrid    → combination of internal staff and external vendor
 */
export type ProjectDeliveryType = 'internal' | 'external' | 'hybrid';


// ─────────────────────────────────────────────
// GOVERNANCE DECISION RIGHTS (Sprint 2C)
// Foundation for recording who can recommend/approve/reject/defer
// decisions at demand / project / program / portfolio scope.
// All optional fields — fully backward compatible.
// ─────────────────────────────────────────────

/**
 * Governance Decision Right — defines the authority of a role, committee,
 * entity, or user to make a specific type of governance decision
 * within a given scope.
 */
export interface GovernanceDecisionRight {
  id:           string;
  orgId:        string;
  scope:        'demand' | 'project' | 'program' | 'portfolio';
  decisionType: 'recommend' | 'approve' | 'reject' | 'defer' | 'escalate' | 'close';
  roleId?:       string;              // → UserRole or custom role identifier
  roleName?:     string;              // display name of the role (bilingual-friendly)
  committeeId?:  string;              // → Committee.id
  entityId?:     string;              // → UniversityEntity.id
  userId?:       string;              // → UserProfile.id (individual override)
  authorityLevel?: 'advisory' | 'recommender' | 'approver' | 'final_approver';
  isActive?:     boolean;
  notes?:        string;
  createdAt?:    Date;
  updatedAt?:    Date;
  createdBy?:    string;
  updatedBy?:    string;
}

/**
 * Governance Decision Log — audit trail for governance decisions.
 * Separate from project execution decisions (see Decision / decisionService).
 */
export interface GovernanceDecisionLog {
  id:           string;
  orgId:        string;
  targetType:   'request' | 'project' | 'program' | 'portfolio';
  targetId:     string;
  decisionType: 'recommend' | 'approve' | 'reject' | 'defer' | 'escalate' | 'close';
  decision:     'approved' | 'rejected' | 'deferred' | 'escalated' | 'recommended' | 'closed';
  decidedBy?:     string;            // userId
  decidedByName?: string;            // display name
  committeeId?:   string;
  rationale?:     string;
  evidenceIds?:   string[];
  decidedAt?:     Date;
  createdAt?:     Date;
  updatedAt?:     Date;
}


// ─────────────────────────────────────────────
// EVIDENCE & CONFORMANCE (Sprint 2F)
// Generic evidence layer — supports future ISO alignment
// without hardcoding standards now.
// ─────────────────────────────────────────────

/**
 * EvidenceItem — a generic evidence record attachable to any PMO entity.
 * Supports documents, links, notes, approvals, and more.
 * No file upload required — URL/reference/text only.
 */
export interface EvidenceItem {
  id:            string;
  orgId:         string;
  targetType:    'request' | 'project' | 'decision' | 'benefit' | 'strategy' | 'governance' | 'closure';
  targetId:      string;
  evidenceType?: 'document' | 'link' | 'note' | 'approval' | 'meeting_minutes' | 'report' | 'screenshot' | 'other';
  title:         string;
  description?:  string;
  url?:          string;
  referenceCode?: string;
  ownerId?:      string;
  ownerName?:    string;
  evidenceDate?: Date;
  status?:       'draft' | 'submitted' | 'accepted' | 'rejected' | 'archived';
  tags?:         string[];
  createdAt?:    Date;
  updatedAt?:    Date;
  createdBy?:    string;
  updatedBy?:    string;
}

/**
 * ConformanceRecord — tracks whether a PMO entity conforms to a governance
 * or process requirement, without hardcoding the standard.
 * Designed to be extended later with ISO 21500/38500 area mappings.
 */
export interface ConformanceRecord {
  id:              string;
  orgId:           string;
  targetType:      'request' | 'project' | 'program' | 'portfolio' | 'governance';
  targetId:        string;
  conformanceArea?: 'strategy_alignment' | 'business_case' | 'approval' | 'governance'
                  | 'benefits' | 'closure' | 'risk' | 'stakeholder' | 'other';
  status?:         'not_assessed' | 'conformant' | 'partially_conformant' | 'non_conformant' | 'not_applicable';
  rationale?:      string;
  evidenceIds?:    string[];
  assessedBy?:     string;
  assessedAt?:     Date;
  createdAt?:      Date;
  updatedAt?:      Date;
  createdBy?:      string;
  updatedBy?:      string;
}


// ---------------------------------------------------------------
// ACCOUNTABILITY & RACI (Sprint 2G)
// Generic role/accountability layer - no permissions enforced yet
// ---------------------------------------------------------------

/**
 * AccountabilityRole - a named role within a PMO governance scope.
 * Used as a reference in RACI assignments and governance decision rights.
 * No HR/user directory integration - just a label/code system.
 */
export interface AccountabilityRole {
  id:          string;
  orgId:       string;
  code?:       string;
  name:        string;
  nameEn?:     string;
  description?: string;
  scope?:      'organization' | 'demand' | 'project' | 'program' | 'portfolio' | 'governance' | 'benefits';
  isActive?:   boolean;
  createdAt?:  Date;
  updatedAt?:  Date;
  createdBy?:  string;
  updatedBy?:  string;
}

/**
 * RaciAssignment - records a RACI entry for any PMO entity.
 * Responsible / Accountable / Consulted / Informed.
 * Fields are all optional for maximum backward compatibility.
 */
export interface RaciAssignment {
  id:          string;
  orgId:       string;
  targetType:  'request' | 'project' | 'program' | 'portfolio' | 'benefit' | 'decision' | 'governance' | 'closure'; // 'governance' added Sprint 2I
  targetId:    string;
  activity?:   string;
  roleId?:     string;
  roleName?:   string;
  userId?:     string;
  userName?:   string;
  entityId?:   string;
  raci:        'responsible' | 'accountable' | 'consulted' | 'informed';
  notes?:      string;
  createdAt?:  Date;
  updatedAt?:  Date;
  createdBy?:  string;
  updatedBy?:  string;
}

// ─────────────────────────────────────────────
// FIRESTORE COLLECTION PATHS
// ─────────────────────────────────────────────


// ---------------------------------------------------------------
// GOVERNANCE READINESS (Sprint 2K)
// Computed readiness — no Firestore schema changes
// ---------------------------------------------------------------

/**
 * A single governance readiness check result.
 * weight: contribution to overall score (all weights should sum to 100).
 */
export interface GovernanceReadinessCheck {
  id:       string;
  label:    string;
  status:   'pass' | 'warning' | 'fail';
  message?: string;
  weight?:  number;
}

/**
 * Aggregated readiness result for a request or project.
 * score: 0-100 (sum of passed check weights).
 * status derived from score: 0-49=not_ready, 50-79=partially_ready, 80+=ready.
 */
export interface GovernanceReadinessResult {
  targetType: 'request' | 'project';
  targetId:   string;
  score:      number;
  status:     'not_ready' | 'partially_ready' | 'ready';
  checks:     GovernanceReadinessCheck[];
}


// ---------------------------------------------------------------
// ISO / STANDARD ALIGNMENT LAYER (Sprint 2L)
// Generic configurable layer — no hardcoded ISO clauses.
// Frameworks and controls are org-managed, not auto-seeded.
// ---------------------------------------------------------------

/**
 * StandardFramework — a reference standard (e.g. ISO 21500, PMBOK).
 * orgId is optional; a framework can be org-specific or globally available.
 */
export interface StandardFramework {
  id:           string;
  orgId?:       string;
  code:         string;
  name:         string;
  description?: string;
  version?:     string;
  status?:      'draft' | 'active' | 'archived';
  createdAt?:   Date;
  updatedAt?:   Date;
  createdBy?:   string;
  updatedBy?:   string;
}

/**
 * StandardControl — a clause or section within a StandardFramework.
 * Controls are user-entered; this sprint does NOT auto-seed ISO clauses.
 */
export interface StandardControl {
  id:              string;
  frameworkId:     string;
  code:            string;
  title:           string;
  description?:    string;
  domain?:         string;
  parentControlId?: string;
  status?:         'active' | 'inactive' | 'archived';
  createdAt?:      Date;
  updatedAt?:      Date;
  createdBy?:      string;
  updatedBy?:      string;
}

/**
 * StandardAlignment — records how a PMO entity relates to a standard control.
 * This is not an audit trail; it is an advisory self-assessment mapping only.
 * alignmentStatus is the org's own assessment — no external validation implied.
 */
export interface StandardAlignment {
  id:               string;
  orgId:            string;
  frameworkId:      string;
  controlId?:       string;
  targetType:       'request' | 'project' | 'program' | 'portfolio' | 'governance' | 'benefit' | 'closure';
  targetId:         string;
  alignmentStatus?: 'not_assessed' | 'aligned' | 'partially_aligned' | 'not_aligned' | 'not_applicable';
  rationale?:       string;
  evidenceIds?:     string[];
  assessedBy?:      string;
  assessedAt?:      Date;
  createdAt?:       Date;
  updatedAt?:       Date;
  createdBy?:       string;
  updatedBy?:       string;
}


// ---------------------------------------------------------------
// PROJECT CLOSURE (Sprint 2M)
// Optional closure tracking — does NOT force status transitions.
// ---------------------------------------------------------------

/**
 * ProjectClosureRecord — captures closure narrative and readiness.
 * One per project; upserted via closureService.
 * closureStatus is advisory only and does NOT change project.status.
 */
export interface ProjectClosureRecord {
  id:              string;
  orgId:           string;
  projectId:       string;
  closureStatus?:  'not_started' | 'in_progress' | 'ready_for_closure' | 'closed' | 'reopened';
  closureSummary?: string;
  finalOutcome?:   string;
  lessonsLearned?: string;
  benefitsSummary?: string;
  pendingItems?:   string;
  approvedBy?:     string;
  approvedByName?: string;
  approvedAt?:     Date;
  evidenceIds?:    string[];
  createdAt?:      Date;
  updatedAt?:      Date;
  createdBy?:      string;
  updatedBy?:      string;
}

/**
 * ClosureReadinessResult — computed from available project context.
 * Uses GovernanceReadinessCheck for individual check items.
 * Does NOT modify any Firestore records.
 */
export interface ClosureReadinessResult {
  projectId: string;
  score:     number;
  status:    'not_ready' | 'partially_ready' | 'ready';
  checks:    GovernanceReadinessCheck[];
}

export const COLLECTIONS = {
  objectives:      (orgId: string) => `organizations/${orgId}/objectives`,
  initiatives:     (orgId: string) => `organizations/${orgId}/initiatives`,
  projects:        (orgId: string) => `organizations/${orgId}/projects`,
  risks:           (orgId: string) => `organizations/${orgId}/risks`,
  benefits:           (orgId: string) => `organizations/${orgId}/benefits`,
  benefitCheckpoints: (orgId: string) => `organizations/${orgId}/benefitCheckpoints`, // Sprint 2E
  governanceGates: (orgId: string) => `organizations/${orgId}/governanceGates`,
  decisions:       (orgId: string) => `organizations/${orgId}/decisions`,
  lessonsLearned:  (orgId: string) => `organizations/${orgId}/lessonsLearned`,
  resources:       (orgId: string) => `organizations/${orgId}/resources`,
  auditLogs:       (orgId: string) => `organizations/${orgId}/auditLogs`,
  deliverables:    (orgId: string) => `organizations/${orgId}/deliverables`,
  deliverableVersions: (orgId: string, deliverableId: string) =>
    `organizations/${orgId}/deliverables/${deliverableId}/versions`,
  reports:         (orgId: string) => `organizations/${orgId}/reports`,
  // Package 1
  clients:         (orgId: string) => `organizations/${orgId}/clients`,
  stakeholders:    (orgId: string, clientId: string) =>
    `organizations/${orgId}/clients/${clientId}/stakeholders`,
  goals:           (orgId: string, clientId: string) =>
    `organizations/${orgId}/clients/${clientId}/goals`,
  projectRequests: (orgId: string) => `organizations/${orgId}/projectRequests`,
  charters:        (orgId: string) => `organizations/${orgId}/charters`,
  actionItems:     (orgId: string) => `organizations/${orgId}/actionItems`,
  // ICT PMO — IAU Master Data (Sprint 1A)
  universityEntities: (orgId: string) => `organizations/${orgId}/universityEntities`,
  vendors:            (orgId: string) => `organizations/${orgId}/vendors`,
  slas:               (orgId: string) => `organizations/${orgId}/slas`,
  committees:         (orgId: string) => `organizations/${orgId}/committees`,
  // Sprint 2F — Evidence & Conformance
  projectClosureRecords: (orgId: string) => `organizations/${orgId}/projectClosureRecords`,
  standardFrameworks:  (orgId: string) => `organizations/${orgId}/standardFrameworks`,
  standardControls:    (orgId: string, frameworkId: string) => `organizations/${orgId}/standardFrameworks/${frameworkId}/controls`,
  standardAlignments:  (orgId: string) => `organizations/${orgId}/standardAlignments`,
  accountabilityRoles: (orgId: string) => `organizations/${orgId}/accountabilityRoles`,
  raciAssignments:     (orgId: string) => `organizations/${orgId}/raciAssignments`,
  evidenceItems:      (orgId: string) => `organizations/${orgId}/evidenceItems`,
  conformanceRecords: (orgId: string) => `organizations/${orgId}/conformanceRecords`,
  // Sprint 2C — Governance Decision Rights & Logs
  governanceDecisionRights: (orgId: string) => `organizations/${orgId}/governanceDecisionRights`,
  governanceDecisionLogs:   (orgId: string) => `organizations/${orgId}/governanceDecisionLogs`,
  // User profiles
  users: 'users',
  user:  (userId: string) => `users/${userId}`,
} as const;
export * from "./portfolioImport";
