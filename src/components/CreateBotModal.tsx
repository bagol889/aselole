import React, { useState } from 'react';
import { X, Bot } from 'lucide-react';
import { BotMeta } from '../types';

interface CreateBotModalProps {
  onClose: () => void;
  onCreated: (bot: BotMeta) => void;
}

export default function CreateBotModal({ onClose, onCreated }: CreateBotModalProps) {
  const [name, setName] = useState('');
  const [id] = useState(() => 'bot-' + Math.random().toString(36).substring(2, 11));
  const [nodeVersion, setNodeVersion] = useState('20');
  const [entryPoint] = useState('index.js');
  const [description, setDescription] = useState('');
  const [pairingMode] = useState<'qr' | 'code'>('qr');
  const [pairingPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !id || !nodeVersion || !entryPoint) {
      setError('Harap isi semua kolom wajib!');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/bots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          name,
          nodeVersion,
          entryPoint,
          description,
          pairingMode,
          pairingPhoneNumber: ''
        })
      });

      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error('Server backend tidak merespon dalam format JSON. Jika Anda mendeploy di Vercel, panel ini tidak akan berfungsi karena Vercel merupakan platform Serverless (tidak mendukung proses background, file write persisten, & WebSockets). Silakan jalankan di Google Cloud Run (melalui AI Studio) atau VPS Anda sendiri agar backend Express & Socket.IO berjalan normal.');
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat bot.');
      }

      onCreated(data.bot);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="create-modal-container" className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div id="create-modal-card" className="bg-[#1e293b] border border-slate-700 rounded-xl w-full max-w-md shadow-2xl overflow-hidden motion-scale-in">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-indigo-400" id="create-bot-icon" />
            <h3 className="font-semibold text-lg text-white font-sans tracking-tight">Buat Server Baru</h3>
          </div>
          <button 
            id="close-create-modal-btn"
            onClick={onClose} 
            className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-slate-800 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div id="create-bot-error" className="p-3 bg-red-950/50 border border-red-800 rounded-lg text-red-200 text-sm">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-mono text-slate-400 uppercase tracking-wider block">Nama Server</label>
            <input
              id="input-bot-name"
              type="text"
              required
              placeholder="Isi disini"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#0f172a] border border-slate-700 rounded-lg py-2 px-3 text-white text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-sans"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-mono text-slate-400 uppercase tracking-wider block">Deskripsi</label>
            <input
              id="input-bot-desc"
              type="text"
              placeholder="Isi disini"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#0f172a] border border-slate-700 rounded-lg py-2 px-3 text-white text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-sans"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-mono text-slate-400 uppercase tracking-wider block">Versi Node.js</label>
            <select
              id="select-node-version"
              value={nodeVersion}
              onChange={(e) => setNodeVersion(e.target.value)}
              className="w-full bg-[#0f172a] border border-slate-700 rounded-lg py-2 px-3 text-white text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
            >
              <option value="18">Node.js v18 (LTS)</option>
              <option value="19">Node.js v19</option>
              <option value="20">Node.js v20 (LTS)</option>
              <option value="21">Node.js v21</option>
              <option value="22">Node.js v22 (LTS)</option>
              <option value="23">Node.js v23</option>
              <option value="24">Node.js v24 (LTS)</option>
            </select>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 justify-end pt-4 border-t border-slate-800">
            <button
              id="cancel-create-bot-btn"
              type="button"
              onClick={onClose}
              disabled={loading}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold py-2 px-4 rounded-lg transition-colors border border-slate-700"
            >
              Batal
            </button>
            <button
              id="submit-create-bot-btn"
              type="submit"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold py-2 px-5 rounded-lg transition-colors shadow-lg disabled:opacity-50 flex items-center justify-center min-w-[100px]"
            >
              {loading ? 'Membuat...' : 'Buat Server'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
