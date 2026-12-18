import {
  Camera,
  CheckCircle2,
  Clipboard,
  FileUp,
  Globe,
  MousePointer2,
  Presentation,
  X
} from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: MousePointer2,
    title: 'Touchpad, Air-Mouse & Keyboard',
    brief: 'Steer the pointer and type from across the room.',
    details:
      'Hardware-level mouse movement, 2-finger scroll and right-click, Drag Hold, gyro aiming, plus phone keyboard typing and shortcuts (Enter, Backspace, Alt+Tab, Win+D).'
  },
  {
    icon: Camera,
    title: 'Front & Back Phone Camera (144p–4K)',
    brief: 'Wireless webcam for meetings, interviews and lab demos.',
    details:
      'Stream your front lens for video calls or flip to your rear camera to show notebooks, whiteboards or hardware setups, with floating Picture-in-Picture and PNG snapshots.'
  },
  {
    icon: FileUp,
    title: 'All-Type Multi-File Transfer',
    brief: 'Move .apk, .exe, .zip, video, PDF or photos directly.',
    details:
      'Drop batches of any file format with automatic SHA-256 verification. Up to 100 MB over cloud relay and unlimited over local Wi-Fi P2P.'
  },
  {
    icon: Clipboard,
    title: 'Shared Clipboard',
    brief: 'Copy links, codes or OTPs across devices.',
    details:
      'Send copied text from your phone straight into the Windows clipboard and vice versa without messaging apps.'
  },
  {
    icon: Presentation,
    title: 'Slides, Media & Screen Lock',
    brief: 'Control presentations and lock Windows in one tap.',
    details:
      'Step through slides (Next, Prev, F5, ESC), adjust volume or play/pause media, and trigger manual or disconnect auto-lock.'
  },
  {
    icon: Globe,
    title: 'Private Per-Room Pairing',
    brief: 'Works in iPhone and Android browsers without an app.',
    details:
      'Every browser session creates its own 6-digit code and optional 1-click Windows Helper script bound strictly to that room.'
  }
];

export function FeatureShowcaseModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-2xl max-w-3xl w-full p-6 space-y-5 text-stone-900 dark:text-zinc-100 max-h-[90vh] overflow-y-auto cursor-default"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Capabilities</h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Everything included across Windows, macOS, iPhone and Android.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg glass-pill hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl surface-well p-4 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-stone-700 dark:text-zinc-300" />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-stone-900 dark:text-zinc-100 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-medium text-[#ea580c] dark:text-[#fb923c]">
                      {item.brief}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                  {item.details}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#171614] hover:bg-stone-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
