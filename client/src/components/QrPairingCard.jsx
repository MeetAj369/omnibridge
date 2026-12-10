import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, Globe, QrCode, RefreshCw } from 'lucide-react';

export function QrPairingCard({ code, networkInfo, onRotateCode }) {
  const [tunnelUrl, setTunnelUrl] = useState('');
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
    <div className="glass-panel rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">Instant QR Device Pairing</h3>
        </div>
        <button
          onClick={onRotateCode}
          className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-1 rounded-lg cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          New Code
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="p-3 rounded-2xl bg-white shadow-lg shrink-0">
          <QRCodeSVG value={pairUrl} size={136} level="M" />
        </div>

        <div className="flex-1 space-y-2.5 w-full">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Room Pairing Code</div>
            <div className="text-2xl font-mono font-bold tracking-[0.22em] text-cyan-300">
              {code || '------'}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>Pair URL (Scan with Phone Camera)</span>
              <button
                onClick={copyLink}
                className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="text-[11px] font-mono break-all bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-300">
              {pairUrl}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
        <label className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-indigo-400" />
          Optional HTTPS Tunnel URL (Unlocks iPhone/Android Gyro & Camera)
        </label>
        <input
          type="url"
          value={tunnelUrl}
          onChange={(e) => setTunnelUrl(e.target.value)}
          placeholder="e.g. https://your-tunnel.trycloudflare.com"
          className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
        />
      </div>
    </div>
  );
}
