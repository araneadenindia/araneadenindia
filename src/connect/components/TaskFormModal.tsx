import React, { useEffect, useState } from 'react';
import styles from '../connect.module.css';
import {
  DelayPenaltyTier,
  EmployeeProfile,
  ServiceCategoryId,
  ServicePricing,
  TaskChecklistItem,
  TaskItem,
  TaskPriority,
  UploadProgressItem,
} from '../types';
import { SERVICE_CATEGORIES, getServiceConfig } from '../serviceConfigs';
import { createTask, subscribeServicePricing, todayIsoDate, updateTaskByCeo } from '../dataService';
import { FileUploader } from './FileUploader';
import { IconPlus, IconX } from './Icons';

interface TaskFormModalProps {
  actor: { uid: string; name: string };
  employees: EmployeeProfile[];
  existingTask?: TaskItem | null;
  onClose: () => void;
  onSaved?: (taskId: string) => void;
}

function toDatetimeLocal(value: string | undefined): string {
  if (!value) {
    const d = new Date(Date.now() + 2 * 86400 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
}

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  actor,
  employees,
  existingTask,
  onClose,
  onSaved,
}) => {
  const activeEmployees = employees.filter((e) => e.status === 'active' && !e.isDeleted);

  const [title, setTitle] = useState(existingTask?.title || '');
  const [description, setDescription] = useState(existingTask?.description || '');
  const [assignedTo, setAssignedTo] = useState(existingTask?.assignedTo || activeEmployees[0]?.uid || '');
  const [serviceCategory, setServiceCategory] = useState<ServiceCategoryId>(
    existingTask?.serviceCategory || 'web_development'
  );
  const [serviceFields, setServiceFields] = useState<Record<string, string>>(
    existingTask?.serviceFields || {}
  );
  const [priority, setPriority] = useState<TaskPriority>(existingTask?.priority || 'medium');
  const [startDate, setStartDate] = useState(existingTask?.startDate || todayIsoDate());
  const [deadline, setDeadline] = useState(toDatetimeLocal(existingTask?.deadline));
  const [instructions, setInstructions] = useState(existingTask?.instructions || '');
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Pricing, priced checklist sub-tasks, and delay cut rules
  const [pricingMap, setPricingMap] = useState<Record<string, ServicePricing>>({});
  const [taskPrice, setTaskPrice] = useState(existingTask?.taskPrice ? String(existingTask.taskPrice) : '');
  const [delayCutPct, setDelayCutPct] = useState(String(existingTask?.delayPenaltyPercent ?? 10));
  const [graceMinutes, setGraceMinutes] = useState(String(existingTask?.delayGraceMinutes ?? 0));
  const [delayTiers, setDelayTiers] = useState<DelayPenaltyTier[]>(
    existingTask?.delayTiers?.length
      ? existingTask.delayTiers
      : [
          { afterPercent: 0, penaltyPercent: 10 },
          { afterPercent: 25, penaltyPercent: 20 },
          { afterPercent: 50, penaltyPercent: 35 },
        ]
  );
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>(existingTask?.checklist || []);
  const [newChkTitle, setNewChkTitle] = useState('');
  const [newChkCost, setNewChkCost] = useState('');
  const [defaultsAppliedFor, setDefaultsAppliedFor] = useState<string | null>(existingTask ? 'existing' : null);

  useEffect(() => {
    return subscribeServicePricing((map) => setPricingMap(map));
  }, []);

  useEffect(() => {
    if (defaultsAppliedFor === 'existing' || defaultsAppliedFor === serviceCategory) return;
    const svcPricing = pricingMap[serviceCategory];
    if (!svcPricing) return;
    setTaskPrice(svcPricing.basePrice > 0 ? String(svcPricing.basePrice) : '');
    setDelayCutPct(String(svcPricing.defaultDelayPenaltyPercent ?? 10));
    setGraceMinutes(String(svcPricing.delayGraceMinutes ?? 0));
    if (svcPricing.delayTiers?.length) setDelayTiers(svcPricing.delayTiers);
    if (svcPricing.defaultChecklist?.length) {
      setChecklist(
        svcPricing.defaultChecklist.map((c) => ({
          id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title: c.title,
          cost: c.cost,
          completed: false,
        }))
      );
    }
    setDefaultsAppliedFor(serviceCategory);
  }, [serviceCategory, pricingMap, defaultsAppliedFor]);

  const checklistTotal = checklist.reduce((s, c) => s + (Number(c.cost) || 0), 0);
  const basePriceNum = Number(taskPrice) || 0;
  const totalTaskValue = basePriceNum + checklistTotal;

  const serviceCfg = getServiceConfig(serviceCategory);
  const hasUploading = uploads.some((u) => u.status === 'uploading');

  const handleFieldChange = (key: string, val: string) => {
    setServiceFields((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Task title is required.');
    if (!assignedTo) return setError('Please select an employee.');
    if (!deadline) return setError('Deadline date & time is required.');
    if (hasUploading) return setError('Please wait for reference attachments to finish uploading.');

    const targetEmp = employees.find((emp) => emp.uid === assignedTo);
    const assignedToName = targetEmp?.fullName || existingTask?.assignedToName || 'Employee';
    const assignedToEmployeeId = targetEmp?.employeeId || existingTask?.assignedToEmployeeId || '';
    const deadlineIso = new Date(deadline).toISOString();

    const newAttachments = uploads
      .filter((u) => u.status === 'done' && u.uploaded)
      .map((u) => u.uploaded!);

    setBusy(true);
    try {
      if (existingTask) {
        const mergedRefs = [...(existingTask.referenceAttachments || []), ...newAttachments];
        const changes: string[] = [];
        if (existingTask.assignedTo !== assignedTo) changes.push(`reassigned to ${assignedToName}`);
        if (existingTask.deadline !== deadlineIso) changes.push('updated deadline');
        if (existingTask.priority !== priority) changes.push(`priority → ${priority}`);
        if (existingTask.title !== title.trim()) changes.push('updated title');
        const note = changes.length > 0 ? `CEO updated task: ${changes.join(', ')}.` : 'CEO edited task details.';

        await updateTaskByCeo(
          actor,
          existingTask.id,
          {
            title: title.trim(),
            description: description.trim(),
            assignedTo,
            assignedToName,
            assignedToEmployeeId,
            serviceCategory,
            serviceFields,
            priority,
            startDate,
            deadline: deadlineIso,
            instructions: instructions.trim(),
            referenceAttachments: mergedRefs,
            taskPrice: basePriceNum,
            currency: 'INR',
            checklist,
            checklistTotal,
            totalTaskValue,
            delayPenaltyPercent: Math.min(100, Math.max(0, Number(delayCutPct) || 0)),
            delayGraceMinutes: Math.min(10080, Math.max(0, Math.round(Number(graceMinutes) || 0))),
            delayTiers,
          },
          existingTask.assignedTo !== assignedTo ? 'task_reassigned' : 'task_updated',
          note
        );
        onSaved?.(existingTask.id);
      } else {
        const taskId = await createTask(actor, {
          title: title.trim(),
          description: description.trim(),
          assignedTo,
          assignedToName,
          assignedToEmployeeId,
          serviceCategory,
          serviceFields,
          priority,
          startDate,
          deadline: deadlineIso,
          instructions: instructions.trim(),
          referenceAttachments: newAttachments,
          taskPrice: basePriceNum,
          checklist,
          delayPenaltyPercent: Math.min(100, Math.max(0, Number(delayCutPct) || 0)),
          delayGraceMinutes: Math.min(10080, Math.max(0, Math.round(Number(graceMinutes) || 0))),
          delayTiers,
        });
        onSaved?.(taskId);
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save task.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>{existingTask ? 'Edit / Reassign Task' : 'Assign New Task'}</h2>
          <button type="button" className={styles.btnGhost} onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalBody}>
          {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}

          <div className={styles.field}>
            <label className={styles.label}>
              Task title <span className={styles.requiredMark}>*</span>
            </label>
            <input
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Build Aranea Client Landing Page"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Description</label>
            <textarea
              className={styles.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Clear scope, deliverables, and acceptance expectations..."
            />
          </div>

          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>
                Assign to employee <span className={styles.requiredMark}>*</span>
              </label>
              <select
                className={styles.select}
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                required
              >
                <option value="">Select employee</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.uid} value={emp.uid}>
                    {emp.fullName} ({emp.employeeId})
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>
                Service category <span className={styles.requiredMark}>*</span>
              </label>
              <select
                className={styles.select}
                value={serviceCategory}
                onChange={(e) => {
                  setServiceCategory(e.target.value as ServiceCategoryId);
                  setServiceFields({});
                }}
              >
                {SERVICE_CATEGORIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dynamic configurable service-specific fields */}
          <div className={styles.serviceFieldsBox}>
            <div>
              <div className={styles.detailLabel}>{serviceCfg.label} Fields</div>
              <div className={styles.helperText}>{serviceCfg.description}</div>
            </div>
            {serviceCfg.fields.map((field) => (
              <div key={field.key} className={styles.field}>
                <label className={styles.label}>
                  {field.label} {field.required && <span className={styles.requiredMark}>*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    className={styles.textarea}
                    style={{ minHeight: 68 }}
                    value={serviceFields[field.key] || ''}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    required={field.required}
                  />
                ) : field.type === 'select' ? (
                  <select
                    className={styles.select}
                    value={serviceFields[field.key] || ''}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    required={field.required}
                  >
                    <option value="">Select {field.label.toLowerCase()}</option>
                    {(field.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type}
                    className={styles.input}
                    value={serviceFields[field.key] || ''}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    required={field.required}
                  />
                )}
              </div>
            ))}
          </div>

          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Priority</label>
              <select
                className={styles.select}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Start / Assignment date</label>
              <input
                type="date"
                className={styles.input}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>
              Deadline date & time <span className={styles.requiredMark}>*</span>
            </label>
            <input
              type="datetime-local"
              className={styles.input}
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />
          </div>

          <div className={styles.field}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className={styles.label} style={{ margin: 0 }}>
                Checklist Sub-Tasks (each with cost ₹)
              </label>
              <strong style={{ color: '#df2531', fontSize: 13 }}>
                Total ₹{totalTaskValue.toLocaleString('en-IN')}
              </strong>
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
                  border: '1px solid rgba(0,0,0,0.08)',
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
                value={newChkTitle}
                onChange={(e) => setNewChkTitle(e.target.value)}
                style={{ flex: 2 }}
              />
              <input
                type="number"
                min={0}
                className={styles.input}
                placeholder="Cost ₹"
                value={newChkCost}
                onChange={(e) => setNewChkCost(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className={styles.btnDark}
                onClick={() => {
                  if (!newChkTitle.trim()) return;
                  setChecklist((prev) => [
                    ...prev,
                    {
                      id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                      title: newChkTitle.trim(),
                      cost: Math.max(0, Number(newChkCost) || 0),
                      completed: false,
                    },
                  ]);
                  setNewChkTitle('');
                  setNewChkCost('');
                }}
              >
                <IconPlus size={14} /> Add
              </button>
            </div>
          </div>

          <div className={styles.formGrid2}>
            <div className={styles.field}>
              <label className={styles.label}>Base Price per Task (₹)</label>
              <input
                type="number"
                min={0}
                className={styles.input}
                value={taskPrice}
                onChange={(e) => setTaskPrice(e.target.value)}
                placeholder="e.g. 2500"
              />
            </div>
            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.label}>Delay Cut %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={styles.input}
                  value={delayCutPct}
                  onChange={(e) => setDelayCutPct(e.target.value)}
                />
              </div>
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
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Additional instructions (optional)</label>
            <textarea
              className={styles.textarea}
              style={{ minHeight: 68 }}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Special guidelines, client notes, tone, or review checkpoints..."
            />
          </div>

          <FileUploader
            label="Reference attachments (optional)"
            folder="aranea-connect/task-references"
            storagePath={`connect/tasks/${existingTask?.id || 'draft'}/references`}
            items={uploads}
            onChange={setUploads}
          />
        </form>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.btnSecondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.btnPrimary}
            disabled={busy || hasUploading}
            onClick={(e) => handleSubmit(e as any)}
          >
            {busy ? 'Saving...' : existingTask ? 'Save Changes' : 'Assign Task'}
          </button>
        </div>
      </div>
    </div>
  );
};
