import { CheckCircle2, Copy, Check, Laptop, QrCode, Terminal, X } from 'lucide-react';
import { useState } from 'react';

export function SetupGuideModal({ open, onClose, serverOrigin }) {
  const [copiedBlock, setCopiedBlock] = useState('');

  if (!open) return null;

  const isLocalhost = /^(http:\/\/localhost|http:\/\/127\.0\.0\.1)/i.test(serverOrigin);
  const envSnippet = `SERVER_URL=${isLocalhost ? 'http://127.0.0.1:5000' : serverOrigin}
HOST_AGENT_SECRET=<copy-from-render-environment>
DEVICE_NAME=Meet-ASUS-Laptop`;

  const runSnippet = `cd m:\\Projects\\OmniBridge\\host-agent
node src/index.js`;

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
              <h2 className="text-lg font-bold">How to Connect Your Laptop &amp; Phone</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Quick 3-step setup so your phone controls your Windows cursor &amp; locks.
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
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-1.5">
            <div className="font-bold flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <Laptop className="w-4 h-4" />
              Easiest Way (1-Click on Your PC):
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Open <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900 font-semibold">m:\Projects\OmniBridge</code> and double-click{' '}
              <strong>Start-Laptop-Helper.cmd</strong>. Keep that terminal window open while using your phone!
            </p>
          </div>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <Terminal className="w-4 h-4 text-amber-500" />
              Or Start Manually in PowerShell
            </div>
            <div className="relative rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px]">
              <pre>{runSnippet}</pre>
              <button
                onClick={() => copyText('run', runSnippet)}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedBlock === 'run' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedBlock === 'run' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Helper Configuration (<code className="px-1 rounded bg-slate-200 dark:bg-slate-800">host-agent/.env</code>)
            </div>
            <div className="relative rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto">
              <pre>{envSnippet}</pre>
              <button
                onClick={() => copyText('env', envSnippet)}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedBlock === 'env' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedBlock === 'env' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <div className="font-semibold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <QrCode className="w-4 h-4" />
              Scan the QR Code on Your Phone
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Camera, File Teleport, and Clipboard work even without the Laptop Helper; the Helper unlocks real Windows mouse, slides, media, and lock control.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Got It, Let&apos;s Continue
        </button>
      </div>
    </div>
  );
}
