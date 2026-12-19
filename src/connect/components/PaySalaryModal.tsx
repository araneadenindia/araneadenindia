import React, { useEffect, useState } from 'react';
import styles from '../connect.module.css';
import { EmployeeProfile, PaymentRecord, PaymentType, UpiAppOption } from '../types';
import {
  buildDefaultPaymentTitle,
  buildUpiDeepLink,
  confirmPaymentOutcome,
  fetchEmployeePaymentDetails,
  formatInr,
  initiatePendingPayment,
  PAYMENT_TYPE_LABELS,
  UPI_APP_LABELS,
} from '../paymentService';
import { todayIsoDate } from '../dataService';
import { IconX } from './Icons';

interface PaySalaryModalProps {
  actor: { uid: string; name: string };
  employee: EmployeeProfile;
  existingPendingPayment?: PaymentRecord | null;
  onClose: () => void;
}

export const PaySalaryModal: React.FC<PaySalaryModalProps> = ({
  actor,
  employee,
  existingPendingPayment,
  onClose,
}) => {
  const [step, setStep] = useState<'form' | 'confirm'>(existingPendingPayment ? 'confirm' : 'form');
  const [upiId, setUpiId] = useState(existingPendingPayment?.employeeUpiId || '');
  const [amount, setAmount] = useState(existingPendingPayment ? String(existingPendingPayment.amount) : '');
  const [paymentType, setPaymentType] = useState<PaymentType>(existingPendingPayment?.paymentType || 'salary');
  const [paymentDate, setPaymentDate] = useState(existingPendingPayment?.paymentDate || todayIsoDate());
  const [title, setTitle] = useState(
    existingPendingPayment?.title || buildDefaultPaymentTitle('salary', todayIsoDate())
  );
  const [description, setDescription] = useState(
    existingPendingPayment?.description || 'Monthly salary payment.'
  );
  const [upiApp, setUpiApp] = useState<UpiAppOption>(
    (existingPendingPayment?.upiApp as UpiAppOption) || 'default'
  );
  const [pendingRecord, setPendingRecord] = useState<PaymentRecord | null>(existingPendingPayment || null);
  const [upiRefId, setUpiRefId] = useState('');
  const [launchedLink, setLaunchedLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (existingPendingPayment) return;
    fetchEmployeePaymentDetails(employee.uid)
      .then((d) => {
        if (d?.upiId) setUpiId(d.upiId);
      })
      .catch(() => {});
  }, [employee.uid, existingPendingPayment]);

  const handleTypeOrDateChange = (nextType: PaymentType, nextDate: string) => {
    setPaymentType(nextType);
    setPaymentDate(nextDate);
    setTitle(buildDefaultPaymentTitle(nextType, nextDate));
  };

  const handleLaunchUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return setError('Enter a valid amount greater than ₹0.');
    }
    if (!title.trim()) return setError('Payment title is required.');
    if (!upiId.trim() && !employee.mobile) {
      return setError('Employee has no UPI ID or mobile number on file. Please update their payment details first.');
    }

    setBusy(true);
    try {
      const idempotencyKey = `${employee.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const paymentId = await initiatePendingPayment(actor, {
        employeeUid: employee.uid,
        employeeId: employee.employeeId,
        employeeName: employee.fullName,
        employeeMobile: employee.mobile || '',
        employeeUpiId: upiId.trim(),
        amount: numAmount,
        paymentType,
        title: title.trim(),
        description: description.trim(),
        paymentDate,
        upiApp,
        idempotencyKey,
      });

      const deepLink = buildUpiDeepLink({
        upiId: upiId.trim(),
        mobile: employee.mobile,
        payeeName: employee.fullName,
        amount: numAmount,
        note: title.trim(),
        app: upiApp,
      });

      setLaunchedLink(deepLink);
      setPendingRecord({
        id: paymentId,
        employeeUid: employee.uid,
        employeeId: employee.employeeId,
        employeeName: employee.fullName,
        employeeMobile: employee.mobile || '',
        employeeUpiId: upiId.trim(),
        amount: numAmount,
        currency: 'INR',
        paymentType,
        title: title.trim(),
        description: description.trim(),
        paymentDate,
        upiApp,
        status: 'pending',
        authorizedBy: actor.uid,
        authorizedByName: actor.name,
      });
      setStep('confirm');

      // Launch UPI deep link intent (does NOT mark payment as Paid!)
      window.location.href = deepLink;
    } catch (err: any) {
      setError(err?.message || 'Could not initiate payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (outcome: 'paid' | 'failed' | 'cancelled') => {
    if (!pendingRecord) return;
    setError('');
    setBusy(true);
    try {
      await confirmPaymentOutcome(actor, pendingRecord, outcome, upiRefId);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not update payment status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>
            {step === 'form' ? 'Pay Salary / UPI Transfer' : 'Confirm Payment Status'}
          </h2>
          <button type="button" className={styles.btnGhost} onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        {step === 'form' ? (
          <form id="pay-salary-form" onSubmit={handleLaunchUpi} className={styles.modalBody}>
            {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}

            <div className={styles.detailGrid}>
              <div>
                <div className={styles.detailLabel}>Employee</div>
                <div className={styles.detailValue}>{employee.fullName} ({employee.employeeId})</div>
              </div>
              <div>
                <div className={styles.detailLabel}>Mobile Number</div>
                <div className={styles.detailValue}>{employee.mobile || '—'}</div>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>UPI ID (optional if mobile is linked)</label>
              <input
                className={styles.input}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@okhdfcbank / mobile@ybl"
              />
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.label}>
                  Amount (INR) <span className={styles.requiredMark}>*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className={styles.input}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="15000"
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Payment type</label>
                <select
                  className={styles.select}
                  value={paymentType}
                  onChange={(e) => handleTypeOrDateChange(e.target.value as PaymentType, paymentDate)}
                >
                  {Object.entries(PAYMENT_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.label}>Payment date</label>
                <input
                  type="date"
                  className={styles.input}
                  value={paymentDate}
                  onChange={(e) => handleTypeOrDateChange(paymentType, e.target.value)}
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Open UPI app</label>
                <select
                  className={styles.select}
                  value={upiApp}
                  onChange={(e) => setUpiApp(e.target.value as UpiAppOption)}
                >
                  {Object.entries(UPI_APP_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>
                Payment title <span className={styles.requiredMark}>*</span>
              </label>
              <input
                className={styles.input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Description</label>
              <textarea
                className={styles.textarea}
                style={{ minHeight: 70 }}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className={`${styles.alert} ${styles.alertWarning}`}>
              This opens your chosen UPI app to complete the transfer. The transaction is saved as <strong>Pending</strong> until you explicitly confirm whether it succeeded.
            </div>
          </form>
        ) : (
          <div className={styles.modalBody}>
            {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}

            <div className={`${styles.alert} ${styles.alertInfo}`}>
              <strong>Payment awaiting verification.</strong> Returning from a UPI app does <em>not</em> automatically confirm payment. Please verify the transfer in your UPI app and choose the outcome below.
            </div>

            {pendingRecord && (
              <div className={styles.detailGrid}>
                <div>
                  <div className={styles.detailLabel}>Employee</div>
                  <div className={styles.detailValue}>{pendingRecord.employeeName}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Amount</div>
                  <div className={styles.detailValue} style={{ fontSize: 16, fontWeight: 700 }}>
                    {formatInr(pendingRecord.amount)}
                  </div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Title</div>
                  <div className={styles.detailValue}>{pendingRecord.title}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>UPI App</div>
                  <div className={styles.detailValue}>
                    {UPI_APP_LABELS[pendingRecord.upiApp as UpiAppOption] || pendingRecord.upiApp}
                  </div>
                </div>
              </div>
            )}

            <div className={styles.field}>
              <label className={styles.label}>UPI Transaction / Reference ID (optional)</label>
              <input
                className={styles.input}
                value={upiRefId}
                onChange={(e) => setUpiRefId(e.target.value)}
                placeholder="e.g. 435412897654"
              />
            </div>

            {launchedLink && (
              <a href={launchedLink} className={styles.btnSecondary} style={{ textAlign: 'center' }}>
                Re-open UPI App
              </a>
            )}
          </div>
        )}

        <div className={styles.modalFooter}>
          {step === 'form' ? (
            <>
              <button type="button" className={styles.btnSecondary} onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="submit" form="pay-salary-form" className={styles.btnPrimary} disabled={busy}>
                {busy ? 'Opening UPI...' : 'Open UPI App & Proceed'}
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%', justifyContent: 'flex-end' }}>
              <button type="button" className={styles.btnSecondary} disabled={busy} onClick={() => handleConfirm('cancelled')}>
                Cancel Payment
              </button>
              <button type="button" className={styles.btnDangerOutline} disabled={busy} onClick={() => handleConfirm('failed')}>
                Mark Failed
              </button>
              <button type="button" className={styles.btnPrimary} disabled={busy} onClick={() => handleConfirm('paid')}>
                {busy ? 'Saving...' : 'Confirm Paid'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
