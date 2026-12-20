// api/_routes/connect/push.js
// High-priority FCM HTTP v1 push relay for Aranea Den Connect (works on Vercel Hobby
// without requiring Firebase Blaze plan!).
//
// Required Vercel env var (encrypted server-only secret, NEVER exposed to client):
//   FIREBASE_SERVICE_ACCOUNT_JSON = full JSON string of a Firebase service account key
//   (Firebase Console -> Project Settings -> Service accounts -> Generate new private key)
//
// Authenticates every caller by verifying their Firebase Auth ID token using Google's
// public JWKs (via `jose`). Zero private keys are ever committed or logged.

import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'jose';

const PROJECT_ID = 'aranea-den-web';
const FIRESTORE_DB = 'default';
const CEO_EMAIL = 'araneaden.india@gmail.com';
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

let cachedAccessToken = null;
let cachedAccessTokenExp = 0;

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.client_email || !parsed.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function getGoogleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessTokenExp - 60 > now) {
    return cachedAccessToken;
  }

  const pk = await importPKCS8(sa.private_key, 'RS256');
  const assertion = await new SignJWT({
    scope: [
      'https://www.googleapis.com/auth/firebase.messaging',
      'https://www.googleapis.com/auth/datastore',
    ].join(' '),
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(pk);

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`OAuth token exchange failed (${resp.status}): ${txt.slice(0, 180)}`);
  }

  const data = await resp.json();
  cachedAccessToken = data.access_token;
  cachedAccessTokenExp = now + Number(data.expires_in || 3600);
  return cachedAccessToken;
}

async function verifyCaller(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  const match = String(header).match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const { payload } = await jwtVerify(match[1].trim(), FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    return {
      uid: String(payload.sub || payload.user_id || ''),
      email: String(payload.email || '').toLowerCase(),
      role: String(payload.role || ''),
    };
  } catch {
    return null;
  }
}

async function getUserTokens(accessToken, uid) {
  const tokens = new Set();
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${FIRESTORE_DB}/documents/users/${encodeURIComponent(uid)}`;
  const headers = { Authorization: `Bearer ${accessToken}` };

  try {
    const r = await fetch(base, { headers });
    if (r.ok) {
      const doc = await r.json();
      const arr = doc?.fields?.fcmTokens?.arrayValue?.values || [];
      for (const item of arr) {
        const t = item?.stringValue;
        if (typeof t === 'string' && t.length >= 10) tokens.add(t);
      }
    }
  } catch {}

  try {
    const r = await fetch(`${base}/devices?pageSize=20`, { headers });
    if (r.ok) {
      const list = await r.json();
      for (const doc of list?.documents || []) {
        const t = doc?.fields?.token?.stringValue;
        if (typeof t === 'string' && t.length >= 10) tokens.add(t);
      }
    }
  } catch {}

  return Array.from(tokens);
}

async function getCeoUids(accessToken) {
  const uids = new Set();
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${FIRESTORE_DB}/documents:runQuery`;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'role' },
              op: 'EQUAL',
              value: { stringValue: 'ceo' },
            },
          },
        },
      }),
    });
    if (r.ok) {
      const rows = await r.json();
      for (const row of rows || []) {
        const name = row?.document?.name;
        if (name) uids.add(name.split('/').pop());
      }
    }
  } catch {}
  return Array.from(uids);
}

async function getActiveEmployeeUids(accessToken) {
  const uids = new Set();
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${FIRESTORE_DB}/documents:runQuery`;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'active' },
            },
          },
        },
      }),
    });
    if (r.ok) {
      const rows = await r.json();
      for (const row of rows || []) {
        const name = row?.document?.name;
        if (name) uids.add(name.split('/').pop());
      }
    }
  } catch {}
  return Array.from(uids);
}

function channelForType(type) {
  if (type === 'incoming_call' || type === 'call_ended') return 'aranea_connect_calls_v3';
  if (type.includes('message') || type.includes('chat')) return 'aranea_connect_messages_v2';
  if (type.includes('deadline') || type.includes('overdue') || type.includes('delay')) {
    return 'aranea_connect_deadlines_v3';
  }
  if (type.includes('event')) return 'aranea_connect_events_v2';
  if (type.includes('account') || type.includes('employee')) return 'aranea_connect_account_v2';
  return 'aranea_connect_tasks_v2';
}

function stringifyData(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null) continue;
    out[String(k)] = typeof v === 'string' ? v : String(v);
  }
  return out;
}

async function sendFcmMessage(accessToken, token, payload) {
  const type = String(payload.type || 'task_updated');
  const title = String(payload.title || 'Aranea Den Connect');
  const body = String(payload.body || '');
  const isCallEvent = type === 'incoming_call' || type === 'call_ended';
  const channelId = channelForType(type);

  const data = stringifyData({
    ...(payload.data || {}),
    type,
    title,
    body,
    channelId,
    sentAtMs: String(Date.now()),
  });

  // Always send Android data-only + HIGH priority so our native Kotlin
  // AdFcmWakeReceiver wakes the closed/locked phone immediately and renders
  // CallStyle (calls) or branded MessagingStyle/BigTextStyle notifications
  // with ZERO duplicate generic OS banners.
  const message = {
    token,
    data,
    android: {
      priority: 'HIGH',
      ttl: isCallEvent ? '60s' : '86400s',
      direct_boot_ok: isCallEvent,
    },
    apns: {
      headers: {
        'apns-priority': type === 'call_ended' ? '5' : '10',
        'apns-push-type': type === 'call_ended' ? 'background' : 'alert',
      },
      payload: {
        aps:
          type === 'call_ended'
            ? { 'content-available': 1 }
            : {
                alert: { title, body },
                sound: 'ad_chime.wav',
                badge: 1,
                'mutable-content': 1,
                ...(type === 'incoming_call'
                  ? {
                      category: 'CALL_CATEGORY',
                      'interruption-level': 'time-sensitive',
                    }
                  : {}),
              },
      },
    },
  };

  const url = `https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message }),
  });

  if (resp.ok) return { ok: true };
  const errBody = await resp.text().catch(() => '');
  return {
    ok: false,
    status: resp.status,
    unregistered: errBody.includes('UNREGISTERED') || errBody.includes('INVALID_ARGUMENT'),
  };
}

export async function pushStatusHandler(_req, res) {
  const sa = getServiceAccount();
  return json(res, 200, {
    ok: true,
    configured: Boolean(sa),
    projectId: PROJECT_ID,
    database: FIRESTORE_DB,
  });
}

export default async function pushHandler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { ok: false, error: 'Method not allowed' });
  }

  const sa = getServiceAccount();
  if (!sa) {
    return json(res, 503, {
      ok: false,
      configured: false,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on the server.',
    });
  }

  const caller = await verifyCaller(req);
  if (!caller || !caller.uid) {
    return json(res, 401, { ok: false, error: 'Valid Firebase ID token required.' });
  }

  const body = req.body || {};
  const type = String(body.type || '').trim();
  if (!type) {
    return json(res, 400, { ok: false, error: 'Push type is required.' });
  }

  try {
    const accessToken = await getGoogleAccessToken(sa);
    const isCallerCeo = caller.role === 'ceo' || caller.email === CEO_EMAIL;

    const recipientSet = new Set();
    if (Array.isArray(body.recipientUids)) {
      for (const uid of body.recipientUids) {
        if (typeof uid === 'string' && uid.trim() && uid !== caller.uid) {
          recipientSet.add(uid.trim());
        }
      }
    }
    if (body.toCeos === true) {
      const ceos = await getCeoUids(accessToken);
      for (const uid of ceos) {
        if (uid !== caller.uid) recipientSet.add(uid);
      }
    }
    if (body.toAllActive === true && isCallerCeo) {
      const all = await getActiveEmployeeUids(accessToken);
      for (const uid of all) {
        if (uid !== caller.uid) recipientSet.add(uid);
      }
    }

    const recipients = Array.from(recipientSet).slice(0, 100);
    if (recipients.length === 0) {
      return json(res, 200, { ok: true, sent: 0, recipients: 0 });
    }

    const tokenLists = await Promise.all(recipients.map((uid) => getUserTokens(accessToken, uid)));
    const allTokens = Array.from(new Set(tokenLists.flat()));

    if (allTokens.length === 0) {
      return json(res, 200, { ok: true, sent: 0, recipients: recipients.length, note: 'No FCM tokens found' });
    }

    const results = await Promise.all(
      allTokens.map((tok) =>
        sendFcmMessage(accessToken, tok, {
          type,
          title: body.title,
          body: body.body,
          data: body.data || {},
        })
      )
    );

    const sent = results.filter((r) => r.ok).length;
    const failed = results.length - sent;

    return json(res, 200, {
      ok: true,
      configured: true,
      recipients: recipients.length,
      tokens: allTokens.length,
      sent,
      failed,
    });
  } catch (err) {
    return json(res, 500, {
      ok: false,
      error: err?.message || 'Push dispatch failed.',
    });
  }
}
