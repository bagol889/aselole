import React, { useState } from 'react';
import { 
  ArrowLeft, Terminal, FolderOpen, Trash2, 
  Cpu, HardDrive, Clock, Bot as BotIcon 
} from 'lucide-react';
import { Bot, BotStatus } from '../types';
import ConsoleView from './ConsoleView';
import FileManager from './FileManager';

interface BotDetailProps {
  bot: Bot;
  onBack: () => void;
  onDeleted: () => void;
  onUpdateStatus: (botId: string, status: BotStatus) => void;
  onUpdateMeta: (config: any) => void;
}

export default function BotDetail({ 
  bot, onBack, onDeleted, onUpdateStatus 
}: BotDetailProps) {
  const [activeTab, setActiveTab] = useState<'console' | 'files'>('console');
  const [showConfirm, setShowConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDeleteBot = async () => {
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/bots/${bot.id}`, { method: 'DELETE' });
      if (res.ok) {
        setShowConfirm(false);
        onDeleted();
      } else {
        const data = await res.json();
        setErrorMessage(data.error || 'Gagal menghapus bot.');
      }
    } catch (e: any) {
      console.error(e);
      setErrorMessage(e.message || 'Error koneksi jaringan.');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatUptime = (isoString?: string) => {
    if (!isoString) return 'Offline';
    const launchTime = new Date(isoString).getTime();
    const now = new Date().getTime();
    const diffMs = now - launchTime;
    if (diffMs <= 0) return '0s';

    const diffSecs = Math.floor(diffMs / 1000);
    const hours = Math.floor(diffSecs / 3600);
    const mins = Math.floor((diffSecs % 3600) / 60);
    const secs = diffSecs % 60;

    let res = '';
    if (hours > 0) res += `${hours}j `;
    if (mins > 0) res += `${mins}m `;
    res += `${secs}s`;
    return res;
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* Detail Header & Breadcrumbs navigation */}
      <div className="flex md:flex-row flex-col justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <button 
            id="back-to-dashboard-btn"
            onClick={onBack}
            className="p-2 text-slate-400 hover:text-white bg-[#1e293b] border border-slate-800 hover:bg-slate-800 rounded-lg transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <BotIcon className="w-5 h-5 text-indigo-400" />
              <h2 className="font-bold text-white text-xl tracking-tight">{bot.name}</h2>
            </div>
            <p className="text-xs text-slate-400 font-mono mt-0.5">ID: {bot.id} | Node version: v{bot.nodeVersion}</p>
          </div>
        </div>

        {/* Current PM2 resource tracking stats container */}
        <div className="flex gap-4 items-center flex-wrap" id="live-resource-container">
          <div className="bg-[#1e293b]/60 border border-slate-800 p-3 rounded-xl flex items-center gap-2 text-xs">
            <Cpu className="w-4 h-4 text-sky-400 flex-shrink-0" />
            <div>
              <p className="text-[10px] text-slate-400 font-mono leading-none">CPU USAGE</p>
              <p className="font-bold text-white mt-1 leading-none font-mono">{bot.status === 'running' ? `${bot.cpu}%` : '0%'}</p>
            </div>
          </div>

          <div className="bg-[#1e293b]/60 border border-slate-800 p-3 rounded-xl flex items-center gap-2 text-xs">
            <HardDrive className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <div>
              <p className="text-[10px] text-slate-400 font-mono leading-none">MEMORY / RAM</p>
              <p className="font-bold text-white mt-1 leading-none font-mono">{bot.status === 'running' ? `${bot.memory} MB` : '0 MB'}</p>
            </div>
          </div>

          <div className="bg-[#1e293b]/60 border border-slate-800 p-3 rounded-xl flex items-center gap-2 text-xs">
            <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <div>
              <p className="text-[10px] text-slate-400 font-mono leading-none">UPTIME</p>
              <p className="font-bold text-white mt-1 leading-none font-mono">
                {bot.status === 'running' ? formatUptime(bot.uptime) : 'Offline'}
              </p>
            </div>
          </div>

          <button
            id="delete-bot-btn-header"
            onClick={() => setShowConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-red-950/20 border border-red-800/65 hover:bg-red-950/40 hover:border-red-600 font-bold text-red-400 text-xs rounded-xl transition-all shadow"
          >
            <Trash2 className="w-4 h-4" /> Hapus Bot
          </button>
        </div>
      </div>

      {/* Main Tabs Selection list */}
      <div className="flex border-b border-slate-800" id="bot-tab-selection-bar">
        <button
          id="btn-tab-console"
          onClick={() => setActiveTab('console')}
          className={`flex items-center gap-1.5 px-6 py-3 border-b-2 text-sm font-semibold transition-all ${
            activeTab === 'console'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Terminal className="w-4 h-4" /> Live Console Log
        </button>
        <button
          id="btn-tab-files"
          onClick={() => setActiveTab('files')}
          className={`flex items-center gap-1.5 px-6 py-3 border-b-2 text-sm font-semibold transition-all ${
            activeTab === 'files'
              ? 'border-indigo-500 text-indigo-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FolderOpen className="w-4 h-4" /> File Manager
        </button>
      </div>

      {/* Tab components display container */}
      <div className="pt-2">
        {activeTab === 'console' && (
          <ConsoleView 
            bot={bot} 
            onStatusChanged={(status) => onUpdateStatus(bot.id, status)} 
          />
        )}

        {activeTab === 'files' && (
          <FileManager bot={bot} />
        )}
      </div>

      {/* Custom Confirmation Modal for Bot Deletion */}
      {showConfirm && (
        <div id="delete-bot-confirmation-modal" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 motion-fade-in">
          <div className="bg-[#1e293b] border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 motion-scale-in">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 bg-red-500/10 rounded-lg">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">Konfirmasi Hapus Bot</h3>
            </div>
            
            <p className="text-slate-300 text-sm leading-relaxed">
              Apakah Anda yakin ingin menghapus <strong className="text-white">"{bot.name}"</strong>? Semua folder, file source code, dan riwayat aktivitas bot WhatsApp ini akan dihapus secara permanen dari server. Tindakan ini tidak dapat dibatalkan.
            </p>

            {errorMessage && (
              <div id="delete-error-banner" className="p-3 bg-red-950/20 border border-red-800/40 rounded-lg text-xs text-red-300 leading-normal">
                {errorMessage}
              </div>
            )}

            <div className="flex gap-3 justify-end pt-2">
              <button
                id="cancel-delete-bot-btn"
                onClick={() => { setShowConfirm(false); setErrorMessage(null); }}
                disabled={isDeleting}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                id="confirm-delete-bot-btn"
                onClick={handleDeleteBot}
                disabled={isDeleting}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-red-600/10 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  'Ya, Hapus Sekarang'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
