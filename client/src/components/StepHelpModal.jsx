import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, CheckCircle2, Circle, Copy, Download, Laptop, Smartphone, X } from 'lucide-react';

export function StepHelpModal({
  step,
  onClose,
  roomCode,
  pairUrl,
  hostOnline,
  phoneOnline,
  onOpenHelperSetup,
  onSelectStep
}) {
  const [copied, setCopied] = useState(false);

  if (!step) return null;

  function copyPairUrl() {
    if (!pairUrl) return;
    navigator.clipboard.writeText(pairUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-2xl max-w-md w-full p-6 space-y-5 text-stone-900 dark:text-zinc-100 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="card-icon-badge">
              {step === 2 ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
            </span>
            <div>
              <h2 className="text-base font-semibold">
                {step === 2
                  ? 'Step 2: Scan QR on Your Phone'
                  : hostOnline && phoneOnline
                    ? 'Step 3: Devices Ready to Control'
                    : 'How to Complete Step 3'}
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                {step === 2
                  ? 'Connect your iPhone or Android browser to this room.'
                  : 'Complete the highlighted item(s) below to unlock full control.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div
              className={`rounded-xl p-3 border flex items-center gap-2.5 ${
                phoneOnline
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {phoneOnline ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 shrink-0" />
              )}
              <span className="font-medium">
                {phoneOnline
                  ? 'Phone is connected to this room!'
                  : 'Waiting for phone — follow the 3 quick steps below.'}
              </span>
            </div>

            {!phoneOnline && (
              <>
                <div className="surface-well rounded-xl p-4 flex items-center gap-4">
                  <div className="p-2 rounded-xl bg-white border border-stone-200 shrink-0">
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
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">Room Code</div>
                    <div className="text-xl font-mono font-semibold tracking-[0.14em] text-[#ea580c] dark:text-[#fb923c]">
                      {roomCode || '------'}
                    </div>
                    <button
                      type="button"
                      onClick={copyPairUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-pill text-[11px] font-medium text-stone-700 dark:text-zinc-200 cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'Link Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>

                <ol className="space-y-2 text-stone-600 dark:text-zinc-300 surface-well rounded-xl p-4">
                  <li>1. Open your phone&apos;s Camera app and point at the QR code above.</li>
                  <li>2. Tap the browser notification (or open the copied link in Chrome/Safari).</li>
                  <li>3. Step 2 automatically turns green as soon as your phone opens the page.</li>
                </ol>
              </>
            )}

            {phoneOnline && !hostOnline && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHelperSetup();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Next: Complete Step 1 (Start PC Helper)
              </button>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-xs">
            <div
              className={`rounded-xl p-4 border space-y-2.5 ${
                hostOnline
                  ? 'bg-emerald-500/8 border-emerald-500/30'
                  : 'bg-rose-500/8 border-rose-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  {hostOnline ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  <span>Step 1 · Start OmniBridge Helper</span>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    hostOnline
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {hostOnline ? 'Done' : 'Remaining'}
                </span>
              </div>
              <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
                {hostOnline
                  ? 'Helper is running on your Windows PC. Mouse, keyboard, slides, and screen lock are ready.'
                  : 'Required for moving the Windows cursor, typing, controlling slides, and locking your laptop.'}
              </p>
              {!hostOnline && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenHelperSetup();
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#ea580c] hover:bg-[#c2410c] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download &amp; Start Helper (Fix Step 1)
                </button>
              )}
            </div>

            <div
              className={`rounded-xl p-4 border space-y-2.5 ${
                phoneOnline
                  ? 'bg-emerald-500/8 border-emerald-500/30'
                  : 'bg-rose-500/8 border-rose-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  {phoneOnline ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  <span>Step 2 · Scan QR on Your Phone</span>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    phoneOnline
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {phoneOnline ? 'Done' : 'Remaining'}
                </span>
              </div>
              <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
                {phoneOnline
                  ? 'Phone browser is paired to this room.'
                  : 'Open Chrome or Safari on your phone using this room QR code.'}
              </p>
              {!phoneOnline && (
                <button
                  type="button"
                  onClick={() => onSelectStep?.(2)}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Show QR Code (Fix Step 2)
                </button>
              )}
            </div>

            {!hostOnline && (
              <div className="rounded-xl surface-well p-3 text-[11px] text-stone-600 dark:text-zinc-400">
                Even while Step 1 is pending, <strong>File Transfer</strong>, <strong>Clipboard Sync</strong>, and{' '}
                <strong>Phone Camera (144p–4K)</strong> already work in the browser.
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-800 dark:text-zinc-200 font-semibold text-xs cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}
