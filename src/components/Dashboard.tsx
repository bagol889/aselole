import React, { useState } from 'react';
import { 
  Plus, Bot as BotIcon, Cpu, HardDrive, 
  Search, ExternalLink, RefreshCw, Power 
} from 'lucide-react';
import { Bot } from '../types';

interface DashboardProps {
  bots: Bot[];
  onSelectBot: (bot: Bot) => void;
  onCreateTrigger: () => void;
  onRefresh: () => void;
  loading: boolean;
}

export default function Dashboard({ 
  bots, onSelectBot, onCreateTrigger, onRefresh, loading 
}: DashboardProps) {
  const [search, setSearch] = useState('');

  // Calculate stats
  const totalBots = bots.length;
  const activeBots = bots.filter(b => b.status === 'running').length;
  
  const avgCpu = totalBots > 0 
    ? Math.round(bots.reduce((acc, b) => acc + (b.cpu || 0), 0) / totalBots) 
    : 0;

  const totalRam = bots.reduce((acc, b) => acc + (b.memory || 0), 0);

  // Filter list
  const filteredBots = bots.filter(bot => 
    bot.name.toLowerCase().includes(search.toLowerCase()) || 
    bot.id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 font-sans">
      
      {/* Top Cards Performance Meta Data Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" id="stats-overview-cards">
        <div className="bg-[#1e293b] border border-slate-800 p-4 rounded-xl flex items-center gap-3.5 shadow">
          <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-lg">
            <BotIcon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Total Bot</p>
            <p className="text-xl font-bold text-white leading-none mt-1 font-mono">{totalBots}</p>
          </div>
        </div>

        <div className="bg-[#1e293b] border border-slate-800 p-4 rounded-xl flex items-center gap-3.5 shadow">
          <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
            <Power className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Aktif (Running)</p>
            <p className="text-xl font-bold text-white leading-none mt-1 font-mono">{activeBots}</p>
          </div>
        </div>

        <div className="bg-[#1e293b] border border-slate-800 p-4 rounded-xl flex items-center gap-3.5 shadow">
          <div className="p-2.5 bg-sky-500/10 text-sky-400 rounded-lg">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Rata-Rata CPU</p>
            <p className="text-xl font-bold text-white leading-none mt-1 font-mono">{avgCpu}%</p>
          </div>
        </div>

        <div className="bg-[#1e293b] border border-slate-800 p-4 rounded-xl flex items-center gap-3.5 shadow">
          <div className="p-2.5 bg-rose-500/10 text-rose-400 rounded-lg">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Total Ram PM2</p>
            <p className="text-xl font-bold text-white leading-none mt-1 font-mono">{totalRam} MB</p>
          </div>
        </div>
      </div>

      {/* Search Input Bar & Trigger actions bar */}
      <div className="flex md:flex-row flex-col gap-3 justify-between items-center bg-[#1e293b] border border-slate-800 p-4 rounded-xl shadow">
        <div className="relative w-full md:max-w-md" id="search-input-group">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
          <input
            id="bot-search-bar"
            type="text"
            placeholder="Cari bot berdasarkan Nama atau ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0f172a] border border-slate-700 hover:border-slate-600 focus:border-indigo-500 rounded-lg py-2.5 pl-9 pr-4 text-white text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
          />
        </div>

        <div className="flex gap-2 items-center w-full md:w-auto justify-end" id="dashboard-triggers-layout">
          <button
            id="create-new-bot-dashboard-trigger"
            onClick={onCreateTrigger}
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 font-bold text-white text-xs rounded-lg transition-colors shadow"
          >
            <Plus className="w-4 h-4" /> Buat Server Baru
          </button>

          <button
            id="refresh-bots-list-btn"
            disabled={loading}
            onClick={onRefresh}
            className="p-2 border border-slate-700 bg-[#0f172a] hover:bg-slate-800 text-slate-355 hover:text-white rounded-lg transition-colors flex items-center justify-center font-semibold"
            title="Refresh List"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Grid containing Bots List Cards */}
      {filteredBots.length === 0 ? (
        <div id="no-bots-alert" className="p-16 text-center border border-dashed border-slate-800 rounded-2xl bg-[#1e293b]/40 space-y-4">
          <BotIcon className="w-12 h-12 text-slate-600 mx-auto" />
          <div className="max-w-md mx-auto">
            <h4 className="font-semibold text-white text-base">Belum Ada Bot Tersedia</h4>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">Sistem belum mendeteksi instance bot. Daftarkan bot WhatsApp baru sekarang juga untuk memulai deploy codebase menggunakan PM2!</p>
          </div>
          <button
            id="create-new-bot-empty-trigger"
            onClick={onCreateTrigger}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-lg transition-colors inline-flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Tambah Bot Pertama Anda
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="bots-grid-pane">
          {filteredBots.map((bot) => (
            <div
              id={`bot-card-${bot.id}`}
              key={bot.id}
              className="bg-[#1e293b] border border-slate-800 rounded-xl hover:border-indigo-500/60 p-5 flex flex-col justify-between hover:shadow-lg transition-all group relative overflow-hidden"
            >
              {/* Border glow styling */}
              <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-500/80 transform -translate-x-full group-hover:translate-x-0 transition-transform duration-305" />

              <div className="space-y-4">
                {/* Upper row header */}
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-[#0f172a] text-slate-305 rounded-lg border border-slate-800 font-mono">
                      <BotIcon className="w-5 h-5 text-indigo-400 group-hover:scale-110 transition-transform duration-300" />
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-sm tracking-tight leading-snug group-hover:text-indigo-400 transition-colors">{bot.name}</h4>
                      <p className="text-[10px] text-slate-505 font-mono leading-none mt-1">ID: {bot.id}</p>
                    </div>
                  </div>

                  {/* Reactive colorized connection state tag */}
                  <span className={`text-[9px] font-semibold font-mono tracking-wider uppercase px-2 py-0.5 rounded-full border ${
                    bot.status === 'running' 
                      ? 'bg-emerald-950/40 border-emerald-800 text-emerald-400' 
                      : bot.status === 'installing'
                      ? 'bg-amber-950/30 border-amber-800 text-amber-500 animate-pulse'
                      : 'bg-rose-950/40 border-rose-800 text-rose-450 text-rose-400'
                  }`}>
                    {bot.status}
                  </span>
                </div>

                {/* Body Details */}
                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed min-h-[32px]">{bot.description || 'WhatsApp Baileys bot instance.'}</p>

                {/* Specs metadata details */}
                <div className="grid grid-cols-3 gap-2 py-3.5 border-t border-b border-slate-800/60">
                  <div className="space-y-0.5 text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-mono leading-none font-semibold">Node JS</p>
                    <p className="text-xs text-slate-200 mt-1 font-mono font-semibold">v{bot.nodeVersion}</p>
                  </div>
                  <div className="space-y-0.5 text-center border-l border-r border-slate-800/40">
                    <p className="text-[9px] text-slate-500 uppercase font-mono leading-none font-semibold">RAM</p>
                    <p className="text-xs text-slate-100 mt-1 font-mono font-bold">{bot.status === 'running' ? `${bot.memory}MB` : '0MB'}</p>
                  </div>
                  <div className="space-y-0.5 text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-mono leading-none font-semibold">CPU</p>
                    <p className="text-xs text-slate-100 mt-1 font-mono font-bold">{bot.status === 'running' ? `${bot.cpu}%` : '0%'}</p>
                  </div>
                </div>
              </div>

              {/* Lower Section panel config buttons */}
              <div className="flex justify-between items-center mt-5">
                <span className="text-[10px] text-slate-500 font-mono">Exec: {bot.entryPoint || 'index.js'}</span>
                
                <button
                  id={`manage-bot-btn-${bot.id}`}
                  onClick={() => onSelectBot(bot)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-white bg-slate-800 group-hover:bg-indigo-600 py-1.5 px-3 rounded-lg border border-slate-705 group-hover:border-transparent transition-all shadow-sm"
                >
                  Manage <ExternalLink className="w-3 h-3" />
                </button>
              </div>

            </div>
          ))}
        </div>
      )}

    </div>
  );
}
