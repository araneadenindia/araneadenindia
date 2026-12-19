import React, { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { connectDb } from '../firebase';
import styles from '../connect.module.css';
import { IconX } from './Icons';

interface NotificationPrefs {
  taskAssigned: boolean;
  deadlineReminders: boolean;
  chatMessages: boolean;
  incomingCalls: boolean;
  orgEvents: boolean;
  adminAlerts: boolean; // Always locked true for essential security/admin alerts
}

const DEFAULT_PREFS: NotificationPrefs = {
  taskAssigned: true,
  deadlineReminders: true,
  chatMessages: true,
  incomingCalls: true,
  orgEvents: true,
  adminAlerts: true,
};

export const NotificationPrefsModal: React.FC<{ uid: string; onClose: () => void }> = ({ uid, onClose }) => {
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!connectDb || !uid) return;
    getDoc(doc(connectDb, 'users', uid))
      .then((snap) => {
        const stored = snap.data()?.notificationPrefs;
        if (stored) {
          setPrefs({ ...DEFAULT_PREFS, ...stored, adminAlerts: true });
        }
      })
      .catch(() => {});
  }, [uid]);

  const toggle = (key: keyof NotificationPrefs) => {
    if (key === 'adminAlerts') return;
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    if (!connectDb) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await setDoc(
        doc(connectDb, 'users', uid),
        {
          notificationPrefs: { ...prefs, adminAlerts: true },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSavedMsg('Notification preferences saved.');
    } finally {
      setSaving(false);
    }
  };

  const items: Array<{ key: keyof NotificationPrefs; label: string; desc: string; locked?: boolean }> = [
    { key: 'taskAssigned', label: 'Task assignments & updates', desc: 'New tasks, reassignments, and deadline extensions.' },
    { key: 'deadlineReminders', label: 'Deadline reminders', desc: 'Automated alerts at 24h, 3h, 1h, and due time.' },
    { key: 'chatMessages', label: 'Chat messages', desc: 'Direct and group message notifications.' },
    { key: 'incomingCalls', label: 'Incoming calls', desc: 'Audio and video call alerts.' },
    { key: 'orgEvents', label: 'Organizational events', desc: 'Upcoming meetings and studio announcements.' },
    { key: 'adminAlerts', label: 'Essential administrative alerts', desc: 'Account status, payment confirmations, and security notices (always on).', locked: true },
  ];

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Notification Preferences</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <div className={styles.modalBody}>
          {savedMsg && <div className={`${styles.alert} ${styles.alertSuccess}`}>{savedMsg}</div>}
          <div className={styles.listStack}>
            {items.map((item) => (
              <label
                key={item.key}
                className={styles.attachmentItem}
                style={{ justifyContent: 'space-between', cursor: item.locked ? 'not-allowed' : 'pointer', opacity: item.locked ? 0.8 : 1 }}
              >
                <div style={{ paddingRight: 12 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.label}</div>
                  <div className={styles.helperText}>{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  disabled={item.locked}
                  onChange={() => toggle(item.key)}
                  style={{ width: 17, height: 17, accentColor: '#c81e24' }}
                />
              </label>
            ))}
          </div>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>
            Close
          </button>
          <button type="button" className={styles.btnPrimary} disabled={saving} onClick={handleSave}>
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
};
