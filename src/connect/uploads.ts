import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { connectStorage, connectFunctions } from './firebase';
import { AttachmentItem } from './types';

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function makeId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Uploads a file to Cloudinary (via signed Cloud Function signature) if available,
 * and seamlessly falls back to Firebase Storage with live upload progress reporting.
 * Never exposes CLOUDINARY_API_SECRET in frontend code.
 */
export async function uploadAttachment(options: {
  file: File;
  folder: string;
  storagePath: string;
  onProgress?: (percent: number) => void;
}): Promise<AttachmentItem> {
  const { file, folder, storagePath, onProgress } = options;

  // Attempt signed Cloudinary upload first if Functions are deployed
  if (connectFunctions) {
    try {
      const signFn = httpsCallable<
        { folder: string; resourceType: string },
        { signature: string; timestamp: number; apiKey: string; cloudName: string; folder: string; resourceType: string }
      >(connectFunctions, 'getCloudinaryUploadSignature');

      const resourceType = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : 'auto';

      const sigRes = await signFn({ folder, resourceType });
      const { signature, timestamp, apiKey, cloudName, folder: signedFolder } = sigRes.data;

      if (signature && apiKey && cloudName) {
        const result = await uploadViaCloudinaryXHR({
          file,
          cloudName,
          apiKey,
          signature,
          timestamp,
          folder: signedFolder,
          resourceType,
          onProgress,
        });
        return result;
      }
    } catch {
      // Fall back cleanly to Firebase Storage if Cloud Function isn't deployed or configured yet
    }
  }

  // Fallback: Firebase Storage with real progress tracking
  if (!connectStorage) {
    throw new Error('File storage is not configured. Please enable Firebase Storage or deploy the Cloudinary signing function.');
  }

  const safeName = `${Date.now()}_${sanitizeFileName(file.name)}`;
  const fullPath = `${storagePath}/${safeName}`;
  const fileRef = storageRef(connectStorage, fullPath);

  return new Promise<AttachmentItem>((resolve, reject) => {
    const task = uploadBytesResumable(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        const pct = snapshot.totalBytes > 0
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct);
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve({
            id: makeId(),
            name: file.name,
            url,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            provider: 'firebase_storage',
            uploadedAt: new Date().toISOString(),
          });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

function uploadViaCloudinaryXHR(params: {
  file: File;
  cloudName: string;
  apiKey: string;
  signature: string;
  timestamp: number;
  folder: string;
  resourceType: string;
  onProgress?: (percent: number) => void;
}): Promise<AttachmentItem> {
  return new Promise((resolve, reject) => {
    const { file, cloudName, apiKey, signature, timestamp, folder, resourceType, onProgress } = params;
    const xhr = new XMLHttpRequest();
    const url = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);
    formData.append('folder', folder);

    xhr.open('POST', url, true);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to Cloudinary.'));
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          onProgress?.(100);
          resolve({
            id: makeId(),
            name: file.name,
            url: data.secure_url,
            publicId: data.public_id,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            provider: 'cloudinary',
            uploadedAt: new Date().toISOString(),
          });
        } else {
          reject(new Error(data?.error?.message || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Invalid response from upload server.'));
      }
    };

    xhr.send(formData);
  });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageMime(mimeType: string): boolean {
  return mimeType.startsWith('image/');
}
