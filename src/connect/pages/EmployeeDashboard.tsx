import React, { useEffect, useMemo, useState } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';
import { ActivityLog, CallSession, Conversation, EmployeeProfile, NotificationItem, OrgEvent, ParticipantSnapshot, PaymentAdjustment, PaymentRecord, TaskItem } from '../types';
import {
  computeTaskPayout,
  formatDateTime,
  isTaskOverdue,
  subscribeActivityLogs,
  subscribeEmployeeTasks,
  subscribeEmployees,
  subscribeEvents,
  subscribeNotifications,
  todayIsoDate,
} from '../dataService';
import { getOrCreateDirectConversation, subscribeConversations, subscribeIncomingCalls } from '../chatService';
import { startPresenceTracking } from '../presenceService';
import { subscribeEmployeeAdjustments, subscribeEmployeePayments } from '../paymentService';
import { getServiceConfig } from '../serviceConfigs';
import { ConnectLayout, NavItem } from '../components/ConnectLayout';
import { PriorityBadge, TaskStatusBadge } from '../components/StatusBadge';
import { TaskDetailDrawer } from '../components/TaskDetailDrawer';
import { CallOverlay } from '../components/CallOverlay';
import { ChatView } from './ChatView';
import { PaymentsView } from './PaymentsView';
import { IconActivity, IconCalendar, IconChat, IconGrid, IconTasks, IconWallet } from '../components/Icons';

export const EmployeeDashboard: React.FC = () => {
  const { firebaseUser, employee, account } = useConnectAuth();
  const uid = firebaseUser?.uid || '';
  const displayName = employee?.fullName || account?.fullName || firebaseUser?.email || 'Team Member';

  const [tab, setTab] = useState<'overview' | 'tasks' | 'chat' | 'payments' | 'events' | 'activity'>('overview');
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'in_progress' | 'submitted' | 'overdue'>('all');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [directory, setDirectory] = useState<EmployeeProfile[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<{ call: CallSession; isIncoming: boolean } | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [adjustments, setAdjustments] = useState<PaymentAdjustment[]>([]);
  const [now, setNow] = useState<Date>(() => new Date());
  const [quoteIdx, setQuoteIdx] = useState<number>(() => new Date().getDate() % 8);

  const QUOTES = useMemo(
    () => [
      ['Small consistent steps build extraordinary careers.', 'Aranea Den'],
      ['Focus on progress, not perfection. Keep shipping.', 'Daily Motivation'],
      ['Your work today shapes what we become tomorrow.', 'Team Aranea'],
      ['Clarity beats speed. Excellence beats noise.', 'Studio Principle'],
      ['Discipline turns goals into finished deliverables.', 'Mindset'],
      ['Every great build starts with one focused hour.', 'Focus'],
      ['One task finished cleanly beats ten half-done.', 'Execution'],
      ['Let the quality of your work speak louder than words.', 'Impact'],
    ],
    []
  );

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const formatTimeLeft = (deadlineValue: any): string => {
    const d = deadlineValue?.toDate ? deadlineValue.toDate() : new Date(deadlineValue);
    if (!d || Number.isNaN(d.getTime())) return '';
    const diffMs = d.getTime() - now.getTime();
    const overdue = diffMs < 0;
    const abs = Math.abs(Math.floor(diffMs / 1000));
    const days = Math.floor(abs / 86400);
    const hrs = Math.floor((abs % 86400) / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const secs = abs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    const core = days > 0 ? `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s` : `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
    return overdue ? `Overdue by ${core}` : `Time left: ${core}`;
  };

  const me: ParticipantSnapshot = useMemo(
    () => ({
      uid,
      name: displayName,
      email: account?.email || firebaseUser?.email || '',
      role: 'employee',
      photoURL: employee?.photoURL || account?.photoURL || firebaseUser?.photoURL || '',
      employeeId: employee?.employeeId,
    }),
    [uid, displayName, account, firebaseUser, employee]
  );

  useEffect(() => {
    if (!uid) return;
    const stopPresence = startPresenceTracking(uid);
    const unsubTasks = subscribeEmployeeTasks(uid, setTasks);
    const unsubEvents = subscribeEvents((all) => {
      const relevant = all.filter(
        (ev) => ev.audienceType === 'all' || (ev.targetEmployeeIds || []).includes(uid)
      );
      setEvents(relevant);
    });
    const unsubNotifs = subscribeNotifications('employee', uid, setNotifications);
    const unsubLogs = subscribeActivityLogs('employee', uid, setActivities);
    const unsubDir = subscribeEmployees(setDirectory);
    const unsubConvs = subscribeConversations(uid, setConversations);
    const unsubPays = subscribeEmployeePayments(uid, setPayments);
    const unsubAdjs = subscribeEmployeeAdjustments(uid, setAdjustments);
    const unsubCalls = subscribeIncomingCalls(uid, (incoming) => {
      if (incoming.length > 0 && !activeCall) {
        setActiveCall({ call: incoming[0], isIncoming: true });
      }
    });
    return () => {
      stopPresence();
      unsubTasks();
      unsubEvents();
      unsubNotifs();
      unsubLogs();
      unsubDir();
      unsubConvs();
      unsubPays();
      unsubAdjs();
      unsubCalls();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const chatUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCounts?.[uid] || 0), 0),
    [conversations, uid]
  );

  const today = todayIsoDate();
  const stats = useMemo(() => {
    const assignedToday = tasks.filter((t) => t.startDate === today).length;
    const pending = tasks.filter((t) => t.status === 'pending').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const submitted = tasks.filter((t) => t.status === 'submitted').length;
    const overdue = tasks.filter((t) => isTaskOverdue(t)).length;
    const activeEarn = tasks
      .filter((t) => t.status === 'pending' || t.status === 'in_progress')
      .reduce((sum, t) => sum + computeTaskPayout(t).netPayout, 0);
    return { assignedToday, pending, inProgress, submitted, overdue, activeEarn };
  }, [tasks, today]);

  const upcomingEvents = useMemo(
    () => events.filter((ev) => ev.date >= today).slice(0, 6),
    [events, today]
  );

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'all') return tasks;
    if (taskFilter === 'overdue') return tasks.filter((t) => isTaskOverdue(t));
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: <IconGrid /> },
    { id: 'tasks', label: 'My Tasks', icon: <IconTasks />, badge: stats.pending + stats.inProgress },
    { id: 'chat', label: 'Chat', icon: <IconChat />, badge: chatUnread > 0 ? chatUnread : undefined },
    { id: 'payments', label: 'Payments', icon: <IconWallet /> },
    { id: 'events', label: 'Events', icon: <IconCalendar /> },
    { id: 'activity', label: 'Activity', icon: <IconActivity /> },
  ];

  const formattedToday = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const renderTaskRow = (t: TaskItem) => {
    const overdue = isTaskOverdue(t);
    const payout = computeTaskPayout(t);
    const hasValue = payout.totalValue > 0;
    const hasCut = payout.isDelayed && payout.cutAmount > 0;
    return (
      <button
        key={t.id}
        type="button"
        className={`${styles.taskRow} ${overdue ? styles.taskRowOverdue : ''}`}
        onClick={() => setSelectedTaskId(t.id)}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className={styles.taskRowTitle}>{t.title}</div>
          <div className={styles.taskRowMeta}>
            <span>{getServiceConfig(t.serviceCategory).shortLabel}</span>
            <span>·</span>
            <span style={{ color: overdue ? '#c81e24' : undefined }}>Due {formatDateTime(t.deadline)}</span>
            {hasValue && (
              <>
                <span>·</span>
                <strong style={{ color: hasCut ? '#c81e24' : '#16a34a' }}>
                  {hasCut
                    ? `₹${Math.round(payout.netPayout)} (-₹${Math.round(payout.cutAmount)} cut)`
                    : `Earn ₹${Math.round(payout.totalValue)}`}
                </strong>
              </>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <PriorityBadge priority={t.priority} />
          <TaskStatusBadge status={t.status} overdue={overdue} />
        </div>
      </button>
    );
  };

  return (
    <ConnectLayout
      pageTitle={
        tab === 'overview'
          ? 'Dashboard'
          : tab === 'tasks'
            ? 'My Tasks'
            : tab === 'chat'
              ? 'Team Chat'
              : tab === 'payments'
                ? 'My Payments'
                : tab === 'events'
                  ? 'Organizational Events'
                  : 'Recent Activity'
      }
      navItems={navItems}
      activeTab={tab}
      onSelectTab={(id) => setTab(id as typeof tab)}
      notifications={notifications}
      onNotificationClick={(n) => {
        if (n.taskId) setSelectedTaskId(n.taskId);
      }}
    >
      {tab === 'overview' && (() => {
        const activeTask =
          tasks.find((t) => t.status === 'in_progress') ||
          tasks.find((t) => t.status === 'pending') ||
          null;
        const activeTaskPayout = activeTask ? computeTaskPayout(activeTask, now) : null;
        const activeTaskCut = Boolean(activeTaskPayout && activeTaskPayout.isDelayed && activeTaskPayout.cutAmount > 0);
        const activeTasks = tasks.filter((t) => t.status === 'in_progress' || t.status === 'pending');
        const firstName = displayName.split(' ')[0] || 'Member';
        return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Greeting Row matching Flutter employee_shell.dart */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {me.photoURL ? (
              <img src={me.photoURL} alt={displayName} className={styles.avatar} style={{ width: 46, height: 46, border: '1.5px solid rgba(223,37,49,0.5)' }} />
            ) : (
              <span className={styles.avatar} style={{ width: 46, height: 46, fontSize: 18, background: '#390b12', color: '#ff6b73' }}>
                {firstName[0]?.toUpperCase()}
              </span>
            )}
            <div>
              <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>Hi, {firstName}</div>
              <div className={styles.helperText}>{employee?.employeeId || 'Team Member'} · {formattedToday}</div>
            </div>
          </div>

          {/* Current Task Hero Card (1:1 mirror of Flutter employee_shell.dart) */}
          <button
            type="button"
            className={styles.adHeroCard}
            onClick={() => activeTask && setSelectedTaskId(activeTask.id)}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#ffd6d9' }}>
                {activeTask ? 'Current Task' : 'All Caught Up'}
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, lineHeight: 1.2 }}>
                {activeTask ? activeTask.title : 'No active task assigned right now.'}
              </div>
              {activeTask && (
                <>
                  <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.75)', marginTop: 5 }}>
                    {getServiceConfig(activeTask.serviceCategory).shortLabel} · {activeTask.status === 'in_progress' ? 'In Progress' : 'Ready to start'}
                  </div>
                  <div className={styles.adPillRow}>
                    {activeTaskPayout && activeTaskPayout.totalValue > 0 && (
                      <span className={`${styles.adEarnPill} ${activeTaskCut ? styles.adEarnPillCut : ''}`}>
                        {activeTaskCut
                          ? `₹${Math.round(activeTaskPayout.netPayout)} (-₹${Math.round(activeTaskPayout.cutAmount)})`
                          : `Earn ₹${Math.round(activeTaskPayout.totalValue)}`}
                      </span>
                    )}
                    {activeTask.deadline && (
                      <span className={styles.adTimerPill}>
                        {formatTimeLeft(activeTask.deadline)}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
            <span className={styles.adHeroArrow} aria-hidden="true">→</span>
          </button>

          {/* Editorial 4-Column Inline KPI Strip */}
          <div className={styles.adInlineStrip}>
            <button type="button" className={styles.adInlineStat} onClick={() => setTab('tasks')}>
              <div className={styles.adInlineStatVal}>{stats.assignedToday}</div>
              <div className={styles.adInlineStatLabel}>Today</div>
            </button>
            <button type="button" className={styles.adInlineStat} onClick={() => { setTaskFilter('pending'); setTab('tasks'); }}>
              <div className={styles.adInlineStatVal}>{stats.pending}</div>
              <div className={styles.adInlineStatLabel}>Pending</div>
            </button>
            <button type="button" className={styles.adInlineStat} onClick={() => { setTaskFilter('in_progress'); setTab('tasks'); }}>
              <div className={styles.adInlineStatVal}>{stats.inProgress}</div>
              <div className={styles.adInlineStatLabel}>Active</div>
            </button>
            <button type="button" className={styles.adInlineStat} onClick={() => setTab('tasks')}>
              <div className={styles.adInlineStatVal} style={{ color: '#22c55e', fontSize: 17 }}>
                ₹{Math.round(stats.activeEarn).toLocaleString('en-IN')}
              </div>
              <div className={styles.adInlineStatLabel}>To Earn</div>
            </button>
          </div>

          {/* Active Tasks with live countdown & ₹ earnings */}
          <section className={styles.panel}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>My Tasks & Time Left</h3>
              <button type="button" className={styles.btnGhost} style={{ color: '#df2531', fontWeight: 700 }} onClick={() => setTab('tasks')}>
                See all
              </button>
            </div>
            {activeTasks.length === 0 ? (
              <div className={styles.emptyState}>No pending or active tasks right now.</div>
            ) : (
              <div className={styles.listStack}>
                {activeTasks.slice(0, 6).map((t) => {
                  const overdue = isTaskOverdue(t, now);
                  const p = computeTaskPayout(t, now);
                  const hasCut = p.isDelayed && p.cutAmount > 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`${styles.taskRow} ${overdue ? styles.taskRowOverdue : ''}`}
                      onClick={() => setSelectedTaskId(t.id)}
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className={styles.taskRowTitle}>{t.title}</span>
                        <TaskStatusBadge status={t.status} overdue={overdue} />
                      </div>
                      <div className={styles.taskRowMeta}>
                        <span>{getServiceConfig(t.serviceCategory).shortLabel}</span>
                        <span>·</span>
                        <span>{t.priority.toUpperCase()}</span>
                        {t.checklist && t.checklist.length > 0 && (
                          <>
                            <span>·</span>
                            <span>{t.checklist.filter((c) => c.completed).length}/{t.checklist.length} subtasks</span>
                          </>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {p.totalValue > 0 && (
                          <span className={`${styles.adEarnPill} ${hasCut ? styles.adEarnPillCut : ''}`}>
                            {hasCut
                              ? `₹${Math.round(p.netPayout)} (-₹${Math.round(p.cutAmount)} cut)`
                              : `Earn ₹${Math.round(p.totalValue)}`}
                          </span>
                        )}
                        {t.deadline && (
                          <span className={styles.adTimerPill} style={{ color: overdue ? '#ffb4ab' : 'var(--c-text)', background: overdue ? 'rgba(223,37,49,0.2)' : 'rgba(128,128,128,0.12)', borderColor: overdue ? '#df2531' : 'var(--c-border)' }}>
                            {formatTimeLeft(t.deadline)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Events */}
          <section className={styles.panel}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>Upcoming Events</h3>
            </div>
            {upcomingEvents.length === 0 ? (
              <div className={styles.emptyState}>No upcoming events scheduled.</div>
            ) : (
              <div className={styles.listStack}>
                {upcomingEvents.slice(0, 3).map((ev) => (
                  <div key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--c-border)' }}>
                    <img
                      src={ev.posterUrl || '/ad-connect-logo.png'}
                      alt={ev.title}
                      style={{ width: 48, height: 48, borderRadius: 12, objectFit: ev.posterUrl ? 'cover' : 'contain', background: '#390b12', padding: ev.posterUrl ? 0 : 6, flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{ev.title}</div>
                      <div className={styles.helperText}>{ev.date} · {ev.startTime} · {ev.venueOrLink || 'Details inside'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Daily Motivational Quote Card (tap to cycle!) */}
          <button
            type="button"
            className={styles.adQuoteCard}
            onClick={() => setQuoteIdx((i) => (i + 1) % QUOTES.length)}
          >
            <span className={styles.adQuoteBar} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontStyle: 'italic', fontWeight: 600, lineHeight: 1.4 }}>
                "{QUOTES[quoteIdx][0]}"
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#df2531', marginTop: 6 }}>
                — {QUOTES[quoteIdx][1]}
              </div>
            </div>
          </button>
        </div>
        );
      })()}

      {tab === 'tasks' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>My Tasks</h2>
              <p className={styles.pageSubtitle}>Click any task to start work, monitor countdowns, or submit completed proofs.</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['all', 'pending', 'in_progress', 'submitted', 'overdue'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={taskFilter === f ? styles.btnDark : styles.btnSecondary}
                onClick={() => setTaskFilter(f)}
              >
                {f === 'all'
                  ? `All (${tasks.length})`
                  : f === 'in_progress'
                    ? `In Progress (${stats.inProgress})`
                    : f === 'overdue'
                      ? `Overdue (${stats.overdue})`
                      : `${f.charAt(0).toUpperCase() + f.slice(1)} (${stats[f]})`}
              </button>
            ))}
          </div>

          {filteredTasks.length === 0 ? (
            <div className={styles.emptyState}>No tasks match this filter.</div>
          ) : (
            <div className={styles.listStack}>{filteredTasks.map(renderTaskRow)}</div>
          )}
        </>
      )}

      {tab === 'chat' && (
        <ChatView
          me={me}
          directory={directory}
          initialConversationId={activeConvId}
          onStartCall={(call) => setActiveCall({ call, isIncoming: false })}
        />
      )}

      {tab === 'payments' && (
        <PaymentsView
          role="employee"
          actor={{ uid, name: displayName }}
          payments={payments}
          adjustments={adjustments}
        />
      )}

      {tab === 'events' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Upcoming Events</h2>
              <p className={styles.pageSubtitle}>Meetings, workshops, and announcements across Aranea Den.</p>
            </div>
          </div>
          {events.length === 0 ? (
            <div className={styles.emptyState}>No events available for you right now.</div>
          ) : (
            <div className={styles.listStack}>
              {events.map((ev) => (
                <div key={ev.id} className={styles.panel}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h3 className={styles.sectionTitle}>{ev.title}</h3>
                      <div className={styles.helperText} style={{ marginTop: 3 }}>
                        {ev.date} · {ev.startTime} – {ev.endTime}
                      </div>
                    </div>
                    <span className={`${styles.badge} ${styles.badgePending}`}>
                      {ev.audienceType === 'all' ? 'All Employees' : 'Selected Team'}
                    </span>
                  </div>
                  {ev.description && <p style={{ fontSize: 13.5, color: '#3f3f46', margin: '10px 0' }}>{ev.description}</p>}
                  {ev.venueOrLink && (
                    <div className={styles.helperText}>
                      Location / Link:{' '}
                      {/^https?:\/\//i.test(ev.venueOrLink) ? (
                        <a href={ev.venueOrLink} target="_blank" rel="noreferrer" style={{ color: '#c81e24' }}>
                          {ev.venueOrLink}
                        </a>
                      ) : (
                        <strong>{ev.venueOrLink}</strong>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'activity' && (
        <section className={styles.panel}>
          <h3 className={styles.sectionTitle} style={{ marginBottom: 14 }}>Your Activity Log</h3>
          {activities.length === 0 ? (
            <div className={styles.emptyState}>No activity recorded yet.</div>
          ) : (
            <div className={styles.timeline}>
              {activities.map((a) => (
                <div key={a.id} className={styles.timelineItem}>
                  <span className={styles.timelineDot} />
                  <div>
                    <div style={{ fontWeight: 500 }}>{a.details}</div>
                    <div className={styles.timelineMuted}>{formatDateTime(a.timestamp)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {selectedTask && (
        <TaskDetailDrawer
          task={selectedTask}
          role="employee"
          actor={{
            uid,
            name: displayName,
            employeeId: employee?.employeeId,
          }}
          onClose={() => setSelectedTaskId(null)}
          onMessagePeer={async (peer) => {
            const convId = await getOrCreateDirectConversation(me, {
              uid: peer.uid,
              name: peer.name,
              email: '',
              role: peer.role,
            });
            setActiveConvId(convId);
            setSelectedTaskId(null);
            setTab('chat');
          }}
        />
      )}

      {activeCall && (
        <CallOverlay
          call={activeCall.call}
          currentUid={uid}
          isIncoming={activeCall.isIncoming}
          onClose={() => setActiveCall(null)}
        />
      )}
    </ConnectLayout>
  );
};
