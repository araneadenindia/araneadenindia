import React, { useState } from 'react';
import styles from '../connect.module.css';
import {
  EmployeeProfile,
  ServiceCategoryId,
  TaskItem,
  TaskPriority,
  UploadProgressItem,
} from '../types';
import { SERVICE_CATEGORIES, getServiceConfig } from '../serviceConfigs';
import { createTask, todayIsoDate, updateTaskByCeo } from '../dataService';
import { FileUploader } from './FileUploader';
import { IconX } from './Icons';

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
