import React, { useEffect, useState } from 'react';
import styles from '../connect.module.css';
import { TaskItem, TaskSubmission, UploadProgressItem, UserRole } from '../types';
import { getServiceConfig } from '../serviceConfigs';
import {
  computeTaskPayout,
  fetchSubmissionsForTask,
  formatDateTime,
  isTaskOverdue,
  startTask,
  submitTaskWork,
  toDate,
  updateTaskChecklist,
} from '../dataService';
import { formatFileSize, isImageMime } from '../uploads';
import { PriorityBadge, TaskStatusBadge } from './StatusBadge';
import { FileUploader } from './FileUploader';
import { IconX } from './Icons';

interface TaskDetailDrawerProps {
  task: TaskItem;
  role: UserRole;
  actor: { uid: string; name: string; employeeId?: string };
  onClose: () => void;
  onEditCeo?: (task: TaskItem) => void;
  onCancelCeo?: (task: TaskItem) => void;
  onMessagePeer?: (peer: { uid: string; name: string; role: UserRole }) => void;
}

function formatCountdown(msRemaining: number): string {
  const abs = Math.abs(msRemaining);
  const totalSec = Math.floor(abs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  role,
  actor,
  onClose,
  onEditCeo,
  onCancelCeo,
  onMessagePeer,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  // Submission form state (Employee)
  const [completedTitle, setCompletedTitle] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const serviceConfig = getServiceConfig(task.serviceCategory);
  const deadlineDate = toDate(task.deadline);
  const overdue = isTaskOverdue(task, now);
  const msRemaining = deadlineDate ? deadlineDate.getTime() - now.getTime() : 0;

  // Live 1-second countdown ticker while task is active
  useEffect(() => {
    if (task.status !== 'in_progress' && task.status !== 'pending') return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [task.status]);

  // Load submissions for submitted tasks or CEO inspection
  useEffect(() => {
    let active = true;
    setLoadingSubs(true);
    fetchSubmissionsForTask(task.id)
      .then((list) => {
        if (active) setSubmissions(list);
      })
      .catch(() => {
        if (active) setSubmissions([]);
      })
      .finally(() => {
        if (active) setLoadingSubs(false);
      });
    return () => {
      active = false;
    };
  }, [task.id, task.status, task.latestSubmissionId]);

  const hasUploadingFiles = uploads.some((u) => u.status === 'uploading');
  const hasErroredFiles = uploads.some((u) => u.status === 'error');
  const readyToSubmit =
    completedTitle.trim().length > 0 &&
    workDescription.trim().length > 0 &&
    !hasUploadingFiles &&
    !hasErroredFiles;

  const handleStart = async () => {
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await startTask({ uid: actor.uid, name: actor.name }, task);
      setSuccessMsg('Task started. Your start timestamp has been recorded.');
    } catch (err: any) {
      setError(err?.message || 'Could not start task.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readyToSubmit || task.status !== 'in_progress') return;
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const doneAttachments = uploads
        .filter((u) => u.status === 'done' && u.uploaded)
        .map((u) => u.uploaded!);

      await submitTaskWork({
        actor: {
          uid: actor.uid,
          name: actor.name,
          employeeId: actor.employeeId || 'AD-EMP',
        },
        task,
        completedTitle,
        workDescription,
        attachments: doneAttachments,
      });

      setCompletedTitle('');
      setWorkDescription('');
      setUploads([]);
      setSuccessMsg('Work submitted successfully. The CEO has been notified.');
    } catch (err: any) {
      setError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const filledServiceEntries = serviceConfig.fields
    .map((f) => ({ label: f.label, value: task.serviceFields?.[f.key] || '' }))
    .filter((entry) => entry.value.trim().length > 0);

  return (
    <div className={styles.drawerOverlay} onClick={onClose}>
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
              <TaskStatusBadge status={task.status} overdue={overdue} />
              <PriorityBadge priority={task.priority} />
              <span className={styles.helperText}>{serviceConfig.label}</span>
            </div>
            <h2 className={styles.modalTitle} style={{ wordBreak: 'break-word' }}>
              {task.title}
            </h2>
          </div>
          <button type="button" className={styles.btnGhost} onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
          {successMsg && <div className={`${styles.alert} ${styles.alertSuccess}`}>{successMsg}</div>}

          {/* Live countdown banner for in-progress / overdue tasks */}
          {(task.status === 'in_progress' || (overdue && task.status === 'pending')) && deadlineDate && (
            <div className={`${styles.timerBox} ${overdue ? styles.timerBoxOverdue : ''}`}>
              <div>
                <div className={`${styles.timerLabel} ${overdue ? styles.timerLabelOverdue : ''}`}>
                  {overdue ? 'Overdue — Deadline Passed' : 'Time Remaining Until Deadline'}
                </div>
                <div className={styles.helperText} style={{ marginTop: 2 }}>
                  {task.startedAt ? `Started: ${formatDateTime(task.startedAt)}` : `Deadline: ${formatDateTime(task.deadline)}`}
                </div>
              </div>
              <div className={styles.timerValue} style={{ color: overdue ? '#c81e24' : '#0b0b0c' }}>
                {overdue ? `+${formatCountdown(msRemaining)}` : formatCountdown(msRemaining)}
              </div>
            </div>
          )}

          {/* Core metadata */}
          <div className={styles.detailGrid}>
            <div>
              <div className={styles.detailLabel}>Assigned Employee</div>
              <div className={styles.detailValue}>
                {task.assignedToName} {task.assignedToEmployeeId ? `(${task.assignedToEmployeeId})` : ''}
              </div>
            </div>
            <div>
              <div className={styles.detailLabel}>Assigned Date</div>
              <div className={styles.detailValue}>{task.startDate || formatDateTime(task.createdAt)}</div>
            </div>
            <div>
              <div className={styles.detailLabel}>Deadline</div>
              <div className={styles.detailValue} style={{ color: overdue ? '#c81e24' : undefined }}>
                {formatDateTime(task.deadline)}
              </div>
            </div>
            <div>
              <div className={styles.detailLabel}>Started At</div>
              <div className={styles.detailValue}>{task.startedAt ? formatDateTime(task.startedAt) : 'Not started'}</div>
            </div>
            {task.submittedAt && (
              <div>
                <div className={styles.detailLabel}>Submitted At</div>
                <div className={styles.detailValue}>{formatDateTime(task.submittedAt)}</div>
              </div>
            )}
          </div>

          {/* Earning, Delay Cut Warning & Priced Checklist */}
          {(() => {
            const payout = computeTaskPayout(task, now);
            const checklist = task.checklist || [];
            if (payout.totalValue <= 0 && checklist.length === 0) return null;
            const previewTiers =
              task.delayTiers && task.delayTiers.length > 0
                ? task.delayTiers
                : task.delayPenaltyPercent && task.delayPenaltyPercent > 0
                  ? [{ afterPercent: 0, penaltyPercent: task.delayPenaltyPercent }]
                  : [];
            return (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  border: payout.isDelayed && payout.cutAmount > 0 ? '1px solid #df2531' : '1px solid rgba(223,37,49,0.28)',
                  background: payout.isDelayed && payout.cutAmount > 0 ? 'rgba(223,37,49,0.08)' : 'rgba(24,24,27,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#c81e24' }}>
                    {payout.isDelayed && payout.cutAmount > 0 ? 'CURRENT PAYOUT (DELAYED)' : 'TASK EARNING'}
                  </span>
                  <strong
                    style={{
                      fontSize: 19,
                      color: payout.isDelayed && payout.cutAmount > 0 ? '#c81e24' : '#15803d',
                    }}
                  >
                    ₹{payout.netPayout.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div style={{ fontSize: 12.5, color: '#52525b' }}>
                  Base ₹{payout.basePrice.toLocaleString('en-IN')} + Checklist ₹
                  {payout.checklistTotal.toLocaleString('en-IN')} = ₹
                  {payout.totalValue.toLocaleString('en-IN')}
                </div>
                {payout.isDelayed && payout.cutAmount > 0 ? (
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#b91c1c' }}>
                    Delayed {Math.round(payout.delayPercent)}% past deadline → -{payout.appliedPenaltyPercent}% cut
                    (₹{payout.cutAmount.toLocaleString('en-IN')} lost)
                  </div>
                ) : (
                  previewTiers.length > 0 &&
                  payout.totalValue > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {previewTiers.map((tier, idx) => (
                        <span
                          key={idx}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: 6,
                            background: 'rgba(200,30,36,0.1)',
                            color: '#991b1b',
                          }}
                        >
                          Delay ≥{tier.afterPercent}%: -₹
                          {Math.round((payout.totalValue * tier.penaltyPercent) / 100).toLocaleString('en-IN')} (
                          {tier.penaltyPercent}%)
                        </span>
                      ))}
                    </div>
                  )
                )}

                {checklist.length > 0 && (
                  <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>
                      Checklist Sub-Tasks ({checklist.filter((c) => c.completed).length}/{checklist.length} done)
                    </div>
                    {checklist.map((item, idx) => {
                      const canToggle = role === 'employee' && task.status === 'in_progress';
                      return (
                        <label
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 10,
                            border: '1px solid rgba(0,0,0,0.08)',
                            cursor: canToggle ? 'pointer' : 'default',
                            fontSize: 13,
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(item.completed)}
                              disabled={!canToggle}
                              onChange={async (e) => {
                                const updated = checklist.map((c, i) =>
                                  i === idx
                                    ? {
                                        ...c,
                                        completed: e.target.checked,
                                        completedAt: e.target.checked ? new Date().toISOString() : '',
                                      }
                                    : c
                                );
                                try {
                                  await updateTaskChecklist(task.id, updated);
                                } catch (err: any) {
                                  setError(err?.message || 'Could not update checklist.');
                                }
                              }}
                            />
                            <span style={{ textDecoration: item.completed ? 'line-through' : 'none' }}>
                              {item.title}
                            </span>
                          </span>
                          {item.cost > 0 && (
                            <strong style={{ color: item.completed ? '#15803d' : '#c81e24' }}>
                              ₹{item.cost.toLocaleString('en-IN')}
                            </strong>
                          )}
                        </label>
                      );
                    })}
                    {role === 'employee' && task.status === 'pending' && (
                      <div style={{ fontSize: 11.5, color: '#71717a' }}>
                        Click &quot;Start Task&quot; to check off checklist sub-tasks.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Description */}
          <div>
            <h3 className={styles.sectionTitle} style={{ marginBottom: 6 }}>Description</h3>
            <p style={{ fontSize: 13.5, color: '#27272a', margin: 0, whiteSpace: 'pre-wrap' }}>
              {task.description || 'No description provided.'}
            </p>
          </div>

          {/* CEO Additional Instructions */}
          {task.instructions && (
            <div className={`${styles.alert} ${styles.alertInfo}`}>
              <div className={styles.detailLabel} style={{ marginBottom: 4 }}>CEO Instructions</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{task.instructions}</div>
            </div>
          )}

          {/* Dynamic service-specific fields */}
          {filledServiceEntries.length > 0 && (
            <div>
              <h3 className={styles.sectionTitle} style={{ marginBottom: 8 }}>
                {serviceConfig.label} Specifications
              </h3>
              <div className={styles.detailGrid}>
                {filledServiceEntries.map((entry) => (
                  <div key={entry.label}>
                    <div className={styles.detailLabel}>{entry.label}</div>
                    <div className={styles.detailValue} style={{ whiteSpace: 'pre-wrap' }}>
                      {/^https?:\/\//i.test(entry.value) ? (
                        <a href={entry.value} target="_blank" rel="noreferrer" style={{ color: '#c81e24' }}>
                          {entry.value}
                        </a>
                      ) : (
                        entry.value
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reference attachments */}
          {task.referenceAttachments && task.referenceAttachments.length > 0 && (
            <div>
              <h3 className={styles.sectionTitle} style={{ marginBottom: 8 }}>Reference Attachments</h3>
              <div className={styles.listStack}>
                {task.referenceAttachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.attachmentItem}
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    {isImageMime(att.mimeType) ? (
                      <img src={att.url} alt={att.name} className={styles.attachmentThumb} />
                    ) : (
                      <div className={styles.attachmentIcon}>FILE</div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{att.name}</div>
                      <div className={styles.helperText}>{formatFileSize(att.size)} · Open attachment</div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Employee Primary Action: START TASK */}
          {role === 'employee' && task.status === 'pending' && (
            <div className={styles.panel} style={{ background: '#fafafa', textAlign: 'center' }}>
              <p className={styles.helperText} style={{ margin: '0 0 12px' }}>
                Clicking START TASK records your official start timestamp on the server and starts the deadline countdown.
              </p>
              <button type="button" className={styles.btnPrimary} onClick={handleStart} disabled={busy}>
                {busy ? 'Starting...' : 'START TASK'}
              </button>
            </div>
          )}

          {/* Employee Submission Form (only when task is in_progress) */}
          {role === 'employee' && task.status === 'in_progress' && (
            <form onSubmit={handleSubmit} className={styles.panel} style={{ background: '#fafafa' }}>
              <h3 className={styles.sectionTitle} style={{ marginBottom: 12 }}>Submit Completed Work</h3>
              <div className={styles.formStack}>
                <div className={styles.field}>
                  <label className={styles.label}>
                    Completed work title <span className={styles.requiredMark}>*</span>
                  </label>
                  <input
                    className={styles.input}
                    value={completedTitle}
                    onChange={(e) => setCompletedTitle(e.target.value)}
                    placeholder="e.g. Final Landing Page Build & QA"
                    required
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>
                    Work description <span className={styles.requiredMark}>*</span>
                  </label>
                  <textarea
                    className={styles.textarea}
                    value={workDescription}
                    onChange={(e) => setWorkDescription(e.target.value)}
                    placeholder="Summarize what you completed, key links, and any notes for review..."
                    required
                  />
                </div>

                <FileUploader
                  label="Proof attachments (optional)"
                  folder={`aranea-connect/tasks/${task.id}/${actor.uid}`}
                  storagePath={`connect/tasks/${task.id}/submissions/${actor.uid}`}
                  items={uploads}
                  onChange={setUploads}
                />

                {hasUploadingFiles && (
                  <div className={`${styles.alert} ${styles.alertInfo}`}>
                    Waiting for file uploads to complete before enabling submission...
                  </div>
                )}

                {hasErroredFiles && (
                  <div className={`${styles.alert} ${styles.alertError}`}>
                    Please remove failed uploads before submitting work.
                  </div>
                )}

                {readyToSubmit && (
                  <button type="submit" className={`${styles.btnPrimary} ${styles.btnFull}`} disabled={busy}>
                    {busy ? 'Submitting...' : 'SUBMIT WORK'}
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Submissions History */}
          {(submissions.length > 0 || task.status === 'submitted') && (
            <div>
              <h3 className={styles.sectionTitle} style={{ marginBottom: 8 }}>Submitted Work & Proofs</h3>
              {loadingSubs ? (
                <div className={styles.helperText}>Loading submissions...</div>
              ) : submissions.length === 0 ? (
                <div className={styles.helperText}>Submission recorded.</div>
              ) : (
                <div className={styles.listStack}>
                  {submissions.map((sub) => (
                    <div key={sub.id} className={styles.panel} style={{ padding: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14 }}>{sub.completedTitle}</strong>
                        <span className={styles.helperText}>
                          {formatDateTime(sub.submittedAt)} {sub.isLate ? '· Late' : ''}
                        </span>
                      </div>
                      <p style={{ fontSize: 13, color: '#3f3f46', margin: '6px 0 10px', whiteSpace: 'pre-wrap' }}>
                        {sub.workDescription}
                      </p>
                      {sub.attachments && sub.attachments.length > 0 && (
                        <div className={styles.listStack}>
                          {sub.attachments.map((att) => (
                            <a
                              key={att.id}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.attachmentItem}
                              style={{ textDecoration: 'none', color: 'inherit' }}
                            >
                              {isImageMime(att.mimeType) ? (
                                <img src={att.url} alt={att.name} className={styles.attachmentThumb} />
                              ) : (
                                <div className={styles.attachmentIcon}>FILE</div>
                              )}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 500 }}>{att.name}</div>
                                <div className={styles.helperText}>{formatFileSize(att.size)} · View proof</div>
                              </div>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Audit / Execution History */}
          <div>
            <h3 className={styles.sectionTitle} style={{ marginBottom: 10 }}>Execution History</h3>
            <div className={styles.timeline}>
              {(task.history || [])
                .slice()
                .reverse()
                .map((h, idx) => (
                  <div key={`${h.timestamp}_${idx}`} className={styles.timelineItem}>
                    <span className={styles.timelineDot} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {h.action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </div>
                      {h.note && <div style={{ color: '#52525b', fontSize: 12.5 }}>{h.note}</div>}
                      <div className={styles.timelineMuted}>
                        {h.actorName} ({h.actorRole}) · {formatDateTime(h.timestamp)}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div className={styles.modalFooter}>
          {onMessagePeer && (
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() =>
                onMessagePeer(
                  role === 'employee'
                    ? { uid: task.createdBy, name: task.createdByName || 'CEO', role: 'ceo' }
                    : { uid: task.assignedTo, name: task.assignedToName || 'Employee', role: 'employee' }
                )
              }
            >
              {role === 'employee' ? 'Message Assigner' : 'Message Employee'}
            </button>
          )}
          {role === 'ceo' && task.status !== 'cancelled' && onCancelCeo && (
            <button type="button" className={styles.btnDangerOutline} onClick={() => onCancelCeo(task)}>
              Cancel Task
            </button>
          )}
          {role === 'ceo' && onEditCeo && (
            <button type="button" className={styles.btnSecondary} onClick={() => onEditCeo(task)}>
              Edit / Reassign
            </button>
          )}
          <button type="button" className={styles.btnDark} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
