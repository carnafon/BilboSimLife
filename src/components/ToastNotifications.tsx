import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const ToastNotifications: React.FC = () => {
  const notifications = useGameStore((s) => s.notifications);
  const dismiss = useGameStore((s) => s.dismissNotification);

  if (notifications.length === 0) return null;

  const toneStyle = (tone: string) => {
    switch (tone) {
      case 'success':
        return 'border-l-emerald-400';
      case 'warning':
        return 'border-l-amber-400';
      case 'economy':
        return 'border-l-sky-400';
      default:
        return 'border-l-indigo-400';
    }
  };

  return (
    <div className="pointer-events-none fixed top-[6.6rem] lg:top-16 left-14 right-14 sm:left-3 sm:right-auto z-20 flex flex-col gap-1.5 sm:gap-2 sm:w-72">
      {notifications.slice(0, 3).map((n, idx) => (
        <div
          key={n.id}
          className={`pointer-events-auto glass-panel rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 border-l-4 ${toneStyle(
            n.tone,
          )} flex items-start justify-between gap-2 ${idx >= 2 ? 'hidden sm:flex' : ''}`}
        >
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold text-white truncate">{n.title}</div>
            <div className="text-[10px] sm:text-[11px] text-slate-300 leading-snug mt-0.5 line-clamp-2">{n.message}</div>
          </div>
          <button
            onClick={() => dismiss(n.id)}
            className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
