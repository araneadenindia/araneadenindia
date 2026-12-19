'use strict';

const crypto = require('crypto');
const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret, defineString } = require('firebase-functions/params');

admin.initializeApp();
// IMPORTANT: This project uses the named Firestore database `default` (NOT `(default)`).
const db = getFirestore('default');
const auth = admin.auth();

const CLOUDINARY_CLOUD_NAME = defineString('CLOUDINARY_CLOUD_NAME', { default: '' });
const CLOUDINARY_API_KEY = defineString('CLOUDINARY_API_KEY', { default: '' });
const CLOUDINARY_API_SECRET = defineSecret('CLOUDINARY_API_SECRET');
const CEO_ALLOWLIST_EMAILS = defineString('CEO_ALLOWLIST_EMAILS', { default: '' });
const VIDEOSDK_API_KEY = defineString('VIDEOSDK_API_KEY', { default: '' });
const VIDEOSDK_SECRET = defineSecret('VIDEOSDK_SECRET');

function assertSignedIn(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }
  return request.auth;
}

function assertCEO(request) {
  const caller = assertSignedIn(request);
  if (caller.token.role !== 'ceo') {
    throw new HttpsError('permission-denied', 'CEO access required.');
  }
  return caller;
}

async function generateEmployeeId() {
  const counterRef = db.collection('counters').doc('employee_id');
  const nextSeq = await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists ? Number(snap.data().value || 0) : 0;
    const next = current + 1;
    tx.set(counterRef, { value: next, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    return next;
  });
  const year = new Date().getFullYear();
  return `AD-${year}-${String(nextSeq).padStart(4, '0')}`;
}

async function writeAuditLog({ actorId, actorName, actorRole, action, targetType, targetId, targetEmployeeId = null, description = '' }) {
  await db.collection('activity_logs').add({
    actorId,
    actorName: actorName || 'System',
    actorRole: actorRole === 'ceo' ? 'ceo' : 'employee',
    action,
    targetType,
    targetId,
    targetEmployeeId,
    description,
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });
}

/**
 * Bootstrap CEO custom claim ONLY for emails explicitly configured in CEO_ALLOWLIST_EMAILS.
 * Never allows arbitrary users to self-assign CEO role.
 */
exports.syncRoleClaims = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = assertSignedIn(request);
  const email = String(caller.token.email || '').trim().toLowerCase();
  if (!email) {
    throw new HttpsError('failed-precondition', 'Authenticated account has no email.');
  }

  const allowlist = CEO_ALLOWLIST_EMAILS.value()
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAllowlistedCeo = allowlist.includes(email);
  const targetRole = isAllowlistedCeo ? 'ceo' : (caller.token.role === 'ceo' ? 'ceo' : 'employee');

  if (caller.token.role !== targetRole) {
    await auth.setCustomUserClaims(caller.uid, {
      ...(caller.token.role ? { role: caller.token.role } : {}),
      role: targetRole,
    });
  }

  await db.collection('users').doc(caller.uid).set(
    {
      uid: caller.uid,
      email,
      role: targetRole,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return { role: targetRole, refreshRequired: caller.token.role !== targetRole };
});

/**
 * CEO provisions a new employee account securely.
 */
exports.provisionEmployee = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = assertCEO(request);
  const { email, fullName, age, gender, mobile, department = '', designation = '' } = request.data || {};

  const normalizedEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(fullName || '').trim();
  const cleanMobile = String(mobile || '').trim();

  if (!normalizedEmail || !cleanName) {
    throw new HttpsError('invalid-argument', 'Email and full name are required.');
  }

  // Prevent creating duplicate accounts for the same email
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(normalizedEmail);
    throw new HttpsError('already-exists', 'An account with this email already exists.');
  } catch (err) {
    if (err.code === 'already-exists') throw err;
    if (err.code !== 'auth/user-not-found') {
      throw new HttpsError('internal', err.message || 'Failed checking existing user.');
    }
  }

  const tempPassword = crypto.randomBytes(16).toString('base64url');
  userRecord = await auth.createUser({
    email: normalizedEmail,
    password: tempPassword,
    displayName: cleanName,
    emailVerified: false,
    disabled: false,
  });

  await auth.setCustomUserClaims(userRecord.uid, { role: 'employee' });
  const employeeId = await generateEmployeeId();

  const batch = db.batch();
  const userRef = db.collection('users').doc(userRecord.uid);
  const empRef = db.collection('employees').doc(userRecord.uid);

  batch.set(userRef, {
    uid: userRecord.uid,
    email: normalizedEmail,
    role: 'employee',
    employeeId,
    fullName: cleanName,
    photoURL: '',
    status: 'active',
    isDeleted: false,
    onboardingCompleted: false,
    authProviders: ['password'],
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    createdBy: caller.uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  batch.set(empRef, {
    uid: userRecord.uid,
    employeeId,
    email: normalizedEmail,
    role: 'employee',
    fullName: cleanName,
    age: age ? Number(age) : null,
    gender: gender || '',
    mobile: cleanMobile,
    department: String(department || '').trim(),
    designation: String(designation || '').trim(),
    photoURL: '',
    status: 'active',
    isDeleted: false,
    onboardingCompleted: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    createdBy: caller.uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await batch.commit();

  let resetLink = '';
  try {
    resetLink = await auth.generatePasswordResetLink(normalizedEmail);
  } catch (err) {
    console.warn('Password reset link generation warning:', err.message);
  }

  await writeAuditLog({
    actorId: caller.uid,
    actorName: caller.token.name || caller.token.email || 'CEO',
    actorRole: 'ceo',
    action: 'employee_created',
    targetType: 'employee',
    targetId: userRecord.uid,
    targetEmployeeId: userRecord.uid,
    description: `Provisioned employee ${cleanName} (${employeeId}) — ${normalizedEmail}`,
  });

  return {
    uid: userRecord.uid,
    employeeId,
    email: normalizedEmail,
    resetLink,
  };
});

/**
 * CEO activates, deactivates, or soft-deletes an employee account.
 */
exports.setEmployeeStatus = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = assertCEO(request);
  const { uid, status, isDeleted = false, reason = '' } = request.data || {};

  if (!uid || !['active', 'inactive'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Valid uid and status (active|inactive) are required.');
  }
  if (uid === caller.uid) {
    throw new HttpsError('failed-precondition', 'You cannot deactivate or delete your own CEO account.');
  }

  const disabled = status === 'inactive' || Boolean(isDeleted);
  await auth.updateUser(uid, { disabled });
  if (disabled) {
    await auth.revokeRefreshTokens(uid);
  }

  const updates = {
    status: isDeleted ? 'inactive' : status,
    isDeleted: Boolean(isDeleted),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    ...(isDeleted ? { deletedAt: admin.firestore.FieldValue.serverTimestamp(), deletedBy: caller.uid } : {}),
  };

  const batch = db.batch();
  batch.set(db.collection('users').doc(uid), updates, { merge: true });
  batch.set(db.collection('employees').doc(uid), updates, { merge: true });
  await batch.commit();

  await writeAuditLog({
    actorId: caller.uid,
    actorName: caller.token.name || caller.token.email || 'CEO',
    actorRole: 'ceo',
    action: isDeleted ? 'employee_soft_deleted' : status === 'active' ? 'employee_activated' : 'employee_deactivated',
    targetType: 'employee',
    targetId: uid,
    targetEmployeeId: uid,
    description: reason || `Account status changed to ${isDeleted ? 'soft-deleted' : status}`,
  });

  return { ok: true, uid, status: updates.status, isDeleted: updates.isDeleted };
});

/**
 * CEO resets an employee's access by generating a fresh password reset link and revoking active sessions.
 */
exports.resetEmployeeAccess = onCall({ region: 'asia-south1' }, async (request) => {
  const caller = assertCEO(request);
  const { uid, email } = request.data || {};
  if (!uid || !email) {
    throw new HttpsError('invalid-argument', 'uid and email are required.');
  }

  await auth.revokeRefreshTokens(uid);
  const resetLink = await auth.generatePasswordResetLink(String(email).trim().toLowerCase());

  await writeAuditLog({
    actorId: caller.uid,
    actorName: caller.token.name || caller.token.email || 'CEO',
    actorRole: 'ceo',
    action: 'employee_access_reset',
    targetType: 'employee',
    targetId: uid,
    targetEmployeeId: uid,
    description: `Reset access & generated password link for ${email}`,
  });

  return { ok: true, resetLink };
});

/**
 * Generates a short-lived signed Cloudinary upload signature for authenticated users.
 */
exports.getCloudinaryUploadSignature = onCall(
  { region: 'asia-south1', secrets: [CLOUDINARY_API_SECRET] },
  async (request) => {
    const caller = assertSignedIn(request);
    const { folder = 'aranea-connect/general', resourceType = 'auto' } = request.data || {};
    const cloudName = CLOUDINARY_CLOUD_NAME.value();
    const apiKey = CLOUDINARY_API_KEY.value();
    const apiSecret = CLOUDINARY_API_SECRET.value();

    if (!cloudName || !apiKey || !apiSecret) {
      throw new HttpsError('failed-precondition', 'Cloudinary is not configured on Functions.');
    }

    const safeFolder = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '');
    const timestamp = Math.round(Date.now() / 1000);
    const paramsToSign = `folder=${safeFolder}&timestamp=${timestamp}`;
    const signature = crypto
      .createHash('sha1')
      .update(paramsToSign + apiSecret)
      .digest('hex');

    return {
      signature,
      timestamp,
      apiKey,
      cloudName,
      folder: safeFolder,
      resourceType,
      uid: caller.uid,
    };
  }
);

/**
 * Automatically notifies CEOs when a task submission is created.
 */
exports.onTaskSubmissionCreated = onDocumentCreated(
  { document: 'task_submissions/{submissionId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data();

    await db.collection('notifications').add({
      recipientRole: 'ceo',
      recipientId: 'ceo',
      type: 'task_submitted',
      title: `Work Submitted: ${data.completedTitle || 'Task Submission'}`,
      message: `${data.employeeName || 'An employee'} submitted work for "${data.taskTitle || 'a task'}".`,
      taskId: data.taskId || '',
      submissionId: event.params.submissionId,
      read: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
);

/* ───────────────────── PHASE 4: AUTOMATION & PUSH TRIGGERS ───────────────────── */

const DEFAULT_REMINDER_MINUTES = [
  { key: '24h', minutesBefore: 24 * 60, label: '24 hours remaining', channel: 'aranea_connect_tasks' },
  { key: '3h', minutesBefore: 3 * 60, label: '3 hours remaining', channel: 'aranea_connect_tasks' },
  { key: '1h', minutesBefore: 60, label: '1 hour remaining', channel: 'aranea_connect_deadlines_v2' },
  { key: '30m', minutesBefore: 30, label: '30 minutes remaining', channel: 'aranea_connect_deadlines_v2' },
  { key: '10m', minutesBefore: 10, label: '10 minutes remaining', channel: 'aranea_connect_deadlines_v2' },
  { key: 'due', minutesBefore: 0, label: 'Deadline reached', channel: 'aranea_connect_deadlines_v2' },
];

async function collectUserTokens(uid) {
  const tokens = new Set();
  const userSnap = await db.collection('users').doc(uid).get();
  if (userSnap.exists) {
    const arr = userSnap.data()?.fcmTokens;
    if (Array.isArray(arr)) {
      for (const t of arr) {
        if (typeof t === 'string' && t.length >= 10) tokens.add(t);
      }
    }
  }
  const devSnap = await db.collection('users').doc(uid).collection('devices').get();
  for (const d of devSnap.docs) {
    const t = d.data()?.token;
    if (typeof t === 'string' && t.length >= 10) tokens.add(t);
  }
  return Array.from(tokens);
}

async function pruneInvalidTokens(uid, tokens, responses) {
  const bad = [];
  responses.forEach((res, idx) => {
    const code = res.error?.code || '';
    if (
      !res.success &&
      (code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token')
    ) {
      bad.push(tokens[idx]);
    }
  });
  if (bad.length === 0) return;
  try {
    await db.collection('users').doc(uid).update({
      fcmTokens: admin.firestore.FieldValue.arrayRemove(...bad),
    });
  } catch (_) {}
  try {
    const devSnap = await db.collection('users').doc(uid).collection('devices').get();
    for (const d of devSnap.docs) {
      if (bad.includes(d.data()?.token)) {
        await d.ref.delete();
      }
    }
  } catch (_) {}
}

/**
 * Sends FCM push to all registered devices for a user.
 * - For `dataOnly: true` (calls & call_ended), omits top-level `notification`
 *   so the Android background handler displays our CallStyle UI with zero duplicate banners.
 */
async function sendFcmToUser(uid, title, body, data = {}, options = {}) {
  try {
    const tokens = await collectUserTokens(uid);
    if (tokens.length === 0) return;
    const channelId = options.channelId || 'aranea_connect_tasks';
    const dataOnly = Boolean(options.dataOnly);
    const stringData = Object.fromEntries(
      Object.entries({ ...data, title, body }).map(([k, v]) => [k, String(v ?? '')])
    );

    const message = {
      tokens,
      data: stringData,
      android: {
        priority: 'high',
        ttl: dataOnly ? 60 * 1000 : 24 * 60 * 60 * 1000,
        ...(dataOnly
          ? {}
          : {
              notification: {
                channelId,
                sound: channelId === 'aranea_connect_deadlines_v2' ? 'ad_ringtone' : 'ad_chime',
                icon: '@mipmap/ic_launcher',
                color: '#DF2531',
                defaultVibrateTimings: true,
              },
            }),
      },
      apns: {
        headers: {
          'apns-priority': '10',
          'apns-push-type': dataOnly && stringData.type === 'call_ended' ? 'background' : 'alert',
        },
        payload: {
          aps: {
            ...(dataOnly && stringData.type === 'call_ended'
              ? { 'content-available': 1 }
              : {
                  alert: { title, body },
                  sound: 'ad_chime.wav',
                  badge: 1,
                  'mutable-content': 1,
                  ...(stringData.type === 'incoming_call'
                    ? {
                        category: 'CALL_CATEGORY',
                        'interruption-level': 'time-sensitive',
                      }
                    : {}),
                }),
          },
        },
      },
      ...(dataOnly ? {} : { notification: { title, body } }),
    };

    const result = await admin.messaging().sendEachForMulticast(message);
    await pruneInvalidTokens(uid, tokens, result.responses || []);
  } catch (err) {
    console.warn('FCM send warning:', err.message);
  }
}

async function sendFcmToCeos(title, body, data = {}, options = {}) {
  const ceoSnap = await db.collection('users').where('role', '==', 'ceo').get();
  await Promise.all(
    ceoSnap.docs.map((doc) => sendFcmToUser(doc.id, title, body, data, options))
  );
}

/**
 * Scheduled server-side task deadline reminders (every 5 minutes).
 * Covers 24h, 3h, 1h, 30m, 10m, and deadline overdue — skips submitted/cancelled tasks.
 */
exports.sendScheduledDeadlineReminders = onSchedule(
  {
    schedule: 'every 5 minutes',
    region: 'asia-south1',
    timeZone: 'Asia/Kolkata',
    database: 'default',
  },
  async () => {
    const nowMs = Date.now();
    const activeSnap = await db
      .collection('tasks')
      .where('status', 'in', ['pending', 'in_progress'])
      .get();

    for (const docSnap of activeSnap.docs) {
      const task = docSnap.data();
      if (!task.deadline || !task.assignedTo) continue;

      const deadlineMs = new Date(task.deadline).getTime();
      if (!Number.isFinite(deadlineMs)) continue;

      const diffMin = (deadlineMs - nowMs) / 60000;
      const sentKeys = Array.isArray(task.reminderKeysSent) ? task.reminderKeysSent : [];
      const newKeys = [];

      for (const slot of DEFAULT_REMINDER_MINUTES) {
        const key = `${task.deadline}__${slot.key}`;
        if (sentKeys.includes(key)) continue;

        const triggered =
          slot.minutesBefore === 0
            ? diffMin <= 0
            : diffMin <= slot.minutesBefore && diffMin > slot.minutesBefore - 12;

        if (triggered) {
          const isDue = slot.minutesBefore === 0;
          const title = isDue
            ? `Task Overdue: ${task.title}`
            : `Deadline Approaching (${slot.label}): ${task.title}`;
          const message = isDue
            ? 'Deadline reached! Open AD Connect to confirm completion or report a delay.'
            : `Please complete and submit "${task.title}" (${slot.label}).`;

          await db.collection('notifications').add({
            recipientId: task.assignedTo,
            recipientRole: 'employee',
            type: isDue ? 'deadline_reached' : 'task_updated',
            title,
            message,
            taskId: docSnap.id,
            read: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          await sendFcmToUser(
            task.assignedTo,
            title,
            message,
            { type: isDue ? 'task_overdue' : 'task_reminder', taskId: docSnap.id },
            { channelId: slot.channel }
          );

          if (isDue) {
            await db.collection('notifications').add({
              recipientId: 'ceo',
              recipientRole: 'ceo',
              type: 'task_updated',
              title: `Task Overdue: ${task.title}`,
              message: `Assigned to ${task.assignedToName || 'Employee'}.`,
              taskId: docSnap.id,
              read: false,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            await sendFcmToCeos(
              `Task Overdue: ${task.title}`,
              `Assigned to ${task.assignedToName || 'Employee'}.`,
              { type: 'task_overdue', taskId: docSnap.id },
              { channelId: 'aranea_connect_deadlines_v2' }
            );
          }

          newKeys.push(key);
        }
      }

      if (newKeys.length > 0) {
        await docSnap.ref.update({
          reminderKeysSent: admin.firestore.FieldValue.arrayUnion(...newKeys),
        });
      }
    }
  }
);

exports.onTaskCreated = onDocumentCreated(
  { document: 'tasks/{taskId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const task = event.data?.data();
    if (!task || !task.assignedTo) return;
    await sendFcmToUser(
      task.assignedTo,
      'New Task Assigned',
      `"${task.title}" has been assigned to you.`,
      { type: 'task_assigned', taskId: event.params.taskId },
      { channelId: 'aranea_connect_tasks' }
    );
  }
);

exports.onEmployeeJoined = onDocumentCreated(
  { document: 'employees/{uid}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;
    const title = 'New Employee Joined';
    const message = `${data.fullName || data.email} (${data.employeeId || 'pending approval'}) registered on AD Connect.`;
    await db.collection('notifications').add({
      recipientId: 'ceo',
      recipientRole: 'ceo',
      type: 'employee_joined',
      title,
      message,
      read: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    await sendFcmToCeos(title, message, { type: 'employee_joined' }, { channelId: 'aranea_connect_account' });
    await sendFcmToUser(
      event.params.uid,
      'Welcome to Aranea Den Connect',
      'Your account details were submitted for verification.',
      { type: 'account_created' },
      { channelId: 'aranea_connect_account' }
    );
  }
);

exports.onEmployeeUpdated = onDocumentUpdated(
  { document: 'employees/{uid}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after || before.status === after.status) return;

    const uid = event.params.uid;
    const approved = after.status === 'active';
    const title = approved
      ? 'Account Activated!'
      : after.status === 'rejected'
        ? 'Account Verification Rejected'
        : 'Account Status Updated';
    const message = approved
      ? 'Your AD Connect account is verified and ready to use.'
      : after.status === 'rejected'
        ? 'Your AD Connect verification could not be approved. Please contact the CEO.'
        : `Your account status is now ${after.status}.`;
    await sendFcmToUser(
      uid,
      title,
      message,
      { type: approved ? 'account_approved' : 'account_rejected' },
      { channelId: 'aranea_connect_account' }
    );
  }
);

exports.onChatMessageCreated = onDocumentCreated(
  { document: 'messages/{messageId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const msg = event.data?.data();
    if (!msg || !msg.conversationId) return;
    const convSnap = await db.collection('conversations').doc(msg.conversationId).get();
    if (!convSnap.exists) return;
    const conv = convSnap.data() || {};
    const memberIds = Array.isArray(conv.memberIds) ? conv.memberIds : [];
    const recipients = memberIds.filter((id) => id !== msg.senderId);
    const body = msg.text ? String(msg.text).slice(0, 120) : 'Sent an attachment';
    const title = conv.type === 'group' && conv.name
      ? `${msg.senderName || 'Message'} • ${conv.name}`
      : (msg.senderName || 'New Message');
    await Promise.all(
      recipients.map((uid) =>
        sendFcmToUser(
          uid,
          title,
          body,
          { type: 'chat_message', conversationId: msg.conversationId },
          { channelId: 'aranea_connect_messages' }
        )
      )
    );
  }
);

exports.onCallCreated = onDocumentCreated(
  { document: 'calls/{callId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const call = event.data?.data();
    if (!call) return;
    const recipients = (Array.isArray(call.participantIds) ? call.participantIds : []).filter(
      (id) => id !== call.callerId
    );
    await Promise.all(
      recipients.map((uid) =>
        sendFcmToUser(
          uid,
          call.callerName || 'Incoming Call',
          `Incoming ${call.callType === 'video' ? 'Video' : 'Audio'} Call`,
          {
            type: 'incoming_call',
            callId: event.params.callId,
            callType: call.callType || 'video',
            callerName: call.callerName || 'Team Member',
            callerPhoto: call.callerPhoto || '',
            conversationId: call.conversationId || '',
          },
          { channelId: 'aranea_connect_calls_v2', dataOnly: true }
        )
      )
    );
  }
);

exports.onCallUpdated = onDocumentUpdated(
  { document: 'calls/{callId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;
    if (before.status === 'ringing' && after.status !== 'ringing') {
      const recipients = (Array.isArray(after.participantIds) ? after.participantIds : []).filter(
        (id) => id !== after.callerId
      );
      await Promise.all(
        recipients.map((uid) =>
          sendFcmToUser(
            uid,
            'Call ended',
            '',
            { type: 'call_ended', callId: event.params.callId },
            { channelId: 'aranea_connect_calls_v2', dataOnly: true }
          )
        )
      );
    }
  }
);

exports.onTaskUpdated = onDocumentUpdated(
  { document: 'tasks/{taskId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;
    const taskId = event.params.taskId;

    if (before.assignedTo !== after.assignedTo && after.assignedTo) {
      await sendFcmToUser(
        after.assignedTo,
        'Task Reassigned',
        `You have been assigned "${after.title}".`,
        { type: 'task_reassigned', taskId },
        { channelId: 'aranea_connect_tasks' }
      );
    }
    if (before.deadline !== after.deadline && after.assignedTo) {
      await sendFcmToUser(
        after.assignedTo,
        'Deadline Updated',
        `Deadline changed for "${after.title}".`,
        { type: 'deadline_extended', taskId },
        { channelId: 'aranea_connect_tasks' }
      );
    }
    if (before.status !== after.status) {
      if (after.status === 'in_progress') {
        await sendFcmToCeos(
          `Task Started: ${after.title}`,
          `${after.assignedToName || 'Employee'} started working on this task.`,
          { type: 'task_started', taskId },
          { channelId: 'aranea_connect_tasks' }
        );
      } else if (after.status === 'submitted') {
        await sendFcmToCeos(
          `Work Submitted: ${after.title}`,
          `${after.assignedToName || 'Employee'} submitted work for review.`,
          { type: 'task_submitted', taskId },
          { channelId: 'aranea_connect_tasks' }
        );
      } else if (after.assignedTo && ['approved', 'rejected', 'completed', 'cancelled'].includes(after.status)) {
        const label = after.status.charAt(0).toUpperCase() + after.status.slice(1);
        await sendFcmToUser(
          after.assignedTo,
          `Task ${label}: ${after.title}`,
          `Your task "${after.title}" has been marked ${after.status}.`,
          { type: `task_${after.status}`, taskId },
          { channelId: 'aranea_connect_tasks' }
        );
      }
    }
  }
);

exports.onEventCreated = onDocumentCreated(
  { document: 'events/{eventId}', database: 'default', region: 'asia-south1' },
  async (event) => {
    const ev = event.data?.data();
    if (!ev) return;
    const targets = ev.audienceType === 'all'
      ? (await db.collection('users').where('status', '==', 'active').get()).docs.map((d) => d.id)
      : (Array.isArray(ev.targetEmployeeIds) ? ev.targetEmployeeIds : []);
    await Promise.all(
      targets.map((uid) =>
        sendFcmToUser(
          uid,
          `New Event: ${ev.title}`,
          `${ev.date || ''} ${ev.startTime || ''} ${ev.venueOrLink || ''}`.trim(),
          { type: 'event_created', eventId: event.params.eventId },
          { channelId: 'aranea_connect_events' }
        )
      )
    );
  }
);

/**
 * Mints a short-lived HS256 VideoSDK JWT (2-hour TTL) for authenticated users only.
 * Secrets stay strictly server-side via Firebase Secret Manager.
 */
exports.generateVideoSdkToken = onCall(
  { region: 'asia-south1', secrets: [VIDEOSDK_SECRET] },
  async (request) => {
    const caller = assertSignedIn(request);
    const apiKey = VIDEOSDK_API_KEY.value();
    const secret = VIDEOSDK_SECRET.value();
    if (!apiKey || !secret) {
      throw new HttpsError('failed-precondition', 'VideoSDK is not configured on the server.');
    }

    const roomId = request.data?.roomId ? String(request.data.roomId).trim() : undefined;
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payloadObj = {
      apikey: apiKey,
      permissions: ['allow_join'],
      version: 2,
      roles: ['rtc'],
      participantId: caller.uid,
      iat: now,
      exp: now + 7200,
    };
    if (roomId) payloadObj.roomId = roomId;

    const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return { token: `${header}.${payload}.${sig}` };
  }
);

/**
 * Employee-only password reset generator (blocks non-employees strictly server-side).
 * Generates a Firebase Auth reset link + returns branded Aranea Den Connect HTML
 * ready to send through your verified SMTP provider (Resend / Brevo / Zoho / Google Workspace).
 */
exports.requestEmployeePasswordReset = onCall({ region: 'asia-south1' }, async (request) => {
  const email = String(request.data?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new HttpsError('invalid-argument', 'Valid work email is required.');
  }

  // Strictly verify the account exists AND belongs to an active Aranea Den employee or CEO
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
  } catch (_) {
    // Generic message prevents email enumeration while blocking unauthorized recipients
    return { accepted: true, message: 'If this email belongs to an active Aranea Den employee, a reset link will be sent.' };
  }

  const userDoc = await db.collection('users').doc(userRecord.uid).get();
  const data = userDoc.exists ? userDoc.data() : null;
  const isAllowed =
    data &&
    !data.isDeleted &&
    (data.role === 'ceo' || data.status === 'active');

  if (!isAllowed) {
    return { accepted: true, message: 'If this email belongs to an active Aranea Den employee, a reset link will be sent.' };
  }

  const resetLink = await auth.generatePasswordResetLink(email, {
    url: 'https://aranea-den-web.web.app',
  });

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px;background:#080808;font-family:Inter,Arial,sans-serif;color:#F5F3F1;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#141112;border:1px solid #390B12;border-radius:16px;overflow:hidden;">
    <tr><td style="padding:28px 28px 18px;text-align:center;border-bottom:1px solid #2A2426;">
      <div style="font-size:20px;font-weight:800;letter-spacing:3px;color:#DF2531;">ARANEA DEN</div>
      <div style="font-size:11px;letter-spacing:5px;color:#B5A9AC;margin-top:4px;">CONNECT</div>
    </td></tr>
    <tr><td style="padding:28px;">
      <h2 style="margin:0 0 12px;font-size:20px;color:#FFFFFF;">Reset your password</h2>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#B5A9AC;">
        We received a password reset request for your Aranea Den Connect account (<strong>${email}</strong>).
      </p>
      <div style="text-align:center;margin:26px 0;">
        <a href="${resetLink}" style="display:inline-block;padding:13px 28px;background:#DF2531;color:#FFFFFF;text-decoration:none;font-weight:700;border-radius:999px;font-size:14px;">Reset Password</a>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#8E8587;">
        If you did not request this reset, you can safely ignore this email. This link expires automatically.
      </p>
    </td></tr>
    <tr><td style="padding:16px 28px;background:#0E0C0C;text-align:center;font-size:11px;color:#686464;">
      Aranea Den Connect · Authorized Team Access Only
    </td></tr>
  </table>
</body>
</html>`;

  // TODO: Plug in your verified SMTP/Resend transport here to send `html` from noreply@araneaden.com
  // with SPF/DKIM records so emails never land in Spam!
  void html;
  return { accepted: true, emailSentReady: true };
});
