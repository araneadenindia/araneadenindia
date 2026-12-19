import React, { useRef } from 'react';
import styles from '../connect.module.css';
import { AttachmentItem, UploadProgressItem } from '../types';
import { formatFileSize, isImageMime, uploadAttachment } from '../uploads';
import { IconUpload, IconX } from './Icons';

interface FileUploaderProps {
  label?: string;
  folder: string;
  storagePath: string;
  accept?: string;
  multiple?: boolean;
  items: UploadProgressItem[];
  onChange: React.Dispatch<React.SetStateAction<UploadProgressItem[]>>;
  helperText?: string;
}

export const FileUploader: React.FC<FileUploaderProps> = ({
  label = 'Attachments',
  folder,
  storagePath,
  accept = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,video/*',
  multiple = true,
  items,
  onChange,
  helperText = 'Images, PDFs, Office docs, CSV, ZIP, or video up to 25 MB each.',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) {
        const errId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        onChange((prev) => [
          ...prev,
          {
            id: errId,
            file,
            name: file.name,
            size: file.size,
            mimeType: file.type,
            progress: 0,
            status: 'error',
            error: 'File exceeds 25 MB limit.',
          },
        ]);
        continue;
      }

      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = isImageMime(file.type) ? URL.createObjectURL(file) : undefined;

      onChange((prev) => [
        ...prev,
        {
          id,
          file,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          previewUrl,
          progress: 0,
          status: 'uploading',
        },
      ]);

      try {
        const uploaded: AttachmentItem = await uploadAttachment({
          file,
          folder,
          storagePath,
          onProgress: (pct) => {
            onChange((prev) => prev.map((it) => (it.id === id ? { ...it, progress: pct } : it)));
          },
        });

        onChange((prev) =>
          prev.map((it) => (it.id === id ? { ...it, progress: 100, status: 'done', uploaded } : it))
        );
      } catch (err: any) {
        onChange((prev) =>
          prev.map((it) =>
            it.id === id
              ? { ...it, status: 'error', error: err?.message || 'Upload failed.' }
              : it
          )
        );
      }
    }

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const removeItem = (id: string) => {
    onChange((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const extLabel = (name: string) => {
    const parts = name.split('.');
    return (parts.length > 1 ? parts.pop() : 'FILE')?.toUpperCase().slice(0, 4) || 'FILE';
  };

  return (
    <div className={styles.field}>
      <label className={styles.label}>{label}</label>
      <div
        className={styles.dropzone}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          style={{ display: 'none' }}
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#0b0b0c', fontWeight: 600, fontSize: 13 }}>
          <IconUpload size={16} /> Click or drop files to upload
        </div>
        <div className={styles.helperText} style={{ marginTop: 4 }}>{helperText}</div>
      </div>

      {items.length > 0 && (
        <div className={styles.listStack} style={{ marginTop: 8 }}>
          {items.map((item) => (
            <div key={item.id} className={styles.attachmentItem}>
              {item.previewUrl || (item.uploaded && isImageMime(item.uploaded.mimeType)) ? (
                <img
                  src={item.uploaded?.url || item.previewUrl}
                  alt={item.name}
                  className={styles.attachmentThumb}
                />
              ) : (
                <div className={styles.attachmentIcon}>{extLabel(item.name)}</div>
              )}

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.name}
                </div>
                <div className={styles.helperText}>
                  {formatFileSize(item.size)} ·{' '}
                  {item.status === 'uploading' && `Uploading ${item.progress}%`}
                  {item.status === 'done' && <span style={{ color: '#15803d', fontWeight: 600 }}>Uploaded</span>}
                  {item.status === 'error' && <span style={{ color: '#b91c1c', fontWeight: 600 }}>{item.error}</span>}
                </div>
                {item.status === 'uploading' && (
                  <div className={styles.progressTrack}>
                    <div className={styles.progressFill} style={{ width: `${item.progress}%` }} />
                  </div>
                )}
              </div>

              <button
                type="button"
                className={styles.btnGhost}
                aria-label={`Remove ${item.name}`}
                onClick={() => removeItem(item.id)}
              >
                <IconX size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
