import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Play, Square, RotateCw, Download, Terminal, AlertCircle } from 'lucide-react';
import { Bot, BotStatus, ConsoleLine } from '../types';

interface ConsoleViewProps {
  bot: Bot;
  onStatusChanged: (newStatus: BotStatus) => void;
}

export default function ConsoleView({ bot, onStatusChanged }: ConsoleViewProps) {
  const [lines, setLines] = useState<ConsoleLine[]>([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [customCommand, setCustomCommand] = useState('');
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const handleRunCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCmd = customCommand.trim();
    if (!cleanCmd) return;

    setActionLoading(true);
    setStatusMsg('');
    try {
      const res = await fetch(`/api/bots/${bot.id}/exec-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cleanCmd })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengeksekusi perintah');
      }

      setStatusMsg(`Perintah '${cleanCmd}' sedang dijalankan di latar belakang...`);
      setCustomCommand(''); 
    } catch (err: any) {
      setStatusMsg(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Load and subscribe logs via socket.io
  useEffect(() => {
    // Connect to WebSocket pointing to the same server port 3050 or 3000
    const socket = io();
    socketRef.current = socket;

    socket.on('connect', () => {
      // Clear logs to fetch fresh ones from server
      setLines([{ text: '[Panel] Terhubung ke terminal log realtime...\n', type: 'system', timestamp: new Date().toISOString() }]);
      socket.emit('subscribe:bot-logs', bot.id);
    });

    socket.on('log', (line: { text: string; type: 'stdout' | 'stderr' | 'system'; timestamp: string }) => {
      setLines(prev => {
        const updated = [...prev, line];
        // Enforce max 300 lines limit for performance
        if (updated.length > 300) {
          return updated.slice(updated.length - 300);
        }
        return updated;
      });
    });

    socket.on('disconnect', () => {
      setLines(prev => [...prev, { text: '[Panel] Terputus dari server terminal.\n', type: 'system', timestamp: new Date().toISOString() }]);
    });

    return () => {
      socket.emit('unsubscribe:bot-logs');
      socket.disconnect();
    };
  }, [bot.id]);

  // Auto-scroll terminal
  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  const triggerAction = async (action: 'start' | 'stop' | 'restart' | 'install') => {
    setActionLoading(true);
    setStatusMsg('');
    try {
      if (action === 'install') {
        setIsInstalling(true);
        const res = await fetch(`/api/bots/${bot.id}/install`, { method: 'POST' });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Gagal memulai instalasi dependensi');
        }
        onStatusChanged('installing');
        setStatusMsg('Instalasi dependensi dimulai di latar belakang...');
        setIsInstalling(false);
      } else {
        const res = await fetch(`/api/bots/${bot.id}/${action}`, { method: 'POST' });
        const data = await res.json();
        
        if (!res.ok) {
          throw new Error(data.error || `Gagal mengeksekusi aksi: ${action}`);
        }
        
        if (action === 'start') onStatusChanged('running');
        if (action === 'stop') onStatusChanged('stopped');
        if (action === 'restart') onStatusChanged('running');
        
        setStatusMsg(`Bot berhasil di-${action === 'stop' ? 'matikan' : action === 'start' ? 'jalankan' : 'restart'}`);
      }
    } catch (err: any) {
      setStatusMsg(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* Bot Controls Header */}
      <div className="bg-[#1e293b] border border-slate-800 rounded-xl p-4 flex flex-wrap md:flex-row flex-col justify-between items-center gap-4 shadow-md">
        <div className="flex items-center gap-3">
          <span className={`w-3.5 h-3.5 rounded-full ${
            bot.status === 'running' ? 'bg-green-500 animate-pulse' :
            bot.status === 'installing' ? 'bg-amber-500 animate-pulse' : 'bg-red-500'
          }`} />
          <div>
            <h4 className="font-semibold text-white text-base">Kontrol Bot: {bot.name}</h4>
            <p className="text-xs text-slate-400 font-mono">ID: {bot.id} | Status: <span className="uppercase font-semibold">{bot.status}</span></p>
          </div>
        </div>

        {/* Action Triggers */}
        <div className="flex flex-wrap gap-2 items-center" id="console-action-btns">
          <button
            id="btn-bot-start"
            disabled={actionLoading || bot.status === 'running' || bot.status === 'installing'}
            onClick={() => triggerAction('start')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800/10 disabled:opacity-40 text-white rounded-lg transition-colors shadow"
          >
            <Play className="w-4 h-4" /> Start
          </button>

          <button
            id="btn-bot-stop"
            disabled={actionLoading || bot.status === 'stopped' || bot.status === 'installing'}
            onClick={() => triggerAction('stop')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:bg-rose-800/10 disabled:opacity-40 text-white rounded-lg transition-colors shadow"
          >
            <Square className="w-4 h-4" /> Stop
          </button>

          <button
            id="btn-bot-restart"
            disabled={actionLoading || bot.status === 'stopped' || bot.status === 'installing'}
            onClick={() => triggerAction('restart')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800/10 disabled:opacity-40 text-white rounded-lg transition-colors shadow"
          >
            <RotateCw className="w-4 h-4" /> Restart
          </button>

          <button
            id="btn-bot-install"
            disabled={actionLoading || bot.status === 'running' || bot.status === 'installing'}
            onClick={() => triggerAction('install')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-slate-200 rounded-lg transition-colors border border-slate-600 shadow"
          >
            <Download className="w-4 h-4" /> {isInstalling ? 'Installing...' : 'Install Dependency'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div id="action-status-alert" className={`p-3 p-y-2 rounded-lg text-xs leading-5 border flex items-center gap-2 ${
          statusMsg.includes('Error') 
            ? 'bg-red-950/40 border-red-800/60 text-red-200' 
            : 'bg-indigo-950/40 border-indigo-800/60 text-indigo-200'
        }`}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="space-y-4">
        
        {/* Realtime Terminal Console - Expanded full width */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-slate-400 font-mono text-xs">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider"><Terminal className="w-4 h-4 text-slate-500" /> Live Console Log</span>
            <button 
              id="clear-terminal-logs"
              onClick={() => setLines([])} 
              className="hover:text-white transition-colors border border-slate-800 px-2.5 py-1 rounded bg-[#0f172a] text-[11px]"
            >
              Clear Console
            </button>
          </div>

          <div id="terminal-screen" className="bg-[#0b0f19] border border-slate-800 text-slate-300 font-mono text-xs p-4 rounded-xl h-[500px] overflow-y-auto leading-relaxed shadow-inner flex flex-col justify-between">
            <div className="space-y-1">
              {lines.length === 0 ? (
                <p className="text-slate-500 italic">[Sistem] Konsol kosong. Klik Start untuk melihat log aktivitas bot.</p>
              ) : (
                lines.map((line, idx) => {
                  let cls = 'text-slate-300';
                  if (line.type === 'stderr') cls = 'text-red-400 font-medium';
                  if (line.type === 'system') cls = 'text-amber-400 font-medium';
                  return (
                    <div key={idx} className={`${cls} whitespace-pre-wrap break-all border-l-2 pl-2 border-transparent hover:bg-slate-900/50`}>
                      <span className="text-slate-600 select-none mr-2 font-light">[{new Date(line.timestamp).toLocaleTimeString()}]</span>
                      {line.text}
                    </div>
                  );
                })
              )}
              <div ref={terminalEndRef} />
            </div>
          </div>

          {/* Interactive Command Input Box */}
          <form onSubmit={handleRunCommand} className="bg-[#131a2c] border border-slate-800 rounded-xl p-4 flex flex-col gap-3 shadow-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-400">
                <Terminal className="w-4 h-4 flex-shrink-0" />
                <span className="font-mono text-xs font-bold select-none text-slate-300">Terminal Perintah Kustom: root@bot-wa:~#</span>
              </div>
              <span className="text-[10px] bg-slate-800/80 px-2 py-0.5 rounded text-amber-300 font-mono tracking-wide">Background Exec</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                required
                placeholder="Ketik perintah (contoh: npm install, npm start, node index.js, dll)"
                value={customCommand}
                onChange={(e) => setCustomCommand(e.target.value)}
                className="flex-1 bg-[#090d16] border border-slate-700/80 rounded-lg py-2 px-3 text-white font-mono text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all placeholder:text-slate-600"
              />

              <button
                type="submit"
                disabled={actionLoading || !customCommand.trim()}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold text-xs rounded-lg transition-colors shadow"
              >
                Kirim
              </button>
            </div>

            {/* Quick Actions presets */}
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-[10px] uppercase font-mono text-slate-500 select-none">Preset Cepat:</span>
              {[
                { label: '📦 npm install', cmd: 'npm install' },
                { label: '🚀 npm start', cmd: 'npm start' },
                { label: '⚡ npm run dev', cmd: 'npm run dev' },
                { label: '🧪 npm test', cmd: 'npm test' },
                { label: '🔍 npm ls', cmd: 'npm list --depth=0' }
              ].map((p) => (
                <button
                  key={p.cmd}
                  type="button"
                  onClick={() => setCustomCommand(p.cmd)}
                  className="px-2.5 py-1 bg-slate-900/90 hover:bg-slate-800 text-indigo-300 font-mono text-[10px] rounded border border-slate-800 transition-all"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </form>
        </div>

        <div className="bg-[#0f172a]/40 border border-slate-800/80 rounded-xl p-4 text-xs space-y-2 text-slate-400">
          <h6 className="font-semibold text-slate-300">💡 Tips Cepat:</h6>
          <ul className="list-disc pl-4 space-y-1 text-[11px]">
            <li>Jika bot macet, lakukan <b>Restart</b> bot menggunakan tombol di atas.</li>
            <li>Pastikan dependensi telah diinstall dengan mengetik <b>npm install</b> di konsol terminal di atas atau memilih presetnya sebelum menjalankan bot pertama kali.</li>
            <li>Anda dapat memantau kode pairing atau QR scan langsung dari log konsol di atas saat script bot WhatsApp Anda berjalan.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
