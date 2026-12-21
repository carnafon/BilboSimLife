import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, MessageSquare, Send, Users } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const MultiplayerChat: React.FC = () => {
  const connected = useGameStore((s) => s.mpConnectedServer);
  const players = useGameStore((s) => s.mpPlayers);
  const chat = useGameStore((s) => s.mpChat);
  const sendChatMessage = useGameStore((s) => s.sendChatMessage);
  const selectSim = useGameStore((s) => s.selectSim);

  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chat, open]);

  if (!connected) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendChatMessage(text);
    setText('');
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="pointer-events-auto fixed top-[6.6rem] right-2.5 lg:top-auto lg:right-3 lg:bottom-52 z-20 glass-panel rounded-2xl px-2.5 sm:px-3 py-2 flex items-center gap-1.5 sm:gap-2 text-xs font-bold text-white hover:bg-slate-800/80 transition cursor-pointer"
      >
        <MessageSquare className="w-4 h-4 text-emerald-400" />
        <span className="hidden sm:inline">Chat</span> ({players.length})
      </button>
    );
  }

  return (
    <section className="pointer-events-auto fixed inset-x-2 bottom-[5.4rem] sm:inset-x-auto sm:right-3 sm:bottom-52 z-30 lg:z-20 sm:w-72 glass-panel rounded-2xl overflow-hidden flex flex-col border border-slate-700/60 shadow-2xl">
      {/* Header */}
      <div className="px-3 py-2 bg-slate-900/75 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="font-display font-bold text-xs text-white truncate">
            {connected.name}
          </span>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="text-slate-400 hover:text-white p-1 cursor-pointer"
          title="Minimizar chat"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {/* Connected Players Chips */}
      <div className="px-2.5 py-1.5 bg-slate-950/40 border-b border-slate-800/70 flex items-center gap-1 overflow-x-auto">
        <Users className="w-3 h-3 text-sky-400 shrink-0 mr-0.5" />
        {players.map((p) => (
          <button
            key={p.socketId}
            onClick={() => {
              if (p.ownedSimId) selectSim(p.ownedSimId, true);
            }}
            title={`Ir al Sim de ${p.name}`}
            className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
            {p.name}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div ref={listRef} className="h-36 overflow-y-auto p-2.5 flex flex-col gap-1.5 text-[11px]">
        {chat.map((m) => (
          <div key={m.id} className={m.isSystem ? 'text-slate-400 italic' : 'text-slate-200'}>
            {!m.isSystem && (
              <span className="font-bold mr-1" style={{ color: m.senderColor }}>
                {m.senderName}:
              </span>
            )}
            <span className="break-words">{m.text}</span>
          </div>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-2 border-t border-slate-800 flex items-center gap-1.5">
        <input
          type="text"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe al servidor..."
          className="flex-1 bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1 text-xs text-white focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          className="p-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer transition"
          title="Enviar mensaje"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </section>
  );
};
