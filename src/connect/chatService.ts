import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  getDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  increment,
  arrayUnion,
  limit,
  deleteDoc,
} from 'firebase/firestore';
import { connectDb } from './firebase';
import {
  AttachmentItem,
  CallSession,
  CallType,
  ChatMessage,
  Conversation,
  ParticipantSnapshot,
  ReplyReference,
  UserRole,
} from './types';
import { dispatchConnectPush } from './pushService';

function db() {
  if (!connectDb) throw new Error('Firestore is not configured.');
  return connectDb;
}

export function getDirectConversationId(uidA: string, uidB: string): string {
  return `dm_${[uidA, uidB].sort().join('_')}`;
}

export async function getOrCreateDirectConversation(
  me: ParticipantSnapshot,
  other: ParticipantSnapshot
): Promise<string> {
  const firestore = db();
  const convId = getDirectConversationId(me.uid, other.uid);
  const convRef = doc(firestore, 'conversations', convId);
  const snap = await getDoc(convRef);

  if (!snap.exists()) {
    await setDoc(convRef, {
      type: 'direct',
      name: '',
      avatarUrl: '',
      memberIds: [me.uid, other.uid],
      adminIds: [me.uid, other.uid],
      participants: {
        [me.uid]: me,
        [other.uid]: other,
      },
      lastMessage: '',
      lastMessageSenderId: '',
      lastMessageAt: serverTimestamp(),
      unreadCounts: {
        [me.uid]: 0,
        [other.uid]: 0,
      },
      createdBy: me.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await Promise.all([
      setDoc(doc(firestore, 'conversation_members', `${convId}_${me.uid}`), {
        conversationId: convId,
        userId: me.uid,
        role: 'member',
        joinedAt: serverTimestamp(),
      }),
      setDoc(doc(firestore, 'conversation_members', `${convId}_${other.uid}`), {
        conversationId: convId,
        userId: other.uid,
        role: 'member',
        joinedAt: serverTimestamp(),
      }),
    ]);
  }

  return convId;
}

export async function createGroupConversation(params: {
  name: string;
  avatarUrl?: string;
  creator: ParticipantSnapshot;
  members: ParticipantSnapshot[];
}): Promise<string> {
  const firestore = db();
  const uniqueMap: Record<string, ParticipantSnapshot> = {
    [params.creator.uid]: params.creator,
  };
  params.members.forEach((m) => {
    uniqueMap[m.uid] = m;
  });
  const memberIds = Object.keys(uniqueMap);

  const convRef = await addDoc(collection(firestore, 'conversations'), {
    type: 'group',
    name: params.name.trim(),
    avatarUrl: params.avatarUrl || '',
    memberIds,
    adminIds: [params.creator.uid],
    participants: uniqueMap,
    lastMessage: `${params.creator.name} created this group`,
    lastMessageSenderId: params.creator.uid,
    lastMessageAt: serverTimestamp(),
    unreadCounts: memberIds.reduce((acc, id) => {
      acc[id] = id === params.creator.uid ? 0 : 1;
      return acc;
    }, {} as Record<string, number>),
    createdBy: params.creator.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await Promise.all(
    memberIds.map((uid) =>
      setDoc(doc(firestore, 'conversation_members', `${convRef.id}_${uid}`), {
        conversationId: convRef.id,
        userId: uid,
        role: uid === params.creator.uid ? 'admin' : 'member',
        joinedAt: serverTimestamp(),
      })
    )
  );

  return convRef.id;
}

export async function updateGroupMembers(
  conversationId: string,
  memberIds: string[],
  participants: Record<string, ParticipantSnapshot>,
  groupName?: string
): Promise<void> {
  const updates: Record<string, any> = {
    memberIds,
    participants,
    updatedAt: serverTimestamp(),
  };
  if (groupName !== undefined) updates.name = groupName.trim();
  await updateDoc(doc(db(), 'conversations', conversationId), updates);
}

export function subscribeConversations(
  uid: string,
  onData: (items: Conversation[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(
    collection(db(), 'conversations'),
    where('memberIds', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export function subscribeMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(
    collection(db(), 'messages'),
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export async function sendChatMessage(params: {
  conversation: Conversation;
  sender: ParticipantSnapshot;
  text: string;
  attachments: AttachmentItem[];
  replyTo?: ReplyReference | null;
}): Promise<string> {
  const firestore = db();
  const cleanText = params.text.trim();
  if (!cleanText && params.attachments.length === 0) {
    throw new Error('Cannot send an empty message.');
  }

  const msgRef = await addDoc(collection(firestore, 'messages'), {
    conversationId: params.conversation.id,
    senderId: params.sender.uid,
    senderName: params.sender.name,
    senderRole: params.sender.role,
    senderPhoto: params.sender.photoURL || '',
    text: cleanText,
    attachments: params.attachments,
    replyTo: params.replyTo || null,
    readBy: [params.sender.uid],
    isDeleted: false,
    createdAt: serverTimestamp(),
  });

  // Record durable attachment metadata
  if (params.attachments.length > 0) {
    await Promise.all(
      params.attachments.map((att) =>
        addDoc(collection(firestore, 'message_attachments'), {
          conversationId: params.conversation.id,
          messageId: msgRef.id,
          uploaderId: params.sender.uid,
          ...att,
          createdAt: serverTimestamp(),
        })
      )
    );
  }

  // Update conversation preview and increment unread count for all other members
  const preview =
    cleanText || (params.attachments.length > 0 ? `📎 ${params.attachments[0].name}` : 'New message');

  const convUpdates: Record<string, any> = {
    lastMessage: preview.slice(0, 120),
    lastMessageSenderId: params.sender.uid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  params.conversation.memberIds.forEach((memberId) => {
    if (memberId !== params.sender.uid) {
      convUpdates[`unreadCounts.${memberId}`] = increment(1);
    }
  });

  await updateDoc(doc(firestore, 'conversations', params.conversation.id), convUpdates);

  const recipients = params.conversation.memberIds.filter((id) => id !== params.sender.uid);
  if (recipients.length > 0) {
    const isGroup = params.conversation.type === 'group';
    void dispatchConnectPush({
      type: 'chat_message',
      title: isGroup && params.conversation.name ? `${params.conversation.name} (Group)` : params.sender.name,
      body: isGroup ? `${params.sender.name}: ${preview.slice(0, 120)}` : preview.slice(0, 120),
      recipientUids: recipients,
      data: {
        conversationId: params.conversation.id,
        senderName: params.sender.name,
        senderPhoto: params.sender.photoURL || '',
      },
    });
  }

  return msgRef.id;
}

export async function markConversationRead(conversationId: string, uid: string, messages: ChatMessage[]): Promise<void> {
  const firestore = db();
  await updateDoc(doc(firestore, 'conversations', conversationId), {
    [`unreadCounts.${uid}`]: 0,
  }).catch(() => {});

  const unread = messages.filter((m) => m.senderId !== uid && !(m.readBy || []).includes(uid));
  await Promise.all(
    unread.slice(-25).map((m) =>
      updateDoc(doc(firestore, 'messages', m.id), {
        readBy: arrayUnion(uid),
      }).catch(() => {})
    )
  );
}

export async function deleteChatMessage(messageId: string): Promise<void> {
  await updateDoc(doc(db(), 'messages', messageId), {
    text: '',
    attachments: [],
    isDeleted: true,
    deletedAt: serverTimestamp(),
  });
}

/* ─────────────────────────── CALLING (WebRTC Signaling via Firestore) ─────────────────────────── */

export async function createCallSession(params: {
  conversation: Conversation;
  caller: ParticipantSnapshot;
  callType: CallType;
  title: string;
}): Promise<string> {
  const callRef = await addDoc(collection(db(), 'calls'), {
    conversationId: params.conversation.id,
    callType: params.callType,
    isGroup: params.conversation.type === 'group',
    title: params.title,
    callerId: params.caller.uid,
    callerName: params.caller.name,
    callerPhoto: params.caller.photoURL || '',
    participantIds: params.conversation.memberIds,
    activeParticipantIds: [params.caller.uid],
    status: 'ringing',
    offer: null,
    answer: null,
    startedAt: serverTimestamp(),
    acceptedAt: null,
    endedAt: null,
  });
  const others = params.conversation.memberIds.filter((id) => id !== params.caller.uid);
  if (others.length > 0) {
    void dispatchConnectPush({
      type: 'incoming_call',
      title: params.caller.name,
      body: params.callType === 'video' ? 'Incoming Video Call' : 'Incoming Audio Call',
      recipientUids: others,
      data: {
        callId: callRef.id,
        conversationId: params.conversation.id,
        callType: params.callType,
        callerName: params.caller.name,
        callerPhoto: params.caller.photoURL || '',
      },
    });
  }
  return callRef.id;
}

export function subscribeIncomingCalls(
  uid: string,
  onData: (calls: CallSession[]) => void
) {
  const q = query(
    collection(db(), 'calls'),
    where('participantIds', 'array-contains', uid),
    where('status', '==', 'ringing')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CallSession, 'id'>) }))
        .filter((c) => c.callerId !== uid);
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeCallSession(callId: string, onData: (call: CallSession | null) => void) {
  return onSnapshot(doc(db(), 'calls', callId), (snap) => {
    if (!snap.exists()) return onData(null);
    onData({ id: snap.id, ...(snap.data() as Omit<CallSession, 'id'>) });
  });
}

export async function updateCallStatus(
  callId: string,
  updates: Partial<Pick<CallSession, 'status' | 'offer' | 'answer' | 'endedBy'>> & {
    acceptedNow?: boolean;
    endedNow?: boolean;
    joinUid?: string;
  }
) {
  const payload: Record<string, any> = {};
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.offer !== undefined) payload.offer = updates.offer;
  if (updates.answer !== undefined) payload.answer = updates.answer;
  if (updates.endedBy !== undefined) payload.endedBy = updates.endedBy;
  if (updates.acceptedNow) payload.acceptedAt = serverTimestamp();
  if (updates.endedNow) payload.endedAt = serverTimestamp();
  if (updates.joinUid) payload.activeParticipantIds = arrayUnion(updates.joinUid);
  await updateDoc(doc(db(), 'calls', callId), payload);
}

export async function addIceCandidate(
  callId: string,
  role: 'caller' | 'callee',
  candidate: RTCIceCandidateInit
) {
  await addDoc(collection(db(), 'calls', callId, 'candidates'), {
    role,
    candidate,
    createdAt: serverTimestamp(),
  });
}

export function subscribeIceCandidates(
  callId: string,
  listenForRole: 'caller' | 'callee',
  onCandidate: (candidate: RTCIceCandidateInit) => void
) {
  const q = query(
    collection(db(), 'calls', callId, 'candidates'),
    where('role', '==', listenForRole)
  );
  return onSnapshot(q, (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const data = change.doc.data();
        if (data?.candidate) onCandidate(data.candidate as RTCIceCandidateInit);
      }
    });
  });
}

export async function removeCallDoc(callId: string) {
  await deleteDoc(doc(db(), 'calls', callId)).catch(() => {});
}

export function getConversationDisplayName(conv: Conversation, currentUid: string): string {
  if (conv.type === 'group') return conv.name || 'Group Chat';
  const otherId = conv.memberIds.find((id) => id !== currentUid);
  if (!otherId) return 'Direct Message';
  return conv.participants?.[otherId]?.name || 'Team Member';
}

export function getConversationAvatar(conv: Conversation, currentUid: string): string {
  if (conv.type === 'group') return conv.avatarUrl || '';
  const otherId = conv.memberIds.find((id) => id !== currentUid);
  if (!otherId) return '';
  return conv.participants?.[otherId]?.photoURL || '';
}

export function getOtherParticipantId(conv: Conversation, currentUid: string): string | null {
  if (conv.type === 'group') return null;
  return conv.memberIds.find((id) => id !== currentUid) || null;
}

export function getMemberRoleLabel(role?: UserRole): string {
  return role === 'ceo' ? 'CEO' : 'Employee';
}
