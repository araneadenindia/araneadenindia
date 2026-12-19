import React, { useMemo, useState } from 'react';
import styles from '../connect.module.css';
import { EmployeeProfile, PaymentAdjustment, PaymentRecord, UserRole } from '../types';
import {
  createPaymentAdjustment,
  exportPaymentsCsv,
  formatInr,
  PAYMENT_TYPE_LABELS,
} from '../paymentService';
import { formatDateTime } from '../dataService';
import { PaySalaryModal } from '../components/PaySalaryModal';
import { IconPlus, IconX } from '../components/Icons';

interface PaymentsViewProps {
  role: UserRole;
  actor: { uid: string; name: string };
  payments: PaymentRecord[];
  adjustments: PaymentAdjustment[];
  employees?: EmployeeProfile[];
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  role,
  actor,
  payments,
  adjustments,
  employees = [],
}) => {
  const [search, setSearch] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [payPickerOpen, setPayPickerOpen] = useState(false);
  const [selectedEmpForPay, setSelectedEmpForPay] = useState<EmployeeProfile | null>(null);
  const [pendingToConfirm, setPendingToConfirm] = useState<PaymentRecord | null>(null);
  const [adjustingPayment, setAdjustingPayment] = useState<PaymentRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (q && !p.employeeName.toLowerCase().includes(q) && !p.employeeId.toLowerCase().includes(q) && !p.title.toLowerCase().includes(q)) {
        return false;
      }
      if (filterMonth && !(p.paymentDate || '').startsWith(filterMonth)) return false;
      if (filterType && p.paymentType !== filterType) return false;
      if (filterStatus && p.status !== filterStatus) return false;
      return true;
    });
  }, [payments, search, filterMonth, filterType, filterStatus]);

  const totals = useMemo(() => {
    const paidBase = filtered
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const paidAdj = adjustments
      .filter((a) => filtered.some((p) => p.id === a.paymentId))
      .reduce((sum, a) => sum + Number(a.adjustmentAmount || 0), 0);
    const pendingCount = filtered.filter((p) => p.status === 'pending').length;
    const paidCount = filtered.filter((p) => p.status === 'paid').length;
    return { totalPaid: paidBase + paidAdj, pendingCount, paidCount };
  }, [filtered, adjustments]);

  const statusBadgeClass = (status: PaymentRecord['status']) => {
    if (status === 'paid') return styles.badgeSubmitted;
    if (status === 'pending') return styles.badgeProgress;
    if (status === 'failed') return styles.badgeOverdue;
    return styles.badgeCancelled;
  };

  return (
    <>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>
            {role === 'ceo' ? 'Salary & Payments' : 'My Payments'}
          </h2>
          <p className={styles.pageSubtitle}>
            {role === 'ceo'
              ? 'Manage UPI salary payouts, confirm transactions explicitly, and export reports.'
              : 'Read-only record of verified salary, bonus, and reimbursement payments.'}
          </p>
        </div>

        {role === 'ceo' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className={styles.btnSecondary} onClick={() => exportPaymentsCsv(filtered)}>
              Export CSV
            </button>
            <button type="button" className={styles.btnPrimary} onClick={() => setPayPickerOpen(true)}>
              <IconPlus size={14} /> Pay Salary
            </button>
          </div>
        )}
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statItem}>
          <div className={styles.statLabel}>
            {role === 'ceo' ? 'Total Confirmed Paid' : 'Total Received'}
          </div>
          <div className={styles.statValue}>{formatInr(totals.totalPaid)}</div>
        </div>
        <div className={styles.statItem}>
          <div className={styles.statLabel}>Paid Transactions</div>
          <div className={styles.statValue}>{totals.paidCount}</div>
        </div>
        {role === 'ceo' && (
          <div className={styles.statItem}>
            <div className={styles.statLabel}>Pending Verification</div>
            <div className={`${styles.statValue} ${totals.pendingCount > 0 ? styles.statValueAlert : ''}`}>
              {totals.pendingCount}
            </div>
          </div>
        )}
      </div>

      {role === 'ceo' && (
        <div className={styles.filterBar}>
          <input
            className={styles.input}
            placeholder="Search employee or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <input
            type="month"
            className={styles.input}
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
          />
          <select className={styles.select} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
            <option value="">All Types</option>
            {Object.entries(PAYMENT_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select className={styles.select} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Date</th>
              {role === 'ceo' && <th>Employee</th>}
              <th>Title & Description</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Reference</th>
              <th>Status</th>
              {role === 'ceo' && <th style={{ textAlign: 'right' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={role === 'ceo' ? 8 : 6} style={{ textAlign: 'center', color: '#71717a', padding: 28 }}>
                  No payment records found.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{p.paymentDate}</td>
                  {role === 'ceo' && (
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.employeeName}</div>
                      <div className={styles.helperText}>{p.employeeId}</div>
                    </td>
                  )}
                  <td>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    {p.description && <div className={styles.helperText}>{p.description}</div>}
                  </td>
                  <td>{PAYMENT_TYPE_LABELS[p.paymentType] || p.paymentType}</td>
                  <td style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatInr(p.amount)}</td>
                  <td className={styles.helperText}>{p.upiRefId || '—'}</td>
                  <td>
                    <span className={`${styles.badge} ${statusBadgeClass(p.status)}`}>
                      {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                    </span>
                  </td>
                  {role === 'ceo' && (
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            className={styles.btnPrimary}
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={() => setPendingToConfirm(p)}
                          >
                            Verify
                          </button>
                        )}
                        {p.status === 'paid' && (
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={() => setAdjustingPayment(p)}
                          >
                            Adjust
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {adjustments.length > 0 && (
        <section className={styles.panel}>
          <h3 className={styles.sectionTitle} style={{ marginBottom: 12 }}>Audited Adjustments</h3>
          <div className={styles.listStack}>
            {adjustments.map((a) => (
              <div key={a.id} className={styles.attachmentItem} style={{ justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                    {a.employeeName} · {a.adjustmentAmount > 0 ? '+' : ''}
                    {formatInr(a.adjustmentAmount)}
                  </div>
                  <div className={styles.helperText}>
                    {a.reason} · by {a.createdByName} ({formatDateTime(a.createdAt)})
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pick employee to pay */}
      {payPickerOpen && (
        <div className={styles.overlay} onClick={() => setPayPickerOpen(false)}>
          <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Select Employee to Pay</h2>
              <button type="button" className={styles.btnGhost} onClick={() => setPayPickerOpen(false)}>
                <IconX size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              {employees.filter((e) => !e.isDeleted).length === 0 ? (
                <div className={styles.emptyState}>No employees available.</div>
              ) : (
                employees
                  .filter((e) => !e.isDeleted)
                  .map((emp) => (
                    <button
                      key={emp.uid}
                      type="button"
                      className={styles.taskRow}
                      onClick={() => {
                        setPayPickerOpen(false);
                        setSelectedEmpForPay(emp);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{emp.fullName}</div>
                        <div className={styles.helperText}>
                          {emp.employeeId} · {emp.mobile || 'No mobile'}
                        </div>
                      </div>
                      <span className={styles.btnPrimary} style={{ padding: '4px 10px', fontSize: 12 }}>
                        Pay
                      </span>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {selectedEmpForPay && (
        <PaySalaryModal
          actor={actor}
          employee={selectedEmpForPay}
          onClose={() => setSelectedEmpForPay(null)}
        />
      )}

      {pendingToConfirm && (
        <PaySalaryModal
          actor={actor}
          employee={{
            uid: pendingToConfirm.employeeUid,
            employeeId: pendingToConfirm.employeeId,
            fullName: pendingToConfirm.employeeName,
            mobile: pendingToConfirm.employeeMobile,
            email: '',
            role: 'employee',
            age: null,
            gender: '',
            photoURL: '',
            status: 'active',
            isDeleted: false,
            onboardingCompleted: true,
          }}
          existingPendingPayment={pendingToConfirm}
          onClose={() => setPendingToConfirm(null)}
        />
      )}

      {adjustingPayment && (
        <AdjustmentModal
          actor={actor}
          payment={adjustingPayment}
          onClose={() => setAdjustingPayment(null)}
        />
      )}
    </>
  );
};

const AdjustmentModal: React.FC<{
  actor: { uid: string; name: string };
  payment: PaymentRecord;
  onClose: () => void;
}> = ({ actor, payment, onClose }) => {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await createPaymentAdjustment(actor, payment, Number(amount), reason);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to record adjustment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Record Payment Adjustment</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <form id="adj-form" onSubmit={handleSubmit} className={styles.modalBody}>
          {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
          <div className={styles.helperText}>
            Original payment: <strong>{payment.title}</strong> ({formatInr(payment.amount)}). Adjustments never overwrite the original record.
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Adjustment Amount (INR, use negative for deduction)</label>
            <input
              type="number"
              step="0.01"
              className={styles.input}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="-500 or 1000"
              required
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Reason <span className={styles.requiredMark}>*</span></label>
            <textarea
              className={styles.textarea}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this adjustment is needed..."
              required
            />
          </div>
        </form>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="adj-form" className={styles.btnPrimary} disabled={busy}>
            {busy ? 'Saving...' : 'Save Adjustment'}
          </button>
        </div>
      </div>
    </div>
  );
};
