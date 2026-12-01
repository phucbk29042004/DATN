/**
 * Firebase Cloud Messaging (FCM HTTP v1) Push Service
 * Gửi thông báo đẩy trực tiếp tới từng thiết bị theo đúng tài khoản đang đăng nhập.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getPushTokens, removePushToken } from '../database/sqlite.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

let cachedAccessToken = null;
let cachedTokenExpiresAt = 0;
let warnedMissingCreds = false;

function loadFirebaseCredentials() {
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envClientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const envPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '')
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .trim();

  if (envProjectId && envClientEmail && envPrivateKey) {
    return { projectId: envProjectId, clientEmail: envClientEmail, privateKey: envPrivateKey };
  }

  const candidatePaths = [];
  if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    candidatePaths.push(path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH));
  }

  const repoRoot = path.resolve(__dirname, '../..');
  try {
    const files = fs.readdirSync(repoRoot);
    for (const f of files) {
      if (f.includes('firebase-adminsdk') && f.endsWith('.json')) {
        candidatePaths.push(path.join(repoRoot, f));
      }
    }
  } catch {}

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (raw.project_id && raw.client_email && raw.private_key) {
          return {
            projectId: raw.project_id,
            clientEmail: raw.client_email,
            privateKey: raw.private_key
          };
        }
      }
    } catch {}
  }

  return null;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf-8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getGoogleAccessToken(creds) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt - 60_000) {
    return cachedAccessToken;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(JSON.stringify({
    iss: creds.clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600
  }));

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(creds.privateKey));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signingInput}.${signature}`
    }).toString()
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OAuth2 token error ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = await res.json();
  cachedAccessToken = data.access_token;
  cachedTokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedAccessToken;
}

async function sendFcmSingle({ creds, accessToken, deviceToken, title, body, data = {} }) {
  const stringData = Object.fromEntries(
    Object.entries(data || {}).map(([k, v]) => [String(k), String(v ?? '')])
  );
  const url = `https://fcm.googleapis.com/v1/projects/${creds.projectId}/messages:send`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title, body },
        data: stringData,
        android: {
          priority: 'HIGH',
          notification: { channel_id: 'sre-alerts', sound: 'default' }
        }
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 404 || errText.includes('UNREGISTERED') || errText.includes('INVALID_ARGUMENT')) {
      removePushToken(deviceToken);
    }
    return false;
  }
  return true;
}

export async function dispatchPushNotification({ targetUsername = null, excludeUsername = null, title, body, data = {} }) {
  if (process.env.NODE_ENV === 'test') return { sent: 0, skipped: true };

  const tokens = getPushTokens({ targetUsername, excludeUsername });
  if (!tokens || tokens.length === 0) return { sent: 0 };

  const creds = loadFirebaseCredentials();
  if (!creds) {
    if (!warnedMissingCreds) {
      warnedMissingCreds = true;
      console.warn('[FCM Push] Chưa cấu hình Firebase Service Account, bỏ qua gửi push FCM.');
    }
    return { sent: 0, skipped: true };
  }

  try {
    const accessToken = await getGoogleAccessToken(creds);
    let sent = 0;
    await Promise.all(
      tokens.map(async (entry) => {
        const ok = await sendFcmSingle({
          creds,
          accessToken,
          deviceToken: entry.token,
          title,
          body,
          data
        });
        if (ok) sent += 1;
      })
    );
    return { sent };
  } catch (err) {
    console.warn('[FCM Push Error]:', err.message);
    return { sent: 0, error: err.message };
  }
}

export function sendChatPushNotification(savedMsg) {
  if (!savedMsg) return Promise.resolve({ sent: 0 });
  const recipient = (savedMsg.nguoi_nhan || 'ALL').trim();
  const isDm = recipient && recipient.toUpperCase() !== 'ALL';
  const senderDisplay = savedMsg.ten_hien_thi || savedMsg.nguoi_gui || 'SRE';
  const preview = (savedMsg.noi_dung || 'Đã đính kèm thẻ log sự cố').slice(0, 120);

  return dispatchPushNotification({
    targetUsername: isDm ? recipient : null,
    excludeUsername: isDm ? null : savedMsg.nguoi_gui,
    title: isDm ? `Tin nhắn riêng từ ${senderDisplay}` : `[Kênh SRE] ${senderDisplay}`,
    body: preview,
    data: {
      type: 'sre_chat',
      peer: isDm ? savedMsg.nguoi_gui : 'ALL',
      recipient
    }
  });
}

export function sendIncidentAssignedPush({ incidentId, assignee, actorName }) {
  if (!assignee) return Promise.resolve({ sent: 0 });
  return dispatchPushNotification({
    targetUsername: assignee,
    title: 'Phân công xử lý sự cố mới',
    body: `${actorName || 'Quản trị viên'} đã giao sự cố ${String(incidentId).slice(0, 18)} cho bạn.`,
    data: {
      type: 'incident_assigned',
      incidentId: String(incidentId),
      assignee
    }
  });
}

