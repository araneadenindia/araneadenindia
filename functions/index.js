'use strict';

const crypto = require('crypto');
const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret, defineString } = require('firebase-functions/params');

admin.initializeApp();
const db = admin.firestore();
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
  { document: 'task_submissions/{submissionId}', region: 'asia-south1' },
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
  { key: '24h', minutesBefore: 24 * 60, label: '24 hours remaining' },
  { key: '3h', minutesBefore: 3 * 60, label: '3 hours remaining' },
  { key: '1h', minutesBefore: 60, label: '1 hour remaining' },
  { key: 'due', minutesBefore: 0, label: 'Deadline reached' },
];

async function sendFcmToUser(uid, title, body, data = {}) {
  try {
    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) return;
    const tokens = userSnap.data()?.fcmTokens;
    if (!Array.isArray(tokens) || tokens.length === 0) return;
    await admin.messaging().sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])),
    });
  } catch (err) {
    console.warn('FCM send warning:', err.message);
  }
}

/**
 * Scheduled server-side task deadline reminders (every 15 minutes).
 * - Skips submitted/cancelled tasks
 * - Uses deterministic reminderKey including deadline ISO to handle deadline changes without duplicates
 */
exports.sendScheduledDeadlineReminders = onSchedule(
  { schedule: 'every 15 minutes', region: 'asia-south1', timeZone: 'Asia/Kolkata' },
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
            : diffMin <= slot.minutesBefore && diffMin > slot.minutesBefore - 30;

        if (triggered) {
          const title = slot.minutesBefore === 0
            ? `Task Deadline Reached: ${task.title}`
            : `Deadline Approaching (${slot.label}): ${task.title}`;
          const message = slot.minutesBefore === 0
            ? 'This task has reached its deadline and is now overdue if not submitted.'
            : `Please complete and submit "${task.title}" before the deadline.`;

          await db.collection('notifications').add({
            recipientId: task.assignedTo,
            recipientRole: 'employee',
            type: 'task_updated',
            title,
            message,
            taskId: docSnap.id,
            read: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          await sendFcmToUser(task.assignedTo, title, message, { taskId: docSnap.id });

          if (slot.minutesBefore === 0) {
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

exports.onEmployeeJoined = onDocumentCreated(
  { document: 'employees/{uid}', region: 'asia-south1' },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;
    await db.collection('notifications').add({
      recipientId: 'ceo',
      recipientRole: 'ceo',
      type: 'system',
      title: 'New Employee Joined',
      message: `${data.fullName || data.email} (${data.employeeId || 'ID pending'}) joined Aranea Connect.`,
      read: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
);

exports.onChatMessageCreated = onDocumentCreated(
  { document: 'messages/{messageId}', region: 'asia-south1' },
  async (event) => {
    const msg = event.data?.data();
    if (!msg || !msg.conversationId) return;
    const convSnap = await db.collection('conversations').doc(msg.conversationId).get();
    if (!convSnap.exists) return;
    const memberIds = Array.isArray(convSnap.data()?.memberIds) ? convSnap.data().memberIds : [];
    const recipients = memberIds.filter((id) => id !== msg.senderId);
    const body = msg.text ? String(msg.text).slice(0, 80) : 'Sent an attachment';
    await Promise.all(
      recipients.map((uid) => sendFcmToUser(uid, msg.senderName || 'New Message', body, { conversationId: msg.conversationId }))
    );
  }
);

exports.onCallCreated = onDocumentCreated(
  { document: 'calls/{callId}', region: 'asia-south1' },
  async (event) => {
    const call = event.data?.data();
    if (!call) return;
    const recipients = (Array.isArray(call.participantIds) ? call.participantIds : []).filter((id) => id !== call.callerId);
    await Promise.all(
      recipients.map((uid) =>
        sendFcmToUser(uid, `Incoming ${call.callType === 'video' ? 'Video' : 'Audio'} Call`, `${call.callerName || 'Someone'} is calling...`, {
          callId: event.params.callId,
        })
      )
    );
  }
);

exports.onTaskUpdated = onDocumentUpdated(
  { document: 'tasks/{taskId}', region: 'asia-south1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;

    if (before.assignedTo !== after.assignedTo && after.assignedTo) {
      await sendFcmToUser(after.assignedTo, 'Task Reassigned', `You have been assigned "${after.title}".`, {
        taskId: event.params.taskId,
      });
    } else if (before.deadline !== after.deadline && after.assignedTo) {
      await sendFcmToUser(after.assignedTo, 'Deadline Updated', `Deadline changed for "${after.title}".`, {
        taskId: event.params.taskId,
      });
    }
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
