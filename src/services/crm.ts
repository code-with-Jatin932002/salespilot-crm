/**
 * Endpoint functions for every backend module. Components never build URLs
 * themselves; they call these.
 */
import { del, download, get, getPage, patch, post, put, upload } from './api';
import type {
  Activity,
  AiEmailDraft,
  AiFeature,
  AiDealHealthResult,
  AskConversation,
  AskConversationSummary,
  AskReply,
  AiLeadScoreResult,
  AiMeetingAnalysis,
  AiMeetingTaskInput,
  AiMeetingTaskResult,
  AiRecordType,
  AiRewriteAction,
  AiSettingsView,
  AiSummaryResult,
  AppNotification,
  Attachment,
  AuditLogEntry,
  BoardColumn,
  BulkResult,
  Company,
  Contact,
  DashboardOverview,
  Deal,
  DealStage,
  DuplicateMatches,
  Forecast,
  ImportResult,
  Invitation,
  Kpis,
  Lead,
  MeResponse,
  MemberPerformance,
  MonthlyLeads,
  MonthlyRevenue,
  Note,
  Organization,
  OrgRole,
  PlatformStats,
  SalesTeam,
  SearchResults,
  SourceStat,
  StageStat,
  TargetRow,
  Task,
  TeamMember,
  TrashItem,
  User,
} from '@/types';

export type Params = Record<string, string | number | boolean | undefined | null>;

export const authApi = {
  login: (body: { email: string; password: string; organizationId?: string; code?: string }) => post<{ accessToken: string }>('/auth/login', body),
  register: (body: unknown) => post<{ accessToken: string }>('/auth/register', body),
  logout: () => post<null>('/auth/logout'),
  me: () => get<MeResponse>('/auth/me'),
  updateMe: (body: Partial<Pick<User, 'firstName' | 'lastName' | 'phone' | 'jobTitle'>>) => patch<User>('/auth/me', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) => post<null>('/auth/change-password', body),
  forgotPassword: (email: string) => post<{ devResetUrl?: string } | null>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post<null>('/auth/reset-password', { token, password }),
  verifyEmail: (token: string) => post<null>('/auth/verify-email', { token }),
  resendVerification: () => post<null>('/auth/resend-verification'),
  twoFactorSetup: (password: string) => post<{ secret: string; qrCode: string }>('/auth/2fa/setup', { password }),
  twoFactorEnable: (code: string) => post<{ recoveryCodes: string[] }>('/auth/2fa/enable', { code }),
  twoFactorDisable: (password: string, code: string) => post<null>('/auth/2fa/disable', { password, code }),
};

export const leadsApi = {
  list: (p: Params) => getPage<Lead>('/leads', p),
  get: (id: string) => get<Lead>(`/leads/${id}`),
  create: (body: unknown) => post<Lead>('/leads', body),
  update: (id: string, body: unknown) => patch<Lead>(`/leads/${id}`, body),
  remove: (id: string) => del(`/leads/${id}`),
  convert: (id: string, body: unknown) =>
    post<{ leadId: string; contact: Contact; deal: Deal | null; linkedExistingContact: boolean }>(`/leads/${id}/convert`, body),
  duplicates: (p: { email?: string; phone?: string; excludeId?: string }) => get<DuplicateMatches>('/leads/duplicates', p),
  import: (rows: unknown[], assignedToId: string | null) => post<ImportResult>('/leads/import', { rows, assignedToId }),
  export: (p: Params) => download('/leads/export', 'leads.csv', p),
  bulk: (body: unknown) => post<BulkResult>('/leads/bulk', body),
};

export const contactsApi = {
  list: (p: Params) => getPage<Contact>('/contacts', p),
  get: (id: string) => get<Contact>(`/contacts/${id}`),
  create: (body: unknown) => post<Contact>('/contacts', body),
  update: (id: string, body: unknown) => patch<Contact>(`/contacts/${id}`, body),
  remove: (id: string) => del(`/contacts/${id}`),
  import: (rows: unknown[], assignedToId: string | null) => post<ImportResult>('/contacts/import', { rows, assignedToId }),
  export: (p: Params) => download('/contacts/export', 'contacts.csv', p),
  bulk: (body: unknown) => post<BulkResult>('/contacts/bulk', body),
  merge: (id: string, duplicateId: string) => post<null>(`/contacts/${id}/merge`, { duplicateId }),
};

export const companiesApi = {
  list: (p: Params) => getPage<Company>('/companies', p),
  get: (id: string) => get<Company>(`/companies/${id}`),
  create: (body: unknown) => post<Company>('/companies', body),
  update: (id: string, body: unknown) => patch<Company>(`/companies/${id}`, body),
  remove: (id: string) => del(`/companies/${id}`),
};

export const dealsApi = {
  list: (p: Params) => getPage<Deal>('/deals', p),
  board: (p: Params) => get<BoardColumn[]>('/deals/board', p),
  get: (id: string) => get<Deal>(`/deals/${id}`),
  create: (body: unknown) => post<Deal>('/deals', body),
  update: (id: string, body: unknown) => patch<Deal>(`/deals/${id}`, body),
  changeStage: (id: string, stage: DealStage, lostReason?: string) => patch<Deal>(`/deals/${id}/stage`, { stage, lostReason }),
  remove: (id: string) => del(`/deals/${id}`),
};

export const tasksApi = {
  list: (p: Params) => getPage<Task>('/tasks', p),
  get: (id: string) => get<Task>(`/tasks/${id}`),
  create: (body: unknown) => post<Task>('/tasks', body),
  update: (id: string, body: unknown) => patch<Task>(`/tasks/${id}`, body),
  complete: (id: string) => patch<Task>(`/tasks/${id}/complete`),
  remove: (id: string) => del(`/tasks/${id}`),
};

export const activitiesApi = {
  list: (p: Params) => getPage<Activity>('/activities', p),
};

export type NoteTarget = { leadId: string } | { contactId: string } | { dealId: string };
export const notesApi = {
  list: (target: NoteTarget) => get<Note[]>('/notes', target),
  create: (target: NoteTarget, content: string) => post<Note>('/notes', { ...target, content }),
  update: (id: string, content: string) => patch<Note>(`/notes/${id}`, { content }),
  remove: (id: string) => del(`/notes/${id}`),
};

export const attachmentsApi = {
  list: (target: NoteTarget) => get<Attachment[]>('/attachments', target),
  upload: (target: NoteTarget, file: File) => upload<Attachment>('/attachments', file, target),
  download: (a: Attachment) => download(`/attachments/${a.id}/download`, a.fileName),
  remove: (id: string) => del(`/attachments/${id}`),
};

export const engagementsApi = {
  log: (target: NoteTarget, body: { type: 'CALL' | 'MEETING'; outcome: string; notes?: string; durationMinutes?: number; occurredAt?: string }) =>
    post<Activity>('/engagements/log', { ...target, ...body }),
  email: (target: NoteTarget, subject: string, body: string) => post<Activity>('/engagements/email', { ...target, subject, body }),
};

/** AI requests can take longer than normal API calls; the server gives up first (≈40 s) so it can explain why. */
const AI_TIMEOUT_MS = 60_000;

export const aiApi = {
  summary: (recordType: AiRecordType, recordId: string) => get<AiSummaryResult>('/ai/summary', { recordType, recordId }),
  generateSummary: (recordType: AiRecordType, recordId: string, force: boolean, signal?: AbortSignal) =>
    post<AiSummaryResult>('/ai/summary', { recordType, recordId, force }, { timeout: AI_TIMEOUT_MS, signal }),
  // Email assistant: returns text for the composer only. Sending stays on engagementsApi.email.
  emailGenerate: (recordType: 'LEAD' | 'CONTACT', recordId: string, instruction?: string, signal?: AbortSignal) =>
    post<AiEmailDraft>('/ai/email/generate', { recordType, recordId, instruction: instruction || undefined }, { timeout: AI_TIMEOUT_MS, signal }),
  emailImprove: (recordType: 'LEAD' | 'CONTACT', recordId: string, action: AiRewriteAction, draft: { subject: string; body: string }, signal?: AbortSignal) =>
    post<AiEmailDraft>('/ai/email/improve', { recordType, recordId, action, subject: draft.subject || undefined, body: draft.body }, { timeout: AI_TIMEOUT_MS, signal }),
  emailSubjects: (recordType: 'LEAD' | 'CONTACT', recordId: string, draft: { subject: string; body: string }, signal?: AbortSignal) =>
    post<{ suggestions: string[] }>(
      '/ai/email/subject-suggestions',
      { recordType, recordId, subject: draft.subject || undefined, body: draft.body || undefined },
      { timeout: AI_TIMEOUT_MS, signal },
    ),
  // Meeting assistant: analysis saves nothing; tasks are created only from the confirmed list.
  meetingAnalyze: (target: NoteTarget, notes: string, meetingDate?: string, signal?: AbortSignal) =>
    post<AiMeetingAnalysis>('/ai/meeting/analyze', { ...target, notes, meetingDate }, { timeout: AI_TIMEOUT_MS, signal }),
  meetingCreateTasks: (target: NoteTarget, tasks: AiMeetingTaskInput[]) =>
    post<{ results: AiMeetingTaskResult[] }>('/ai/meeting/tasks', { ...target, confirmed: true, tasks }),
  // Lead scoring (Gemini): reading never calls the AI.
  leadScore: (leadId: string) => get<AiLeadScoreResult>('/ai/lead-score', { leadId }),
  generateLeadScore: (leadId: string, force: boolean, signal?: AbortSignal) =>
    post<AiLeadScoreResult>('/ai/lead-score', { leadId, force }, { timeout: AI_TIMEOUT_MS, signal }),
  // Deal health (Gemini): reading never calls the AI.
  dealHealth: (dealId: string) => get<AiDealHealthResult>('/ai/deal-health', { dealId }),
  generateDealHealth: (dealId: string, force: boolean, signal?: AbortSignal) =>
    post<AiDealHealthResult>('/ai/deal-health', { dealId, force }, { timeout: AI_TIMEOUT_MS, signal }),
  // Ask Your CRM: read-only questions; conversations are private to the user.
  ask: (message: string, conversationId: string | null, signal?: AbortSignal) =>
    post<AskReply>('/ai/ask', { message, ...(conversationId ? { conversationId } : {}) }, { timeout: AI_TIMEOUT_MS, signal }),
  askConversations: () => get<{ items: AskConversationSummary[]; limits: { maxConversations: number; maxMessages: number; retentionDays: number; maxMessageChars: number } }>('/ai/ask/conversations'),
  askConversation: (id: string) => get<AskConversation>(`/ai/ask/conversations/${id}`),
  deleteAskConversation: (id: string) => del(`/ai/ask/conversations/${id}`),
  settings: () => get<AiSettingsView>('/ai/settings'),
  updateSettings: (body: {
    enabled?: boolean;
    features?: Partial<Record<AiFeature, boolean>>;
    monthlyTokenLimit?: number;
    acceptTerms?: true;
    acceptGeminiTerms?: true;
  }) =>
    patch<AiSettingsView>('/ai/settings', body),
};

export const notificationsApi = {
  list: () => get<{ items: AppNotification[]; unread: number }>('/notifications'),
  markRead: (ids?: string[]) => post<null>('/notifications/read', { ids }),
};

export const auditApi = { list: (p: Params) => getPage<AuditLogEntry>('/audit-logs', p) };

export const trashApi = {
  list: () => get<{ items: TrashItem[]; retentionDays: number }>('/trash'),
  restore: (t: TrashItem) => post<null>(`/trash/${t.type}/${t.id}/restore`),
  purge: (t: TrashItem) => del(`/trash/${t.type}/${t.id}`),
};

export const forecastApi = {
  get: (p: Params) => get<Forecast>('/forecast', p),
  targets: (month: string) => get<TargetRow[]>('/forecast/targets', { month }),
  setTarget: (month: string, userId: string, amount: number) => put<null>('/forecast/targets', { month, userId, amount }),
};

export const dashboardApi = {
  overview: (p: Params) => get<DashboardOverview>('/dashboard/overview', p),
  sales: (p: Params) =>
    get<{ monthlyRevenue: MonthlyRevenue[]; stageDistribution: StageStat[]; teamPerformance: MemberPerformance[] }>('/dashboard/sales', p),
  leads: (p: Params) =>
    get<{
      monthlyLeads: MonthlyLeads[];
      sourceDistribution: SourceStat[];
      statusDistribution: { status: Lead['status']; count: number }[];
    }>('/dashboard/leads', p),
};

export const reportsApi = {
  leads: (p: Params) =>
    get<{
      summary: Pick<Kpis, 'totalLeads' | 'newLeads' | 'convertedLeads' | 'conversionRate'>;
      monthly: MonthlyLeads[];
      sources: SourceStat[];
      statuses: { status: Lead['status']; count: number }[];
    }>('/reports/leads', p),
  sales: (p: Params) =>
    get<{ summary: Pick<Kpis, 'wonRevenue' | 'wonDeals' | 'avgDealSize' | 'pipelineValue' | 'winRate'>; monthly: MonthlyRevenue[] }>(
      '/reports/sales',
      p,
    ),
  deals: (p: Params) =>
    get<{
      summary: Pick<Kpis, 'totalDeals' | 'openDeals' | 'wonDeals' | 'lostDeals' | 'winRate'> & { avgDaysToClose: number };
      stages: StageStat[];
      topLostReasons: { reason: string; count: number }[];
    }>('/reports/deals', p),
  team: (p: Params) => get<MemberPerformance[]>('/reports/team', p),
  tasks: (p: Params) =>
    get<{
      total: number;
      pending: number;
      inProgress: number;
      completed: number;
      cancelled: number;
      overdue: number;
      completionRate: number;
      completedOnTime: number;
      completedLate: number;
      byPriority: { priority: 'HIGH' | 'MEDIUM' | 'LOW'; count: number }[];
    }>('/reports/tasks', p),
};

export const teamApi = {
  list: (p: Params) => getPage<TeamMember>('/users', p),
  get: (id: string) => get<TeamMember>(`/users/${id}`),
  create: (body: unknown) => post<TeamMember>('/users', body),
  changeRole: (id: string, role: OrgRole) => patch<TeamMember>(`/users/${id}/role`, { role }),
  changeStatus: (id: string, status: 'ACTIVE' | 'INACTIVE') => patch<TeamMember>(`/users/${id}/status`, { status }),
};

export const salesTeamsApi = {
  list: () => get<SalesTeam[]>('/teams'),
  create: (body: { name: string; managerId: string | null; memberIds: string[] }) => post<SalesTeam>('/teams', body),
  update: (id: string, body: { name: string; managerId: string | null; memberIds: string[] }) => patch<SalesTeam>(`/teams/${id}`, body),
  remove: (id: string) => del(`/teams/${id}`),
};

export const invitationsApi = {
  list: (status?: string) => get<Invitation[]>('/invitations', { status }),
  create: (email: string, role: OrgRole) => post<Invitation & { inviteUrl: string; emailSent: boolean }>('/invitations', { email, role }),
  revoke: (id: string) => del(`/invitations/${id}`),
  preview: (token: string) =>
    get<{ email: string; role: OrgRole; organization: { id: string; name: string }; expiresAt: string; hasAccount: boolean }>(
      `/invitations/token/${encodeURIComponent(token)}`,
    ),
  accept: (body: { token: string; password: string; code?: string; firstName?: string; lastName?: string }) =>
    post<{ accessToken: string }>('/invitations/accept', body),
};

export const organizationsApi = {
  list: (p: Params) => getPage<Organization>('/organizations', p),
  get: (id: string) => get<Organization>(`/organizations/${id}`),
  create: (body: unknown) => post<Organization & { admin: { id: string; email: string; firstName: string; lastName: string } }>('/organizations', body),
  update: (id: string, body: unknown) => patch<Organization>(`/organizations/${id}`, body),
  setStatus: (id: string, status: 'ACTIVE' | 'INACTIVE') => patch<Organization>(`/organizations/${id}/status`, { status }),
  platformStats: () => get<PlatformStats>('/platform/stats'),
};

export const settingsApi = {
  get: () =>
    get<{
      preferences: Record<string, unknown>;
      organization: { id: string; name: string; settings: Record<string, unknown> } | null;
      security: { activeSessions: number };
    }>('/settings'),
  savePreferences: (prefs: Record<string, unknown>) => patch<Record<string, unknown>>('/settings/preferences', prefs),
  revokeOtherSessions: () => post<{ revoked: number }>('/settings/sessions/revoke-others'),
};

export const searchApi = {
  search: (q: string) => get<SearchResults>('/search', { q }),
};
