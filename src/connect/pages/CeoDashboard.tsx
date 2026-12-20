import React, { useEffect, useMemo, useState } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';
import {
  ActivityLog,
  CallSession,
  Conversation,
  EmployeeProfile,
  NotificationItem,
  OrgEvent,
  ParticipantSnapshot,
  PaymentAdjustment,
  PaymentRecord,
  TaskItem,
  TaskSubmission,
} from '../types';
import {
  deleteOrgEvent,
  formatDateTime,
  isTaskOverdue,
  provisionEmployeeViaFunction,
  resetEmployeeAccessViaFunction,
  saveOrgEvent,
  setEmployeeStatusViaFunction,
  subscribeActivityLogs,
  subscribeAllSubmissions,
  subscribeAllTasks,
  subscribeEmployees,
  subscribeEvents,
  subscribeNotifications,
  todayIsoDate,
  updateEmployeeByCeo,
  updateTaskByCeo,
} from '../dataService';
import { getOrCreateDirectConversation, subscribeConversations, subscribeIncomingCalls } from '../chatService';
import { startPresenceTracking } from '../presenceService';
import { subscribeAllAdjustments, subscribeAllPayments } from '../paymentService';
import { SERVICE_CATEGORIES, getServiceConfig } from '../serviceConfigs';
import { ConnectLayout, NavItem } from '../components/ConnectLayout';
import { PriorityBadge, TaskStatusBadge } from '../components/StatusBadge';
import { TaskDetailDrawer } from '../components/TaskDetailDrawer';
import { TaskFormModal } from '../components/TaskFormModal';
import { ServicePricingModal } from '../components/ServicePricingModal';
import { PaySalaryModal } from '../components/PaySalaryModal';
import { CallOverlay } from '../components/CallOverlay';
import { ChatView } from './ChatView';
import { PaymentsView } from './PaymentsView';
import {
  IconActivity,
  IconCalendar,
  IconChat,
  IconGrid,
  IconPlus,
  IconTasks,
  IconUsers,
  IconWallet,
  IconX,
} from '../components/Icons';

type CeoTab = 'overview' | 'employees' | 'tasks' | 'chat' | 'payments' | 'events' | 'activity';

export const CeoDashboard: React.FC = () => {
  const { firebaseUser, account } = useConnectAuth();
  const actor = useMemo(
    () => ({
      uid: firebaseUser?.uid || '',
      name: account?.fullName || firebaseUser?.displayName || firebaseUser?.email || 'CEO',
    }),
    [firebaseUser, account]
  );

  const [tab, setTab] = useState<CeoTab>('overview');
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<{ call: CallSession; isIncoming: boolean } | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [adjustments, setAdjustments] = useState<PaymentAdjustment[]>([]);
  const [payingEmployee, setPayingEmployee] = useState<EmployeeProfile | null>(null);

  const me: ParticipantSnapshot = useMemo(
    () => ({
      uid: actor.uid,
      name: actor.name,
      email: account?.email || firebaseUser?.email || '',
      role: 'ceo',
      photoURL: account?.photoURL || firebaseUser?.photoURL || '',
    }),
    [actor, account, firebaseUser]
  );

  // Modals & Drawers
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeProfile | null>(null);
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [editEmp, setEditEmp] = useState<EmployeeProfile | null>(null);
  const [empActionMsg, setEmpActionMsg] = useState('');
  const [empActionErr, setEmpActionErr] = useState('');

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<OrgEvent | null>(null);

  // Task Filters
  const [filterEmployee, setFilterEmployee] = useState('');
  const [filterService, setFilterService] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  useEffect(() => {
    if (!actor.uid) return;
    const stopPresence = startPresenceTracking(actor.uid);
    const u1 = subscribeEmployees(setEmployees);
    const u2 = subscribeAllTasks(setTasks);
    const u3 = subscribeAllSubmissions(setSubmissions);
    const u4 = subscribeEvents(setEvents);
    const u5 = subscribeNotifications('ceo', actor.uid, setNotifications);
    const u6 = subscribeActivityLogs('ceo', actor.uid, setActivities);
    const u7 = subscribeConversations(actor.uid, setConversations);
    const u9 = subscribeAllPayments(setPayments);
    const u10 = subscribeAllAdjustments(setAdjustments);
    const u8 = subscribeIncomingCalls(actor.uid, (incoming) => {
      if (incoming.length > 0 && !activeCall) {
        setActiveCall({ call: incoming[0], isIncoming: true });
      }
    });
    return () => {
      stopPresence();
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
      u9();
      u10();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actor.uid]);

  const chatUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCounts?.[actor.uid] || 0), 0),
    [conversations, actor.uid]
  );

  const today = todayIsoDate();

  const stats = useMemo(() => {
    const nonDeleted = employees.filter((e) => !e.isDeleted);
    const totalEmployees = nonDeleted.length;
    const activeEmployees = nonDeleted.filter((e) => e.status === 'active').length;
    const assigned = tasks.filter((t) => t.status !== 'cancelled').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const submitted = tasks.filter((t) => t.status === 'submitted').length;
    const pending = tasks.filter((t) => t.status === 'pending').length;
    const overdue = tasks.filter((t) => isTaskOverdue(t)).length;
    const upcomingEvents = events.filter((e) => e.date >= today).length;
    return { totalEmployees, activeEmployees, assigned, inProgress, submitted, pending, overdue, upcomingEvents };
  }, [employees, tasks, events, today]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filterEmployee && t.assignedTo !== filterEmployee) return false;
      if (filterService && t.serviceCategory !== filterService) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterStatus === 'overdue') {
        if (!isTaskOverdue(t)) return false;
      } else if (filterStatus && t.status !== filterStatus) {
        return false;
      }
      if (filterFromDate && (t.startDate || '') < filterFromDate) return false;
      if (filterToDate && (t.startDate || '') > filterToDate) return false;
      return true;
    });
  }, [tasks, filterEmployee, filterService, filterStatus, filterPriority, filterFromDate, filterToDate]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: <IconGrid /> },
    { id: 'employees', label: 'Employees', icon: <IconUsers />, badge: stats.activeEmployees },
    { id: 'tasks', label: 'Tasks', icon: <IconTasks />, badge: stats.overdue > 0 ? stats.overdue : undefined },
    { id: 'chat', label: 'Chat', icon: <IconChat />, badge: chatUnread > 0 ? chatUnread : undefined },
    { id: 'payments', label: 'Payments', icon: <IconWallet />, badge: payments.filter((p) => p.status === 'pending').length || undefined },
    { id: 'events', label: 'Events', icon: <IconCalendar /> },
    { id: 'activity', label: 'Audit Logs', icon: <IconActivity /> },
  ];

  const handleCancelTask = async (task: TaskItem) => {
    if (!window.confirm(`Cancel task "${task.title}"? This will be recorded in the audit trail.`)) return;
    await updateTaskByCeo(
      actor,
      task.id,
      { status: 'cancelled', assignedTo: task.assignedTo },
      'task_cancelled',
      `Cancelled task "${task.title}".`
    );
  };

  const handleToggleEmployeeStatus = async (emp: EmployeeProfile) => {
    const nextStatus = emp.status === 'active' ? 'inactive' : 'active';
    setEmpActionErr('');
    setEmpActionMsg('');
    try {
      await setEmployeeStatusViaFunction({ uid: emp.uid, status: nextStatus });
      setEmpActionMsg(`Account ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`);
    } catch {
      // Fallback to Firestore status flag if Cloud Function isn't deployed yet
      await updateEmployeeByCeo(actor, emp.uid, { status: nextStatus });
      setEmpActionMsg(`Account marked ${nextStatus} in Firestore.`);
    }
  };

  const handleSoftDeleteEmployee = async (emp: EmployeeProfile) => {
    if (
      !window.confirm(
        `Soft-delete ${emp.fullName} (${emp.employeeId})? Their historical tasks and submissions will be preserved, and access will be deactivated.`
      )
    ) {
      return;
    }
    setEmpActionErr('');
    setEmpActionMsg('');
    try {
      await setEmployeeStatusViaFunction({ uid: emp.uid, status: 'inactive', isDeleted: true });
      setEmpActionMsg('Employee account soft-deleted and access revoked.');
    } catch {
      await updateEmployeeByCeo(actor, emp.uid, { status: 'inactive', isDeleted: true });
      setEmpActionMsg('Employee marked soft-deleted in Firestore.');
    }
    setSelectedEmployee(null);
  };

  const handleResetAccess = async (emp: EmployeeProfile) => {
    setEmpActionErr('');
    setEmpActionMsg('');
    try {
      const res = await resetEmployeeAccessViaFunction({ uid: emp.uid, email: emp.email });
      setEmpActionMsg(`Access reset link generated: ${res.resetLink}`);
    } catch (err: any) {
      setEmpActionErr(
        err?.message || 'Cloud Function not deployed yet. Use Firebase Auth password reset once deployed.'
      );
    }
  };

  return (
    <ConnectLayout
      pageTitle={
        tab === 'overview'
          ? 'Executive Overview'
          : tab === 'employees'
            ? 'Employee Management'
            : tab === 'tasks'
              ? 'Task Monitoring'
              : tab === 'chat'
                ? 'Team Chat'
                : tab === 'payments'
                  ? 'Salary & Payments'
                  : tab === 'events'
                    ? 'Organizational Events'
                    : 'Audit Logs'
      }
      navItems={navItems}
      activeTab={tab}
      onSelectTab={(id) => setTab(id as CeoTab)}
      notifications={notifications}
      onNotificationClick={(n) => {
        if (n.taskId) {
          setTab('tasks');
          setSelectedTaskId(n.taskId);
        }
      }}
    >
      {/* ── OVERVIEW ── */}
      {tab === 'overview' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Welcome, {actor.name}</h2>
              <p className={styles.pageSubtitle}>Aranea Connect · Super Admin Command</p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => {
                  setTab('employees');
                  setAddEmpOpen(true);
                }}
              >
                <IconPlus size={14} /> Add Employee
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => {
                  setEditingTask(null);
                  setTaskModalOpen(true);
                }}
              >
                <IconPlus size={14} /> Assign Task
              </button>
            </div>
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Total Employees</div>
              <div className={styles.statValue}>{stats.totalEmployees}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Active Employees</div>
              <div className={styles.statValue}>{stats.activeEmployees}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Tasks Assigned</div>
              <div className={styles.statValue}>{stats.assigned}</div>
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
              <div className={styles.statLabel}>Pending</div>
              <div className={styles.statValue}>{stats.pending}</div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Overdue</div>
              <div className={`${styles.statValue} ${stats.overdue > 0 ? styles.statValueAlert : ''}`}>
                {stats.overdue}
              </div>
            </div>
            <div className={styles.statItem}>
              <div className={styles.statLabel}>Upcoming Events</div>
              <div className={styles.statValue}>{stats.upcomingEvents}</div>
            </div>
          </div>

          <div className={styles.splitGrid}>
            <section className={styles.panel}>
              <div className={styles.sectionHeader}>
                <h3 className={styles.sectionTitle}>Recent Tasks</h3>
                <button type="button" className={styles.btnGhost} onClick={() => setTab('tasks')}>
                  Manage all
                </button>
              </div>
              {tasks.length === 0 ? (
                <div className={styles.emptyState}>No tasks assigned yet. Click "Assign Task" to get started.</div>
              ) : (
                <div className={styles.listStack}>
                  {tasks.slice(0, 6).map((t) => {
                    const overdue = isTaskOverdue(t);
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
                            <span>{t.assignedToName}</span>
                            <span>·</span>
                            <span>{getServiceConfig(t.serviceCategory).shortLabel}</span>
                          </div>
                        </div>
                        <TaskStatusBadge status={t.status} overdue={overdue} />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className={styles.panel}>
              <div className={styles.sectionHeader}>
                <h3 className={styles.sectionTitle}>Recent Audit Trail</h3>
                <button type="button" className={styles.btnGhost} onClick={() => setTab('activity')}>
                  View all
                </button>
              </div>
              {activities.length === 0 ? (
                <div className={styles.emptyState}>Administrative and task actions will appear here.</div>
              ) : (
                <div className={styles.timeline}>
                  {activities.slice(0, 6).map((a) => (
                    <div key={a.id} className={styles.timelineItem}>
                      <span className={styles.timelineDot} />
                      <div>
                        <div style={{ fontSize: 13 }}>{a.details}</div>
                        <div className={styles.timelineMuted}>
                          {a.actorName} · {formatDateTime(a.timestamp)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* ── EMPLOYEES ── */}
      {tab === 'employees' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Employees</h2>
              <p className={styles.pageSubtitle}>Manage team profiles, access status, task history, and submitted proofs.</p>
            </div>
            <button type="button" className={styles.btnPrimary} onClick={() => setAddEmpOpen(true)}>
              <IconPlus size={14} /> Add Employee
            </button>
          </div>

          {empActionMsg && <div className={`${styles.alert} ${styles.alertSuccess}`}>{empActionMsg}</div>}
          {empActionErr && <div className={`${styles.alert} ${styles.alertError}`}>{empActionErr}</div>}

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Employee ID</th>
                  <th>Mobile (UPI)</th>
                  <th>Status</th>
                  <th>Onboarding</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: '#71717a', padding: 28 }}>
                      No employees yet. Employees appear here after onboarding or when you invite them.
                    </td>
                  </tr>
                ) : (
                  employees.map((emp) => (
                    <tr key={emp.uid} style={{ opacity: emp.isDeleted ? 0.55 : 1 }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {emp.photoURL ? (
                            <img src={emp.photoURL} alt={emp.fullName} className={styles.avatar} />
                          ) : (
                            <span className={styles.avatar}>
                              {(emp.fullName || emp.email).slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <div>
                            <div style={{ fontWeight: 600 }}>{emp.fullName || '—'}</div>
                            <div className={styles.helperText}>{emp.email}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>{emp.employeeId || '—'}</td>
                      <td>{emp.mobile || '—'}</td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            emp.isDeleted
                              ? styles.badgeCancelled
                              : emp.status === 'active'
                                ? styles.badgeSubmitted
                                : styles.badgeOverdue
                          }`}
                        >
                          {emp.isDeleted ? 'Deleted' : emp.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>{emp.onboardingCompleted ? 'Completed' : 'Pending'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className={styles.btnSecondary} onClick={() => setSelectedEmployee(emp)}>
                            View Profile
                          </button>
                          {!emp.isDeleted && (
                            <button type="button" className={styles.btnGhost} onClick={() => setEditEmp(emp)}>
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── TASKS ── */}
      {tab === 'tasks' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Task Management</h2>
              <p className={styles.pageSubtitle}>Assign, filter, inspect proofs, and manage deadlines across all 8 services.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.btnDark}
                onClick={() => setPricingModalOpen(true)}
              >
                ₹ Service Pricing
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => {
                  setEditingTask(null);
                  setTaskModalOpen(true);
                }}
              >
                <IconPlus size={14} /> Assign Task
              </button>
            </div>
          </div>

          <div className={styles.filterBar}>
            <select className={styles.select} value={filterEmployee} onChange={(e) => setFilterEmployee(e.target.value)}>
              <option value="">All Employees</option>
              {employees.map((e) => (
                <option key={e.uid} value={e.uid}>
                  {e.fullName}
                </option>
              ))}
            </select>

            <select className={styles.select} value={filterService} onChange={(e) => setFilterService(e.target.value)}>
              <option value="">All Services</option>
              {SERVICE_CATEGORIES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>

            <select className={styles.select} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="submitted">Submitted</option>
              <option value="overdue">Overdue</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select className={styles.select} value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>

            <input
              type="date"
              className={styles.input}
              value={filterFromDate}
              onChange={(e) => setFilterFromDate(e.target.value)}
              title="Start date from"
            />
            <input
              type="date"
              className={styles.input}
              value={filterToDate}
              onChange={(e) => setFilterToDate(e.target.value)}
              title="Start date to"
            />
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Employee</th>
                  <th>Service</th>
                  <th>Priority</th>
                  <th>Deadline</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: '#71717a', padding: 28 }}>
                      No tasks match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((t) => {
                    const overdue = isTaskOverdue(t);
                    return (
                      <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedTaskId(t.id)}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.title}</div>
                          <div className={styles.helperText}>Assigned {t.startDate}</div>
                        </td>
                        <td>{t.assignedToName}</td>
                        <td>{getServiceConfig(t.serviceCategory).shortLabel}</td>
                        <td>
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td style={{ color: overdue ? '#c81e24' : undefined, fontWeight: overdue ? 600 : 400 }}>
                          {formatDateTime(t.deadline)}
                        </td>
                        <td>
                          <TaskStatusBadge status={t.status} overdue={overdue} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── CHAT ── */}
      {tab === 'chat' && (
        <ChatView
          me={me}
          directory={employees}
          initialConversationId={activeConvId}
          onStartCall={(call) => setActiveCall({ call, isIncoming: false })}
        />
      )}

      {/* ── PAYMENTS ── */}
      {tab === 'payments' && (
        <PaymentsView
          role="ceo"
          actor={actor}
          payments={payments}
          adjustments={adjustments}
          employees={employees}
        />
      )}

      {/* ── EVENTS ── */}
      {tab === 'events' && (
        <>
          <div className={styles.pageHeader}>
            <div>
              <h2 className={styles.pageTitle}>Organizational Events</h2>
              <p className={styles.pageSubtitle}>Create and manage company meetings, workshops, and broadcasts.</p>
            </div>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => {
                setEditingEvent(null);
                setEventModalOpen(true);
              }}
            >
              <IconPlus size={14} /> Create Event
            </button>
          </div>

          {events.length === 0 ? (
            <div className={styles.emptyState}>No events scheduled yet.</div>
          ) : (
            <div className={styles.listStack}>
              {events.map((ev) => (
                <div key={ev.id} className={styles.panel}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h3 className={styles.sectionTitle}>{ev.title}</h3>
                      <div className={styles.helperText}>
                        {ev.date} · {ev.startTime} – {ev.endTime} ·{' '}
                        {ev.audienceType === 'all' ? 'All Employees' : `${ev.targetEmployeeIds.length} Selected`}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => {
                          setEditingEvent(ev);
                          setEventModalOpen(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.btnDangerOutline}
                        onClick={() => {
                          if (window.confirm(`Delete event "${ev.title}"?`)) {
                            deleteOrgEvent(actor, ev);
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {ev.description && <p style={{ fontSize: 13.5, color: '#3f3f46', margin: '10px 0 6px' }}>{ev.description}</p>}
                  {ev.venueOrLink && <div className={styles.helperText}>Venue / Link: {ev.venueOrLink}</div>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── AUDIT LOGS ── */}
      {tab === 'activity' && (
        <section className={styles.panel}>
          <h3 className={styles.sectionTitle} style={{ marginBottom: 14 }}>System Audit Logs</h3>
          {activities.length === 0 ? (
            <div className={styles.emptyState}>No audit entries recorded yet.</div>
          ) : (
            <div className={styles.timeline}>
              {activities.map((a) => (
                <div key={a.id} className={styles.timelineItem}>
                  <span className={styles.timelineDot} />
                  <div>
                    <div style={{ fontWeight: 500 }}>{a.details}</div>
                    <div className={styles.timelineMuted}>
                      {a.actorName} ({a.actorRole}) · {a.action} · {formatDateTime(a.timestamp)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Modals & Drawers ── */}
      {pricingModalOpen && (
        <ServicePricingModal
          actorUid={actor.uid}
          onClose={() => setPricingModalOpen(false)}
        />
      )}

      {taskModalOpen && (
        <TaskFormModal
          actor={actor}
          employees={employees}
          existingTask={editingTask}
          onClose={() => setTaskModalOpen(false)}
        />
      )}

      {selectedTask && (
        <TaskDetailDrawer
          task={selectedTask}
          role="ceo"
          actor={actor}
          onClose={() => setSelectedTaskId(null)}
          onEditCeo={(t) => {
            setEditingTask(t);
            setSelectedTaskId(null);
            setTaskModalOpen(true);
          }}
          onCancelCeo={handleCancelTask}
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
          currentUid={actor.uid}
          isIncoming={activeCall.isIncoming}
          onClose={() => setActiveCall(null)}
        />
      )}

      {addEmpOpen && (
        <AddEmployeeModal onClose={() => setAddEmpOpen(false)} />
      )}

      {editEmp && (
        <EditEmployeeModal
          actor={actor}
          employee={editEmp}
          onClose={() => setEditEmp(null)}
        />
      )}

      {selectedEmployee && (
        <EmployeeProfileDrawer
          employee={selectedEmployee}
          tasks={tasks.filter((t) => t.assignedTo === selectedEmployee.uid)}
          submissions={submissions.filter((s) => s.employeeId === selectedEmployee.uid)}
          onClose={() => setSelectedEmployee(null)}
          onToggleStatus={() => handleToggleEmployeeStatus(selectedEmployee)}
          onResetAccess={() => handleResetAccess(selectedEmployee)}
          onSoftDelete={() => handleSoftDeleteEmployee(selectedEmployee)}
          onOpenTask={(id) => {
            setSelectedEmployee(null);
            setSelectedTaskId(id);
          }}
          onMessageEmployee={async () => {
            const convId = await getOrCreateDirectConversation(me, {
              uid: selectedEmployee.uid,
              name: selectedEmployee.fullName || selectedEmployee.email,
              email: selectedEmployee.email,
              role: selectedEmployee.role || 'employee',
              photoURL: selectedEmployee.photoURL || '',
              employeeId: selectedEmployee.employeeId,
            });
            setActiveConvId(convId);
            setSelectedEmployee(null);
            setTab('chat');
          }}
          onPaySalary={() => {
            setPayingEmployee(selectedEmployee);
            setSelectedEmployee(null);
          }}
        />
      )}

      {payingEmployee && (
        <PaySalaryModal
          actor={actor}
          employee={payingEmployee}
          onClose={() => setPayingEmployee(null)}
        />
      )}

      {eventModalOpen && (
        <EventFormModal
          actor={actor}
          employees={employees.filter((e) => !e.isDeleted)}
          existingEvent={editingEvent}
          onClose={() => setEventModalOpen(false)}
        />
      )}
    </ConnectLayout>
  );
};

/* ─────────────────────────── Sub-modals ─────────────────────────── */

const AddEmployeeModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState<{ employeeId: string; resetLink: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await provisionEmployeeViaFunction({
        email,
        fullName,
        mobile,
        department,
        designation,
      });
      setCreatedInfo({ employeeId: res.employeeId, resetLink: res.resetLink });
    } catch (err: any) {
      setError(
        err?.message ||
          'Provisioning requires the Cloud Function "provisionEmployee" to be deployed. Employees can also self-register on /connect and complete onboarding.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Add / Invite Employee</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <div className={styles.modalBody}>
          {createdInfo ? (
            <div className={`${styles.alert} ${styles.alertSuccess}`}>
              <strong>Employee provisioned!</strong>
              <div>Employee ID: <strong>{createdInfo.employeeId}</strong></div>
              {createdInfo.resetLink && (
                <div style={{ marginTop: 8, wordBreak: 'break-all' }}>
                  Share this one-time password setup link:<br />
                  <a href={createdInfo.resetLink} target="_blank" rel="noreferrer">{createdInfo.resetLink}</a>
                </div>
              )}
            </div>
          ) : (
            <form id="add-emp-form" onSubmit={handleSubmit} className={styles.formStack}>
              {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
              <div className={styles.field}>
                <label className={styles.label}>Full name <span className={styles.requiredMark}>*</span></label>
                <input className={styles.input} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Work email <span className={styles.requiredMark}>*</span></label>
                <input type="email" className={styles.input} value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Mobile number (UPI)</label>
                <input className={styles.input} value={mobile} onChange={(e) => setMobile(e.target.value)} />
              </div>
              <div className={styles.formGrid2}>
                <div className={styles.field}>
                  <label className={styles.label}>Department</label>
                  <input className={styles.input} value={department} onChange={(e) => setDepartment(e.target.value)} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Designation</label>
                  <input className={styles.input} value={designation} onChange={(e) => setDesignation(e.target.value)} />
                </div>
              </div>
            </form>
          )}
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>
            {createdInfo ? 'Done' : 'Cancel'}
          </button>
          {!createdInfo && (
            <button type="submit" form="add-emp-form" className={styles.btnPrimary} disabled={busy}>
              {busy ? 'Creating...' : 'Create Employee'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const EditEmployeeModal: React.FC<{
  actor: { uid: string; name: string };
  employee: EmployeeProfile;
  onClose: () => void;
}> = ({ actor, employee, onClose }) => {
  const [fullName, setFullName] = useState(employee.fullName || '');
  const [age, setAge] = useState(employee.age ? String(employee.age) : '');
  const [gender, setGender] = useState(employee.gender || '');
  const [mobile, setMobile] = useState(employee.mobile || '');
  const [department, setDepartment] = useState(employee.department || '');
  const [designation, setDesignation] = useState(employee.designation || '');
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateEmployeeByCeo(actor, employee.uid, {
        fullName: fullName.trim(),
        age: age ? Number(age) : null,
        gender,
        mobile: mobile.trim(),
        department: department.trim(),
        designation: designation.trim(),
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Edit Employee</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <form id="edit-emp-form" onSubmit={handleSave} className={styles.modalBody}>
          <div className={styles.field}>
            <label className={styles.label}>Full name</label>
            <input className={styles.input} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Age</label>
              <input type="number" className={styles.input} value={age} onChange={(e) => setAge(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Gender</label>
              <select className={styles.select} value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Mobile (UPI)</label>
            <input className={styles.input} value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </div>
          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Department</label>
              <input className={styles.input} value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Designation</label>
              <input className={styles.input} value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </div>
          </div>
        </form>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" form="edit-emp-form" className={styles.btnPrimary} disabled={busy}>
            {busy ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};

const EmployeeProfileDrawer: React.FC<{
  employee: EmployeeProfile;
  tasks: TaskItem[];
  submissions: TaskSubmission[];
  onClose: () => void;
  onToggleStatus: () => void;
  onResetAccess: () => void;
  onSoftDelete: () => void;
  onOpenTask: (taskId: string) => void;
  onMessageEmployee: () => void;
  onPaySalary: () => void;
}> = ({ employee, tasks, submissions, onClose, onToggleStatus, onResetAccess, onSoftDelete, onOpenTask, onMessageEmployee, onPaySalary }) => (
  <div className={styles.drawerOverlay} onClick={onClose}>
    <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
      <div className={styles.modalHeader}>
        <h2 className={styles.modalTitle}>Employee Profile</h2>
        <button type="button" className={styles.btnGhost} onClick={onClose}>
          <IconX size={18} />
        </button>
      </div>
      <div className={styles.modalBody}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {employee.photoURL ? (
            <img src={employee.photoURL} alt={employee.fullName} className={`${styles.avatar} ${styles.avatarLg}`} />
          ) : (
            <div className={`${styles.avatar} ${styles.avatarLg}`}>
              {(employee.fullName || employee.email).slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{employee.fullName}</div>
            <div className={styles.helperText}>{employee.email}</div>
            <div className={styles.helperText}>{employee.employeeId} · {employee.status}</div>
          </div>
        </div>

        <div className={styles.detailGrid}>
          <div>
            <div className={styles.detailLabel}>Mobile (UPI)</div>
            <div className={styles.detailValue}>{employee.mobile || '—'}</div>
          </div>
          <div>
            <div className={styles.detailLabel}>Age / Gender</div>
            <div className={styles.detailValue}>{employee.age ?? '—'} · {employee.gender || '—'}</div>
          </div>
          <div>
            <div className={styles.detailLabel}>Department</div>
            <div className={styles.detailValue}>{employee.department || '—'}</div>
          </div>
          <div>
            <div className={styles.detailLabel}>Designation</div>
            <div className={styles.detailValue}>{employee.designation || '—'}</div>
          </div>
        </div>

        {!employee.isDeleted && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className={styles.btnPrimary} onClick={onPaySalary}>
              PAY SALARY
            </button>
            <button type="button" className={styles.btnDark} onClick={onMessageEmployee}>
              Message Employee
            </button>
            <button type="button" className={styles.btnSecondary} onClick={onToggleStatus}>
              {employee.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
            </button>
            <button type="button" className={styles.btnSecondary} onClick={onResetAccess}>
              Reset Access
            </button>
            <button type="button" className={styles.btnDangerOutline} onClick={onSoftDelete}>
              Soft Delete
            </button>
          </div>
        )}

        <div>
          <h3 className={styles.sectionTitle} style={{ marginBottom: 8 }}>Task History ({tasks.length})</h3>
          {tasks.length === 0 ? (
            <div className={styles.emptyState}>No tasks assigned yet.</div>
          ) : (
            <div className={styles.listStack}>
              {tasks.map((t) => (
                <button key={t.id} type="button" className={styles.taskRow} onClick={() => onOpenTask(t.id)}>
                  <div>
                    <div className={styles.taskRowTitle}>{t.title}</div>
                    <div className={styles.taskRowMeta}>Due {formatDateTime(t.deadline)}</div>
                  </div>
                  <TaskStatusBadge status={t.status} overdue={isTaskOverdue(t)} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className={styles.sectionTitle} style={{ marginBottom: 8 }}>Submissions & Proofs ({submissions.length})</h3>
          {submissions.length === 0 ? (
            <div className={styles.emptyState}>No submissions yet.</div>
          ) : (
            <div className={styles.listStack}>
              {submissions.map((s) => (
                <div key={s.id} className={styles.panel} style={{ padding: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{s.completedTitle}</div>
                  <div className={styles.helperText}>
                    Task: {s.taskTitle} · {formatDateTime(s.submittedAt)} · {s.attachments?.length || 0} attachment(s)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={styles.modalFooter}>
        <button type="button" className={styles.btnDark} onClick={onClose}>Close</button>
      </div>
    </div>
  </div>
);

const EventFormModal: React.FC<{
  actor: { uid: string; name: string };
  employees: EmployeeProfile[];
  existingEvent: OrgEvent | null;
  onClose: () => void;
}> = ({ actor, employees, existingEvent, onClose }) => {
  const [title, setTitle] = useState(existingEvent?.title || '');
  const [description, setDescription] = useState(existingEvent?.description || '');
  const [date, setDate] = useState(existingEvent?.date || todayIsoDate());
  const [startTime, setStartTime] = useState(existingEvent?.startTime || '10:00');
  const [endTime, setEndTime] = useState(existingEvent?.endTime || '11:00');
  const [venueOrLink, setVenueOrLink] = useState(existingEvent?.venueOrLink || '');
  const [audienceType, setAudienceType] = useState<'all' | 'selected'>(existingEvent?.audienceType || 'all');
  const [targetEmployeeIds, setTargetEmployeeIds] = useState<string[]>(existingEvent?.targetEmployeeIds || []);
  const [busy, setBusy] = useState(false);

  const toggleEmp = (uid: string) => {
    setTargetEmployeeIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveOrgEvent(
        actor,
        {
          title: title.trim(),
          description: description.trim(),
          date,
          startTime,
          endTime,
          venueOrLink: venueOrLink.trim(),
          audienceType,
          targetEmployeeIds: audienceType === 'all' ? [] : targetEmployeeIds,
        },
        existingEvent?.id
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>{existingEvent ? 'Edit Event' : 'Create Event'}</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <form id="event-form" onSubmit={handleSave} className={styles.modalBody}>
          <div className={styles.field}>
            <label className={styles.label}>Event title <span className={styles.requiredMark}>*</span></label>
            <input className={styles.input} value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Description</label>
            <textarea className={styles.textarea} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Date <span className={styles.requiredMark}>*</span></label>
              <input type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Venue or meeting link</label>
              <input className={styles.input} value={venueOrLink} onChange={(e) => setVenueOrLink(e.target.value)} placeholder="Studio HQ or https://meet..." />
            </div>
          </div>
          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Start time</label>
              <input type="time" className={styles.input} value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>End time</label>
              <input type="time" className={styles.input} value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Target audience</label>
            <select
              className={styles.select}
              value={audienceType}
              onChange={(e) => setAudienceType(e.target.value as 'all' | 'selected')}
            >
              <option value="all">All Employees</option>
              <option value="selected">Selected Employees</option>
            </select>
          </div>
          {audienceType === 'selected' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 6, padding: 10 }}>
              {employees.map((emp) => (
                <label key={emp.uid} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={targetEmployeeIds.includes(emp.uid)}
                    onChange={() => toggleEmp(emp.uid)}
                  />
                  <span>{emp.fullName} ({emp.employeeId})</span>
                </label>
              ))}
            </div>
          )}
        </form>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" form="event-form" className={styles.btnPrimary} disabled={busy}>
            {busy ? 'Saving...' : existingEvent ? 'Save Event' : 'Create Event'}
          </button>
        </div>
      </div>
    </div>
  );
};
