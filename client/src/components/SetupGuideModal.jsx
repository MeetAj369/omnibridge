import { CheckCircle2, Copy, Check, Download, Globe, Laptop, Terminal, X } from 'lucide-react';
import { useState } from 'react';
import { apiUrl } from '../config/env';

export function SetupGuideModal({ open, onClose, serverOrigin, roomCode, hostOnline }) {
  const [copiedBlock, setCopiedBlock] = useState('');

  if (!open) return null;

  const cleanCode = String(roomCode || '').trim().toUpperCase();
  const downloadHref = cleanCode ? apiUrl(`/api/download-helper?code=${cleanCode}`) : '#';
  const fileName = cleanCode ? `OmniBridge-Helper-${cleanCode}.cmd` : 'OmniBridge-Helper.cmd';

  const nodeSnippet = `git clone https://github.com/MeetAj369/omnibridge.git
cd omnibridge/host-agent && npm install
node src/index.js --room=${cleanCode || '<ROOM_CODE>'} --server=${serverOrigin}`;

  function copyText(key, text) {
    navigator.clipboard.writeText(text);
    setCopiedBlock(key);
    setTimeout(() => setCopiedBlock(''), 1800);
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-2xl max-w-lg w-full p-6 space-y-5 text-stone-900 dark:text-zinc-100 max-h-[90vh] overflow-y-auto cursor-default"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/brand/app-icon.png" alt="OmniBridge" className="w-9 h-9 rounded-lg" />
            <div>
              <h2 className="text-base font-semibold">Laptop Helper Setup</h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Per-room desktop bridge for mouse, keyboard, slides and screen lock.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="rounded-xl surface-well p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold flex items-center gap-2 text-stone-900 dark:text-zinc-100">
                <Laptop className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                Windows 10 / 11 (No install needed)
              </div>
              {hostOnline ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-medium text-[10px]">
                  Connected
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-medium text-[10px]">
                  Not Connected
                </span>
              )}
            </div>
            <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
              Download the standalone PowerShell launcher bound exclusively to room{' '}
              <span className="font-mono font-semibold text-[#ea580c] dark:text-[#fb923c]">
                {cleanCode || '------'}
              </span>
              .
            </p>
            <a
              href={downloadHref}
              download={fileName}
              className={`w-full py-2.5 px-4 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition ${
                !cleanCode ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Download className="w-4 h-4" />
              Download {fileName}
            </a>
            <p className="text-[11px] text-stone-500 dark:text-zinc-500 leading-relaxed">
              Double-click the file to run. If Windows SmartScreen prompts on a newly downloaded script, choose{' '}
              <strong>More info → Run anyway</strong>.
            </p>
          </div>

          <div className="rounded-xl surface-well p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-2 text-stone-800 dark:text-zinc-200">
              <Terminal className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
              macOS / Linux (Node.js)
            </div>
            <div className="relative rounded-lg bg-[#0e0e10] text-zinc-100 border border-zinc-800 p-3 font-mono text-[11px] overflow-x-auto">
              <pre>{nodeSnippet}</pre>
              <button
                onClick={() => copyText('node', nodeSnippet)}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedBlock === 'node' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedBlock === 'node' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="rounded-xl surface-well p-3.5 space-y-1">
            <div className="font-semibold flex items-center gap-2 text-stone-800 dark:text-zinc-200">
              <Globe className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
              Browser-Only Features
            </div>
            <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
              File transfer, shared clipboard, and 144p–4K wireless camera work immediately in your phone browser without running the desktop helper.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Done
        </button>
      </div>
    </div>
  );
}
