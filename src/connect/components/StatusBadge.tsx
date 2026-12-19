import React from 'react';
import styles from '../connect.module.css';
import { TaskPriority, TaskStatus } from '../types';

export const TaskStatusBadge: React.FC<{ status: TaskStatus; overdue?: boolean }> = ({ status, overdue }) => {
  if (overdue && status !== 'submitted' && status !== 'cancelled') {
    return <span className={`${styles.badge} ${styles.badgeOverdue}`}>Overdue</span>;
  }
  switch (status) {
    case 'in_progress':
      return <span className={`${styles.badge} ${styles.badgeProgress}`}>In Progress</span>;
    case 'submitted':
      return <span className={`${styles.badge} ${styles.badgeSubmitted}`}>Submitted</span>;
    case 'cancelled':
      return <span className={`${styles.badge} ${styles.badgeCancelled}`}>Cancelled</span>;
    default:
      return <span className={`${styles.badge} ${styles.badgePending}`}>Pending</span>;
  }
};

export const PriorityBadge: React.FC<{ priority: TaskPriority }> = ({ priority }) => {
  const cls =
    priority === 'urgent'
      ? styles.badgePriorityUrgent
      : priority === 'high'
        ? styles.badgePriorityHigh
        : priority === 'medium'
          ? styles.badgePriorityMedium
          : styles.badgePriorityLow;
  return (
    <span className={`${styles.badge} ${cls}`}>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </span>
  );
};
