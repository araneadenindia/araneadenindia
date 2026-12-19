import React, { useState, useRef } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';
import { NotificationItem } from '../types';
import { formatDateTime, markNotificationRead, updateProfilePhoto } from '../dataService';
import { uploadAttachment } from '../uploads';
import { IconBell, IconLogOut, IconMenu, IconX, IconUpload } from './Icons';
import { NotificationPrefsModal } from './NotificationPrefsModal';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface ConnectLayoutProps {
  pageTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  notifications: NotificationItem[];
  onNotificationClick?: (item: NotificationItem) => void;
  children: React.ReactNode;
}

export const ConnectLayout: React.FC<ConnectLayoutProps> = ({
  pageTitle,
  navItems,
  activeTab,
  onSelectTab,
  notifications,
  onNotificationClick,
  children,
}) => {
  const { firebaseUser, account, employee, role, logout, refreshProfile } = useConnectAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const displayName = employee?.fullName || account?.fullName || firebaseUser?.displayName || firebaseUser?.email || 'User';
  const photoURL = employee?.photoURL || account?.photoURL || firebaseUser?.photoURL || '';
  const unreadCount = notifications.filter((n) => !n.read).length;

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const handlePhotoChange = async (file: File | undefined) => {
    if (!file || !firebaseUser || !role) return;
    setPhotoBusy(true);
    setPhotoMsg('');
    try {
      const uploaded = await uploadAttachment({
        file,
        folder: `aranea-connect/avatars/${firebaseUser.uid}`,
        storagePath: `connect/avatars/${firebaseUser.uid}`,
      });
      await updateProfilePhoto(firebaseUser.uid, displayName, role, uploaded.url);
      await refreshProfile();
      setPhotoMsg('Profile picture updated.');
    } catch (err: any) {
      setPhotoMsg(err?.message || 'Failed to update profile picture.');
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className={styles.shell}>
      {sidebarOpen && <div className={styles.sidebarBackdrop} onClick={() => setSidebarOpen(false)} />}

      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.brandRow}>
          <span className={styles.brandMark}>
            A<span className={styles.brandMarkAccent}>D</span>
          </span>
          <div style={{ flex: 1 }}>
            <div className={styles.brandTitle}>Aranea Connect</div>
            <div className={styles.brandSub}>{role === 'ceo' ? 'CEO Console' : 'Employee Portal'}</div>
          </div>
          <button
            type="button"
            className={styles.btnGhost}
            style={{ display: sidebarOpen ? 'inline-flex' : 'none', padding: 4 }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <IconX size={16} />
          </button>
        </div>

        <nav className={styles.navList}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.navBtn} ${activeTab === item.id ? styles.navBtnActive : ''}`}
              onClick={() => {
                onSelectTab(item.id);
                setSidebarOpen(false);
              }}
            >
              {item.icon}
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className={styles.navBadge}>{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <button
            type="button"
            style={{ display: 'flex', alignItems: 'center', gap: 10, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', flex: 1, minWidth: 0, textAlign: 'left' }}
            onClick={() => setProfileOpen(true)}
            title="Profile settings"
          >
            {photoURL ? (
              <img src={photoURL} alt={displayName} className={styles.avatar} />
            ) : (
              <span className={styles.avatar}>{initials}</span>
            )}
            <div className={styles.userMeta}>
              <div className={styles.userName}>{displayName}</div>
              <div className={styles.userRole}>{employee?.employeeId || (role === 'ceo' ? 'Super Admin' : 'Employee')}</div>
            </div>
          </button>
          <button
            type="button"
            className={styles.btnGhost}
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <IconLogOut size={16} />
          </button>
        </div>
      </aside>

      <div className={styles.mainWrap}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.mobileMenuBtn}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <IconMenu size={18} />
            </button>
            <h1 className={styles.topbarTitle}>{pageTitle}</h1>
          </div>

          <div className={styles.topbarRight}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
            >
              <IconBell size={16} />
              {unreadCount > 0 && <span className={styles.notifDot} />}
            </button>

            <button type="button" className={styles.btnSecondary} onClick={() => setProfileOpen(true)}>
              Profile
            </button>
          </div>

          {notifOpen && (
            <div className={styles.notifPanel}>
              <div style={{ padding: '12px 14px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>Notifications ({unreadCount} unread)</strong>
                <button type="button" className={styles.btnGhost} style={{ padding: '2px 6px' }} onClick={() => setNotifOpen(false)}>
                  <IconX size={14} />
                </button>
              </div>
              {notifications.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#71717a', textAlign: 'center' }}>No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`${styles.notifItem} ${!n.read ? styles.notifItemUnread : ''}`}
                    onClick={async () => {
                      if (!n.read) await markNotificationRead(n.id).catch(() => {});
                      onNotificationClick?.(n);
                      setNotifOpen(false);
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0b0b0c' }}>{n.title}</div>
                    <div style={{ fontSize: 12.5, color: '#52525b', marginTop: 2 }}>{n.message}</div>
                    <div style={{ fontSize: 11, color: '#71717a', marginTop: 4 }}>{formatDateTime(n.createdAt)}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </header>

        <main className={styles.content}>{children}</main>
      </div>

      {profileOpen && (
        <div className={styles.overlay} onClick={() => setProfileOpen(false)}>
          <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Your Profile</h2>
              <button type="button" className={styles.btnGhost} onClick={() => setProfileOpen(false)}>
                <IconX size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                {photoURL ? (
                  <img src={photoURL} alt={displayName} className={`${styles.avatar} ${styles.avatarLg}`} />
                ) : (
                  <div className={`${styles.avatar} ${styles.avatarLg}`}>{initials}</div>
                )}
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{displayName}</div>
                  <div className={styles.helperText}>{account?.email}</div>
                  <div className={styles.helperText} style={{ marginTop: 2 }}>
                    {role === 'ceo' ? 'CEO · Super Admin' : `Employee · ${employee?.employeeId || 'ID Pending'}`}
                  </div>
                </div>
              </div>

              {photoMsg && (
                <div className={`${styles.alert} ${photoMsg.includes('updated') ? styles.alertSuccess : styles.alertError}`}>
                  {photoMsg}
                </div>
              )}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => handlePhotoChange(e.target.files?.[0])}
              />
              <button
                type="button"
                className={styles.btnSecondary}
                disabled={photoBusy}
                onClick={() => photoInputRef.current?.click()}
              >
                <IconUpload size={15} /> {photoBusy ? 'Uploading...' : 'Change profile picture'}
              </button>

              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => {
                  setProfileOpen(false);
                  setPrefsOpen(true);
                }}
              >
                Notification Preferences
              </button>

              {employee && (
                <div className={styles.detailGrid}>
                  <div>
                    <div className={styles.detailLabel}>Mobile (UPI)</div>
                    <div className={styles.detailValue}>{employee.mobile || '—'}</div>
                  </div>
                  <div>
                    <div className={styles.detailLabel}>Age / Gender</div>
                    <div className={styles.detailValue}>
                      {employee.age ?? '—'} · {employee.gender || '—'}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnDangerOutline} onClick={logout}>
                <IconLogOut size={14} /> Sign out
              </button>
              <button type="button" className={styles.btnDark} onClick={() => setProfileOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {prefsOpen && firebaseUser && (
        <NotificationPrefsModal uid={firebaseUser.uid} onClose={() => setPrefsOpen(false)} />
      )}
    </div>
  );
};
