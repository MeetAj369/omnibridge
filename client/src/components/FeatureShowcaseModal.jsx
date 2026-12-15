import {
  Camera,
  CheckCircle2,
  Clipboard,
  FileUp,
  Globe,
  Keyboard,
  Lock,
  MousePointer2,
  Presentation,
  Sparkles,
  X
} from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: MousePointer2,
    color: 'text-amber-500',
    bg: 'bg-amber-500/12 border-amber-500/25',
    title: 'Touchpad, Air-Mouse & Remote Keyboard',
    brief: 'Control your laptop cursor & type from across the room.',
    details:
      'Hardware-grade cursor motion, 2-finger scroll & right-click, Drag Hold, gyro wave aiming, plus live phone keyboard typing & shortcuts (Enter, Backspace, Alt+Tab, Win+D).'
  },
  {
    icon: Camera,
    color: 'text-sky-500',
    bg: 'bg-sky-500/12 border-sky-500/25',
    title: 'Front & Back 4K Phone Camera + PiP',
    brief: 'Crisp webcam upgrade for meetings, interviews & demos.',
    details:
      'Use your Front Camera for Google Meet/Zoom interviews or flip to Rear Camera as an overhead notebook/lab doc-cam (144p to 4K), with floating PiP & 1-click PNG Snapshot.'
  },
  {
    icon: FileUp,
    color: 'text-emerald-500',
    bg: 'bg-emerald-500/12 border-emerald-500/25',
    title: 'All-Type Multi-File Drop',
    brief: 'Send .apk, .exe, .zip, videos, PDFs & photos seamlessly.',
    details:
      'Drag and drop multiple files of any extension between Phone and PC with automatic SHA-256 verification — 100 MB Cloud Relay and unlimited speed over local Wi-Fi P2P.'
  },
  {
    icon: Clipboard,
    color: 'text-violet-500',
    bg: 'bg-violet-500/12 border-violet-500/25',
    title: 'Live Shared Clipboard',
    brief: 'Copy OTPs, links, or code on one device, paste on the other.',
    details:
      'Instant bi-directional text transfer between phone and Windows clipboard so you never need to email or WhatsApp links to yourself.'
  },
  {
    icon: Presentation,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-500/12 border-amber-500/25',
    title: 'Slide Deck & Privacy Screen Lock',
    brief: 'Present hands-free & lock your PC with one tap.',
    details:
      'Advance PPT slides (Next, Prev, F5, ESC), control system volume/playback, or hit Lock My Laptop (plus automatic lock if your phone walks away).'
  },
  {
    icon: Globe,
    color: 'text-teal-500',
    bg: 'bg-teal-500/12 border-teal-500/25',
    title: 'Works Worldwide · Zero Phone App',
    brief: 'Private per-room bridge for Windows, Mac, iPhone & Android.',
    details:
      'Every visitor gets a private 6-digit pairing room and 1-click Windows Helper download. iPhone & Android pair straight in Safari/Chrome via QR code.'
  }
];

export function FeatureShowcaseModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl max-w-3xl w-full p-6 space-y-5 text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-500 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Why Use OmniBridge?</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cross-OS continuity hub uniting iPhone, Android, Windows &amp; Mac — no cable or mobile app required.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl glass-pill text-slate-600 dark:text-slate-300 cursor-pointer"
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
                className="rounded-2xl bg-white/55 dark:bg-slate-900/55 border border-white/70 dark:border-white/10 p-4 space-y-2 backdrop-blur-md"
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.bg}`}>
                    <Icon className={`w-4 h-4 ${item.color}`} />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {item.brief}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.details}
                </p>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Keyboard className="w-4 h-4 text-amber-500 shrink-0" />
            <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              Perfect for <strong>presentations, online interviews, couch media control &amp; instant file drops</strong>.
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Start Using OmniBridge
          </button>
        </div>
      </div>
    </div>
  );
}
