import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, ChevronDown, ChevronUp, QrCode, RefreshCw } from 'lucide-react';

export function QrPairingCard({ code, networkInfo, onRotateCode }) {
  const [tunnelUrl, setTunnelUrl] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copied, setCopied] = useState(false);

  const isRemoteBrowser = !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  const autoPublicUrl = isRemoteBrowser ? window.location.origin : null;

  const baseUrl = tunnelUrl.trim()
    ? tunnelUrl.trim().replace(/\/+$/, '')
    : autoPublicUrl || networkInfo?.publicClientUrl || networkInfo?.suggestedClientUrl || window.location.origin;

  const pairUrl = code ? `${baseUrl}/?pair=${code}` : baseUrl;

  function copyLink() {
    navigator.clipboard.writeText(pairUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Connect Your Phone
          </h3>
        </div>
        <button
          onClick={onRotateCode}
          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          New Code
        </button>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        Point your phone&apos;s camera at this QR code to open the remote control. <strong>No app download needed.</strong>
      </p>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-md shrink-0">
          <QRCodeSVG
            value={pairUrl}
            size={140}
            level="H"
            imageSettings={{
              src: '/brand/app-icon.png',
              height: 30,
              width: 30,
              excavate: true
            }}
          />
        </div>

        <div className="flex-1 space-y-3 w-full">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              6-Digit Pairing Code
            </div>
            <div className="text-2xl font-mono font-bold tracking-[0.22em] text-amber-600 dark:text-amber-400">
              {code || '------'}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Direct Phone Link</span>
              <button
                onClick={copyLink}
                className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
            <div className="text-[11px] font-mono break-all bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-700 dark:text-slate-300">
              {pairUrl}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-1 border-t border-slate-200 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
        >
          {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          Advanced: Custom Local Wi-Fi / HTTPS Tunnel URL
        </button>

        {showAdvanced && (
          <div className="mt-2.5 space-y-1.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Only needed when testing locally over Wi-Fi without Render.
            </p>
            <input
              type="url"
              value={tunnelUrl}
              onChange={(e) => setTunnelUrl(e.target.value)}
              placeholder="e.g. https://your-tunnel.trycloudflare.com"
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700/80 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>
        )}
      </div>
    </div>
  );
}
