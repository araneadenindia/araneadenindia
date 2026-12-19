import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { connectDb } from './firebase';
import {
  EmployeePaymentDetails,
  PaymentAdjustment,
  PaymentRecord,
  PaymentStatus,
  PaymentType,
  UpiAppOption,
} from './types';
import { createNotification, logActivity } from './dataService';

function db() {
  if (!connectDb) throw new Error('Firestore is not configured.');
  return connectDb;
}

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  salary: 'Salary',
  advance: 'Advance',
  bonus: 'Bonus',
  reimbursement: 'Reimbursement',
  other: 'Other',
};

export const UPI_APP_LABELS: Record<UpiAppOption, string> = {
  default: 'Any Installed UPI App',
  gpay: 'Google Pay',
  phonepe: 'PhonePe',
  paytm: 'Paytm',
};

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export function buildDefaultPaymentTitle(type: PaymentType, dateStr: string): string {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const formatted = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${PAYMENT_TYPE_LABELS[type]} Paid — ${formatted}`;
}

/**
 * Constructs a UPI deep-link intent using available employee payment details.
 * NOTE: Launching this URI does NOT verify payment completion — CEO must explicitly confirm.
 */
export function buildUpiDeepLink(params: {
  upiId?: string;
  mobile?: string;
  payeeName: string;
  amount: number;
  note: string;
  app: UpiAppOption;
}): string {
  const cleanUpi = (params.upiId || '').trim();
  const cleanMobile = (params.mobile || '').replace(/\D/g, '').slice(-10);
  const pa = cleanUpi || (cleanMobile ? `${cleanMobile}@upi` : '');
  const qs = new URLSearchParams({
    pa,
    pn: params.payeeName.trim() || 'Employee',
    am: Number(params.amount).toFixed(2),
    cu: 'INR',
    tn: params.note.trim().slice(0, 80) || 'Aranea Den Payment',
  }).toString();

  switch (params.app) {
    case 'gpay':
      return `tez://upi/pay?${qs}`;
    case 'phonepe':
      return `phonepe://pay?${qs}`;
    case 'paytm':
      return `paytmmp://pay?${qs}`;
    default:
      return `upi://pay?${qs}`;
  }
}

/* ───────────────────── EMPLOYEE PAYMENT DETAILS ───────────────────── */

export async function saveEmployeePaymentDetails(
  actor: { uid: string; name: string },
  details: Omit<EmployeePaymentDetails, 'updatedAt' | 'updatedBy'>
): Promise<void> {
  await setDoc(
    doc(db(), 'employee_payment_details', details.uid),
    {
      ...details,
      upiId: (details.upiId || '').trim(),
      mobile: (details.mobile || '').trim(),
      notes: (details.notes || '').trim(),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'payment_details_updated',
    targetType: 'employee',
    targetId: details.uid,
    targetEmployeeId: details.uid,
    details: `Updated payment/UPI details for ${details.fullName} (${details.employeeId})`,
  });
}

export async function fetchEmployeePaymentDetails(uid: string): Promise<EmployeePaymentDetails | null> {
  const snap = await getDoc(doc(db(), 'employee_payment_details', uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...(snap.data() as Omit<EmployeePaymentDetails, 'uid'>) };
}

/* ───────────────────── PAYMENTS ───────────────────── */

/**
 * Initiates a payment record strictly with status='pending'.
 * Opening a UPI app NEVER marks a payment as Paid.
 */
export async function initiatePendingPayment(
  actor: { uid: string; name: string },
  payload: {
    employeeUid: string;
    employeeId: string;
    employeeName: string;
    employeeMobile: string;
    employeeUpiId?: string;
    amount: number;
    paymentType: PaymentType;
    title: string;
    description: string;
    paymentDate: string;
    upiApp: UpiAppOption;
    idempotencyKey: string;
  }
): Promise<string> {
  const numAmount = Number(payload.amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }
  if (!payload.employeeUid) {
    throw new Error('Employee identity is required.');
  }

  const ref = await addDoc(collection(db(), 'payments'), {
    employeeUid: payload.employeeUid,
    employeeId: payload.employeeId,
    employeeName: payload.employeeName,
    employeeMobile: payload.employeeMobile,
    employeeUpiId: (payload.employeeUpiId || '').trim(),
    amount: numAmount,
    currency: 'INR',
    paymentType: payload.paymentType,
    title: payload.title.trim(),
    description: payload.description.trim(),
    paymentDate: payload.paymentDate,
    upiApp: payload.upiApp,
    upiRefId: '',
    status: 'pending' as PaymentStatus,
    authorizedBy: actor.uid,
    authorizedByName: actor.name,
    idempotencyKey: payload.idempotencyKey,
    confirmedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'payment_initiated',
    targetType: 'employee',
    targetId: ref.id,
    targetEmployeeId: payload.employeeUid,
    details: `Initiated ${PAYMENT_TYPE_LABELS[payload.paymentType]} of ${formatInr(numAmount)} to ${payload.employeeName} (pending confirmation)`,
  });

  return ref.id;
}

/**
 * Explicitly confirms a pending payment as Paid / Failed / Cancelled.
 * Uses a Firestore transaction to prevent duplicate confirmations or overwriting Paid records.
 */
export async function confirmPaymentOutcome(
  actor: { uid: string; name: string },
  payment: PaymentRecord,
  outcome: 'paid' | 'failed' | 'cancelled',
  upiRefId: string = ''
): Promise<void> {
  const firestore = db();
  const paymentRef = doc(firestore, 'payments', payment.id);

  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(paymentRef);
    if (!snap.exists()) throw new Error('Payment record not found.');
    const data = snap.data();
    if (data.status === 'paid') {
      throw new Error('This payment has already been confirmed as Paid.');
    }
    tx.update(paymentRef, {
      status: outcome,
      upiRefId: upiRefId.trim(),
      confirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: `payment_${outcome}`,
    targetType: 'employee',
    targetId: payment.id,
    targetEmployeeId: payment.employeeUid,
    details: `Marked payment "${payment.title}" (${formatInr(payment.amount)}) as ${outcome.toUpperCase()}${upiRefId.trim() ? ` · Ref: ${upiRefId.trim()}` : ''}`,
  });

  if (outcome === 'paid') {
    await createNotification({
      recipientId: payment.employeeUid,
      recipientRole: 'employee',
      type: 'system',
      title: `Payment Received: ${formatInr(payment.amount)}`,
      message: `${payment.title}${upiRefId.trim() ? ` (Ref: ${upiRefId.trim()})` : ''}`,
    });
  }
}

export async function createPaymentAdjustment(
  actor: { uid: string; name: string },
  payment: PaymentRecord,
  adjustmentAmount: number,
  reason: string
): Promise<string> {
  if (!Number.isFinite(adjustmentAmount) || adjustmentAmount === 0) {
    throw new Error('Adjustment amount must be a non-zero number.');
  }
  if (!reason.trim()) {
    throw new Error('Please provide a reason for this adjustment.');
  }

  const ref = await addDoc(collection(db(), 'payment_adjustments'), {
    paymentId: payment.id,
    employeeUid: payment.employeeUid,
    employeeName: payment.employeeName,
    adjustmentAmount: Number(adjustmentAmount),
    reason: reason.trim(),
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: serverTimestamp(),
  });

  await logActivity({
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: 'ceo',
    action: 'payment_adjustment_created',
    targetType: 'employee',
    targetId: ref.id,
    targetEmployeeId: payment.employeeUid,
    details: `Recorded adjustment of ${formatInr(adjustmentAmount)} for ${payment.title}: ${reason.trim()}`,
  });

  return ref.id;
}

export function subscribeAllPayments(onData: (items: PaymentRecord[]) => void) {
  const q = query(collection(db(), 'payments'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
    },
    () => onData([])
  );
}

export function subscribeEmployeePayments(uid: string, onData: (items: PaymentRecord[]) => void) {
  const q = query(
    collection(db(), 'payments'),
    where('employeeUid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
    },
    () => onData([])
  );
}

export function subscribeAllAdjustments(onData: (items: PaymentAdjustment[]) => void) {
  const q = query(collection(db(), 'payment_adjustments'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAdjustment, 'id'>) })));
    },
    () => onData([])
  );
}

export function subscribeEmployeeAdjustments(uid: string, onData: (items: PaymentAdjustment[]) => void) {
  const q = query(
    collection(db(), 'payment_adjustments'),
    where('employeeUid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAdjustment, 'id'>) })));
    },
    () => onData([])
  );
}

export function exportPaymentsCsv(payments: PaymentRecord[]): void {
  const headers = [
    'Date',
    'Employee ID',
    'Employee Name',
    'Mobile',
    'UPI ID',
    'Type',
    'Title',
    'Amount (INR)',
    'Status',
    'UPI App',
    'Reference ID',
    'Authorized By',
  ];
  const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = payments.map((p) =>
    [
      p.paymentDate,
      p.employeeId,
      p.employeeName,
      p.employeeMobile,
      p.employeeUpiId || '',
      PAYMENT_TYPE_LABELS[p.paymentType] || p.paymentType,
      p.title,
      p.amount,
      p.status.toUpperCase(),
      p.upiApp,
      p.upiRefId || '',
      p.authorizedByName,
    ]
      .map(escape)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `aranea-connect-payments-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
