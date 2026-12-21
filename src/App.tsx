import React, { useEffect, useRef, useState } from 'react';
import { ScreenPopupItem, WorldEngine } from './engine/WorldEngine';
import { TopBar } from './components/TopBar';
import { SimPanel } from './components/SimPanel';
import { BuildMenu } from './components/BuildMenu';
import { InspectorPanel } from './components/InspectorPanel';
import { EconomyModal } from './components/EconomyModal';
import { SaveLoadModal } from './components/SaveLoadModal';
import { ToastNotifications } from './components/ToastNotifications';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import { ZoneShortcuts } from './components/ZoneShortcuts';

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [popups, setPopups] = useState<ScreenPopupItem[]>([]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new WorldEngine(el, (items) => {
      setPopups(items);
    });

    return () => {
      engine.dispose();
    };
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Full-bleed 3D WebGL Realistic World */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Floating Economy / Action Popups */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            style={{
              transform: `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`,
              opacity: p.opacity,
              color: p.color,
            }}
            className="absolute font-display font-extrabold text-xs px-2 py-0.5 rounded-full bg-slate-950/75 border border-white/10 shadow-lg whitespace-nowrap"
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Dual-Mode Glassmorphic HUD */}
      <TopBar />
      <ToastNotifications />
      <ZoneShortcuts />
      <InspectorPanel />
      <SimPanel />
      <BuildMenu />

      {/* Modals & Welcome */}
      <EconomyModal />
      <SaveLoadModal />
      <WelcomeOverlay />
    </main>
  );
}

export default App;
