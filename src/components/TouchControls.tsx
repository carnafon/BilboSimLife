import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Eye,
  Gamepad2,
  Hand,
  Orbit,
  RotateCcw,
  RotateCw,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { resetTouchContinuousInputs, touchInput } from '../engine/touchInputBridge';

const JOY_RADIUS = 34;

export const TouchControls: React.FC = () => {
  const visible = useGameStore((s) => s.touchControlsVisible);
  const mode = useGameStore((s) => s.mode);
  const touchDragMode = useGameStore((s) => s.touchDragMode);
  const setTouchDragMode = useGameStore((s) => s.setTouchDragMode);
  const setFollowSelectedSim = useGameStore((s) => s.setFollowSelectedSim);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const showWelcome = useGameStore((s) => s.showWelcome);
  const showEconomyModal = useGameStore((s) => s.showEconomyModal);
  const showSaveModal = useGameStore((s) => s.showSaveModal);
  const showServerModal = useGameStore((s) => s.showServerModal);
  const showAuthModal = useGameStore((s) => s.showAuthModal);
  const showSocialModal = useGameStore((s) => s.showSocialModal);
  const showBaskiCreator = useGameStore((s) => s.showBaskiCreator);

  const [joystickOpen, setJoystickOpen] = useState(true);
  const [joyTarget, setJoyTarget] = useState<'camera' | 'baski'>('camera');
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyPointerIdRef = useRef<number | null>(null);

  const anyModalOpen =
    showWelcome ||
    showEconomyModal ||
    showSaveModal ||
    showServerModal ||
    showAuthModal ||
    showSocialModal ||
    showBaskiCreator;

  // Keep bridge target synced; allow Baski steering in both life and interior modes
  const canSteerBaski = mode === 'life' || mode === 'interior';
  useEffect(() => {
    const effective = canSteerBaski ? joyTarget : 'camera';
    touchInput.joyTarget = effective;
  }, [joyTarget, canSteerBaski]);

  // Safety reset whenever hidden or modal opens
  useEffect(() => {
    if (!visible || anyModalOpen) {
      resetTouchContinuousInputs();
      joyPointerIdRef.current = null;
      setJoyActive(false);
      setKnobOffset({ x: 0, y: 0 });
    }
    return () => {
      resetTouchContinuousInputs();
    };
  }, [visible, anyModalOpen]);

  if (!visible || anyModalOpen) return null;

  const effectiveJoyTarget = canSteerBaski ? joyTarget : 'camera';

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_RADIUS) {
      dx = (dx / dist) * JOY_RADIUS;
      dy = (dy / dist) * JOY_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    touchInput.joyX = dx / JOY_RADIUS;
    touchInput.joyY = dy / JOY_RADIUS;
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    joyPointerIdRef.current = e.pointerId;
    setJoyActive(true);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    joyPointerIdRef.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    touchInput.joyX = 0;
    touchInput.joyY = 0;
  };

  const bindHold = (onStart: () => void, onEnd: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      onStart();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      onEnd();
    },
    onPointerCancel: () => onEnd(),
    onLostPointerCapture: () => onEnd(),
  });

  // Hide touch widgets on small screens while mobile InspectorPanel bottom-sheet is open
  const mobileInspectorOpenCls = selectedBuildingId && mode !== 'interior' ? 'max-md:hidden' : '';

  return (
    <>
      {/* Bottom-Left: Virtual Analog Joystick (Camera Pan OR Direct Baski Steering) */}
      {joystickOpen && (
        <div
          className={`pointer-events-auto fixed left-3 bottom-[5.4rem] sm:bottom-28 lg:bottom-40 z-20 flex flex-col items-center gap-1.5 select-none touch-none ${mobileInspectorOpenCls}`}
        >
          {canSteerBaski && (
            <div className="glass-panel rounded-full p-0.5 flex items-center gap-0.5 border border-slate-700/70">
              <button
                type="button"
                onClick={() => {
                  setJoyTarget('camera');
                  touchInput.joyTarget = 'camera';
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  effectiveJoyTarget === 'camera'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Camera className="w-2.5 h-2.5" />
                Cámara
              </button>
              <button
                type="button"
                onClick={() => {
                  setJoyTarget('baski');
                  touchInput.joyTarget = 'baski';
                  if (mode === 'life') setFollowSelectedSim(true);
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  effectiveJoyTarget === 'baski'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <User className="w-2.5 h-2.5" />
                Baski
              </button>
            </div>
          )}

          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            aria-label={
              effectiveJoyTarget === 'baski'
                ? 'Joystick virtual para caminar con tu Baski'
                : 'Joystick virtual para mover la cámara'
            }
            className={`relative w-24 h-24 rounded-full glass-panel flex items-center justify-center touch-none cursor-grab active:cursor-grabbing border-2 transition-colors ${
              joyActive
                ? effectiveJoyTarget === 'baski'
                  ? 'border-emerald-400/75 shadow-lg shadow-emerald-500/20'
                  : 'border-sky-400/75 shadow-lg shadow-sky-500/20'
                : 'border-slate-600/50'
            }`}
          >
            {/* Subtle directional ticks */}
            <div className="pointer-events-none absolute inset-2.5 rounded-full border border-dashed border-slate-500/35" />
            <span className="pointer-events-none absolute top-1.5 text-[9px] text-slate-400/80 font-bold">▲</span>
            <span className="pointer-events-none absolute bottom-1.5 text-[9px] text-slate-400/80 font-bold">▼</span>
            <span className="pointer-events-none absolute left-2 text-[9px] text-slate-400/80 font-bold">◀</span>
            <span className="pointer-events-none absolute right-2 text-[9px] text-slate-400/80 font-bold">▶</span>

            {/* Movable Thumbstick Knob */}
            <div
              style={{
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
              className={`pointer-events-none w-10 h-10 rounded-full shadow-lg border-2 flex items-center justify-center transition-colors ${
                effectiveJoyTarget === 'baski'
                  ? 'bg-gradient-to-br from-emerald-400 to-teal-500 border-emerald-200/80 text-slate-950'
                  : 'bg-gradient-to-br from-sky-400 to-indigo-500 border-sky-200/80 text-slate-950'
              }`}
            >
              {effectiveJoyTarget === 'baski' ? (
                <User className="w-4 h-4" />
              ) : (
                <Compass className="w-4 h-4" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Right Edge: Compact 3D Camera & Gesture Mode Touch Bar */}
      <div
        className={`pointer-events-auto fixed right-2 sm:right-2.5 top-1/2 -translate-y-1/2 z-20 glass-panel rounded-2xl p-1 flex flex-col items-center gap-0.5 sm:gap-1 select-none touch-none ${mobileInspectorOpenCls}`}
      >
        {/* 1-Finger Drag Mode Toggle: Pan vs 3D Orbit */}
        <button
          type="button"
          onClick={() => setTouchDragMode(touchDragMode === 'pan' ? 'orbit' : 'pan')}
          title={
            touchDragMode === 'pan'
              ? '1 dedo: Mover mapa (pulsa para cambiar a Rotar 3D)'
              : '1 dedo: Rotar cámara 3D (pulsa para cambiar a Mover mapa)'
          }
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold transition cursor-pointer ${
            touchDragMode === 'orbit'
              ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/25'
              : 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
          }`}
        >
          {touchDragMode === 'orbit' ? <Orbit className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Hand className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          <span className="leading-none">{touchDragMode === 'orbit' ? '3D' : 'Pan'}</span>
        </button>

        <div className="w-6 h-px bg-slate-700/60 my-0.5" />

        {/* Zoom In / Out (holdable) */}
        <button
          type="button"
          title="Acercar zoom (mantener pulsado)"
          aria-label="Acercar zoom"
          className="w-9 h-8 sm:w-10 sm:h-9 rounded-xl bg-slate-800/80 active:bg-sky-500 active:text-slate-950 text-slate-200 flex items-center justify-center transition cursor-pointer touch-none"
          {...bindHold(
            () => {
              touchInput.zoomDir = -1;
            },
            () => {
              if (touchInput.zoomDir === -1) touchInput.zoomDir = 0;
            },
          )}
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          type="button"
          title="Alejar zoom (mantener pulsado)"
          aria-label="Alejar zoom"
          className="w-9 h-8 sm:w-10 sm:h-9 rounded-xl bg-slate-800/80 active:bg-sky-500 active:text-slate-950 text-slate-200 flex items-center justify-center transition cursor-pointer touch-none"
          {...bindHold(
            () => {
              touchInput.zoomDir = 1;
            },
            () => {
              if (touchInput.zoomDir === 1) touchInput.zoomDir = 0;
            },
          )}
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        {/* Rotate Left / Right (holdable) */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Girar cámara a la izquierda"
            aria-label="Girar izquierda"
            className="w-[18px] h-7 sm:w-5 sm:h-8 rounded-lg bg-slate-800/80 active:bg-amber-400 active:text-slate-950 text-slate-200 flex items-center justify-center transition cursor-pointer touch-none"
            {...bindHold(
              () => {
                touchInput.orbitDir = 1;
              },
              () => {
                if (touchInput.orbitDir === 1) touchInput.orbitDir = 0;
              },
            )}
          >
            <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
          <button
            type="button"
            title="Girar cámara a la derecha"
            aria-label="Girar derecha"
            className="w-[18px] h-7 sm:w-5 sm:h-8 rounded-lg bg-slate-800/80 active:bg-amber-400 active:text-slate-950 text-slate-200 flex items-center justify-center transition cursor-pointer touch-none"
            {...bindHold(
              () => {
                touchInput.orbitDir = -1;
              },
              () => {
                if (touchInput.orbitDir === -1) touchInput.orbitDir = 0;
              },
            )}
          >
            <RotateCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        {/* Camera Tilt Angle Cycle */}
        <button
          type="button"
          onClick={() => {
            touchInput.tiltPresetRequest += 1;
          }}
          title="Cambiar inclinación de cámara (Estándar / Aérea / Baja 3D)"
          aria-label="Cambiar ángulo de cámara"
          className="w-9 h-8 sm:w-10 sm:h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 active:bg-emerald-500 active:text-slate-950 text-slate-200 flex items-center justify-center transition cursor-pointer"
        >
          <Eye className="w-4 h-4" />
        </button>

        {/* Show / Hide Virtual Joystick */}
        <button
          type="button"
          onClick={() => setJoystickOpen((v) => !v)}
          title={joystickOpen ? 'Ocultar joystick virtual' : 'Mostrar joystick virtual'}
          aria-label="Alternar joystick virtual"
          className={`w-9 h-8 sm:w-10 sm:h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
            joystickOpen
              ? 'bg-emerald-500/25 border border-emerald-400/40 text-emerald-300'
              : 'bg-slate-800/80 text-slate-400'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
        </button>
      </div>
    </>
  );
};
