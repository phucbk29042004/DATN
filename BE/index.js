// Chạy: npm start (từ thư mục BE) — khởi động toàn bộ backend (Collector, Parser, Search API, ML API, Log Generator)
/**
 * All-In-One Orchestrator for Backend Services
 * ============================================
 * Chạy đồng thời tất cả các microservices Backend:
 *   1. Search API Server (Port 5000)
 *   2. Log Collector Server (HTTP/Syslog Ingestion)
 *   3. Log Parser Worker (BullMQ Processor)
 *   4. Anomaly Engine (3-Tier Engine)
 */

import 'dotenv/config';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const services = [
  { name: 'Search API', script: 'search-api/index.js', cmd: 'node' },
  { name: 'Collector', script: 'collector/index.js', cmd: 'node' },
  { name: 'Parser Worker', script: 'parser/index.js', cmd: 'node' }
];

if (process.env.ENABLE_LOG_GENERATOR !== 'false') {
  services.push({ name: 'Log Generator', script: 'log_generator.js', cmd: 'node' });
} else {
  console.log('[-] Log Generator đã tắt (ENABLE_LOG_GENERATOR=false)');
}

if (process.env.ENABLE_ML_API !== 'false') {
  services.push({ name: 'ML FastAPI', script: 'anomaly-engine/ml-models/ml_api.py', cmd: 'python' });
}



const children = [];

services.forEach(service => {
  const child = spawn(service.cmd, [service.script], {
    cwd: __dirname,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, PORT: '' } // Xóa biến PORT chung
  });

  children.push(child);
  console.log(`[+] Started ${service.name} (PID: ${child.pid})`);

  child.on('error', (err) => {
    console.error(`[X] Error starting ${service.name}:`, err);
  });
});

// Xử lý dừng sạch sẽ toàn bộ các tiến trình con khi nhấn Ctrl+C
const cleanup = () => {
  console.log('\n[!] Đang dừng tất cả các dịch vụ con Backend...');
  children.forEach(child => {
    try {
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', child.pid.toString(), '/f', '/t']);
      } else {
        child.kill('SIGTERM');
      }
    } catch {
      // Bỏ qua lỗi nếu tiến trình đã dừng
    }
  });
  setTimeout(() => process.exit(0), 500);
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
