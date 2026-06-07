import React, { useEffect, useState } from 'react';
import { 
  Folder, File, FileText, ChevronRight, Plus, 
  Trash2, Upload, ArrowLeft, Save, FolderPlus, 
  FilePlus, Loader2, RefreshCw, Download
} from 'lucide-react';
import { Bot, FileItem } from '../types';

interface FileManagerProps {
  bot: Bot;
}

export default function FileManager({ bot }: FileManagerProps) {
  const [currentPath, setCurrentPath] = useState<string>('');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  
  // Editor State
  const [editingFile, setEditingFile] = useState<FileItem | null>(null);
  const [editorContent, setEditorContent] = useState('');
  
  // Modals state
  const [newItemName, setNewItemName] = useState('');
  const [creatingType, setCreatingType] = useState<'file' | 'folder' | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadTab, setUploadTab] = useState<'script' | 'zip'>('script');

  // Bulk operation states
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Custom modals/notifications state
  const [itemToDelete, setItemToDelete] = useState<FileItem | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(null), 4000);
  };

  const showError = (msg: string) => {
    setActionErrorMsg(msg);
    setTimeout(() => setActionErrorMsg(null), 5000);
  };

  const fetchFiles = async () => {
    setLoading(true);
    setSelectedPaths([]); // reset multi-selection when folder contents are requested/updated
    try {
      const res = await fetch(`/api/bots/${bot.id}/files?path=${encodeURIComponent(currentPath)}`);
      if (res.ok) {
        const data = await res.json();
        // Sort: folders first, then alphabetical file names
        const sorted = data.sort((a: FileItem, b: FileItem) => {
          if (a.isDirectory && !b.isDirectory) return -1;
          if (!a.isDirectory && b.isDirectory) return 1;
          return a.name.localeCompare(b.name);
        });
        setFiles(sorted);
      }
    } catch (e) {
      console.error('Failed to fetch files:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, [bot.id, currentPath]);

  const handleNavigate = (dirName: string) => {
    const nextPath = currentPath ? `${currentPath}/${dirName}` : dirName;
    setCurrentPath(nextPath);
  };

  const handleGoUp = () => {
    if (!currentPath) return;
    const segments = currentPath.split('/');
    segments.pop();
    setCurrentPath(segments.join('/'));
  };

  const handleBreadcrumbClick = (index: number) => {
    const segments = currentPath.split('/');
    const nextPath = segments.slice(0, index + 1).join('/');
    setCurrentPath(nextPath);
  };

  // Open file for editing
  const handleEditFile = async (file: FileItem) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/files/view?path=${encodeURIComponent(file.path)}`);
      if (res.ok) {
        const data = await res.json();
        setEditingFile(file);
        setEditorContent(data.content);
      } else {
        showError('Gagal memuat isi file.');
      }
    } catch (err) {
      console.error(err);
      showError('Gagal memuat isi file.');
    } finally {
      setLoading(false);
    }
  };

  // Save file content editing
  const handleSaveFile = async () => {
    if (!editingFile) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/files/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: editingFile.path,
          content: editorContent
        })
      });
      if (res.ok) {
        setEditingFile(null);
        fetchFiles();
        showSuccess('File berhasil disimpan!');
      } else {
        showError('Gagal menyimpan file.');
      }
    } catch (e) {
      console.error(e);
      showError('Gagal menyimpan file.');
    } finally {
      setActionLoading(false);
    }
  };

  // Create file or folder node
  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName || !creatingType) return;

    setActionLoading(true);
    const itemPath = currentPath ? `${currentPath}/${newItemName}` : newItemName;

    try {
      const res = await fetch(`/api/bots/${bot.id}/files/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: itemPath,
          isDirectory: creatingType === 'folder'
        })
      });

      if (res.ok) {
        setNewItemName('');
        setCreatingType(null);
        fetchFiles();
        showSuccess(`Berhasil membuat ${creatingType === 'folder' ? 'folder' : 'file'} baru!`);
      } else {
        const data = await res.json();
        showError(data.error || 'Gagal membuat file atau folder.');
      }
    } catch (e) {
      console.error(e);
      showError('Gagal membuat file atau folder.');
    } finally {
      setActionLoading(false);
    }
  };

  // Delete file or folder node (triggered via state)
  const handleDeleteItem = (file: FileItem) => {
    setItemToDelete(file);
  };

  // Confirm deletion action execution
  const executeDeleteItem = async () => {
    if (!itemToDelete) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/files/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: itemToDelete.path })
      });

      if (res.ok) {
        fetchFiles();
        showSuccess('Item berhasil dihapus.');
      } else {
        const data = await res.json();
        showError(data.error || 'Gagal menghapus item.');
      }
    } catch (e) {
      console.error(e);
      showError('Gagal menghapus item.');
    } finally {
      setActionLoading(false);
      setItemToDelete(null);
    }
  };

  // Bulk action deletion executor
  const executeBulkDelete = async () => {
    if (selectedPaths.length === 0) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/bots/${bot.id}/files/delete-multiple`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: selectedPaths })
      });

      if (res.ok) {
        fetchFiles();
        showSuccess('Semua item terpilih berhasil dihapus.');
      } else {
        const data = await res.json();
        showError(data.error || 'Gagal menghapus item terpilih.');
      }
    } catch (e) {
      console.error(e);
      showError('Gagal menghapus item terpilih.');
    } finally {
      setActionLoading(false);
      setShowBulkDeleteConfirm(false);
    }
  };

  // Drag and Drop & ZIP upload
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    setUploadError('');
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (uploadTab === 'zip') {
        const file = e.dataTransfer.files[0];
        if (file.name.endsWith('.zip')) {
          uploadFile(file);
        } else {
          setUploadError('Hanya support file project dengan tipe berekstensi .ZIP pada tab Zip');
        }
      } else {
        uploadScripts(e.dataTransfer.files);
      }
    }
  };

  const handleFileSelector = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    if (e.target.files && e.target.files.length > 0) {
      if (uploadTab === 'zip') {
        const file = e.target.files[0];
        if (file.name.endsWith('.zip')) {
          uploadFile(file);
        } else {
          setUploadError('Hanya support file project dengan tipe berekstensi .ZIP pada tab Zip');
        }
      } else {
        uploadScripts(e.target.files);
      }
    }
  };

  const uploadScripts = async (fileList: FileList) => {
    setLoading(true);
    const formData = new FormData();
    for (let i = 0; i < fileList.length; i++) {
      formData.append('files', fileList[i]);
    }

    try {
      const res = await fetch(`/api/bots/${bot.id}/files/upload-raw?path=${encodeURIComponent(currentPath)}`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        await res.json();
        fetchFiles();
        showSuccess(`Berhasil mengunggah ${fileList.length} file script ke folder aktif!`);
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Proses upload file script gagal.');
      }
    } catch (err: any) {
      setUploadError(err.message || 'Gagal mengunggah file script.');
    } finally {
      setLoading(false);
    }
  };

  const uploadFile = async (file: File) => {
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`/api/bots/${bot.id}/upload`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        await res.json();
        fetchFiles();
        showSuccess('File ZIP berhasil diupload dan diekstrak!');
      } else {
        const data = await res.json();
        setUploadError(data.error || 'Proses upload dan ekstraksi zip gagal.');
      }
    } catch (err: any) {
      setUploadError(err.message || 'Network Uploader Error');
    } finally {
      setLoading(false);
    }
  };

  // Helper format size
  const formatSize = (bytes?: number) => {
    if (!bytes) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  // Render file editor view
  if (editingFile) {
    return (
      <div className="bg-[#1e293b] border border-slate-800 rounded-xl p-6 space-y-4 shadow-xl">
        <div className="flex justify-between items-center border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <button 
              id="back-to-files"
              onClick={() => setEditingFile(null)}
              className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h4 className="font-semibold text-white text-base font-sans flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-400" /> Mengedit: {editingFile.name}
              </h4>
              <p className="text-xs text-slate-400 font-mono">Lokasi: bots/{bot.id}/{editingFile.path}</p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              id="cancel-editing-btn"
              onClick={() => setEditingFile(null)}
              className="px-3.5 py-1.5 text-xs text-slate-300 font-semibold bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors border border-slate-700"
            >
              Batal
            </button>
            <button
              id="save-editing-btn"
              disabled={actionLoading}
              onClick={handleSaveFile}
              className="flex items-center gap-1 px-4 py-1.5 text-xs text-white font-semibold bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors shadow disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> Simpan File
            </button>
          </div>
        </div>

        {/* Text Area Code Editor */}
        <div id="code-editor-wrapper" className="relative group rounded-lg border border-slate-700 overflow-hidden">
          <textarea
            id="file-editor-textarea"
            value={editorContent}
            onChange={(e) => setEditorContent(e.target.value)}
            className="w-full h-[500px] bg-[#090d16] text-slate-200 font-mono text-xs p-5 focus:outline-none leading-relaxed resize-y max-h-[800px]"
            spellCheck="false"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 font-sans">
      
      {/* File Listings */}
      <div className="lg:col-span-2 space-y-4">
        
        {/* Navigation Breadcrumbs & Controls */}
        <div className="bg-[#1e293b] border border-slate-800 rounded-xl p-4 flex justify-between items-center gap-4 flex-wrap shadow">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-1 text-xs text-slate-300 font-mono overflow-x-auto py-1">
            <button 
              id="file-breadcrumb-root"
              onClick={() => setCurrentPath('')} 
              className="text-indigo-400 hover:underline font-semibold font-sans text-sm"
            >
              /bots/{bot.id}
            </button>
            
            {currentPath.split('/').filter(Boolean).map((segment, idx) => (
              <React.Fragment key={idx}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                <button
                  id={`file-breadcrumb-segment-${idx}`}
                  onClick={() => handleBreadcrumbClick(idx)}
                  className="hover:underline text-slate-200 hover:text-white"
                >
                  {segment}
                </button>
              </React.Fragment>
            ))}
          </div>

          {/* Quick buttons */}
          <div className="flex items-center gap-2" id="file-creator-triggers">
            <a
              id="download-bot-zip-link"
              href={`/api/bots/${bot.id}/files/download-zip`}
              download
              className="flex items-center gap-1 px-3 py-1.5 text-xs text-emerald-300 hover:text-white font-semibold bg-emerald-950/45 border border-emerald-800 hover:bg-emerald-900/60 rounded-lg transition-colors shadow"
              title="Download seluruh project sebagai file ZIP"
            >
              <Download className="w-3.5 h-3.5" /> Unduh ZIP
            </a>
            <button
              id="trigger-create-file"
              onClick={() => { setCreatingType('file'); setNewItemName(''); }}
              className="flex items-center gap-1 px-3 py-1.5 text-xs text-slate-200 font-semibold bg-slate-800 border border-slate-700 hover:bg-slate-700/80 rounded-lg transition-colors"
            >
              <FilePlus className="w-3.5 h-3.5" /> File Baru
            </button>
            <button
              id="trigger-create-folder"
              onClick={() => { setCreatingType('folder'); setNewItemName(''); }}
              className="flex items-center gap-1 px-3 py-1.5 text-xs text-slate-200 font-semibold bg-slate-800 border border-slate-700 hover:bg-slate-700/80 rounded-lg transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" /> Folder Baru
            </button>
            <button
              id="refresh-file-tree"
              onClick={fetchFiles}
              className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-all font-semibold"
              title="Refresh Files"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Create Input Field form overlay */}
        {creatingType && (
          <form onSubmit={handleCreateItem} className="bg-slate-800/80 border border-indigo-500/40 p-3 rounded-lg flex items-center justify-between gap-3 motion-slide-in" id="entity-generator-form">
            <div className="flex-1 flex items-center gap-2">
              {creatingType === 'folder' ? <Folder className="w-4 h-4 text-amber-400" /> : <File className="w-4 h-4 text-indigo-400" />}
              <input
                id="entity-name-input"
                type="text"
                autoFocus
                placeholder={`Isi nama ${creatingType}... (misal: plugin.js)`}
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className="bg-[#0f172a] border border-slate-700 rounded px-2.5 py-1 text-white text-xs w-full focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            <div className="flex gap-1.5">
              <button
                id="submit-entity-btn"
                type="submit"
                disabled={actionLoading}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-3 py-1.5 font-semibold rounded"
              >
                Simpan
              </button>
              <button
                id="cancel-entity-btn"
                type="button"
                onClick={() => setCreatingType(null)}
                className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs px-3 py-1.5 font-semibold rounded"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {/* Files Grid and Table */}
        <div className="bg-[#1e293b] border border-slate-800 rounded-xl overflow-hidden shadow">
          {loading ? (
            <div className="p-16 text-center space-y-2">
              <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mx-auto" />
              <p className="text-slate-400 text-xs font-mono">Sedang memproses files...</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60 flex flex-col">
              
              {/* Optional Header Row for Multi-Select */}
              {files.length > 0 && (
                <div className="flex justify-between items-center px-5 py-2.5 bg-[#0f172a]/50 border-b border-slate-800/85">
                  <div className="flex items-center gap-3">
                    <input
                      id="select-all-files-checkbox"
                      type="checkbox"
                      checked={files.length > 0 && selectedPaths.length === files.length}
                      onChange={() => {
                        if (selectedPaths.length === files.length) {
                          setSelectedPaths([]);
                        } else {
                          setSelectedPaths(files.map(f => f.path));
                        }
                      }}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500 focus:ring-offset-slate-900 cursor-pointer"
                    />
                    <label htmlFor="select-all-files-checkbox" className="text-xs font-semibold text-slate-300 select-none cursor-pointer">
                      Pilih Semua ({selectedPaths.length} dari {files.length} terpilih)
                    </label>
                  </div>

                  {selectedPaths.length > 0 && (
                    <button
                      id="bulk-delete-trigger-btn"
                      type="button"
                      onClick={() => setShowBulkDeleteConfirm(true)}
                      className="flex items-center gap-1.5 px-3 py-1 bg-red-950/50 border border-red-800 hover:bg-red-900/60 font-semibold text-red-200 text-xs rounded transition-all shadow"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" /> Hapus Terpilih ({selectedPaths.length})
                    </button>
                  )}
                </div>
              )}

              {/* Parent Directory Link */}
              {currentPath && (
                <div 
                  id="file-go-up"
                  onClick={handleGoUp}
                  className="flex items-center gap-3 px-5 py-3 text-slate-400 hover:bg-[#0f172a]/40 hover:text-white cursor-pointer select-none transition-colors text-xs font-semibold"
                >
                  <Folder className="w-4 h-4 text-emerald-600" />
                  <span>.. (Kembali ke folder sebelumnya)</span>
                </div>
              )}

              {files.length === 0 ? (
                <div className="p-16 text-center space-y-2 text-slate-500">
                  <File className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-xs">Folder kosong. Tarik file ZIP atau gunakan menu di atas untuk mengisi item.</p>
                </div>
              ) : (
                files.map((file) => {
                  const isChecked = selectedPaths.includes(file.path);
                  return (
                    <div 
                      key={file.path} 
                      className={`flex justify-between items-center px-5 py-3 hover:bg-[#0f172a]/30 group transition-all ${isChecked ? 'bg-indigo-950/20' : ''}`}
                    >
                      {/* Left: Checkbox + Item Name */}
                      <div className="flex items-center gap-3.5 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            if (isChecked) {
                              setSelectedPaths(prev => prev.filter(p => p !== file.path));
                            } else {
                              setSelectedPaths(prev => [...prev, file.path]);
                            }
                          }}
                          className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500 focus:ring-offset-slate-900 cursor-pointer flex-shrink-0"
                        />

                        {file.isDirectory ? (
                          <div 
                            id={`file-folder-node-${file.name}`}
                            onClick={() => handleNavigate(file.name)}
                            className="flex items-center gap-3 cursor-pointer select-none truncate"
                          >
                            <Folder className="w-4.5 h-4.5 text-amber-500 fill-amber-500/20 flex-shrink-0" />
                            <span className="text-slate-200 text-sm font-medium hover:text-indigo-400 font-mono transition-colors truncate">{file.name}</span>
                          </div>
                        ) : (
                          <div 
                            id={`file-document-node-${file.name}`}
                            onClick={() => handleEditFile(file)}
                            className="flex items-center gap-3 cursor-pointer select-none truncate"
                          >
                            <FileText className="w-4.5 h-4.5 text-indigo-400 flex-shrink-0" />
                            <span className="text-slate-300 text-sm font-medium hover:text-indigo-400 font-mono transition-colors truncate">{file.name}</span>
                          </div>
                        )}
                      </div>

                      {/* Right: Metadata Actions */}
                      <div className="flex items-center gap-4 text-xs font-mono text-slate-500 flex-shrink-0">
                        {!file.isDirectory && <span>{formatSize(file.size)}</span>}
                        
                        <div className="opacity-0 group-hover:opacity-100 flex items-center transition-opacity">
                          <button
                            id={`delete-file-btn-${file.name}`}
                            onClick={() => handleDeleteItem(file)}
                            className="p-1 hover:text-rose-400 rounded text-slate-400 hover:bg-slate-800 transition-colors"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

            </div>
          )}
        </div>

      </div>

      {/* ZIP Drag and Drop Uploader Column */}
      <div className="space-y-4">
        <div className="bg-[#1e293b] border border-slate-800 rounded-xl p-5 shadow-lg space-y-4 flex flex-col">
          {/* Tabs header */}
          <div className="flex border-b border-slate-800 pb-2">
            <button
              id="upload-tab-script-btn"
              type="button"
              onClick={() => { setUploadTab('script'); setUploadError(''); }}
              className={`flex-1 text-center pb-2 text-[11px] font-bold tracking-wide transition-all ${
                uploadTab === 'script'
                  ? 'text-indigo-400 border-b-2 border-indigo-500'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Unggah Script / File
            </button>
            <button
              id="upload-tab-zip-btn"
              type="button"
              onClick={() => { setUploadTab('zip'); setUploadError(''); }}
              className={`flex-1 text-center pb-2 text-[11px] font-bold tracking-wide transition-all ${
                uploadTab === 'zip'
                  ? 'text-indigo-400 border-b-2 border-indigo-500'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Unggah ZIP Project
            </button>
          </div>

          <div className="pt-1">
            {uploadTab === 'script' ? (
              <div>
                <h5 className="font-semibold text-white text-sm flex items-center gap-2">
                  <Upload className="w-4 h-4 text-indigo-400" /> Unggah Script Baru
                </h5>
                <p className="text-slate-400 text-[11px] mt-1">
                  Upload file script ke folder aktif:{' '}
                  <span className="text-indigo-400 font-semibold font-mono">
                    /bots/{bot.id}/{currentPath ? currentPath : ''}
                  </span>
                </p>
              </div>
            ) : (
              <div>
                <h5 className="font-semibold text-white text-sm flex items-center gap-2">
                  <Upload className="w-4 h-4 text-indigo-400" /> Upload File Project (.ZIP)
                </h5>
                <p className="text-slate-400 text-[11px] mt-1">
                  Unggah file zip codebase bot untuk diekstrak otomatis di server directory.
                </p>
              </div>
            )}
          </div>

          {/* Upload Drop Zone area */}
          <div
            id="drag-file-uploader-zone"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
              dragging
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-800 hover:border-slate-700 bg-[#0f172a]/60 hover:bg-[#0f172a]/90'
            }`}
          >
            {uploadTab === 'script' ? (
              <>
                <input
                  id="file-raw-selector-input"
                  type="file"
                  multiple
                  onChange={handleFileSelector}
                  className="hidden"
                />
                <label htmlFor="file-raw-selector-input" className="cursor-pointer space-y-3 block">
                  <Upload className="w-10 h-10 text-slate-500 mx-auto" />
                  <div>
                    <p className="text-xs text-slate-200 font-semibold">Tarik & Lepas File ke Sini</p>
                    <p className="text-[10px] text-slate-400 mt-1">Atau klik untuk memilih satu/banyak script (.js, .json, .ts, dll)</p>
                  </div>
                </label>
              </>
            ) : (
              <>
                <input
                  id="file-zip-selector-input"
                  type="file"
                  accept=".zip"
                  onChange={handleFileSelector}
                  className="hidden"
                />
                <label htmlFor="file-zip-selector-input" className="cursor-pointer space-y-3 block">
                  <Upload className="w-10 h-10 text-slate-500 mx-auto" />
                  <div>
                    <p className="text-xs text-slate-200 font-semibold">Tarik & Lepas File ZIP kemari</p>
                    <p className="text-[10px] text-slate-400 mt-1">Atau click untuk memilih (.zip)</p>
                  </div>
                </label>
              </>
            )}
          </div>

          {uploadError && (
            <div id="file-uploader-err" className="p-3 bg-red-950/40 border border-red-800/50 text-red-200 text-xs rounded-lg">
              {uploadError}
            </div>
          )}

          {uploadTab === 'script' ? (
            <div className="bg-[#0f172a]/40 p-4 border border-slate-800/80 rounded-lg text-slate-400 text-[11px] space-y-1.5">
              <p className="font-semibold text-slate-300">💡 Unggah Langsung:</p>
              <p>File script/konfigurasi yang diupload akan disimpan langsung ke folder aktif saat ini.</p>
              <p>Mendukung upload banyak file sekaligus.</p>
            </div>
          ) : (
            <div className="bg-[#0f172a]/40 p-4 border border-slate-800/80 rounded-lg text-slate-400 text-[11px] space-y-1.5">
              <p className="font-semibold text-slate-300">💡 Ekstraksi Otomatis:</p>
              <p>Sistem akan otomatis mengekstrak file ZIP yang diupload langsung ke dalam folder directory bot.</p>
              <p>Membantu memulihkan atau memasang codebase utuh dengan cepat.</p>
            </div>
          )}
        </div>
      </div>

      {/* Custom Confirmation Modal for File/Folder deletion */}
      {itemToDelete && (
        <div id="delete-item-confirmation-modal" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 motion-fade-in">
          <div className="bg-[#1e293b] border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 motion-scale-in">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 bg-red-500/10 rounded-lg">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">Hapus File / Folder</h3>
            </div>
            
            <p className="text-slate-300 text-xs leading-relaxed">
              Apakah Anda yakin ingin menghapus <strong className="text-white">"{itemToDelete.name}"</strong>? File atau folder ini akan terhapus secara permanen dari server. Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="flex gap-2.5 justify-end pt-1">
              <button
                id="cancel-delete-item-btn"
                onClick={() => setItemToDelete(null)}
                disabled={actionLoading}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                id="confirm-delete-item-btn"
                onClick={executeDeleteItem}
                disabled={actionLoading}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-red-600/10 disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  'Hapus'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Confirmation Modal for Bulk deletion */}
      {showBulkDeleteConfirm && (
        <div id="bulk-delete-confirmation-modal" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 motion-fade-in">
          <div className="bg-[#1e293b] border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 motion-scale-in">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 bg-red-500/10 rounded-lg">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">Hapus Beberapa File / Folder</h3>
            </div>
            
            <p className="text-slate-300 text-xs leading-relaxed">
              Apakah Anda yakin ingin menghapus <strong className="text-white">{selectedPaths.length} item</strong> terpilih? Semua file dan folder ini akan terhapus secara permanen dari server. Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="flex gap-2.5 justify-end pt-1">
              <button
                id="cancel-bulk-delete-btn"
                onClick={() => setShowBulkDeleteConfirm(false)}
                disabled={actionLoading}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                id="confirm-bulk-delete-btn"
                onClick={executeBulkDelete}
                disabled={actionLoading}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-red-600/10 disabled:opacity-50"
              >
                {actionLoading ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  'Ya, Hapus Semua'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Success Alert Toast */}
      {actionSuccessMsg && (
        <div id="toast-success-alert" className="fixed bottom-5 right-5 bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 text-xs px-4 py-3 rounded-lg shadow-xl flex items-center gap-2.5 z-50 motion-slide-in">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* Floating Error Alert Toast */}
      {actionErrorMsg && (
        <div id="toast-error-alert" className="fixed bottom-5 right-5 bg-red-950/95 border border-red-500/50 text-red-200 text-xs px-4 py-3 rounded-lg shadow-xl flex items-center gap-2.5 z-50 motion-slide-in">
          <span className="w-2 h-2 rounded-full bg-red-400" />
          <span>{actionErrorMsg}</span>
        </div>
      )}

    </div>
  );
}
