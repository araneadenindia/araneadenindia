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
      {tab === 'overview' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Welcome back, {displayName.split(' ')[0]}</h2>
              <p className={styles.pageSubtitle}>{formattedToday} · {employee?.employeeId || 'Employee'}</p>
            </div>
            <button type="button" className={styles.btnSecondary} onClick={() => setTab('tasks')}>
              View all tasks
            </button>
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Assigned Today</div>
              <div className={styles.statValue}>{stats.assignedToday}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Pending</div>
              <div className={styles.statValue}>{stats.pending}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>In Progress</div>
              <div className={styles.statValue}>{stats.inProgress}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Submitted</div>
              <div className={styles.statValue}>{stats.submitted}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Overdue</div>
              <div className={`${styles.statValue} ${stats.overdue > 0 ? styles.statValueAlert : ''}`}>
                {stats.overdue}
              </div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>To Earn</div>
              <div className={styles.statValue} style={{ color: '#16a34a' }}>
                ₹{Math.round(stats.activeEarn).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className={styles.splitGrid}>
            <section className={styles.panel}>
              <div className={styles.sectionHeader}>
                <h3 className={styles.sectionTitle}>Active & Assigned Tasks</h3>
                <button type="button" className={styles.btnGhost} onClick={() => setTab('tasks')}>
                  See all
                </button>
              </div>
              {tasks.length === 0 ? (
                <div className={styles.emptyState}>No tasks assigned yet. New tasks from leadership will appear here.</div>
              ) : (
                <div className={styles.listStack}>{tasks.slice(0, 6).map(renderTaskRow)}</div>
              )}
            </section>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <section className={styles.panel}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Upcoming Events</h3>
                </div>
                {upcomingEvents.length === 0 ? (
                  <div className={styles.emptyState}>No upcoming events scheduled.</div>
                ) : (
                  <div className={styles.listStack}>
                    {upcomingEvents.slice(0, 4).map((ev) => (
                      <div key={ev.id} style={{ padding: '10px 0', borderBottom: '1px solid #f4f4f5' }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{ev.title}</div>
                        <div className={styles.helperText}>
                          {ev.date} · {ev.startTime}–{ev.endTime}
                        </div>
                        {ev.venueOrLink && (
                          <div className={styles.helperText} style={{ marginTop: 2 }}>
                            {/^https?:\/\//i.test(ev.venueOrLink) ? (
                              <a href={ev.venueOrLink} target="_blank" rel="noreferrer" style={{ color: '#c81e24' }}>
                                Join meeting link
                              </a>
                            ) : (
                              ev.venueOrLink
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className={styles.panel}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Recent Activity</h3>
                </div>
                {activities.length === 0 ? (
                  <div className={styles.emptyState}>Your recent actions will show up here.</div>
                ) : (
                  <div className={styles.timeline}>
                    {activities.slice(0, 5).map((a) => (
                      <div key={a.id} className={styles.timelineItem}>
                        <span className={styles.timelineDot} />
                        <div>
                          <div style={{ fontSize: 13 }}>{a.details}</div>
                          <div className={styles.timelineMuted}>{formatDateTime(a.timestamp)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}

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
