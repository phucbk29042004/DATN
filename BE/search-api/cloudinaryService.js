// Cloudinary Service — upload ảnh avatar qua Cloudinary API (cần env CLOUDINARY_*)
/**
 * Cloudinary Image Upload Service (Signed HTTP API v1.1 via Node crypto + fetch)
 * Không hardcode secret: đọc từ process.env.CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET.
 */
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const MAX_BASE64_CHARS = 5 * 1024 * 1024; // ~3.7MB ảnh nhị phân sau encode

export function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

/**
 * Upload ảnh đại diện dạng base64/Data URI lên Cloudinary và trả về secure_url
 * @param {string} imageBase64
 * @param {string} [publicIdPrefix]
 */
export async function uploadAvatarToCloudinary(imageBase64, publicIdPrefix = 'user') {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Chưa cấu hình Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) trong .env');
  }

  const cleanInput = (imageBase64 || '').toString().trim();
  if (!cleanInput) {
    throw new Error('Thiếu dữ liệu ảnh tải lên');
  }
  if (cleanInput.length > MAX_BASE64_CHARS) {
    throw new Error('Kích thước ảnh quá lớn (tối đa khoảng 3.5MB)');
  }

  const filePayload = cleanInput.startsWith('data:image/')
    ? cleanInput
    : `data:image/jpeg;base64,${cleanInput}`;

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'logpulse_avatars';
  const safePrefix = String(publicIdPrefix || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
  const publicId = `avatar_${safePrefix}_${timestamp}`;

  // Cloudinary yêu cầu các tham số ký xếp theo thứ tự bảng chữ cái: folder, overwrite, public_id, timestamp
  const signString = `folder=${folder}&overwrite=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signString).digest('hex');

  const params = new URLSearchParams();
  params.append('file', filePayload);
  params.append('api_key', apiKey);
  params.append('timestamp', String(timestamp));
  params.append('folder', folder);
  params.append('public_id', publicId);
  params.append('overwrite', 'true');
  params.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: params.toString()
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    const errMsg = data?.error?.message || `Lỗi Cloudinary HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  return data.secure_url;
}

