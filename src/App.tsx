import React, { useEffect, useRef, useState } from 'react';
import { ScreenPopupItem, WorldEngine } from './engine/WorldEngine';
import { TopBar } from './components/TopBar';
import { SimPanel } from './components/SimPanel';
import { MayorBar } from './components/MayorBar';
import { BuildMenu } from './components/BuildMenu';
import { InspectorPanel } from './components/InspectorPanel';
import { EconomyModal } from './components/EconomyModal';
import { SkillsModal } from './components/SkillsModal';
import { MapExpansionModal } from './components/MapExpansionModal';
import { SaveLoadModal } from './components/SaveLoadModal';
import { ToastNotifications } from './components/ToastNotifications';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import { ZoneShortcuts } from './components/ZoneShortcuts';
import { ServerBrowserModal } from './components/ServerBrowserModal';
import { MultiplayerChat } from './components/MultiplayerChat';
import { AuthModal } from './components/AuthModal';
import { BaskiCreatorModal } from './components/BaskiCreatorModal';
import { SocialFamilyModal } from './components/SocialFamilyModal';
import { TouchControls } from './components/TouchControls';
import { useGameStore } from './store/useGameStore';

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [popups, setPopups] = useState<ScreenPopupItem[]>([]);

  useEffect(() => {
    void useGameStore.getState().initAuth();
    useGameStore.getState().initMultiplayer();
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
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950">
      {/* Full-bleed 3D WebGL Realistic World */}
      <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Floating Economy Popups & Multiplayer Nameplates */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            style={{
              transform: `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`,
              opacity: p.opacity,
              color: p.isNameplate ? '#ffffff' : p.color,
              borderColor: p.isNameplate ? p.color : 'rgba(255,255,255,0.1)',
            }}
            className={`absolute font-display font-bold px-2 py-0.5 rounded-full bg-slate-950/80 border shadow-lg whitespace-nowrap flex items-center gap-1.5 ${
              p.isNameplate ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs font-extrabold'
            }`}
          >
            {p.isNameplate && (
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
            )}
            {p.text}
          </div>
        ))}
      </div>

      {/* Dual-Mode Glassmorphic HUD */}
      <TopBar />
      <ToastNotifications />
      <ZoneShortcuts />
      <TouchControls />
      <InspectorPanel />
      <MultiplayerChat />
      <SimPanel />
      <MayorBar />
      <BuildMenu />

      {/* Modals & Welcome */}
      <EconomyModal />
      <SkillsModal />
      <MapExpansionModal />
      <SaveLoadModal />
      <ServerBrowserModal />
      <AuthModal />
      <BaskiCreatorModal />
      <SocialFamilyModal />
      <WelcomeOverlay />
    </main>
  );
}

export default App;
