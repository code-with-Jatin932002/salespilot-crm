// ─── API envelope ──────────────────────────────────────────────────────────
export interface ApiSuccess<T> {
  success: true;
  message?: string;
  data: T;
  meta?: PageMeta;
}
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  [extra: string]: unknown;
}
export interface Paginated<T> {
  items: T[];
  meta: PageMeta;
}
export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: { path: string; message: string }[] };
}

// ─── Enums ─────────────────────────────────────────────────────────────────
export type OrgRole = 'ORG_ADMIN' | 'SALES_MANAGER' | 'SALES_EXECUTIVE' | 'VIEWER';
export type PlatformRole = 'USER' | 'SUPER_ADMIN';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'UNQUALIFIED' | 'CONVERTED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type LeadSource =
  | 'WEBSITE'
  | 'REFERRAL'
  | 'SOCIAL_MEDIA'
  | 'EMAIL_CAMPAIGN'
  | 'COLD_CALL'
  | 'EVENT'
  | 'PARTNER'
  | 'ADVERTISING'
  | 'OTHER';
export type DealStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'NEGOTIATION' | 'WON' | 'LOST';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type EntityType = 'LEAD' | 'CONTACT' | 'DEAL' | 'TASK';
export type ActivityType =
  | 'LEAD_CREATED'
  | 'LEAD_UPDATED'
  | 'LEAD_ASSIGNED'
  | 'LEAD_STATUS_CHANGED'
  | 'LEAD_CONVERTED'
  | 'CONTACT_CREATED'
  | 'CONTACT_UPDATED'
  | 'DEAL_CREATED'
  | 'DEAL_UPDATED'
  | 'DEAL_ASSIGNED'
  | 'DEAL_STAGE_CHANGED'
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_COMPLETED'
  | 'NOTE_ADDED'
  | 'CALL_LOGGED'
  | 'MEETING_LOGGED'
  | 'EMAIL_SENT'
  | 'FILE_ADDED';

// ─── Identity ──────────────────────────────────────────────────────────────
export interface UserBrief {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface User extends UserBrief {
  phone: string | null;
  jobTitle: string | null;
  platformRole: PlatformRole;
  isActive: boolean;
  emailVerifiedAt?: string | null;
  twoFactorEnabledAt?: string | null;
  preferences: Record<string, unknown>;
  lastLoginAt: string | null;
  createdAt: string;
}

export type AiFeature = 'RECORD_SUMMARY' | 'EMAIL_ASSIST' | 'MEETING_ASSIST' | 'LEAD_SCORING' | 'DEAL_HEALTH' | 'ASK_CRM';

/** AI lead score bands: HOT 80-100, WARM 60-79, MODERATE 40-59, COLD 0-39. */
export type AiScoreCategory = 'HOT' | 'WARM' | 'MODERATE' | 'COLD';

export interface AiLeadScore {
  score: number;
  category: AiScoreCategory;
  reasons: string[];
  buyingSignals: string[];
  missingInformation: string[];
  recommendedNextAction: string;
}

export interface AiLeadScoreResult {
  status: 'READY' | 'NONE';
  score: AiLeadScore | null;
  generatedAt: string | null;
  stale: boolean;
  cached: boolean;
  canRecalculate: boolean;
}

/** AI deal health bands: HEALTHY 70-100, AT_RISK 40-69, CRITICAL 0-39. */
export type AiHealthCategory = 'HEALTHY' | 'AT_RISK' | 'CRITICAL';

export interface AiDealHealth {
  healthScore: number;
  healthCategory: AiHealthCategory;
  overallAssessment: string;
  positiveSignals: string[];
  riskFactors: string[];
  missingInformation: string[];
  reasonsForScore: string[];
  recommendedNextSteps: string[];
  suggestedFollowUp: { action: string; timing: string | null } | null;
  closingRisks: string[];
}

export interface AiDealHealthResult {
  status: 'READY' | 'NONE';
  health: AiDealHealth | null;
  generatedAt: string | null;
  stale: boolean;
  cached: boolean;
  canRecalculate: boolean;
  /** Won or lost: health is only calculated for open deals. */
  closed: boolean;
}

/** Ask Your CRM: a record the answer refers to (validated by the server). */
export interface AskSource {
  type: 'LEAD' | 'CONTACT' | 'DEAL' | 'TASK';
  id: string;
  label: string;
  /** Tasks: the record the task belongs to. */
  related: { type: 'LEAD' | 'CONTACT' | 'DEAL'; id: string } | null;
}

export interface AskMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: string;
  sources: AskSource[];
  /** AI suggestions, kept apart from facts. */
  suggestions: string[];
  insufficientData: boolean;
  /** Figures in the answer that the CRM data did not contain. */
  unverifiedFigures: string[];
  readOnlyNotice?: boolean;
}

export interface AskConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface AskConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AskMessage[];
}

export interface AskReply {
  conversationId: string;
  title: string;
  userMessage: AskMessage;
  message: AskMessage;
}

/** AI Meeting Assistant: suggestions only. Nothing is saved until the user confirms. */
export interface AiMeetingAnalysis {
  summary: string;
  discussionPoints: string[];
  customerRequirements: string[];
  decisions: string[];
  concerns: string[];
  actionItems: {
    key: string;
    title: string;
    description: string | null;
    priority: Priority;
    /** YYYY-MM-DD */
    dueDate: string | null;
    assignee: { id: string; name: string } | null;
  }[];
  followUpDate: string | null;
  suggestedAssignee: { id: string; name: string } | null;
  dealStage: { dealId: string; currentStage: DealStage; stage: DealStage; reason: string; canApply: boolean } | null;
  skippedExisting: number;
}

export interface AiMeetingTaskInput {
  title: string;
  description: string | null;
  priority: Priority;
  dueDate: string | null;
  assignedToId: string | null;
}

export type AiMeetingTaskResult =
  | { index: number; status: 'CREATED'; taskId: string; title: string }
  | { index: number; status: 'DUPLICATE'; existingTaskId: string; title: string };

export type AiRewriteAction = 'IMPROVE' | 'PROFESSIONAL' | 'SHORTER' | 'FRIENDLIER';

/** A draft from the AI Email Assistant. It is only text for the composer; nothing is sent. */
export interface AiEmailDraft {
  subject: string;
  body: string;
  /** Things to check before sending, e.g. figures the AI added. */
  warnings: string[];
}

/** Organization AI switches (Settings → AI). Missing values mean "off". */
export interface OrgAiSettings {
  enabled?: boolean;
  features?: Partial<Record<AiFeature, boolean>>;
  monthlyTokenLimit?: number;
  consentAcceptedAt?: string | null;
}

export interface AiSettingsView {
  enabled: boolean;
  features: Record<AiFeature, boolean>;
  monthlyTokenLimit: number;
  consentAcceptedAt: string | null;
  geminiConsentAcceptedAt?: string | null;
  /** Gemini features whose data notice an admin has accepted. */
  geminiConsentFeatures?: AiFeature[];
  providerConfigured: boolean;
  /** Which AI providers the server has keys and models for. */
  providers?: { GROQ: boolean; GEMINI: boolean };
  usage: { tokens: number; requests: number };
}

export type AiRecordType = 'LEAD' | 'CONTACT' | 'DEAL';

export interface AiSummary {
  overview: string;
  currentStatus: string;
  keyDiscussionPoints: string[];
  importantUpdates: string[];
  pendingCommitments: string[];
  potentialRisks: string[];
  recommendedNextSteps: string[];
  limitedData: boolean;
}

export interface AiSummaryResult {
  status: 'READY' | 'NONE' | 'INSUFFICIENT_DATA';
  summary: AiSummary | null;
  /** From the CRM, not generated. */
  openTasks: { id: string; title: string; status: TaskStatus; priority: Priority; dueAt: string | null; overdue: boolean }[];
  generatedAt: string | null;
  stale: boolean;
  cached: boolean;
  message: string | null;
}

export interface OrganizationSettings {
  ai?: OrgAiSettings;
  currency?: string;
  timezone?: string;
  dateFormat?: string;
  /** 1 unit of the key currency = value units of `currency`. */
  exchangeRates?: Record<string, number>;
  stageProbabilities?: Partial<Record<DealStage, number>>;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  industry: string | null;
  website: string | null;
  address: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  settings?: OrganizationSettings;
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MeResponse {
  user: User;
  organization: Organization | null;
  role: OrgRole | null;
  isSuperAdmin: boolean;
  permissions: string[];
  /** Sales managers: whose records they can manage. Null for every other role. */
  teamUserIds?: string[] | null;
  organizations: { id: string; name: string; slug: string; role: OrgRole }[];
}

export interface TeamMember extends UserBrief {
  phone: string | null;
  jobTitle: string | null;
  lastLoginAt: string | null;
  membershipId: string;
  role: OrgRole;
  status: 'ACTIVE' | 'INACTIVE';
  joinedAt: string;
  team: { id: string; name: string } | null;
}

export interface SalesTeam {
  id: string;
  name: string;
  createdAt: string;
  manager: UserBrief | null;
  members: (UserBrief & { status: 'ACTIVE' | 'INACTIVE' })[];
}

export interface Invitation {
  id: string;
  email: string;
  role: OrgRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED';
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  isExpired?: boolean;
  inviteUrl?: string;
  invitedBy: { id: string; firstName: string; lastName: string };
}

// ─── CRM ───────────────────────────────────────────────────────────────────
export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  jobTitle: string | null;
  industry: string | null;
  source: LeadSource;
  budget: number | null;
  requirements: string | null;
  status: LeadStatus;
  priority: Priority;
  assignedToId: string | null;
  assignedTo: UserBrief | null;
  createdById: string | null;
  createdBy?: UserBrief | null;
  contactId: string | null;
  contact: { id: string; firstName: string; lastName: string } | null;
  convertedAt: string | null;
  /** Latest AI lead score (set only by AI scoring). */
  aiScore: number | null;
  aiScoreLabel: AiScoreCategory | null;
  aiScoredAt: string | null;
  createdAt: string;
  updatedAt: string;
  deals?: { id: string; title: string; stage: DealStage; value: number; currency: string; ownerId: string | null }[];
  _count?: { tasks: number; notes: number; activities: number };
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  companyId: string | null;
  jobTitle: string | null;
  address: string | null;
  industry: string | null;
  description: string | null;
  ownerId: string | null;
  owner: UserBrief | null;
  createdBy?: UserBrief | null;
  createdAt: string;
  updatedAt: string;
  _count?: { deals?: number; leads?: number; tasks?: number; notes?: number };
  leads?: { id: string; firstName: string; lastName: string; status: LeadStatus; source: LeadSource; convertedAt: string | null; createdAt: string }[];
  deals?: { id: string; title: string; stage: DealStage; value: number; baseValue: number | null; currency: string; expectedCloseDate: string | null; owner: UserBrief | null }[];
}

export interface DealStageChange {
  id: string;
  fromStage: DealStage | null;
  toStage: DealStage;
  value: number;
  changedAt: string;
  changedBy: UserBrief | null;
}

export interface Deal {
  id: string;
  title: string;
  description: string | null;
  value: number;
  /** Value in the organization's currency; null without an exchange rate. */
  baseValue: number | null;
  currency: string;
  stage: DealStage;
  expectedCloseDate: string | null;
  contactId: string | null;
  contact: { id: string; firstName: string; lastName: string; company: string | null } | null;
  leadId: string | null;
  lead: { id: string; firstName: string; lastName: string } | null;
  ownerId: string | null;
  owner: UserBrief | null;
  createdBy?: UserBrief | null;
  closedAt: string | null;
  lostReason: string | null;
  /** Latest AI deal health (read-only; set only by the AI deal health feature). */
  aiHealthScore?: number | null;
  aiHealthLabel?: AiHealthCategory | null;
  aiHealthAt?: string | null;
  createdAt: string;
  updatedAt: string;
  stageHistory?: DealStageChange[];
  _count?: { tasks: number; notes: number };
}

export interface BoardColumn {
  stage: DealStage;
  count: number;
  totalValue: number;
  deals: Deal[];
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  priority: Priority;
  status: TaskStatus;
  assignedToId: string | null;
  assignedTo: UserBrief | null;
  createdById: string | null;
  createdBy: UserBrief | null;
  leadId: string | null;
  lead: { id: string; firstName: string; lastName: string } | null;
  contactId: string | null;
  contact: { id: string; firstName: string; lastName: string } | null;
  dealId: string | null;
  deal: { id: string; title: string } | null;
  completedAt: string | null;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSummary {
  pending: number;
  completed: number;
  cancelled: number;
  overdue: number;
}

export interface Activity {
  id: string;
  type: ActivityType;
  entityType: EntityType;
  entityId: string;
  description: string;
  metadata: Record<string, unknown>;
  leadId: string | null;
  contactId: string | null;
  dealId: string | null;
  taskId: string | null;
  actor: UserBrief | null;
  createdAt: string;
}

export interface Note {
  id: string;
  content: string;
  authorId: string | null;
  author: UserBrief | null;
  leadId: string | null;
  contactId: string | null;
  dealId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Analytics ─────────────────────────────────────────────────────────────
export interface Kpis {
  totalLeads: number;
  newLeads: number;
  convertedLeads: number;
  totalContacts: number;
  totalDeals: number;
  openDeals: number;
  wonDeals: number;
  lostDeals: number;
  pipelineValue: number;
  wonRevenue: number;
  avgDealSize: number;
  conversionRate: number;
  winRate: number;
  pendingTasks: number;
  overdueTasks: number;
  /** Deals missing from the totals because their currency has no exchange rate. */
  unconvertedDeals: number;
}

export interface StageStat {
  stage: DealStage;
  count: number;
  value: number;
}

export interface DashboardOverview {
  kpis: Kpis;
  pipeline: StageStat[];
  recentActivities: Activity[];
  upcomingTasks: (Task & { isOverdue: boolean })[];
  recentLeads: Lead[];
  recentDeals: Deal[];
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  won: number;
  lost: number;
}
export interface MonthlyLeads {
  month: string;
  leads: number;
  converted: number;
}
export interface SourceStat {
  source: LeadSource;
  count: number;
  converted: number;
  conversionRate: number;
}
export interface MemberPerformance {
  user: UserBrief;
  role: OrgRole;
  status: 'ACTIVE' | 'INACTIVE';
  leadsAssigned: number;
  leadsConverted: number;
  conversionRate: number;
  dealsWon: number;
  dealsLost: number;
  winRate: number;
  revenue: number;
  openDeals: number;
  pipelineValue: number;
  tasksCompleted: number;
  tasksOverdue: number;
}

export interface SearchResults {
  leads: { id: string; firstName: string; lastName: string; company: string | null; status: LeadStatus }[];
  contacts: { id: string; firstName: string; lastName: string; company: string | null; email: string | null }[];
  deals: { id: string; title: string; stage: DealStage; value: number; currency: string }[];
  companies: { id: string; name: string; industry: string | null }[];
}

export interface PlatformStats {
  organizations: { total: number; active: number; inactive: number; newLast30Days: number };
  users: { total: number; active: number };
  members: { orgAdmins: number; salesManagers: number; salesExecutives: number; viewers: number };
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
  email: string | null;
  phone: string | null;
  industry: string | null;
  address: string | null;
  description: string | null;
  ownerId: string | null;
  owner: UserBrief | null;
  createdBy?: UserBrief | null;
  createdAt: string;
  updatedAt: string;
  _count?: { contacts: number };
  contacts?: { id: string; firstName: string; lastName: string; email: string | null; phone: string | null; jobTitle: string | null }[];
  deals?: NonNullable<Contact['deals']>;
}

export interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedById: string | null;
  uploadedBy: UserBrief | null;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
  actor: UserBrief | null;
}

export interface TrashItem {
  type: 'lead' | 'contact' | 'deal' | 'company';
  id: string;
  name: string;
  deletedAt: string;
}

export interface ImportResult {
  created: number;
  skipped: { row: number; reason: string }[];
  errors: { row: number; message: string }[];
}
export interface BulkResult {
  updated: number;
  failed: { id: string; message: string }[];
}
interface DuplicateMatch {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
}
export interface DuplicateMatches {
  leads: DuplicateMatch[];
  contacts: DuplicateMatch[];
}

interface ForecastSum {
  deals: number;
  open: number;
  weighted: number;
}
export interface Forecast {
  probabilities: Record<string, number>;
  months: (ForecastSum & { month: string; won: number; target: number })[];
  pastDue: ForecastSum;
  noDate: ForecastSum;
}
export interface TargetRow {
  user: UserBrief;
  target: number;
  won: number;
}
