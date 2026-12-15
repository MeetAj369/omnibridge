import { CheckCircle2, Copy, Check, Download, Globe, Laptop, QrCode, Terminal, X } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl max-w-lg w-full p-6 space-y-5 text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/brand/app-icon.png" alt="OmniBridge" className="w-10 h-10 rounded-xl shadow" />
            <div>
              <h2 className="text-lg font-bold">Connect Any Laptop &amp; Phone Worldwide</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Private per-room bridge — works on anyone&apos;s Windows PC, Mac, or Linux computer.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <Laptop className="w-4 h-4" />
                Step 1 · Windows PC (1-Click, No Install Needed)
              </div>
              {hostOnline && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px]">
                  Connected
                </span>
              )}
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Downloads a lightweight script bound strictly to your active room{' '}
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                {cleanCode || '------'}
              </span>
              . Uses built-in Windows PowerShell — no Node.js or secret setup needed.
            </p>
            <a
              href={downloadHref}
              download={fileName}
              className={`w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition ${
                !cleanCode ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Download className="w-4 h-4" />
              Download {fileName}
            </a>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Double-click the downloaded file to start controlling your cursor, slides, volume, and screen lock. If Windows Defender SmartScreen prompts on a fresh script, choose{' '}
              <strong>More info → Run anyway</strong>.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <Terminal className="w-4 h-4 text-amber-500" />
              macOS / Linux / Developer Helper (Node.js)
            </div>
            <div className="relative rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto">
              <pre>{nodeSnippet}</pre>
              <button
                onClick={() => copyText('node', nodeSnippet)}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedBlock === 'node' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedBlock === 'node' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <div className="font-semibold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <Globe className="w-4 h-4" />
              <QrCode className="w-4 h-4" />
              Step 2 · Pair Any Phone From Anywhere
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Scan the QR code with iPhone or Android. Camera broadcast (144p–4K), Shared Clipboard, and All-Type File Teleport work instantly with zero install; the Helper adds native OS mouse, slides, and lock only for your room.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Done
        </button>
      </div>
    </div>
  );
}
