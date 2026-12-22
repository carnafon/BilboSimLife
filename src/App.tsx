import React, { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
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
import { TownMiniMap } from './components/TownMiniMap';
import { AspirationsModal } from './components/AspirationsModal';
import { TownChronicleModal } from './components/TownChronicleModal';
import { ServerBrowserModal } from './components/ServerBrowserModal';
import { MultiplayerChat } from './components/MultiplayerChat';
import { AuthModal } from './components/AuthModal';
import { BaskiCreatorModal } from './components/BaskiCreatorModal';
import { SocialFamilyModal } from './components/SocialFamilyModal';
import { LifestyleModal } from './components/LifestyleModal';
import { TouchControls } from './components/TouchControls';
import { useGameStore } from './store/useGameStore';

const FloatingPopupsLayer: React.FC<{
  subscribe: (cb: (items: ScreenPopupItem[]) => void) => () => void;
}> = React.memo(({ subscribe }) => {
  const [popups, setPopups] = useState<ScreenPopupItem[]>([]);
  useEffect(() => subscribe(setPopups), [subscribe]);
  if (popups.length === 0) return null;
  return (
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
  );
});

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const popupListenerRef = useRef<((items: ScreenPopupItem[]) => void) | null>(null);
  const subscribePopups = React.useCallback((cb: (items: ScreenPopupItem[]) => void) => {
    popupListenerRef.current = cb;
    return () => {
      if (popupListenerRef.current === cb) popupListenerRef.current = null;
    };
  }, []);
  const photoMode = useGameStore((s) => s.photoMode);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);

  useEffect(() => {
    void useGameStore.getState().initAuth();
    useGameStore.getState().initMultiplayer();
    const el = mountRef.current;
    if (!el) return;

    const engine = new WorldEngine(el, (items) => {
      popupListenerRef.current?.(items);
    });

    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const st = useGameStore.getState();
      if (e.key === 'm' || e.key === 'M') {
        st.setShowMiniMap(!st.showMiniMap);
      } else if (e.key === 'h' || e.key === 'H') {
        st.setPhotoMode(!st.photoMode);
      } else if (e.key === 'Escape' && st.photoMode) {
        st.setPhotoMode(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);

    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      engine.dispose();
    };
  }, []);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950">
      {/* Full-bleed 3D WebGL Realistic World */}
      <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />

      {/* Projected 3D Floating Economy Popups & Multiplayer Nameplates (isolated from App re-renders!) */}
      {!photoMode && <FloatingPopupsLayer subscribe={subscribePopups} />}

      {/* Dual-Mode Glassmorphic HUD (hidden cleanly in Photo Mode!) */}
      {photoMode ? (
        <button
          type="button"
          onClick={() => setPhotoMode(false)}
          className="fixed bottom-4 right-4 z-40 glass-panel px-3.5 py-2 rounded-2xl border border-amber-400/50 text-amber-200 hover:text-white text-xs font-extrabold flex items-center gap-2 shadow-2xl cursor-pointer transition"
        >
          <Camera className="w-4 h-4 text-amber-300" />
          Salir Modo Foto (H)
        </button>
      ) : (
        <>
          <TopBar />
          <ToastNotifications />
          <ZoneShortcuts />
          <TownMiniMap />
          <TouchControls />
          <InspectorPanel />
          <MultiplayerChat />
          <SimPanel />
          <MayorBar />
          <BuildMenu />
        </>
      )}

      {/* Modals & Welcome */}
      <EconomyModal />
      <SkillsModal />
      <MapExpansionModal />
      <AspirationsModal />
      <TownChronicleModal />
      <SaveLoadModal />
      <ServerBrowserModal />
      <AuthModal />
      <BaskiCreatorModal />
      <SocialFamilyModal />
      <LifestyleModal />
      <WelcomeOverlay />
    </main>
  );
}

export default App;
