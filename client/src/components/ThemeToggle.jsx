import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('omnibridge_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('omnibridge_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return { theme, toggleTheme };
}

export function ThemeToggle({ theme, onToggle, compact = false }) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      className={`inline-flex items-center gap-1.5 rounded-full border transition-colors cursor-pointer ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs font-medium'
      } bg-white hover:bg-stone-100 border-[#e5e3dc] text-stone-700 dark:bg-[#1c1c20] dark:hover:bg-[#27272a] dark:border-[#2c2c31] dark:text-zinc-200`}
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-orange-400" />
          {!compact && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-stone-700" />
          {!compact && <span>Dark</span>}
        </>
      )}
    </button>
  );
}
