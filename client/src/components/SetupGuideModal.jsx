import { CheckCircle2, Copy, Check, Laptop, QrCode, Terminal, X } from 'lucide-react';
import { useState } from 'react';

export function SetupGuideModal({ open, onClose, serverOrigin }) {
  const [copiedBlock, setCopiedBlock] = useState('');

  if (!open) return null;

  const isLocalhost = /^(http:\/\/localhost|http:\/\/127\.0\.0\.1)/i.test(serverOrigin);
  const envSnippet = `SERVER_URL=${isLocalhost ? 'http://127.0.0.1:5000' : serverOrigin}
HOST_AGENT_SECRET=<copy-from-render-environment>
DEVICE_NAME=My-Windows-Laptop`;

  const runSnippet = `cd m:\\Projects\\OmniBridge\\host-agent
npm.cmd run dev`;

  function copyText(key, text) {
    navigator.clipboard.writeText(text);
    setCopiedBlock(key);
    setTimeout(() => setCopiedBlock(''), 1800);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl max-w-lg w-full p-6 space-y-5 text-slate-800 dark:text-slate-100">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">How to Connect Your Laptop & Phone</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A quick 3-step setup so your phone can control this computer.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-2 text-cyan-700 dark:text-cyan-300">
              <Laptop className="w-4 h-4" />
              Step 1: Link Laptop Helper (Needed for Mouse & Screen Lock)
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Websites alone cannot move your Windows mouse or lock your computer for security reasons.
              Run the small <strong>Laptop Helper</strong> (<code className="px-1 rounded bg-slate-200 dark:bg-slate-800">host-agent</code>) on your PC using these settings in <code className="px-1 rounded bg-slate-200 dark:bg-slate-800">host-agent/.env</code>:
            </p>
            <div className="relative rounded-xl bg-slate-900 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto">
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

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
              <Terminal className="w-4 h-4" />
              Step 2: Start the Helper in PowerShell
            </div>
            <div className="relative rounded-xl bg-slate-900 text-slate-100 p-3 font-mono text-[11px]">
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

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <div className="font-semibold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
              <QrCode className="w-4 h-4" />
              Step 3: Scan the QR Code With Your Phone
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Open your iPhone or Android camera, scan the QR code on the dashboard, and tap the link. No app download needed!
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          Got It, Let&apos;s Continue
        </button>
      </div>
    </div>
  );
}
