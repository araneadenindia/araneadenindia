import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  limit,
  arrayUnion,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { connectDb, connectFunctions } from './firebase';
import {
  ActivityLog,
  AttachmentItem,
  EmployeeProfile,
  NotificationItem,
  OrgEvent,
  ServiceCategoryId,
  ServicePricing,
  TaskChecklistItem,
  TaskHistoryEntry,
  TaskItem,
  TaskPayoutSummary,
  TaskPriority,
  TaskStatus,
  TaskSubmission,
  UserRole,
} from './types';

function db() {
  if (!connectDb) {
    throw new Error('Cloud Firestore is not configured.');
  }
  return connectDb;
}

export function toDate(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value?.toDate === 'function') return value.toDate();
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value?.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  return null;
}

export function isTaskOverdue(task: TaskItem, now: Date = new Date()): boolean {
  if (task.status === 'submitted' || task.status === 'cancelled') return false;
  const deadline = toDate(task.deadline);
  if (!deadline) return false;
  return now.getTime() > deadline.getTime();
}

export function formatDateTime(value: any): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(value: any): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Generates a unique Employee ID (AD-YYYY-XXXX) via Firestore transaction.
 */
export async function generateNextEmployeeId(): Promise<string> {
  const firestore = db();
  const counterRef = doc(firestore, 'counters', 'employee_id');
  const nextSeq = await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists() ? Number(snap.data()?.value || 0) : 0;
    const next = current + 1;
    tx.set(counterRef, { value: next, updatedAt: serverTimestamp() }, { merge: true });
    return next;
  });
  return `AD-${new Date().getFullYear()}-${String(nextSeq).padStart(4, '0')}`;
}

export async function logActivity(entry: {
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: ActivityLog['targetType'];
  targetId: string;
  targetEmployeeId?: string | null;
  details: string;
}): Promise<void> {
  try {
    await addDoc(collection(db(), 'activity_logs'), {
      ...entry,
      targetEmployeeId: entry.targetEmployeeId ?? null,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[Aranea Connect] Activity log write warning:', err);
  }
}

export async function createNotification(payload: {
  recipientId: string;
  recipientRole: UserRole;
  type: NotificationItem['type'];
  title: string;
  message: string;
  taskId?: string;
  eventId?: string;
  submissionId?: string;
}): Promise<void> {
  try {
    await addDoc(collection(db(), 'notifications'), {
      ...payload,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[Aranea Connect] Notification write warning:', err);
  }
}

/* ─────────────────────────── EMPLOYEES ─────────────────────────── */

export async function completeEmployeeOnboarding(params: {
  uid: string;
  email: string;
  fullName: string;
  age: number;
  gender: string;
  mobile: string;
  photoURL: string;
  existingEmployeeId?: string;
}): Promise<EmployeeProfile> {
  const firestore = db();
  const employeeId = params.existingEmployeeId || (await generateNextEmployeeId());

  const empRef = doc(firestore, 'employees', params.uid);
  const existingEmp = await getDoc(empRef);

  const empPayload: Record<string, any> = {
    uid: params.uid,
    employeeId,
    email: params.email.toLowerCase(),
    role: 'employee',
    fullName: params.fullName.trim(),
    age: Number(params.age),
    gender: params.gender,
    mobile: params.mobile.trim(),
    photoURL: params.photoURL || '',
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
  };

  if (!existingEmp.exists()) {
    empPayload.status = 'pending';
    empPayload.isDeleted = false;
    empPayload.createdAt = serverTimestamp();
    empPayload.createdBy = params.uid;
    await setDoc(empRef, empPayload);
  } else {
    // Only update allowed fields when updating an existing employee record
    await updateDoc(empRef, {
      fullName: empPayload.fullName,
      age: empPayload.age,
      gender: empPayload.gender,
      mobile: empPayload.mobile,
      photoURL: empPayload.photoURL,
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });
  }

  // Only update mutable keys allowed by firestore.rules on users/{uid}
  const userRef = doc(firestore, 'users', params.uid);
  await updateDoc(userRef, {
    fullName: params.fullName.trim(),
    photoURL: params.photoURL || '',
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
  });

  await logActivity({
    actorId: params.uid,
    actorName: params.fullName.trim(),
    actorRole: 'employee',
    action: 'onboarding_completed',
    targetType: 'employee',
    targetId: params.uid,
    targetEmployeeId: params.uid,
    details: `Completed onboarding (${employeeId})`,
  });

  const snap = await getDoc(empRef);
  return { uid: params.uid, ...(snap.data() as Omit<EmployeeProfile, 'uid'>) };
}

export async function updateProfilePhoto(uid: string, name: string, role: UserRole, photoURL: string): Promise<void> {
  const firestore = db();
  await updateDoc(doc(firestore, 'users', uid), {
    photoURL,
    updatedAt: serverTimestamp(),
  });
  const empRef = doc(firestore, 'employees', uid);
  const empSnap = await getDoc(empRef);
  if (empSnap.exists()) {
    await updateDoc(empRef, {
      photoURL,
      updatedAt: serverTimestamp(),
    });
  }
  await logActivity({
    actorId: uid,
    actorName: name,
    actorRole: role,
    action: 'profile_photo_updated',
    targetType: 'employee',
    targetId: uid,
    targetEmployeeId: uid,
    details: 'Updated profile picture.',
  });
}

export function subscribeEmployees(onData: (employees: EmployeeProfile[]) => void, onError?: (err: Error) => void) {
  const q = query(collection(db(), 'employees'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<EmployeeProfile, 'uid'>) }));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export async function updateEmployeeByCeo(
  actor: { uid: string; name: string },
  uid: string,
  updates: Partial<Pick<EmployeeProfile, 'fullName' | 'age' | 'gender' | 'mobile' | 'department' | 'designation' | 'photoURL' | 'status' | 'isDeleted'>>
): Promise<void> {
  const firestore = db();
  await updateDoc(doc(firestore, 'employees', uid), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
  const userUpdates: Record<string, any> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) userUpdates.fullName = updates.fullName;
  if (updates.photoURL !== undefined) userUpdates.photoURL = updates.photoURL;
  if (updates.status !== undefined) userUpdates.status = updates.status;
  if (updates.isDeleted !== undefined) userUpdates.isDeleted = updates.isDeleted;
  await setDoc(doc(firestore, 'users', uid), userUpdates, { merge: true });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: updates.isDeleted ? 'employee_soft_deleted' : updates.status ? `employee_status_${updates.status}` : 'employee_updated',
    targetType: 'employee',
    targetId: uid,
    targetEmployeeId: uid,
    details: `Updated employee record (${Object.keys(updates).join(', ')})`,
  });
}

export async function provisionEmployeeViaFunction(payload: {
  email: string;
  fullName: string;
  age?: number | null;
  gender?: string;
  mobile: string;
  department?: string;
  designation?: string;
}): Promise<{ uid: string; employeeId: string; email: string; resetLink: string }> {
  if (!connectFunctions) {
    throw new Error('Cloud Functions are not initialized.');
  }
  const fn = httpsCallable<typeof payload, { uid: string; employeeId: string; email: string; resetLink: string }>(
    connectFunctions,
    'provisionEmployee'
  );
  const res = await fn(payload);
  return res.data;
}

export async function setEmployeeStatusViaFunction(payload: {
  uid: string;
  status: 'active' | 'inactive';
  isDeleted?: boolean;
  reason?: string;
}) {
  if (!connectFunctions) {
    throw new Error('Cloud Functions are not initialized.');
  }
  const fn = httpsCallable<typeof payload, { ok: boolean }>(connectFunctions, 'setEmployeeStatus');
  return (await fn(payload)).data;
}

export async function resetEmployeeAccessViaFunction(payload: { uid: string; email: string }) {
  if (!connectFunctions) {
    throw new Error('Cloud Functions are not initialized.');
  }
  const fn = httpsCallable<typeof payload, { ok: boolean; resetLink: string }>(
    connectFunctions,
    'resetEmployeeAccess'
  );
  return (await fn(payload)).data;
}

/* ─────────────────────────── TASKS ─────────────────────────── */

export function subscribeAllTasks(onData: (tasks: TaskItem[]) => void, onError?: (err: Error) => void) {
  const q = query(collection(db(), 'tasks'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export function subscribeEmployeeTasks(uid: string, onData: (tasks: TaskItem[]) => void, onError?: (err: Error) => void) {
  const q = query(
    collection(db(), 'tasks'),
    where('assignedTo', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export function computeTaskPayout(task: TaskItem, now: Date = new Date()): TaskPayoutSummary {
  const basePrice = Number(task.taskPrice) || 0;
  const checklistTotal =
    task.checklist && task.checklist.length > 0
      ? task.checklist.reduce((s, c) => s + (Number(c.cost) || 0), 0)
      : Number(task.checklistTotal) || 0;
  const totalValue = Number(task.totalTaskValue) > 0 ? Number(task.totalTaskValue) : basePrice + checklistTotal;
  const refTime = task.status === 'submitted' && task.submittedAt ? toDate(task.submittedAt) || now : now;
  const deadline = toDate(task.deadline);

  if (totalValue <= 0 || !deadline || task.status === 'cancelled') {
    return {
      basePrice,
      checklistTotal,
      totalValue,
      delayPercent: 0,
      appliedPenaltyPercent: 0,
      cutAmount: 0,
      netPayout: totalValue,
      isDelayed: false,
    };
  }

  const graceMs = (Number(task.delayGraceMinutes) || 0) * 60000;
  if (refTime.getTime() <= deadline.getTime() + graceMs) {
    return {
      basePrice,
      checklistTotal,
      totalValue,
      delayPercent: 0,
      appliedPenaltyPercent: 0,
      cutAmount: 0,
      netPayout: totalValue,
      isDelayed: false,
    };
  }

  const overdueMin = (refTime.getTime() - deadline.getTime()) / 60000;
  const startRef = toDate(task.startedAt) || toDate(task.startDate) || new Date(deadline.getTime() - 24 * 3600000);
  const windowMin = Math.max(60, (deadline.getTime() - startRef.getTime()) / 60000);
  const delayPercent = (overdueMin / windowMin) * 100;

  let appliedPenaltyPercent = Number(task.delayPenaltyPercent) || 0;
  if (task.delayTiers && task.delayTiers.length > 0) {
    const sorted = [...task.delayTiers].sort((a, b) => a.afterPercent - b.afterPercent);
    let matched = 0;
    for (const tier of sorted) {
      if (delayPercent >= tier.afterPercent) matched = tier.penaltyPercent;
    }
    appliedPenaltyPercent = matched > 0 ? matched : appliedPenaltyPercent;
  }
  appliedPenaltyPercent = Math.min(100, Math.max(0, appliedPenaltyPercent));
  const cutAmount = Math.round((totalValue * appliedPenaltyPercent) / 100);
  return {
    basePrice,
    checklistTotal,
    totalValue,
    delayPercent,
    appliedPenaltyPercent,
    cutAmount,
    netPayout: Math.max(0, totalValue - cutAmount),
    isDelayed: true,
  };
}

export function subscribeServicePricing(onData: (map: Record<string, ServicePricing>) => void): () => void {
  const firestore = db();
  return onSnapshot(
    collection(firestore, 'service_pricing'),
    (snap) => {
      const map: Record<string, ServicePricing> = {};
      snap.forEach((d) => {
        map[d.id] = { ...(d.data() as ServicePricing), serviceId: d.id as ServiceCategoryId };
      });
      onData(map);
    },
    () => {}
  );
}

export async function saveServicePricing(actorUid: string, pricing: ServicePricing): Promise<void> {
  await setDoc(
    doc(db(), 'service_pricing', pricing.serviceId),
    {
      ...pricing,
      currency: 'INR',
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function updateTaskChecklist(taskId: string, checklist: TaskChecklistItem[]): Promise<void> {
  await updateDoc(doc(db(), 'tasks', taskId), {
    checklist,
    updatedAt: serverTimestamp(),
  });
}

export async function createTask(
  actor: { uid: string; name: string },
  payload: {
    title: string;
    description: string;
    assignedTo: string;
    assignedToName: string;
    assignedToEmployeeId: string;
    serviceCategory: ServiceCategoryId;
    serviceFields: Record<string, string>;
    priority: TaskPriority;
    startDate: string;
    deadline: string;
    instructions: string;
    referenceAttachments: AttachmentItem[];
    taskPrice?: number;
    checklist?: TaskChecklistItem[];
    delayPenaltyPercent?: number;
    delayGraceMinutes?: number;
    delayTiers?: { afterPercent: number; penaltyPercent: number }[];
  }
): Promise<string> {
  const checklist = payload.checklist || [];
  const checklistTotal = checklist.reduce((s, c) => s + (Number(c.cost) || 0), 0);
  const taskPrice = Number(payload.taskPrice) || 0;
  const totalTaskValue = taskPrice + checklistTotal;

  const historyEntry: TaskHistoryEntry = {
    action: 'task_assigned',
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    note: `Assigned to ${payload.assignedToName} (${payload.assignedToEmployeeId})`,
    timestamp: new Date().toISOString(),
  };

  const docRef = await addDoc(collection(db(), 'tasks'), {
    ...payload,
    taskPrice,
    currency: 'INR',
    checklist,
    checklistTotal,
    totalTaskValue,
    delayPenaltyPercent: Number(payload.delayPenaltyPercent) || 0,
    delayGraceMinutes: Number(payload.delayGraceMinutes) || 0,
    delayTiers: payload.delayTiers || [],
    status: 'pending' as TaskStatus,
    startedAt: null,
    submittedAt: null,
    cancelledAt: null,
    latestSubmissionId: null,
    history: [historyEntry],
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await createNotification({
    recipientId: payload.assignedTo,
    recipientRole: 'employee',
    type: 'task_assigned',
    title: 'New Task Assigned',
    message: `${actor.name} assigned "${payload.title}" to you.`,
    taskId: docRef.id,
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'task_created',
    targetType: 'task',
    targetId: docRef.id,
    targetEmployeeId: payload.assignedTo,
    details: `Assigned "${payload.title}" to ${payload.assignedToName}`,
  });

  return docRef.id;
}

export async function updateTaskByCeo(
  actor: { uid: string; name: string },
  taskId: string,
  updates: Partial<Pick<TaskItem, 'title' | 'description' | 'assignedTo' | 'assignedToName' | 'assignedToEmployeeId' | 'serviceCategory' | 'serviceFields' | 'priority' | 'startDate' | 'deadline' | 'instructions' | 'referenceAttachments' | 'status' | 'taskPrice' | 'currency' | 'checklist' | 'checklistTotal' | 'totalTaskValue' | 'delayPenaltyPercent' | 'delayGraceMinutes' | 'delayTiers'>>,
  auditAction: string,
  auditNote: string
): Promise<void> {
  const historyEntry: TaskHistoryEntry = {
    action: auditAction,
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    note: auditNote,
    timestamp: new Date().toISOString(),
  };

  await updateDoc(doc(db(), 'tasks', taskId), {
    ...updates,
    ...(updates.status === 'cancelled' ? { cancelledAt: serverTimestamp() } : {}),
    history: arrayUnion(historyEntry),
    updatedAt: serverTimestamp(),
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: auditAction,
    targetType: 'task',
    targetId: taskId,
    targetEmployeeId: updates.assignedTo ?? null,
    details: auditNote,
  });

  if (updates.assignedTo) {
    await createNotification({
      recipientId: updates.assignedTo,
      recipientRole: 'employee',
      type: 'task_updated',
      title: 'Task Updated',
      message: auditNote,
      taskId,
    });
  }
}

/**
 * Starts a task using trusted Firestore serverTimestamp().
 */
export async function startTask(
  actor: { uid: string; name: string },
  task: TaskItem
): Promise<void> {
  const firestore = db();
  const taskRef = doc(firestore, 'tasks', task.id);

  const historyEntry: TaskHistoryEntry = {
    action: 'task_started',
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'employee',
    note: 'Employee started working on the task.',
    timestamp: new Date().toISOString(),
  };

  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(taskRef);
    if (!snap.exists()) throw new Error('Task not found.');
    const data = snap.data();
    if (data.status !== 'pending') {
      throw new Error('This task has already been started or closed.');
    }
    tx.update(taskRef, {
      status: 'in_progress',
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      history: arrayUnion(historyEntry),
    });
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'employee',
    action: 'task_started',
    targetType: 'task',
    targetId: task.id,
    targetEmployeeId: actor.uid,
    details: `Started task "${task.title}"`,
  });

  await createNotification({
    recipientId: 'ceo',
    recipientRole: 'ceo',
    type: 'task_started',
    title: 'Task Started',
    message: `${actor.name} started "${task.title}".`,
    taskId: task.id,
  });
}

/**
 * Submits completed work atomically inside a Firestore transaction to prevent duplicate submissions.
 */
export async function submitTaskWork(params: {
  actor: { uid: string; name: string; employeeId: string };
  task: TaskItem;
  completedTitle: string;
  workDescription: string;
  attachments: AttachmentItem[];
}): Promise<string> {
  const firestore = db();
  const taskRef = doc(firestore, 'tasks', params.task.id);
  const submissionRef = doc(collection(firestore, 'task_submissions'));
  const isLate = isTaskOverdue(params.task);

  const historyEntry: TaskHistoryEntry = {
    action: 'task_submitted',
    actorId: params.actor.uid,
    actorName: params.actor.name,
    actorRole: 'employee',
    note: `Submitted work: "${params.completedTitle.trim()}"${isLate ? ' (Late)' : ''}`,
    timestamp: new Date().toISOString(),
  };

  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(taskRef);
    if (!snap.exists()) throw new Error('Task not found.');
    const data = snap.data();
    if (data.status === 'submitted') {
      throw new Error('This task has already been submitted.');
    }
    if (data.status !== 'in_progress') {
      throw new Error('Please start the task before submitting work.');
    }

    tx.set(submissionRef, {
      taskId: params.task.id,
      taskTitle: params.task.title,
      employeeId: params.actor.uid,
      employeeCode: params.actor.employeeId,
      employeeName: params.actor.name,
      completedTitle: params.completedTitle.trim(),
      workDescription: params.workDescription.trim(),
      attachments: params.attachments,
      submittedAt: serverTimestamp(),
      isLate,
    });

    tx.update(taskRef, {
      status: 'submitted',
      submittedAt: serverTimestamp(),
      latestSubmissionId: submissionRef.id,
      updatedAt: serverTimestamp(),
      history: arrayUnion(historyEntry),
    });
  });

  await logActivity({
    actorId: params.actor.uid,
    actorName: params.actor.name,
    actorRole: 'employee',
    action: 'task_submitted',
    targetType: 'submission',
    targetId: submissionRef.id,
    targetEmployeeId: params.actor.uid,
    details: `Submitted "${params.completedTitle.trim()}" for task "${params.task.title}"`,
  });

  // Notify CEO (also covered by Cloud Function trigger when deployed)
  await createNotification({
    recipientId: 'ceo',
    recipientRole: 'ceo',
    type: 'task_submitted',
    title: `Work Submitted: ${params.completedTitle.trim()}`,
    message: `${params.actor.name} submitted work for "${params.task.title}".`,
    taskId: params.task.id,
    submissionId: submissionRef.id,
  });

  return submissionRef.id;
}

export async function fetchSubmissionsForTask(taskId: string): Promise<TaskSubmission[]> {
  const q = query(
    collection(db(), 'task_submissions'),
    where('taskId', '==', taskId),
    orderBy('submittedAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskSubmission, 'id'>) }));
}

export function subscribeSubmissionsForEmployee(uid: string, onData: (subs: TaskSubmission[]) => void) {
  const q = query(
    collection(db(), 'task_submissions'),
    where('employeeId', '==', uid),
    orderBy('submittedAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskSubmission, 'id'>) })));
  });
}

export function subscribeAllSubmissions(onData: (subs: TaskSubmission[]) => void) {
  const q = query(collection(db(), 'task_submissions'), orderBy('submittedAt', 'desc'), limit(100));
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskSubmission, 'id'>) })));
  });
}

/* ─────────────────────────── EVENTS ─────────────────────────── */

export function subscribeEvents(onData: (events: OrgEvent[]) => void) {
  const q = query(collection(db(), 'events'), orderBy('date', 'asc'));
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrgEvent, 'id'>) })));
  });
}

export async function saveOrgEvent(
  actor: { uid: string; name: string },
  payload: Omit<OrgEvent, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const firestore = db();
  if (existingId) {
    await updateDoc(doc(firestore, 'events', existingId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: 'ceo',
      action: 'event_updated',
      targetType: 'event',
      targetId: existingId,
      details: `Updated event "${payload.title}"`,
    });
    return existingId;
  }

  const ref = await addDoc(collection(firestore, 'events'), {
    ...payload,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'event_created',
    targetType: 'event',
    targetId: ref.id,
    details: `Created event "${payload.title}" on ${payload.date}`,
  });
  return ref.id;
}

export async function deleteOrgEvent(actor: { uid: string; name: string }, event: OrgEvent): Promise<void> {
  await deleteDoc(doc(db(), 'events', event.id));
  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'event_deleted',
    targetType: 'event',
    targetId: event.id,
    details: `Deleted event "${event.title}"`,
  });
}

/* ─────────────────────────── NOTIFICATIONS & ACTIVITY ─────────────────────────── */

export function subscribeNotifications(
  role: UserRole,
  uid: string,
  onData: (items: NotificationItem[]) => void
) {
  const q =
    role === 'ceo'
      ? query(collection(db(), 'notifications'), where('recipientRole', '==', 'ceo'), orderBy('createdAt', 'desc'), limit(30))
      : query(collection(db(), 'notifications'), where('recipientId', '==', uid), orderBy('createdAt', 'desc'), limit(30));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));
    },
    () => onData([])
  );
}

export async function markNotificationRead(id: string): Promise<void> {
  await updateDoc(doc(db(), 'notifications', id), {
    read: true,
    readAt: serverTimestamp(),
  });
}

export function subscribeActivityLogs(
  role: UserRole,
  uid: string,
  onData: (logs: ActivityLog[]) => void
) {
  const q =
    role === 'ceo'
      ? query(collection(db(), 'activity_logs'), orderBy('timestamp', 'desc'), limit(40))
      : query(collection(db(), 'activity_logs'), where('actorId', '==', uid), orderBy('timestamp', 'desc'), limit(20));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })));
    },
    () => onData([])
  );
}
