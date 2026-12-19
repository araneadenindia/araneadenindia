import {
  getDatabase,
  ref,
  set,
  onValue,
  onDisconnect,
  serverTimestamp as rtdbServerTimestamp,
  remove,
} from 'firebase/database';
import { connectApp } from './firebase';
import { UserPresence } from './types';

function getRtdb() {
  if (!connectApp) return null;
  try {
    return getDatabase(connectApp);
  } catch {
    return null;
  }
}

/**
 * Registers real-time connection presence using Firebase Realtime Database.
 * Uses `.info/connected` + `onDisconnect()` so offline status is accurately recorded
 * even when the app is closed or loses network connectivity.
 */
export function startPresenceTracking(uid: string): () => void {
  const db = getRtdb();
  if (!db || !uid) return () => {};

  const connectedRef = ref(db, '.info/connected');
  const statusRef = ref(db, `connect_presence/${uid}`);

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(statusRef).set({
        online: false,
        lastSeen: rtdbServerTimestamp(),
      });
      set(statusRef, {
        online: true,
        lastSeen: rtdbServerTimestamp(),
      }).catch(() => {});
    }
  });

  return () => {
    unsub();
    set(statusRef, {
      online: false,
      lastSeen: rtdbServerTimestamp(),
    }).catch(() => {});
  };
}

/**
 * Subscribe to all user presence records from Realtime Database.
 */
export function subscribeAllPresence(onData: (map: Record<string, UserPresence>) => void): () => void {
  const db = getRtdb();
  if (!db) return () => {};

  const presenceRef = ref(db, 'connect_presence');
  return onValue(
    presenceRef,
    (snap) => {
      const val = snap.val() || {};
      const out: Record<string, UserPresence> = {};
      Object.keys(val).forEach((uid) => {
        out[uid] = {
          uid,
          online: Boolean(val[uid]?.online),
          lastSeen: typeof val[uid]?.lastSeen === 'number' ? val[uid].lastSeen : null,
        };
      });
      onData(out);
    },
    () => onData({})
  );
}

/**
 * Sets or clears typing state in Realtime Database for a conversation.
 */
export function setTypingIndicator(conversationId: string, uid: string, name: string, isTyping: boolean): void {
  const db = getRtdb();
  if (!db || !conversationId || !uid) return;
  const typingRef = ref(db, `connect_typing/${conversationId}/${uid}`);
  if (isTyping) {
    onDisconnect(typingRef).remove().catch(() => {});
    set(typingRef, { name, at: rtdbServerTimestamp() }).catch(() => {});
  } else {
    remove(typingRef).catch(() => {});
  }
}

/**
 * Subscribe to users currently typing in a conversation.
 */
export function subscribeTypingUsers(
  conversationId: string,
  currentUid: string,
  onData: (names: string[]) => void
): () => void {
  const db = getRtdb();
  if (!db || !conversationId) return () => {};

  const typingRef = ref(db, `connect_typing/${conversationId}`);
  return onValue(
    typingRef,
    (snap) => {
      const val = snap.val() || {};
      const names = Object.entries(val)
        .filter(([uid]) => uid !== currentUid)
        .map(([, entry]: [string, any]) => String(entry?.name || 'Someone'));
      onData(names);
    },
    () => onData([])
  );
}

export function formatLastSeen(presence?: UserPresence): string {
  if (!presence) return 'Offline';
  if (presence.online) return 'Online';
  if (!presence.lastSeen) return 'Offline';
  const diffSec = Math.floor((Date.now() - presence.lastSeen) / 1000);
  if (diffSec < 60) return 'Last seen just now';
  if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `Last seen ${new Date(presence.lastSeen).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
}
