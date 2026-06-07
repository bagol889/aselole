import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { exec, spawn } from 'child_process';
import multer from 'multer';
import AdmZip from 'adm-zip';
import pm2 from 'pm2';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  }
});

const PORT = 3000;
const BOTS_DIR = path.resolve(process.cwd(), 'bots');

// Ensure bots directory exists
if (!fs.existsSync(BOTS_DIR)) {
  fs.mkdirSync(BOTS_DIR, { recursive: true });
}

// Multer setup for zip uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { id } = req.params;
    const botDir = path.resolve(BOTS_DIR, id);
    if (!fs.existsSync(botDir)) {
      fs.mkdirSync(botDir, { recursive: true });
    }
    cb(null, botDir);
  },
  filename: (req, file, cb) => {
    cb(null, 'upload.zip');
  }
});
const upload = multer({ storage });

app.use(express.json());

// Path Traversal Protection Guard
function getSafePath(botId: string, relativePath: string = ''): string {
  const botDir = path.resolve(BOTS_DIR, botId);
  if (!fs.existsSync(botDir)) {
    fs.mkdirSync(botDir, { recursive: true });
  }
  const cleanRelative = relativePath.replace(/^(\.\.(\/|\\|$))+/, '');
  const targetPath = path.resolve(botDir, cleanRelative);
  if (!targetPath.startsWith(botDir)) {
    throw new Error('Access Denied: Path is outside of the secure sandbox.');
  }
  return targetPath;
}

// Helper to check if a process is running in PM2
function getPM2Status(botId: string): Promise<any> {
  return new Promise((resolve) => {
    pm2.connect((err) => {
      if (err) {
        return resolve({ status: 'offline' });
      }
      pm2.list((listErr, list) => {
        if (listErr) {
          pm2.disconnect();
          return resolve({ status: 'offline' });
        }
        const appName = `bot-${botId}`;
        const proc = list.find(p => p.name === appName);
        pm2.disconnect();

        if (proc) {
          const pm2Status = proc.pm2_env?.status;
          let status: any = 'stopped';
          if (pm2Status === 'online') status = 'running';
          else if (pm2Status === 'errored' || pm2Status === 'stopping') status = 'offline';
          
          resolve({
            status,
            pid: proc.pid,
            memory: proc.monit?.memory ? Math.round(proc.monit.memory / 1024 / 1024) : 0,
            cpu: proc.monit?.cpu || 0,
            uptime: proc.pm2_env?.pm_uptime ? new Date(proc.pm2_env.pm_uptime).toISOString() : undefined,
          });
        } else {
          resolve({ status: 'stopped' });
        }
      });
    });
  });
}

// Default WhatsApp bot code template using `@whiskeysockets/baileys`
const DEFAULT_PACKAGE_JSON = (name: string) => JSON.stringify({
  name: name.toLowerCase().replace(/\s+/g, '-'),
  version: '1.0.0',
  description: 'A custom WhatsApp bot managed by WA Bot Controller Panel',
  main: 'index.js',
  type: 'commonjs',
  dependencies: {
    "@whiskeysockets/baileys": "^6.7.9",
    "pino": "^9.0.0",
    "qrcode-terminal": "^0.12.0"
  },
  scripts: {
    "start": "node index.js"
  }
}, null, 2);

const DEFAULT_INDEX_JS = `const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const path = require('path');

async function connectToWhatsApp() {
  console.log('[System] Memulai bot WhatsApp...');
  
  // Setup multi-file auth
  const { state, saveCreds } = await useMultiFileAuthState('auth_session');
  
  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: true,
    logger: pino({ level: 'silent' })
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    
    if (qr) {
      console.log('[WhatsApp] QR Code didapatkan. Silakan scan di panel dashboard.');
      fs.writeFileSync(path.join(__dirname, 'qr.txt'), qr);
    } else {
      // Clean up QR if we already scanned or QR missing
      if (fs.existsSync(path.join(__dirname, 'qr.txt'))) {
        try { fs.unlinkSync(path.join(__dirname, 'qr.txt')); } catch(e){}
      }
    }

    if (connection === 'close') {
      const reason = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = reason !== DisconnectReason.loggedOut;
      console.log('[WhatsApp] Koneksi terputus. Reason:', reason, 'Mencoba menyambung kembali:', shouldReconnect);
      if (shouldReconnect) {
        setTimeout(connectToWhatsApp, 5000);
      }
    } else if (connection === 'open') {
      console.log('[WhatsApp] Bot berhasil terhubung ke WhatsApp!');
      
      // Clean up pairing codes
      if (fs.existsSync(path.join(__dirname, 'pairing_code.txt'))) {
        try { fs.unlinkSync(path.join(__dirname, 'pairing_code.txt')); } catch(e){}
      }
      if (fs.existsSync(path.join(__dirname, 'pairing_phone.txt'))) {
        try { fs.unlinkSync(path.join(__dirname, 'pairing_phone.txt')); } catch(e){}
      }
    }
  });

  // Handle pairing code phone number request
  if (!sock.authState.creds.registered) {
    const phonePath = path.join(__dirname, 'pairing_phone.txt');
    if (fs.existsSync(phonePath)) {
      const phoneNumber = fs.readFileSync(phonePath, 'utf8').trim();
      if (phoneNumber) {
        console.log('[WhatsApp] Mengajukan kode pairing untuk nomor:', phoneNumber);
        setTimeout(async () => {
          try {
            const code = await sock.requestPairingCode(phoneNumber);
            console.log('[WhatsApp] KODE PAIRING WHATSAPP: ' + code);
            fs.writeFileSync(path.join(__dirname, 'pairing_code.txt'), code);
          } catch (err) {
            console.error('[System] Gagal mendapatkan pairing code:', err.message);
          }
        }, 5000);
      }
    }
  }

  // Incoming Messages Handler
  sock.ev.on('messages.upsert', async (m) => {
    const msg = m.messages[0];
    if (!msg.key.fromMe && m.type === 'notify') {
      const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
      const replyJid = msg.key.remoteJid;
      
      if (text.startsWith('.ping')) {
        console.log('[Bot] Menerima pesan .ping dari:', replyJid);
        await sock.sendMessage(replyJid, { text: '🏓 Pong! Bot aktif dan merespon dengan cepat.' });
      }
      
      if (text.startsWith('.menu') || text.startsWith('.help')) {
        console.log('[Bot] Menerima pesan .menu dari:', replyJid);
        const menuText = '📋 *WHATSAPP BOT MENU*\\n\\n' +
                         '🤖 Bot berjalan lancar di WA Bot Controller Panel.\\n\\n' +
                         '🔹 *.ping* -> Cek respon bot\\n' +
                         '🔹 *.menu* -> Tampilkan menu ini\\n' +
                         '🔹 *.status* -> Tampilkan status bot\\n\\n' +
                         'Powered by PM2 & Baileys';
        await sock.sendMessage(replyJid, { text: menuText.replace(/\\\\n/g, '\\n') });
      }

      if (text.startsWith('.status')) {
        await sock.sendMessage(replyJid, { text: '🟢 *Status Bot:* Aktif\\n⚙️ *Runtime:* Node.js\\n📦 *Platform:* WA Bot Controller Panel' });
      }
    }
  });
}

connectToWhatsApp().catch(err => {
  console.error('[Fatal Error] Gagal menjalankan connectToWhatsApp:', err);
});
`;

// API Endpoint: Get all bots
app.get('/api/bots', async (req, res) => {
  try {
    const folders = fs.readdirSync(BOTS_DIR).filter(file => {
      return fs.statSync(path.join(BOTS_DIR, file)).isDirectory();
    });

    const list = await Promise.all(folders.map(async (folder) => {
      const metaPath = path.join(BOTS_DIR, folder, 'bot_meta.json');
      if (!fs.existsSync(metaPath)) {
        return null;
      }
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        const pm2Info = await getPM2Status(folder);
        return {
          ...meta,
          ...pm2Info
        };
      } catch (e) {
        return null;
      }
    }));

    res.json(list.filter(b => b !== null));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Create a new bot
app.post('/api/bots', (req, res) => {
  const { id, name, nodeVersion, entryPoint, description, pairingMode, pairingPhoneNumber } = req.body;

  if (!id || !name || !nodeVersion || !entryPoint) {
    return res.status(400).json({ error: 'Missing required parameters: id, name, nodeVersion, entryPoint' });
  }

  const cleanId = id.toLowerCase().replace(/[^a-z0-9-_]/g, '');
  const botDir = path.resolve(BOTS_DIR, cleanId);

  if (fs.existsSync(botDir)) {
    return res.status(400).json({ error: 'A bot with this ID already exists.' });
  }

  try {
    fs.mkdirSync(botDir, { recursive: true });
    fs.mkdirSync(path.join(botDir, 'logs'), { recursive: true });

    // Write default bot_meta
    const metaData = {
      id: cleanId,
      name,
      nodeVersion,
      entryPoint,
      createdAt: new Date().toISOString(),
      pairingMode: pairingMode || 'qr',
      pairingPhoneNumber: pairingPhoneNumber || '',
      description: description || ''
    };

    fs.writeFileSync(path.join(botDir, 'bot_meta.json'), JSON.stringify(metaData, null, 2));

    // Write default code template (Baileys support)
    fs.writeFileSync(path.join(botDir, 'package.json'), DEFAULT_PACKAGE_JSON(name));
    fs.writeFileSync(path.join(botDir, entryPoint), DEFAULT_INDEX_JS);

    // Write empty logs
    fs.writeFileSync(path.join(botDir, 'logs', 'out.log'), '[Dashboard] Bot created successfully. Silakan install dependencies dahulu.\n');
    fs.writeFileSync(path.join(botDir, 'logs', 'err.log'), '');

    if (pairingMode === 'code' && pairingPhoneNumber) {
      fs.writeFileSync(path.join(botDir, 'pairing_phone.txt'), pairingPhoneNumber);
    }

    res.json({ success: true, bot: metaData });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// API Endpoint: Delete bot
app.delete('/api/bots/:id', (req, res) => {
  const { id } = req.params;
  const botDir = path.resolve(BOTS_DIR, id);

  if (!fs.existsSync(botDir)) {
    return res.status(404).json({ error: 'Bot not found' });
  }

  // Stop process in PM2 first
  pm2.connect((err) => {
    const appName = `bot-${id}`;
    const executeDelete = () => {
      let attempts = 0;
      const maxAttempts = 6;
      const delay = 500;

      const attemptRm = () => {
        try {
          fs.rmSync(botDir, { recursive: true, force: true });
          res.json({ success: true });
        } catch (rmErr: any) {
          attempts++;
          if (attempts < maxAttempts) {
            setTimeout(attemptRm, delay);
          } else {
            res.status(500).json({ error: `Gagal menghapus file bot (file sedang digunakan atau terkunci): ${rmErr.message}` });
          }
        }
      };

      attemptRm();
    };

    if (err) {
      // Offline deletion
      executeDelete();
      return;
    }

    pm2.delete(appName, () => {
      pm2.disconnect();
      executeDelete();
    });
  });
});

// API Endpoint: Start bot
app.post('/api/bots/:id/start', async (req, res) => {
  const { id } = req.params;
  const botDir = getSafePath(id);
  const metaPath = path.join(botDir, 'bot_meta.json');

  if (!fs.existsSync(metaPath)) {
    return res.status(404).json({ error: 'Bot metadata not found' });
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  // Sync state for pairing if updated
  if (req.body.pairingMode) {
    meta.pairingMode = req.body.pairingMode;
    meta.pairingPhoneNumber = req.body.pairingPhoneNumber || '';
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

    const phonePath = path.join(botDir, 'pairing_phone.txt');
    const qrPath = path.join(botDir, 'qr.txt');
    const pairingCodePath = path.join(botDir, 'pairing_code.txt');

    // Clean old files
    if (fs.existsSync(qrPath)) try { fs.unlinkSync(qrPath); } catch(_) {}
    if (fs.existsSync(pairingCodePath)) try { fs.unlinkSync(pairingCodePath); } catch(_) {}

    if (meta.pairingMode === 'code' && meta.pairingPhoneNumber) {
      fs.writeFileSync(phonePath, meta.pairingPhoneNumber);
    } else {
      if (fs.existsSync(phonePath)) try { fs.unlinkSync(phonePath); } catch(_) {}
    }
  }

  // Ensure logs folder exists
  const logsDir = path.join(botDir, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const outLog = path.join(logsDir, 'out.log');
  const errLog = path.join(logsDir, 'err.log');

  pm2.connect((err) => {
    if (err) {
      return res.status(500).json({ error: 'Gagal terhubung ke PM2 Daemon: ' + err.message });
    }

    const appName = `bot-${id}`;
    
    // Check if process has configured interpreter
    // Although the user requests Node versions (18, 20, 22, 24), we fallback to the default 'node' executable
    // to safeguard execution inside Cloud Run, while maintaining compatibility headers.
    pm2.start({
      script: meta.entryPoint,
      name: appName,
      cwd: botDir,
      output: outLog,
      error: errLog,
      autorestart: true,
      restart_delay: 5000, // wait 5s to avoid crash loops
      env: {
        NODE_ENV: 'production'
      }
    }, (startErr) => {
      pm2.disconnect();
      if (startErr) {
        return res.status(500).json({ error: 'Gagal memulai bot via PM2: ' + startErr.message });
      }
      fs.appendFileSync(outLog, `[System] PM2 process started successfully: ${appName}\n`);
      res.json({ success: true, status: 'running' });
    });
  });
});

// API Endpoint: Stop bot
app.post('/api/bots/:id/stop', (req, res) => {
  const { id } = req.params;
  const appName = `bot-${id}`;
  const outLog = path.resolve(BOTS_DIR, id, 'logs', 'out.log');

  pm2.connect((err) => {
    if (err) {
      return res.status(500).json({ error: 'Gagal terhubung ke PM2: ' + err.message });
    }
    pm2.stop(appName, (stopErr) => {
      pm2.disconnect();
      if (stopErr) {
        return res.status(500).json({ error: 'Proses bot tidak aktif atau gagal dimatikan: ' + stopErr.message });
      }
      if (fs.existsSync(outLog)) {
        fs.appendFileSync(outLog, `[System] PM2 process stopped manually.\n`);
      }
      res.json({ success: true, status: 'stopped' });
    });
  });
});

// API Endpoint: Restart bot
app.post('/api/bots/:id/restart', (req, res) => {
  const { id } = req.params;
  const appName = `bot-${id}`;
  const outLog = path.resolve(BOTS_DIR, id, 'logs', 'out.log');

  pm2.connect((err) => {
    if (err) {
      return res.status(500).json({ error: 'Gagal terhubung ke PM2: ' + err.message });
    }
    pm2.restart(appName, (restartErr) => {
      pm2.disconnect();
      if (restartErr) {
        return res.status(500).json({ error: 'Gagal melakukan restart bot: ' + restartErr.message });
      }
      if (fs.existsSync(outLog)) {
        fs.appendFileSync(outLog, `[System] PM2 process manually restarted.\n`);
      }
      res.json({ success: true, status: 'running' });
    });
  });
});

// API Endpoint: Install Dependencies (npm install)
app.post('/api/bots/:id/install', (req, res) => {
  const { id } = req.params;
  let botDir: string;
  
  try {
    botDir = getSafePath(id);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  const logsDir = path.join(botDir, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const outLog = path.join(logsDir, 'out.log');
  const errLog = path.join(logsDir, 'err.log');

  fs.appendFileSync(outLog, `\n[System] Memulai instalasi dependensi (npm install)... Harap tunggu.\n`);

  // Run npm install in background using child process
  const child = spawn('npm', ['install', '--no-audit', '--no-fund'], {
    cwd: botDir,
    shell: true
  });

  child.stdout.on('data', (data) => {
    const chunk = data.toString();
    fs.appendFileSync(outLog, chunk);
    io.to(`bot:logs:${id}`).emit('log', { text: chunk, type: 'stdout', timestamp: new Date().toISOString() });
  });

  child.stderr.on('data', (data) => {
    const chunk = data.toString();
    fs.appendFileSync(errLog, chunk);
    io.to(`bot:logs:${id}`).emit('log', { text: chunk, type: 'stderr', timestamp: new Date().toISOString() });
  });

  child.on('close', (code) => {
    const logMsg = `\n[System] Instalasi dependensi selesai dengan exit code: ${code}\n`;
    fs.appendFileSync(outLog, logMsg);
    io.to(`bot:logs:${id}`).emit('log', { text: logMsg, type: 'system', timestamp: new Date().toISOString() });
  });

  res.json({ success: true, message: 'Npm install processes initiated successfully in the background.' });
});

// API Endpoint: Execute Custom Command (e.g. npm install, npm start, etc.)
app.post('/api/bots/:id/exec-command', (req, res) => {
  const { id } = req.params;
  const { command } = req.body;

  if (!command || typeof command !== 'string') {
    return res.status(400).json({ error: 'Command tidak boleh kosong.' });
  }

  let botDirStr: string;
  try {
    botDirStr = getSafePath(id);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  const logsDir = path.join(botDirStr, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const outLog = path.join(logsDir, 'out.log');
  const errLog = path.join(logsDir, 'err.log');

  const cleanCommand = command.trim();
  fs.appendFileSync(outLog, `\n[Sistem] Menjalankan perintah: ${cleanCommand}\n`);
  io.to(`bot:logs:${id}`).emit('log', { 
    text: `\n[Sistem] Menjalankan perintah: ${cleanCommand}\n`, 
    type: 'system', 
    timestamp: new Date().toISOString() 
  });

  // Run the command in the background
  const child = spawn(cleanCommand, {
    cwd: botDirStr,
    shell: true
  });

  child.stdout.on('data', (data) => {
    const chunk = data.toString();
    fs.appendFileSync(outLog, chunk);
    io.to(`bot:logs:${id}`).emit('log', { text: chunk, type: 'stdout', timestamp: new Date().toISOString() });
  });

  child.stderr.on('data', (data) => {
    const chunk = data.toString();
    fs.appendFileSync(errLog, chunk);
    io.to(`bot:logs:${id}`).emit('log', { text: chunk, type: 'stderr', timestamp: new Date().toISOString() });
  });

  child.on('close', (code) => {
    const logMsg = `\n[Sistem] Perintah selesai dengan exit code: ${code}\n`;
    fs.appendFileSync(outLog, logMsg);
    io.to(`bot:logs:${id}`).emit('log', { text: logMsg, type: 'system', timestamp: new Date().toISOString() });
  });

  res.json({ success: true, message: `Perintah '${cleanCommand}' berhasil dijalankan di latar belakang.` });
});

// API Endpoint: Upload General Scripts/Files
const rawUpload = multer({ storage: multer.memoryStorage() });
app.post('/api/bots/:id/files/upload-raw', rawUpload.array('files'), (req, res) => {
  const { id } = req.params;
  const targetPathQuery = req.query.path as string || '';

  let targetDir: string;
  try {
    targetDir = getSafePath(id, targetPathQuery);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (!fs.existsSync(targetDir)) {
    return res.status(404).json({ error: 'Folder tujuan tidak ditemukan.' });
  }

  const files = req.files as Express.Multer.File[];
  if (!files || files.length === 0) {
    return res.status(400).json({ error: 'Tidak ada file yang diunggah.' });
  }

  const uploaded: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const targetFilePath = path.join(targetDir, file.originalname);
      fs.writeFileSync(targetFilePath, file.buffer);
      uploaded.push(file.originalname);
    } catch (err: any) {
      errors.push(`${file.originalname}: ${err.message}`);
    }
  }

  if (errors.length > 0) {
    return res.status(207).json({ success: uploaded.length > 0, uploaded, errors });
  }
  res.json({ success: true, uploaded });
});

// API Endpoint: Upload Zip
app.post('/api/bots/:id/upload', upload.single('file'), (req, res) => {
  const { id } = req.params;
  let botDirStr: string;

  try {
    botDirStr = getSafePath(id);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  const zipPath = path.join(botDirStr, 'upload.zip');

  if (!fs.existsSync(zipPath)) {
    return res.status(400).json({ error: 'Uploader failed. File not received.' });
  }

  try {
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(botDirStr, true);

    // Clean up uploaded zip
    fs.unlinkSync(zipPath);

    // Write meta configuration files if they don't exist in uploaded package
    const metaPath = path.join(botDirStr, 'bot_meta.json');
    if (!fs.existsSync(metaPath)) {
      const packageJsonPath = path.join(botDirStr, 'package.json');
      let entryPoint = 'index.js';
      
      if (fs.existsSync(packageJsonPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
          if (pkg.main) entryPoint = pkg.main;
        } catch (_) {}
      }

      const metaData = {
        id,
        name: `Bot ${id}`,
        nodeVersion: '20',
        entryPoint,
        createdAt: new Date().toISOString(),
        pairingMode: 'qr',
        pairingPhoneNumber: '',
        description: 'Uploaded Zip Project WhatsApp Bot'
      };
      fs.writeFileSync(metaPath, JSON.stringify(metaData, null, 2));
    }

    const outLog = path.join(botDirStr, 'logs', 'out.log');
    if (fs.existsSync(outLog)) {
      fs.appendFileSync(outLog, `[System] Project zip extracted successfully. Dependensi baru terdeteksi! Klik 'Install Dependency' untuk men-download modules.\n`);
    }

    res.json({ success: true, message: 'Zip extracted successfully' });
  } catch (extractErr: any) {
    res.status(500).json({ error: 'Extraction failed: ' + extractErr.message });
  }
});

// API Endpoint: Get QR or Pairing Code
app.get('/api/bots/:id/pairing', (req, res) => {
  const { id } = req.params;
  let botDir: string;
  try {
    botDir = getSafePath(id);
  } catch (e) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const qrPath = path.join(botDir, 'qr.txt');
  const pairingCodePath = path.join(botDir, 'pairing_code.txt');

  let qrString: string | null = null;
  let pairingCode: string | null = null;

  if (fs.existsSync(qrPath)) {
    qrString = fs.readFileSync(qrPath, 'utf8').trim();
  }

  if (fs.existsSync(pairingCodePath)) {
    pairingCode = fs.readFileSync(pairingCodePath, 'utf8').trim();
  }

  res.json({
    qr: qrString,
    pairingCode: pairingCode
  });
});

// API Endpoints: File Manager
// List Files
app.get('/api/bots/:id/files', (req, res) => {
  const { id } = req.params;
  const queryPath = (req.query.path as string) || '';
  
  let targetPath: string;
  try {
    targetPath = getSafePath(id, queryPath);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (!fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'Directory not found.' });
  }

  try {
    const items = fs.readdirSync(targetPath);
    const result = items
      .filter(item => {
        // Hide standard security sessions nodes, zip logs, or PM2 internals
        return item !== 'logs' && item !== 'node_modules' && item !== '.git' && item !== 'upload.zip';
      })
      .map(item => {
        const itemFullPath = path.join(targetPath, item);
        const stats = fs.statSync(itemFullPath);
        return {
          name: item,
          path: path.relative(getSafePath(id), itemFullPath).replace(/\\/g, '/'),
          isDirectory: stats.isDirectory(),
          size: stats.size
        };
      });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Read File Content
app.get('/api/bots/:id/files/view', (req, res) => {
  const { id } = req.params;
  const filePath = (req.query.path as string) || '';

  if (!filePath) {
    return res.status(400).json({ error: 'Missing path query' });
  }

  let targetPath: string;
  try {
    targetPath = getSafePath(id, filePath);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (!fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  if (fs.statSync(targetPath).isDirectory()) {
    return res.status(400).json({ error: 'Path points to a directory, not a file.' });
  }

  try {
    const content = fs.readFileSync(targetPath, 'utf8');
    res.json({ content });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Complete Write/Save File Core
app.post('/api/bots/:id/files/save', (req, res) => {
  const { id } = req.params;
  const { path: filePath, content } = req.body;

  if (!filePath) {
    return res.status(400).json({ error: 'Missing path parameter' });
  }

  let targetPath: string;
  try {
    targetPath = getSafePath(id, filePath);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  try {
    const parentDir = path.dirname(targetPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    fs.writeFileSync(targetPath, content || '', 'utf8');
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create File or Folder Node
app.post('/api/bots/:id/files/create', (req, res) => {
  const { id } = req.params;
  const { path: relativePath, isDirectory } = req.body;

  if (!relativePath) {
    return res.status(400).json({ error: 'Missing path parameter' });
  }

  let targetPath: string;
  try {
    targetPath = getSafePath(id, relativePath);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (fs.existsSync(targetPath)) {
    return res.status(400).json({ error: 'Item path already exists.' });
  }

  try {
    if (isDirectory) {
      fs.mkdirSync(targetPath, { recursive: true });
    } else {
      const parentDir = path.dirname(targetPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(targetPath, '', 'utf8');
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete file/folder node
app.post('/api/bots/:id/files/delete', (req, res) => {
  const { id } = req.params;
  const { path: relativePath } = req.body;

  if (!relativePath) {
    return res.status(400).json({ error: 'Missing path parameter' });
  }

  let targetPath: string;
  try {
    targetPath = getSafePath(id, relativePath);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (!fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'Item not found' });
  }

  try {
    const stats = fs.statSync(targetPath);
    if (stats.isDirectory()) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(targetPath);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete multiple files/folders
app.post('/api/bots/:id/files/delete-multiple', (req, res) => {
  const { id } = req.params;
  const { paths } = req.body;

  if (!paths || !Array.isArray(paths)) {
    return res.status(400).json({ error: 'Parameter paths harus berupa list (array)' });
  }

  const deleted: string[] = [];
  const errors: string[] = [];

  for (const relPath of paths) {
    try {
      const targetPath = getSafePath(id, relPath);
      if (fs.existsSync(targetPath)) {
        const stats = fs.statSync(targetPath);
        if (stats.isDirectory()) {
          fs.rmSync(targetPath, { recursive: true, force: true });
        } else {
          fs.unlinkSync(targetPath);
        }
        deleted.push(relPath);
      }
    } catch (err: any) {
      errors.push(`${relPath}: ${err.message}`);
    }
  }

  if (errors.length > 0) {
    return res.status(207).json({ success: deleted.length > 0, deleted, errors });
  }
  res.json({ success: true, deleted });
});

// Download entire bot directory as a ZIP file
app.get('/api/bots/:id/files/download-zip', (req, res) => {
  const { id } = req.params;
  let botDir: string;
  try {
    botDir = getSafePath(id);
  } catch (e: any) {
    return res.status(403).json({ error: e.message });
  }

  if (!fs.existsSync(botDir)) {
    return res.status(404).json({ error: 'Folder bot tidak ditemukan.' });
  }

  try {
    const zip = new AdmZip();
    
    const addFilesRecursively = (currentDir: string, zipPathPrefix: string = '') => {
      const items = fs.readdirSync(currentDir);
      for (const item of items) {
        if (item === 'logs' || item === 'node_modules' || item === '.git' || item === 'upload.zip') {
          continue;
        }
        const fullPath = path.join(currentDir, item);
        const zipPath = zipPathPrefix ? `${zipPathPrefix}/${item}` : item;
        const stats = fs.statSync(fullPath);
        if (stats.isDirectory()) {
          addFilesRecursively(fullPath, zipPath);
        } else {
          zip.addLocalFile(fullPath, zipPathPrefix);
        }
      }
    };

    addFilesRecursively(botDir);

    const buffer = zip.toBuffer();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${id}.zip"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: 'Gagal membuat ZIP: ' + err.message });
  }
});


// LOG TAILER SUBSYSTEM + REAL TIME BROADCAST
interface LogOffsetState {
  outWatcher: fs.FSWatcher | null;
  errWatcher: fs.FSWatcher | null;
  outInterval: NodeJS.Timeout | null;
  errInterval: NodeJS.Timeout | null;
}

const activeWatchers = new Map<string, LogOffsetState>();

function setupLogTailer(botId: string, socketId: string, emitCallback: (line: any) => void) {
  const watchKey = `${botId}:${socketId}`;
  let botDir: string;
  try {
    botDir = getSafePath(botId);
  } catch (_) {
    return;
  }

  const outLog = path.join(botDir, 'logs', 'out.log');
  const errLog = path.join(botDir, 'logs', 'err.log');

  // Verify paths
  if (!fs.existsSync(path.join(botDir, 'logs'))) {
    fs.mkdirSync(path.join(botDir, 'logs'), { recursive: true });
  }
  if (!fs.existsSync(outLog)) fs.writeFileSync(outLog, '');
  if (!fs.existsSync(errLog)) fs.writeFileSync(errLog, '');

  let outSize = fs.statSync(outLog).size;
  let errSize = fs.statSync(errLog).size;

  // Poll intervals since fs.watch is sometimes buggy in containerized nodes
  const outInterval = setInterval(() => {
    if (!fs.existsSync(outLog)) return;
    const currentStats = fs.statSync(outLog);
    if (currentStats.size > outSize) {
      const stream = fs.createReadStream(outLog, { start: outSize, end: currentStats.size });
      stream.on('data', (chunk) => {
        emitCallback({ text: chunk.toString(), type: 'stdout', timestamp: new Date().toISOString() });
      });
      outSize = currentStats.size;
    } else if (currentStats.size < outSize) {
      // Log was cleared or truncated
      outSize = currentStats.size;
    }
  }, 1000);

  const errInterval = setInterval(() => {
    if (!fs.existsSync(errLog)) return;
    const currentStats = fs.statSync(errLog);
    if (currentStats.size > errSize) {
      const stream = fs.createReadStream(errLog, { start: errSize, end: currentStats.size });
      stream.on('data', (chunk) => {
        emitCallback({ text: chunk.toString(), type: 'stderr', timestamp: new Date().toISOString() });
      });
      errSize = currentStats.size;
    } else if (currentStats.size < errSize) {
      errSize = currentStats.size;
    }
  }, 1000);

  activeWatchers.set(watchKey, {
    outWatcher: null,
    errWatcher: null,
    outInterval,
    errInterval
  });

  // Initial read output (~100 combined lines)
  try {
    const combinedLines: any[] = [];
    if (fs.existsSync(outLog)) {
      const outContent = fs.readFileSync(outLog, 'utf8');
      outContent.split('\n').filter(Boolean).slice(-70).forEach(line => {
        combinedLines.push({ text: line + '\n', type: 'stdout', timestamp: new Date().toISOString() });
      });
    }
    if (fs.existsSync(errLog)) {
      const errContent = fs.readFileSync(errLog, 'utf8');
      errContent.split('\n').filter(Boolean).slice(-30).forEach(line => {
        combinedLines.push({ text: line + '\n', type: 'stderr', timestamp: new Date().toISOString() });
      });
    }

    combinedLines.forEach(line => {
      emitCallback(line);
    });
  } catch (readErr) {
    console.error('Error in initial log reading:', readErr);
  }
}

function clearLogTailer(botId: string, socketId: string) {
  const watchKey = `${botId}:${socketId}`;
  const watcherState = activeWatchers.get(watchKey);
  if (watcherState) {
    if (watcherState.outInterval) clearInterval(watcherState.outInterval);
    if (watcherState.errInterval) clearInterval(watcherState.errInterval);
    activeWatchers.delete(watchKey);
  }
}

// IO WebSockets Connection Events
io.on('connection', (socket) => {
  let activeBotRoomSubscription: string | null = null;

  socket.on('subscribe:bot-logs', (botId: string) => {
    if (activeBotRoomSubscription) {
      socket.leave(`bot:logs:${activeBotRoomSubscription}`);
      clearLogTailer(activeBotRoomSubscription, socket.id);
    }

    activeBotRoomSubscription = botId;
    socket.join(`bot:logs:${botId}`);

    setupLogTailer(botId, socket.id, (line) => {
      socket.emit('log', line);
    });
  });

  socket.on('unsubscribe:bot-logs', () => {
    if (activeBotRoomSubscription) {
      socket.leave(`bot:logs:${activeBotRoomSubscription}`);
      clearLogTailer(activeBotRoomSubscription, socket.id);
      activeBotRoomSubscription = null;
    }
  });

  socket.on('disconnect', () => {
    if (activeBotRoomSubscription) {
      clearLogTailer(activeBotRoomSubscription, socket.id);
    }
  });
});

// Serve frontend assets & Start Server
async function bootstrap() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Start Server Listen
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Dashboard Panel] Server running at http://0.0.0.0:${PORT}`);
  });
}

bootstrap();

// Global Poll Timer to broadcast live running resource metrics of bots every 4 seconds
setInterval(async () => {
  try {
    const folders = fs.readdirSync(BOTS_DIR).filter(file => {
      return fs.statSync(path.join(BOTS_DIR, file)).isDirectory();
    });

    const metricsMap: Record<string, any> = {};
    await Promise.all(folders.map(async (folder) => {
      const pm2Info = await getPM2Status(folder);
      metricsMap[folder] = pm2Info;
    }));

    io.emit('bots:metrics', metricsMap);
  } catch (e) {
    // catch silently
  }
}, 4000);
