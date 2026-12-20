import React, { useEffect, useState } from 'react';
import styles from '../connect.module.css';
import {
  DelayPenaltyTier,
  ServiceCategoryId,
  ServicePricing,
  TaskChecklistItem,
} from '../types';
import { SERVICE_CATEGORIES } from '../serviceConfigs';
import { saveServicePricing, subscribeServicePricing } from '../dataService';
import { IconPlus, IconX } from './Icons';

interface ServicePricingModalProps {
  actorUid: string;
  onClose: () => void;
}

const DEFAULT_TIERS: DelayPenaltyTier[] = [
  { afterPercent: 0, penaltyPercent: 10 },
  { afterPercent: 25, penaltyPercent: 20 },
  { afterPercent: 50, penaltyPercent: 35 },
];

export const ServicePricingModal: React.FC<ServicePricingModalProps> = ({
  actorUid,
  onClose,
}) => {
  const [pricingMap, setPricingMap] = useState<Record<string, ServicePricing>>({});
  const [selectedId, setSelectedId] = useState<ServiceCategoryId>(SERVICE_CATEGORIES[0].id);

  const [basePrice, setBasePrice] = useState('');
  const [graceMinutes, setGraceMinutes] = useState('0');
  const [defaultCut, setDefaultCut] = useState('10');
  const [tiers, setTiers] = useState<DelayPenaltyTier[]>(DEFAULT_TIERS);
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);

  const [newTierAfter, setNewTierAfter] = useState('');
  const [newTierCut, setNewTierCut] = useState('');
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemCost, setNewItemCost] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    return subscribeServicePricing((map) => setPricingMap(map));
  }, []);

  useEffect(() => {
    const existing = pricingMap[selectedId];
    setBasePrice(existing?.basePrice ? String(existing.basePrice) : '');
    setGraceMinutes(String(existing?.delayGraceMinutes ?? 0));
    setDefaultCut(String(existing?.defaultDelayPenaltyPercent ?? 10));
    setTiers(existing?.delayTiers?.length ? existing.delayTiers : DEFAULT_TIERS);
    setChecklist(existing?.defaultChecklist || []);
    setMsg('');
    setErr('');
  }, [selectedId, pricingMap]);

  const svc = SERVICE_CATEGORIES.find((s) => s.id === selectedId) || SERVICE_CATEGORIES[0];
  const chkTotal = checklist.reduce((s, c) => s + (Number(c.cost) || 0), 0);
  const baseNum = Number(basePrice) || 0;
  const totalDemo = baseNum + chkTotal;

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await saveServicePricing(actorUid, {
        serviceId: selectedId,
        label: svc.label,
        basePrice: Math.max(0, Number(basePrice) || 0),
        defaultDelayPenaltyPercent: Math.min(100, Math.max(0, Number(defaultCut) || 0)),
        delayGraceMinutes: Math.min(10080, Math.max(0, Math.round(Number(graceMinutes) || 0))),
        delayTiers: [...tiers].sort((a, b) => a.afterPercent - b.afterPercent),
        defaultChecklist: checklist,
      });
      setMsg(`Saved pricing for ${svc.label}`);
    } catch (e: any) {
      setErr(e?.message || 'Could not save pricing.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Service Pricing">
      <div className={styles.modalCard} style={{ maxWidth: 640 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Service Pricing &amp; Delay Cuts</h2>
            <p className={styles.pageSubtitle} style={{ marginTop: 2 }}>
              Set price per task, priced checklist templates, and delay deduction % per service.
            </p>
          </div>
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className={styles.modalBody} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SERVICE_CATEGORIES.map((s) => {
              const p = pricingMap[s.id]?.basePrice || 0;
              const active = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={active ? styles.btnPrimary : styles.btnGhost}
                  style={{ fontSize: 12, padding: '6px 10px' }}
                >
                  {s.shortLabel}
                  {p > 0 ? ` · ₹${p}` : ''}
                </button>
              );
            })}
          </div>

          {err && <div className={`${styles.alert} ${styles.alertError}`}>{err}</div>}
          {msg && <div className={`${styles.alert} ${styles.alertSuccess}`}>{msg}</div>}

          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Base Price per Task (₹)</label>
              <input
                type="number"
                min={0}
                className={styles.input}
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="e.g. 2500"
              />
            </div>
            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.label}>Grace (min)</label>
                <input
                  type="number"
                  min={0}
                  className={styles.input}
                  value={graceMinutes}
                  onChange={(e) => setGraceMinutes(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Default Cut %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={styles.input}
                  value={defaultCut}
                  onChange={(e) => setDefaultCut(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            <div className={styles.label} style={{ marginBottom: 6 }}>
              Delay Cut Rules (% Delayed → % Deduction)
            </div>
            {tiers.map((t, idx) => (
              <div
                key={`${t.afterPercent}-${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--ad-border, rgba(255,255,255,0.1))',
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <span>
                  Delayed ≥ <strong>{t.afterPercent}%</strong> → <strong>-{t.penaltyPercent}%</strong>
                  {totalDemo > 0 ? ` (₹${Math.round((totalDemo * t.penaltyPercent) / 100)} lost)` : ''}
                </span>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="number"
                className={styles.input}
                placeholder="After % delayed"
                value={newTierAfter}
                onChange={(e) => setNewTierAfter(e.target.value)}
              />
              <input
                type="number"
                className={styles.input}
                placeholder="Cut %"
                value={newTierCut}
                onChange={(e) => setNewTierCut(e.target.value)}
              />
              <button
                type="button"
                className={styles.btnDark}
                onClick={() => {
                  const a = Number(newTierAfter);
                  const c = Number(newTierCut);
                  if (newTierAfter === '' || newTierCut === '' || Number.isNaN(a) || Number.isNaN(c)) return;
                  setTiers((prev) =>
                    [...prev, { afterPercent: Math.max(0, a), penaltyPercent: Math.min(100, Math.max(0, c)) }].sort(
                      (x, y) => x.afterPercent - y.afterPercent
                    )
                  );
                  setNewTierAfter('');
                  setNewTierCut('');
                }}
              >
                <IconPlus size={14} /> Add
              </button>
            </div>
          </div>

          <div>
            <div className={styles.label} style={{ marginBottom: 6 }}>
              Default Checklist Sub-Tasks (auto-loaded on task creation)
            </div>
            {checklist.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--ad-border, rgba(255,255,255,0.1))',
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <span>{item.title}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ color: '#df2531' }}>₹{item.cost}</strong>
                  <button
                    type="button"
                    className={styles.btnGhost}
                    onClick={() => setChecklist((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className={styles.input}
                placeholder="Sub-task title"
                value={newItemTitle}
                onChange={(e) => setNewItemTitle(e.target.value)}
                style={{ flex: 2 }}
              />
              <input
                type="number"
                className={styles.input}
                placeholder="Cost ₹"
                value={newItemCost}
                onChange={(e) => setNewItemCost(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className={styles.btnDark}
                onClick={() => {
                  if (!newItemTitle.trim()) return;
                  setChecklist((prev) => [
                    ...prev,
                    {
                      id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                      title: newItemTitle.trim(),
                      cost: Math.max(0, Number(newItemCost) || 0),
                      completed: false,
                    },
                  ]);
                  setNewItemTitle('');
                  setNewItemCost('');
                }}
              >
                <IconPlus size={14} /> Add
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(223, 37, 49, 0.1)',
              border: '1px solid rgba(223, 37, 49, 0.3)',
              fontWeight: 700,
            }}
          >
            <span>Default Total Task Value</span>
            <span style={{ color: '#df2531', fontSize: 18 }}>₹{totalDemo.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnGhost} onClick={onClose}>
            Close
          </button>
          <button type="button" className={styles.btnPrimary} onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : `Save ${svc.shortLabel} Pricing`}
          </button>
        </div>
      </div>
    </div>
  );
};
