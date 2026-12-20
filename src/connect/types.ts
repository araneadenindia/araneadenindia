export type UserRole = 'ceo' | 'employee';

export type AccountStatus = 'pending' | 'active' | 'rejected' | 'inactive' | 'suspended' | 'deleted';

export type TaskStatus = 'pending' | 'in_progress' | 'submitted' | 'cancelled';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ServiceCategoryId =
  | 'web_development'
  | 'mobile_app_development'
  | 'ui_ux_design'
  | 'digital_marketing'
  | 'reels_ad_imperial'
  | 'video_production'
  | 'live_streaming'
  | 'iot_hardware';

export type FieldInputType = 'text' | 'textarea' | 'url' | 'select' | 'date' | 'number';

export interface ServiceFieldDefinition {
  key: string;
  label: string;
  type: FieldInputType;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  helperText?: string;
}

export interface ServiceCategoryConfig {
  id: ServiceCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  fields: ServiceFieldDefinition[];
}

export interface AttachmentItem {
  id: string;
  name: string;
  url: string;
  publicId?: string;
  mimeType: string;
  size: number;
  provider: 'cloudinary' | 'firebase_storage';
  uploadedAt: string;
}

export interface UploadProgressItem {
  id: string;
  file: File;
  name: string;
  size: number;
  mimeType: string;
  previewUrl?: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
  uploaded?: AttachmentItem;
}

export interface UserAccountDoc {
  uid: string;
  email: string;
  role: UserRole;
  employeeId?: string;
  fullName: string;
  photoURL: string;
  status: AccountStatus;
  isDeleted: boolean;
  onboardingCompleted: boolean;
  authProviders: string[];
  createdAt?: any;
  updatedAt?: any;
  lastLoginAt?: any;
}

export interface EmployeeProfile {
  uid: string;
  employeeId: string;
  email: string;
  role: UserRole;
  fullName: string;
  age: number | null;
  gender: string;
  mobile: string;
  department?: string;
  designation?: string;
  photoURL: string;
  status: AccountStatus;
  isDeleted: boolean;
  onboardingCompleted: boolean;
  createdAt?: any;
  createdBy?: string;
  updatedAt?: any;
}

export interface TaskHistoryEntry {
  action: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  note?: string;
  timestamp: string;
}

export interface DelayPenaltyTier {
  afterPercent: number;
  penaltyPercent: number;
}

export interface TaskChecklistItem {
  id: string;
  title: string;
  cost: number;
  completed: boolean;
  completedAt?: string;
}

export interface ServicePricing {
  serviceId: ServiceCategoryId;
  label: string;
  basePrice: number;
  currency?: string;
  defaultDelayPenaltyPercent: number;
  delayGraceMinutes: number;
  delayTiers: DelayPenaltyTier[];
  defaultChecklist: TaskChecklistItem[];
  updatedAt?: any;
  updatedBy?: string;
}

export interface TaskPayoutSummary {
  basePrice: number;
  checklistTotal: number;
  totalValue: number;
  delayPercent: number;
  appliedPenaltyPercent: number;
  cutAmount: number;
  netPayout: number;
  isDelayed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  assignedTo: string;
  assignedToName: string;
  assignedToEmployeeId: string;
  serviceCategory: ServiceCategoryId;
  serviceFields: Record<string, string>;
  priority: TaskPriority;
  startDate: string; // YYYY-MM-DD
  deadline: string; // ISO string or YYYY-MM-DDTHH:mm
  instructions: string;
  referenceAttachments: AttachmentItem[];
  status: TaskStatus;
  startedAt?: any;
  submittedAt?: any;
  cancelledAt?: any;
  latestSubmissionId?: string;
  history: TaskHistoryEntry[];
  taskPrice?: number;
  currency?: string;
  checklist?: TaskChecklistItem[];
  checklistTotal?: number;
  totalTaskValue?: number;
  delayPenaltyPercent?: number;
  delayGraceMinutes?: number;
  delayTiers?: DelayPenaltyTier[];
  createdBy: string;
  createdByName: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface TaskSubmission {
  id: string;
  taskId: string;
  taskTitle: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  completedTitle: string;
  workDescription: string;
  attachments: AttachmentItem[];
  submittedAt?: any;
  isLate?: boolean;
}

export interface OrgEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  venueOrLink: string;
  posterUrl?: string;
  audienceType: 'all' | 'selected';
  targetEmployeeIds: string[];
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  recipientRole: UserRole;
  type: 'task_assigned' | 'task_started' | 'task_submitted' | 'task_updated' | 'event_created' | 'system';
  title: string;
  message: string;
  taskId?: string;
  eventId?: string;
  submissionId?: string;
  read: boolean;
  readAt?: any;
  createdAt?: any;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: 'employee' | 'task' | 'submission' | 'event' | 'auth' | 'system';
  targetId: string;
  targetEmployeeId?: string | null;
  details: string;
  timestamp?: any;
}

/* ───────────────────── PHASE 2: COMMUNICATION & CALLING ───────────────────── */

export type ConversationType = 'direct' | 'group';

export interface ParticipantSnapshot {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  photoURL?: string;
  employeeId?: string;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  name: string;
  avatarUrl?: string;
  memberIds: string[];
  adminIds: string[];
  participants: Record<string, ParticipantSnapshot>;
  lastMessage?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: any;
  unreadCounts?: Record<string, number>;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ReplyReference {
  messageId: string;
  senderName: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderPhoto?: string;
  text: string;
  attachments: AttachmentItem[];
  replyTo?: ReplyReference | null;
  readBy: string[];
  isDeleted?: boolean;
  deletedAt?: any;
  createdAt?: any;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';

export interface CallSession {
  id: string;
  conversationId: string;
  callType: CallType;
  isGroup: boolean;
  title: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  participantIds: string[];
  activeParticipantIds: string[];
  status: CallStatus;
  offer?: { type: RTCSdpType; sdp: string } | null;
  answer?: { type: RTCSdpType; sdp: string } | null;
  startedAt?: any;
  acceptedAt?: any;
  endedAt?: any;
  endedBy?: string;
}

export interface UserPresence {
  uid: string;
  online: boolean;
  lastSeen: number | null;
}

/* ───────────────────── PHASE 3: SALARY & UPI PAYMENTS ───────────────────── */

export type PaymentType = 'salary' | 'advance' | 'bonus' | 'reimbursement' | 'other';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';
export type UpiAppOption = 'default' | 'gpay' | 'phonepe' | 'paytm';

export interface EmployeePaymentDetails {
  uid: string;
  employeeId: string;
  fullName: string;
  mobile: string;
  upiId?: string;
  notes?: string;
  updatedBy?: string;
  updatedAt?: any;
}

export interface PaymentRecord {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  employeeMobile: string;
  employeeUpiId?: string;
  amount: number;
  currency: 'INR';
  paymentType: PaymentType;
  title: string;
  description: string;
  paymentDate: string; // YYYY-MM-DD
  upiApp: UpiAppOption | string;
  upiRefId?: string;
  status: PaymentStatus;
  authorizedBy: string;
  authorizedByName: string;
  idempotencyKey?: string;
  confirmedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface PaymentAdjustment {
  id: string;
  paymentId: string;
  employeeUid: string;
  employeeName: string;
  adjustmentAmount: number;
  reason: string;
  createdBy: string;
  createdByName: string;
  createdAt?: any;
}


