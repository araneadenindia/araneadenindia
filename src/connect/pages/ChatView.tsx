import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from '../connect.module.css';
import {
  CallSession,
  CallType,
  ChatMessage,
  Conversation,
  EmployeeProfile,
  ParticipantSnapshot,
  ReplyReference,
  UploadProgressItem,
  UserPresence,
} from '../types';
import {
  createCallSession,
  createGroupConversation,
  deleteChatMessage,
  getConversationAvatar,
  getConversationDisplayName,
  getOrCreateDirectConversation,
  getOtherParticipantId,
  markConversationRead,
  sendChatMessage,
  subscribeConversations,
  subscribeMessages,
  updateGroupMembers,
} from '../chatService';
import {
  formatLastSeen,
  setTypingIndicator,
  subscribeAllPresence,
  subscribeTypingUsers,
} from '../presenceService';
import { formatDateTime } from '../dataService';
import { formatFileSize, isImageMime, uploadAttachment } from '../uploads';
import { IconPlus, IconUsers, IconX } from '../components/Icons';

interface ChatViewProps {
  me: ParticipantSnapshot;
  directory: EmployeeProfile[];
  initialConversationId?: string | null;
  onStartCall: (call: CallSession) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  me,
  directory,
  initialConversationId,
  onStartCall,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, UserPresence>>({});
  const [typingNames, setTypingNames] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [messageText, setMessageText] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyReference | null>(null);
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [sending, setSending] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialConversationId) setActiveConvId(initialConversationId);
  }, [initialConversationId]);

  useEffect(() => {
    const u1 = subscribeConversations(me.uid, setConversations);
    const u2 = subscribeAllPresence(setPresenceMap);
    return () => {
      u1();
      u2();
    };
  }, [me.uid]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const u1 = subscribeMessages(activeConvId, (msgs) => {
      setMessages(msgs);
      markConversationRead(activeConvId, me.uid, msgs).catch(() => {});
    });
    const u2 = subscribeTypingUsers(activeConvId, me.uid, setTypingNames);
    return () => {
      u1();
      u2();
    };
  }, [activeConvId, me.uid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const name = getConversationDisplayName(c, me.uid).toLowerCase();
      const last = (c.lastMessage || '').toLowerCase();
      return name.includes(q) || last.includes(q);
    });
  }, [conversations, searchQuery, me.uid]);

  const handleTypingChange = (val: string) => {
    setMessageText(val);
    if (!activeConvId) return;
    setTypingIndicator(activeConvId, me.uid, me.name, Boolean(val.trim()));
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      setTypingIndicator(activeConvId, me.uid, me.name, false);
    }, 2200);
  };

  const handleFileSelect = async (fileList: FileList | null) => {
    if (!fileList || !activeConv) return;
    const files = Array.from(fileList);
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) continue;
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = isImageMime(file.type) ? URL.createObjectURL(file) : undefined;
      setUploads((prev) => [
        ...prev,
        { id, file, name: file.name, size: file.size, mimeType: file.type, previewUrl, progress: 0, status: 'uploading' },
      ]);
      try {
        const uploaded = await uploadAttachment({
          file,
          folder: `aranea-connect/chat/${activeConv.id}`,
          storagePath: `connect/chat/${activeConv.id}/${me.uid}`,
          onProgress: (pct) =>
            setUploads((prev) => prev.map((it) => (it.id === id ? { ...it, progress: pct } : it))),
        });
        setUploads((prev) =>
          prev.map((it) => (it.id === id ? { ...it, progress: 100, status: 'done', uploaded } : it))
        );
      } catch (err: any) {
        setUploads((prev) =>
          prev.map((it) =>
            it.id === id ? { ...it, status: 'error', error: err?.message || 'Upload failed' } : it
          )
        );
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || sending) return;
    const uploading = uploads.some((u) => u.status === 'uploading');
    if (uploading) return;
    const attachments = uploads.filter((u) => u.status === 'done' && u.uploaded).map((u) => u.uploaded!);
    if (!messageText.trim() && attachments.length === 0) return;

    setSending(true);
    try {
      await sendChatMessage({
        conversation: activeConv,
        sender: me,
        text: messageText,
        attachments,
        replyTo,
      });
      setMessageText('');
      setReplyTo(null);
      setUploads([]);
      setTypingIndicator(activeConv.id, me.uid, me.name, false);
    } finally {
      setSending(false);
    }
  };

  const startCall = async (callType: CallType) => {
    if (!activeConv) return;
    const title = getConversationDisplayName(activeConv, me.uid);
    const callId = await createCallSession({
      conversation: activeConv,
      caller: me,
      callType,
      title,
    });
    onStartCall({
      id: callId,
      conversationId: activeConv.id,
      callType,
      isGroup: activeConv.type === 'group',
      title,
      callerId: me.uid,
      callerName: me.name,
      callerPhoto: me.photoURL,
      participantIds: activeConv.memberIds,
      activeParticipantIds: [me.uid],
      status: 'ringing',
    });
  };

  const handleOpenDirect = async (emp: EmployeeProfile) => {
    const other: ParticipantSnapshot = {
      uid: emp.uid,
      name: emp.fullName || emp.email,
      email: emp.email,
      role: emp.role || 'employee',
      photoURL: emp.photoURL || '',
      employeeId: emp.employeeId,
    };
    const convId = await getOrCreateDirectConversation(me, other);
    setActiveConvId(convId);
    setNewChatOpen(false);
  };

  const otherId = activeConv ? getOtherParticipantId(activeConv, me.uid) : null;
  const otherPresence = otherId ? presenceMap[otherId] : undefined;
  const isGroupAdmin = Boolean(
    activeConv && (me.role === 'ceo' || (activeConv.adminIds || []).includes(me.uid))
  );

  return (
    <div className={styles.chatShell}>
      {/* Left: Conversation List */}
      <div className={`${styles.chatSidebar} ${activeConvId ? styles.chatSidebarHiddenMobile : ''}`}>
        <div style={{ padding: '14px 14px 10px', borderBottom: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>Messages</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className={styles.btnSecondary} style={{ padding: '5px 9px', fontSize: 12 }} onClick={() => setNewChatOpen(true)}>
                <IconPlus size={13} /> Chat
              </button>
              <button type="button" className={styles.btnSecondary} style={{ padding: '5px 9px', fontSize: 12 }} onClick={() => setGroupModalOpen(true)}>
                <IconUsers size={13} /> Group
              </button>
            </div>
          </div>
          <input
            className={styles.input}
            style={{ padding: '7px 10px', fontSize: 13 }}
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filteredConversations.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: '#71717a', fontSize: 13 }}>
              No conversations yet. Start a direct chat or create a group.
            </div>
          ) : (
            filteredConversations.map((c) => {
              const name = getConversationDisplayName(c, me.uid);
              const avatar = getConversationAvatar(c, me.uid);
              const unread = c.unreadCounts?.[me.uid] || 0;
              const oId = getOtherParticipantId(c, me.uid);
              const online = oId ? presenceMap[oId]?.online : false;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`${styles.convItem} ${activeConvId === c.id ? styles.convItemActive : ''}`}
                >
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    {avatar ? (
                      <img src={avatar} alt={name} className={styles.avatar} />
                    ) : (
                      <span className={styles.avatar}>{name.slice(0, 2).toUpperCase()}</span>
                    )}
                    {online && <span className={styles.onlineDot} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontWeight: 600, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {name}
                      </span>
                      <span style={{ fontSize: 10.5, color: '#71717a', flexShrink: 0 }}>
                        {c.lastMessageAt ? formatDateTime(c.lastMessageAt).split(',')[0] : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <span style={{ fontSize: 12, color: '#71717a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.lastMessage || 'No messages yet'}
                      </span>
                      {unread > 0 && <span className={styles.navBadge}>{unread}</span>}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Active Conversation */}
      <div className={`${styles.chatMain} ${!activeConvId ? styles.chatMainHiddenMobile : ''}`}>
        {!activeConv ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#71717a', fontSize: 14, padding: 24, textAlign: 'center' }}>
            Select a conversation or start a new chat with your team.
          </div>
        ) : (
          <>
            {/* Header */}
            <div className={styles.chatHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <button
                  type="button"
                  className={`${styles.btnGhost} ${styles.chatBackBtn}`}
                  onClick={() => setActiveConvId(null)}
                >
                  ←
                </button>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {getConversationDisplayName(activeConv, me.uid)}
                  </div>
                  <div className={styles.helperText}>
                    {typingNames.length > 0
                      ? `${typingNames.join(', ')} typing...`
                      : activeConv.type === 'group'
                        ? `${activeConv.memberIds.length} participants`
                        : formatLastSeen(otherPresence)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className={styles.btnSecondary} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => startCall('audio')}>
                  Call
                </button>
                <button type="button" className={styles.btnPrimary} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => startCall('video')}>
                  Video
                </button>
                {activeConv.type === 'group' && (
                  <button type="button" className={styles.btnGhost} onClick={() => setGroupInfoOpen(true)}>
                    Info
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className={styles.chatMessages}>
              {messages.map((m) => {
                const mine = m.senderId === me.uid;
                const readByOthers = (m.readBy || []).some((id) => id !== me.uid);
                return (
                  <div key={m.id} className={`${styles.msgRow} ${mine ? styles.msgRowMine : ''}`}>
                    <div className={`${styles.msgBubble} ${mine ? styles.msgBubbleMine : ''}`}>
                      {!mine && activeConv.type === 'group' && (
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#c81e24', marginBottom: 2 }}>
                          {m.senderName}
                        </div>
                      )}
                      {m.replyTo && (
                        <div style={{ fontSize: 11.5, borderLeft: '2px solid #c81e24', paddingLeft: 7, marginBottom: 5, opacity: 0.85 }}>
                          <strong>{m.replyTo.senderName}:</strong> {m.replyTo.text.slice(0, 70)}
                        </div>
                      )}
                      {m.isDeleted ? (
                        <em style={{ fontSize: 12.5, opacity: 0.7 }}>This message was deleted.</em>
                      ) : (
                        <>
                          {m.text && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{m.text}</div>}
                          {m.attachments?.map((att) => (
                            <a
                              key={att.id}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'block', marginTop: 6, color: mine ? '#fff' : '#c81e24', fontSize: 12.5 }}
                            >
                              {isImageMime(att.mimeType) ? (
                                <img src={att.url} alt={att.name} style={{ maxWidth: 220, borderRadius: 8, display: 'block' }} />
                              ) : (
                                `📎 ${att.name} (${formatFileSize(att.size)})`
                              )}
                            </a>
                          ))}
                        </>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 10.5, opacity: 0.72 }}>
                        <span>{formatDateTime(m.createdAt).split(',')[1] || ''}</span>
                        {mine && <span>{readByOthers ? '✓✓' : '✓'}</span>}
                      </div>
                    </div>

                    {!m.isDeleted && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
                        <button
                          type="button"
                          className={styles.btnGhost}
                          style={{ padding: '2px 6px', fontSize: 11 }}
                          onClick={() =>
                            setReplyTo({
                              messageId: m.id,
                              senderName: m.senderName,
                              text: m.text || 'Attachment',
                            })
                          }
                        >
                          Reply
                        </button>
                        {(mine || me.role === 'ceo') && (
                          <button
                            type="button"
                            className={styles.btnGhost}
                            style={{ padding: '2px 6px', fontSize: 11, color: '#b91c1c' }}
                            onClick={() => deleteChatMessage(m.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Reply / Pending uploads preview */}
            {(replyTo || uploads.length > 0) && (
              <div style={{ padding: '8px 14px', borderTop: '1px solid #e5e7eb', background: '#fafafa', fontSize: 12 }}>
                {replyTo && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: uploads.length ? 6 : 0 }}>
                    <span>
                      Replying to <strong>{replyTo.senderName}</strong>: {replyTo.text.slice(0, 60)}
                    </span>
                    <button type="button" className={styles.btnGhost} style={{ padding: 2 }} onClick={() => setReplyTo(null)}>
                      <IconX size={13} />
                    </button>
                  </div>
                )}
                {uploads.map((u) => (
                  <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>
                      {u.name} — {u.status === 'uploading' ? `${u.progress}%` : u.status === 'done' ? 'Ready' : u.error}
                    </span>
                    <button
                      type="button"
                      className={styles.btnGhost}
                      style={{ padding: 2 }}
                      onClick={() => setUploads((prev) => prev.filter((x) => x.id !== u.id))}
                    >
                      <IconX size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Composer */}
            <form onSubmit={handleSend} className={styles.chatComposer}>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e.target.files)}
              />
              <button
                type="button"
                className={styles.btnSecondary}
                style={{ padding: '8px 11px' }}
                onClick={() => fileInputRef.current?.click()}
                title="Attach file"
              >
                📎
              </button>
              <input
                className={styles.input}
                placeholder="Type a message..."
                value={messageText}
                onChange={(e) => handleTypingChange(e.target.value)}
              />
              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={sending || uploads.some((u) => u.status === 'uploading')}
              >
                Send
              </button>
            </form>
          </>
        )}
      </div>

      {/* New Direct Chat Modal */}
      {newChatOpen && (
        <div className={styles.overlay} onClick={() => setNewChatOpen(false)}>
          <div className={styles.modal} style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Start a Chat</h2>
              <button type="button" className={styles.btnGhost} onClick={() => setNewChatOpen(false)}>
                <IconX size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              {directory.filter((e) => e.uid !== me.uid && !e.isDeleted).map((emp) => (
                <button key={emp.uid} type="button" className={styles.taskRow} onClick={() => handleOpenDirect(emp)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {emp.photoURL ? (
                      <img src={emp.photoURL} alt={emp.fullName} className={styles.avatar} />
                    ) : (
                      <span className={styles.avatar}>{(emp.fullName || emp.email).slice(0, 2).toUpperCase()}</span>
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{emp.fullName || emp.email}</div>
                      <div className={styles.helperText}>{emp.role === 'ceo' ? 'CEO' : emp.employeeId || 'Employee'}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {groupModalOpen && (
        <CreateGroupModal
          me={me}
          directory={directory.filter((e) => e.uid !== me.uid && !e.isDeleted)}
          onClose={() => setGroupModalOpen(false)}
          onCreated={(id) => {
            setGroupModalOpen(false);
            setActiveConvId(id);
          }}
        />
      )}

      {/* Group Info Modal */}
      {groupInfoOpen && activeConv && (
        <GroupInfoModal
          conversation={activeConv}
          directory={directory.filter((e) => !e.isDeleted)}
          isAdmin={isGroupAdmin}
          onClose={() => setGroupInfoOpen(false)}
        />
      )}
    </div>
  );
};

const CreateGroupModal: React.FC<{
  me: ParticipantSnapshot;
  directory: EmployeeProfile[];
  onClose: () => void;
  onCreated: (id: string) => void;
}> = ({ me, directory, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const toggle = (uid: string) =>
    setSelected((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || selected.length === 0) return;
    setBusy(true);
    try {
      const members = directory
        .filter((e) => selected.includes(e.uid))
        .map((emp) => ({
          uid: emp.uid,
          name: emp.fullName || emp.email,
          email: emp.email,
          role: emp.role || 'employee',
          photoURL: emp.photoURL || '',
          employeeId: emp.employeeId,
        }));
      const id = await createGroupConversation({ name, creator: me, members });
      onCreated(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Create Group Chat</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <form id="create-grp-form" onSubmit={handleCreate} className={styles.modalBody}>
          <div className={styles.field}>
            <label className={styles.label}>Group name</label>
            <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Web Dev Sprint" required />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Select participants</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 6, padding: 10 }}>
              {directory.map((emp) => (
                <label key={emp.uid} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={selected.includes(emp.uid)} onChange={() => toggle(emp.uid)} />
                  <span>{emp.fullName || emp.email}</span>
                </label>
              ))}
            </div>
          </div>
        </form>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" form="create-grp-form" className={styles.btnPrimary} disabled={busy || !name.trim() || selected.length === 0}>
            {busy ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      </div>
    </div>
  );
};

const GroupInfoModal: React.FC<{
  conversation: Conversation;
  directory: EmployeeProfile[];
  isAdmin: boolean;
  onClose: () => void;
}> = ({ conversation, directory, isAdmin, onClose }) => {
  const [name, setName] = useState(conversation.name);
  const [busy, setBusy] = useState(false);

  const handleToggleMember = async (emp: EmployeeProfile) => {
    setBusy(true);
    try {
      const exists = conversation.memberIds.includes(emp.uid);
      const nextIds = exists
        ? conversation.memberIds.filter((id) => id !== emp.uid)
        : [...conversation.memberIds, emp.uid];
      const nextParticipants = { ...conversation.participants };
      if (!exists) {
        nextParticipants[emp.uid] = {
          uid: emp.uid,
          name: emp.fullName || emp.email,
          email: emp.email,
          role: emp.role || 'employee',
          photoURL: emp.photoURL || '',
          employeeId: emp.employeeId,
        };
      }
      await updateGroupMembers(conversation.id, nextIds, nextParticipants, name);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Group Info</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <div className={styles.modalBody}>
          {isAdmin && (
            <div className={styles.field}>
              <label className={styles.label}>Group Name</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} />
                <button
                  type="button"
                  className={styles.btnDark}
                  disabled={busy}
                  onClick={() => updateGroupMembers(conversation.id, conversation.memberIds, conversation.participants, name)}
                >
                  Save
                </button>
              </div>
            </div>
          )}

          <div>
            <div className={styles.detailLabel} style={{ marginBottom: 8 }}>Participants ({conversation.memberIds.length})</div>
            <div className={styles.listStack}>
              {directory.map((emp) => {
                const inGroup = conversation.memberIds.includes(emp.uid);
                if (!inGroup && !isAdmin) return null;
                return (
                  <div key={emp.uid} className={styles.attachmentItem} style={{ justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 500 }}>{emp.fullName || emp.email}</span>
                    {isAdmin ? (
                      <button
                        type="button"
                        className={inGroup ? styles.btnDangerOutline : styles.btnSecondary}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        disabled={busy}
                        onClick={() => handleToggleMember(emp)}
                      >
                        {inGroup ? 'Remove' : 'Add'}
                      </button>
                    ) : (
                      <span className={styles.helperText}>Member</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnDark} onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
