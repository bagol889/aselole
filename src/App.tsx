import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Bot, BotStatus, BotMeta } from './types';
import Dashboard from './components/Dashboard';
import BotDetail from './components/BotDetail';
import CreateBotModal from './components/CreateBotModal';
import { Server, Zap, RefreshCw, Layers, Plus } from 'lucide-react';

export default function App() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCheckingSystem, setIsCheckingSystem] = useState(false);

  const fetchBots = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const res = await fetch('/api/bots');
      if (res.ok) {
        const data = await res.json();
        setBots(data);
      }
    } catch (e) {
      console.error('Failed to load bots:', e);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchBots(true);

    // Dynamic metrics updater via Socket.IO
    const socket = io();
    socket.on('bots:metrics', (metricsMap: Record<string, any>) => {
      setBots(prev => prev.map(bot => {
        if (metricsMap[bot.id]) {
          return {
            ...bot,
            ...metricsMap[bot.id]
          };
        }
        return bot;
      }));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleCreated = (newBot: BotMeta) => {
    setIsCreateModalOpen(false);
    fetchBots(true);
    // Automatically select the newly created bot
    setSelectedBotId(newBot.id);
  };

  const handleUpdateStatus = (botId: string, status: BotStatus) => {
    setBots(prev => prev.map(bot => {
      if (bot.id === botId) {
        return { ...bot, status };
      }
      return bot;
    }));
  };

  const handleUpdateMeta = (config: any) => {
    setBots(prev => prev.map(bot => {
      if (bot.id === config.id) {
        return { ...bot, ...config };
      }
      return bot;
    }));
  };

  // Find selected bot
  const selectedBot = bots.find(b => b.id === selectedBotId);

  return (
    <div id="main-application-container" className="min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col justify-between select-none selection:bg-indigo-505 selection:text-white">
      
      {/* Top Banner Navigation bar */}
      <header className="bg-[#1e293b] border-b border-slate-800 sticky top-0 z-40 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          
          {/* Logo Brand */}
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600/10 border border-indigo-500/40 rounded-xl" id="panel-logo-icon">
              <Layers className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h1 className="font-bold text-white text-base tracking-tight font-sans flex items-center gap-1.5 leading-none">
                Panel Fuxxy
              </h1>
              <p className="text-[10px] text-indigo-400/80 font-mono tracking-wider mt-1 block uppercase">Node.js Process Controllers</p>
            </div>
          </div>

          {/* Connection diagnostics tag status */}
          <div className="flex items-center gap-3 flex-wrap" id="diagnostics-bar">
            {selectedBotId && (
              <button
                id="header-back-to-dashboard-btn"
                onClick={() => setSelectedBotId(null)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-slate-300 text-xs font-semibold rounded-lg transition-colors"
              >
                Dashboard
              </button>
            )}

            <button
              id="global-header-create-bot-btn"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-500 font-bold text-white text-[11px] rounded-lg border border-indigo-500 transition-colors shadow"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Server
            </button>

            <div className="p-1 px-3.5 bg-[#0f172a] rounded-lg border border-slate-800 text-[11px] font-mono flex items-center gap-2 text-slate-400">
              <Server className="w-3.5 h-3.5 text-indigo-400" />
              <span>Daemon: <span className="text-emerald-400 font-bold">ONLINE</span></span>
            </div>

            <div className="p-1 px-3.5 bg-[#0f172a] rounded-lg border border-slate-800 text-[11px] font-mono flex items-center gap-2 text-slate-400">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Sandbox: <span className="text-indigo-400 font-bold">ACTIVE</span></span>
            </div>
          </div>

        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 py-8" id="application-body">
        {selectedBot ? (
          <BotDetail
            bot={selectedBot}
            onBack={() => { setSelectedBotId(null); fetchBots(false); }}
            onDeleted={() => { setSelectedBotId(null); fetchBots(true); }}
            onUpdateStatus={handleUpdateStatus}
            onUpdateMeta={handleUpdateMeta}
          />
        ) : (
          <Dashboard
            bots={bots}
            onSelectBot={(bot) => setSelectedBotId(bot.id)}
            onCreateTrigger={() => setIsCreateModalOpen(true)}
            onRefresh={() => fetchBots(true)}
            loading={loading}
          />
        )}
      </main>

      {/* Footer Details */}
      <footer className="border-t border-slate-850 bg-[#0f172a]/60 py-5 text-center text-slate-500 font-mono text-[10px] sm:text-xs">
        <div className="max-w-7xl mx-auto px-4 md:px-6 flex flex-col sm:flex-row justify-between items-center gap-2.5">
          <p>© 2026 Panel Fuxxy. Managed programmatically under daemon core processor.</p>
          <p className="text-indigo-500/80">Developed asynchronously via Cloud Run sandbox • Port Route: 3000</p>
        </div>
      </footer>

      {/* Create Bot Overlay Modal window */}
      {isCreateModalOpen && (
        <CreateBotModal
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={handleCreated}
        />
      )}

    </div>
  );
}
