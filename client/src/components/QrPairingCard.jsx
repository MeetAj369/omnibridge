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
        <div className="flex items-center gap-2.5">
          <span className="card-icon-badge">
            <QrCode className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 leading-tight">
              Pair Your Phone
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Scan with phone camera · No app needed
            </p>
          </div>
        </div>
        <button
          onClick={onRotateCode}
          className="inline-flex items-center gap-1.5 text-xs font-medium glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-200 px-2.5 py-1 rounded-lg cursor-pointer transition"
        >
          <RefreshCw className="w-3 h-3" />
          New Code
        </button>
      </div>

      <div className="surface-well rounded-xl p-3.5 flex items-center gap-4">
        <div className="p-2 rounded-xl bg-white border border-stone-200/90 shadow-xs shrink-0">
          <QRCodeSVG
            value={pairUrl}
            size={104}
            level="H"
            imageSettings={{
              src: '/brand/app-icon.png',
              height: 22,
              width: 22,
              excavate: true
            }}
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <div className="text-[11px] font-medium text-stone-500 dark:text-zinc-400">
            6-Digit Room Code
          </div>
          <div className="text-xl xl:text-2xl font-mono font-semibold tracking-[0.14em] text-[#ea580c] dark:text-[#fb923c]">
            {code || '------'}
          </div>
          <div className="text-[11px] text-stone-600 dark:text-zinc-400 leading-snug">
            Works on iPhone &amp; Android Chrome / Safari
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] text-stone-500 dark:text-zinc-400 flex items-center justify-between">
          <span>Direct browser link</span>
          <button
            onClick={copyLink}
            className="inline-flex items-center gap-1 font-medium text-stone-800 dark:text-zinc-200 hover:underline cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="text-[11px] font-mono break-all surface-well rounded-lg px-3 py-2 text-stone-700 dark:text-zinc-300">
          {pairUrl}
        </div>
      </div>

      <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-[11px] font-medium text-stone-500 dark:text-zinc-400 hover:text-stone-800 dark:hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
        >
          {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          Custom LAN / HTTPS URL
        </button>

        {showAdvanced && (
          <div className="mt-2.5 space-y-1.5">
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Optional override when testing over local Wi-Fi without a cloud URL.
            </p>
            <input
              type="url"
              value={tunnelUrl}
              onChange={(e) => setTunnelUrl(e.target.value)}
              placeholder="https://your-tunnel.trycloudflare.com"
              className="w-full rounded-lg surface-well px-3 py-2 text-xs text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 focus:outline-none focus:border-orange-500"
            />
          </div>
        )}
      </div>
    </div>
  );
}
