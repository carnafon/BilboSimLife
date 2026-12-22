import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Check,
  Dices,
  RotateCw,
  Shirt,
  Smile,
  Sparkles,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BaskiCustomProfile,
  BaskiTrait,
  FacialHairStyle,
  GlassesStyle,
  HairStyle,
  HatStyle,
  SimAppearance,
  TopStyle,
} from '../types/game';
import { createBaskiModel } from '../engine/SimMeshFactory';
import { useGameStore } from '../store/useGameStore';

const SKIN_SWATCHES = ['#fde0c8', '#f1ccb0', '#e8be9e', '#dfb18d', '#c9936d', '#a9714b', '#7f4f32', '#52321e'];
const HAIR_SWATCHES = ['#161311', '#3b2314', '#6b4423', '#9c6f3e', '#d6b267', '#b44224', '#94a3b8', '#e2e8f0', '#2563eb', '#be123c'];
const EYE_SWATCHES = ['#2c1e16', '#5c3c22', '#2d6a4f', '#1d4ed8', '#64748b', '#b45309'];
const SHIRT_SWATCHES = ['#2563eb', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0f172a', '#f8fafc', '#0891b2', '#991b1b', '#15803d', '#db2777', '#475569'];
const ACCENT_SWATCHES = ['#fbbf24', '#f8fafc', '#38bdf8', '#ef4444', '#10b981', '#a855f7', '#1e293b', '#f97316', '#ec4899', '#cbd5e1'];
const PANTS_SWATCHES = ['#1e293b', '#0f172a', '#1e3a8a', '#334155', '#44403c', '#78350f', '#3f3f46', '#d6d3d1'];
const SHOE_SWATCHES = ['#1c1917', '#451a03', '#f8fafc', '#1e3a8a', '#991b1b', '#475569'];
const HAT_SWATCHES = ['#111827', '#7f1d1d', '#1e3a8a', '#14532d', '#78350f', '#475569'];

const HAIR_OPTIONS: Array<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'Corto' },
  { id: 'bob', label: 'Media melena' },
  { id: 'wavy', label: 'Ondulado' },
  { id: 'bun', label: 'Moño' },
  { id: 'ponytail', label: 'Coleta' },
  { id: 'curly', label: 'Rizado' },
  { id: 'buzz', label: 'Rapado' },
];

const FACIAL_OPTIONS: Array<{ id: FacialHairStyle; label: string }> = [
  { id: 'none', label: 'Sin barba' },
  { id: 'stubble', label: 'Barba corta' },
  { id: 'beard', label: 'Poblada' },
  { id: 'mustache', label: 'Bigote' },
];

const HAT_OPTIONS: Array<{ id: HatStyle; label: string }> = [
  { id: 'none', label: 'Sin sombrero' },
  { id: 'txapela', label: 'Txapela Vasca' },
  { id: 'cap', label: 'Gorra urbana' },
];

const GLASSES_OPTIONS: Array<{ id: GlassesStyle; label: string }> = [
  { id: 'none', label: 'Sin gafas' },
  { id: 'classic', label: 'Clásicas' },
  { id: 'sunglasses', label: 'De sol' },
];

const TOP_OPTIONS: Array<{ id: TopStyle; label: string }> = [
  { id: 'jacket', label: 'Chaqueta' },
  { id: 'tshirt', label: 'Camiseta' },
  { id: 'sweater', label: 'Jersey' },
  { id: 'shirt', label: 'Camisa' },
];

const ROLE_PRESETS = [
  'Emprendedor de la Ría',
  'Maestro Panadero',
  'Ingeniero Industrial',
  'Chef de Pintxos',
  'Arquitecto Urbano',
  'Comerciante Local',
  'Artista del Casco Viejo',
];

const TRAIT_OPTIONS: Array<{ id: BaskiTrait; label: string; desc: string }> = [
  { id: 'emprendedor', label: 'Emprendedor', desc: 'Talento para tiendas, fábricas y finanzas.' },
  { id: 'sociable', label: 'Sociable', desc: 'Hace amistades rápido en plazas y pintxos.' },
  { id: 'creativo', label: 'Creativo', desc: 'Adora decorar casas y diseñar interiores.' },
  { id: 'deportista', label: 'Deportista', desc: 'Gran resistencia y energía todo el día.' },
  { id: 'gourmet', label: 'Gourmet', desc: 'Disfruta al máximo la gastronomía bilbaína.' },
];

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Dedicated interactive 3D Three.js stage for previewing the custom Baski live */
const BaskiPreview3D: React.FC<{
  appearance: SimAppearance;
  age: number;
  closeup: boolean;
  autoSpin: boolean;
}> = ({ appearance, age, closeup, autoSpin }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rigGroupRef = useRef<THREE.Group | null>(null);
  const rigRef = useRef<ReturnType<typeof createBaskiModel> | null>(null);
  const rotYRef = useRef(0.35);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const closeupRef = useRef(closeup);
  const autoSpinRef = useRef(autoSpin);

  closeupRef.current = closeup;
  autoSpinRef.current = autoSpin;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth || 320, el.clientHeight || 420);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, (el.clientWidth || 320) / (el.clientHeight || 420), 0.1, 40);
    camera.position.set(0, 1.35, 3.6);

    // Studio 3-point lighting
    const keyLight = new THREE.DirectionalLight('#fff5e4', 2.4);
    keyLight.position.set(3, 5, 4);
    keyLight.castShadow = true;
    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.2);
    rimLight.position.set(-4, 3, -3);
    const fillLight = new THREE.HemisphereLight('#c8e2ff', '#1e293b', 0.9);
    scene.add(keyLight, rimLight, fillLight);

    // Sleek circular studio pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.96, 0.18, 36),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 }),
    );
    pedestal.position.y = -0.09;
    pedestal.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.018, 8, 40),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.9,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(pedestal, ring);

    const rigHolder = new THREE.Group();
    rigGroupRef.current = rigHolder;
    scene.add(rigHolder);

    const onDown = (e: PointerEvent) => {
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      draggingRef.current = true;
      lastXRef.current = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      rotYRef.current += dx * 0.014;
    };
    const onUp = (e: PointerEvent) => {
      try {
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      draggingRef.current = false;
    };
    const onResize = () => {
      if (!el) return;
      const w = el.clientWidth || 320;
      const h = el.clientHeight || 240;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', onResize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(el);
    }

    let raf = 0;
    let t = 0;
    let last = performance.now();
    const camPosTarget = new THREE.Vector3(0, 1.25, 3.6);
    const lookTarget = new THREE.Vector3(0, 1.0, 0);
    const curLook = new THREE.Vector3(0, 1.0, 0);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      if (autoSpinRef.current && !draggingRef.current) {
        rotYRef.current += dt * 0.45;
      }
      rigHolder.rotation.y = rotYRef.current;

      if (rigRef.current) {
        rigRef.current.leftArm.rotation.x = Math.sin(t * 1.6) * 0.05;
        rigRef.current.rightArm.rotation.x = -Math.sin(t * 1.6) * 0.05;
        rigRef.current.head.rotation.y = Math.sin(t * 0.9) * 0.14;
      }

      if (closeupRef.current) {
        camPosTarget.set(0, 1.72, 1.55);
        lookTarget.set(0, 1.64, 0);
      } else {
        camPosTarget.set(0, 1.22, 3.55);
        lookTarget.set(0, 0.98, 0);
      }
      camera.position.lerp(camPosTarget, Math.min(1, dt * 7));
      curLook.lerp(lookTarget, Math.min(1, dt * 7));
      camera.lookAt(curLook);

      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      renderer.dispose();
      if (dom.parentNode === el) el.removeChild(dom);
    };
  }, []);

  // Rebuild 3D Baski preview cleanly on any appearance or age edit (scales live for child/teen/adult/elder!)
  useEffect(() => {
    const holder = rigGroupRef.current;
    if (!holder) return;
    while (holder.children.length > 0) holder.remove(holder.children[0]);
    const previewApp: SimAppearance =
      age >= 75
        ? { ...appearance, hairColor: '#e2e8f0' }
        : age >= 64
          ? { ...appearance, hairColor: '#94a3b8' }
          : appearance;
    const rig = createBaskiModel(previewApp, 'creator_preview');
    const stageH = age < 12 ? 0.62 : age < 18 ? 0.86 : age >= 75 ? 0.9 : age >= 63 ? 0.94 : 1.0;
    const stageB = age < 12 ? 0.78 : age >= 75 ? 0.95 : 1.0;
    rig.bodyPivot.scale.set(
      (appearance.buildScale || 1) * stageB,
      (appearance.heightScale || 1) * stageH,
      (appearance.buildScale || 1) * stageB,
    );
    if (age >= 72) rig.bodyPivot.rotation.x = 0.08;
    rigRef.current = rig;
    holder.add(rig.root);
  }, [appearance, age]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      title="Arrastra horizontalmente para girar tu Baski 360°"
    />
  );
};

export const BaskiCreatorModal: React.FC = () => {
  const show = useGameStore((s) => s.showBaskiCreator);
  const mode = useGameStore((s) => s.baskiCreatorMode);
  const targetSimId = useGameStore((s) => s.baskiCreatorTargetSimId);
  const customBaski = useGameStore((s) => s.customBaski);
  const authUser = useGameStore((s) => s.authUser);

  const closeBaskiCreator = useGameStore((s) => s.closeBaskiCreator);
  const saveCustomBaski = useGameStore((s) => s.saveCustomBaski);

  const [tab, setTab] = useState<'identity' | 'body' | 'hair' | 'outfit'>('identity');
  const [closeup, setCloseup] = useState(false);
  const [autoSpin, setAutoSpin] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<BaskiCustomProfile>(customBaski);

  // Sync draft ONLY when opening modal or changing target (never reset on background simulation ticks!)
  useEffect(() => {
    if (!show) return;
    const state = useGameStore.getState();
    if (mode === 'edit_sim' && targetSimId) {
      const existing = state.sims.find((s) => s.id === targetSimId);
      if (existing) {
        setDraft({
          name: existing.name,
          age: existing.age,
          roleTitle: existing.roleTitle,
          trait: existing.trait ?? 'sociable',
          appearance: { ...existing.appearance },
        });
        return;
      }
    }
    setDraft({
      ...state.customBaski,
      appearance: { ...state.customBaski.appearance },
    });
  }, [show, mode, targetSimId]);

  if (!show) return null;

  const setApp = <K extends keyof SimAppearance>(key: K, value: SimAppearance[K]) => {
    setDraft((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, [key]: value },
    }));
  };

  const randomizeBaski = () => {
    const sampleNames = ['Ander', 'Maite', 'Iker', 'Ainhoa', 'Unai', 'Irati', 'Gorka', 'Leire', 'Oier', 'Amaia'];
    setDraft({
      name: mode === 'account' ? draft.name : pick(sampleNames),
      age: 20 + Math.floor(Math.random() * 28),
      roleTitle: pick(ROLE_PRESETS),
      trait: pick(TRAIT_OPTIONS).id,
      appearance: {
        skinColor: pick(SKIN_SWATCHES),
        hairColor: pick(HAIR_SWATCHES),
        eyeColor: pick(EYE_SWATCHES),
        shirtColor: pick(SHIRT_SWATCHES),
        accentColor: pick(ACCENT_SWATCHES),
        pantsColor: pick(PANTS_SWATCHES),
        shoeColor: pick(SHOE_SWATCHES),
        heightScale: Number((0.92 + Math.random() * 0.16).toFixed(2)),
        buildScale: Number((0.92 + Math.random() * 0.16).toFixed(2)),
        hairStyle: pick(HAIR_OPTIONS).id,
        facialHair: pick(FACIAL_OPTIONS).id,
        hat: pick(HAT_OPTIONS).id,
        hatColor: pick(HAT_SWATCHES),
        glasses: pick(GLASSES_OPTIONS).id,
        topStyle: pick(TOP_OPTIONS).id,
      },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    await saveCustomBaski(draft);
    setSaving(false);
    closeBaskiCreator();
  };

  const titleLabel =
    mode === 'spawn'
      ? 'Añadir Vecino IA (Habilidades Nv.0)'
      : mode === 'edit_sim'
        ? `Personalizar tu Baski: ${draft.name}`
        : 'Creador de Baskis 3D · Tu Personaje';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-5">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden border border-slate-700/70 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
              <span className="truncate">{titleLabel}</span>
            </h2>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Diseña tu Baski 3D al detalle (peinado, ropa, gafas y Txapela vasca). Arrastra para rotar 360°.
            </p>
          </div>
          <button
            onClick={closeBaskiCreator}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-column Studio (stacked cleanly on mobile) */}
        <div className="flex-1 flex flex-col md:grid md:grid-cols-12 overflow-hidden min-h-0">
          {/* Left / Top: Live 3D Studio Stage */}
          <div className="md:col-span-5 relative bg-gradient-to-b from-slate-900 via-indigo-950/60 to-slate-950 border-b md:border-b-0 md:border-r border-slate-800 h-52 sm:h-64 md:h-auto md:min-h-[420px] shrink-0">
            <BaskiPreview3D appearance={draft.appearance} age={draft.age} closeup={closeup} autoSpin={autoSpin} />

            {/* Live Badge top-left */}
            <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 px-2.5 py-1 rounded-xl bg-slate-950/70 border border-slate-700/60 text-xs pointer-events-none">
              <div className="font-display font-bold text-white">{draft.name || 'Sin nombre'}</div>
              <div className="text-[10px] text-sky-300">
                {draft.roleTitle} · {draft.age} años
              </div>
            </div>

            {/* Stage Controls bottom */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCloseup(!closeup)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700/70 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  {closeup ? <ZoomOut className="w-3.5 h-3.5 text-sky-400" /> : <ZoomIn className="w-3.5 h-3.5 text-sky-400" />}
                  {closeup ? 'Cuerpo' : 'Rostro'}
                </button>
                <button
                  onClick={() => setAutoSpin(!autoSpin)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    autoSpin
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                      : 'bg-slate-900/85 border-slate-700/70 text-slate-300'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Giro
                </button>
              </div>

              <button
                onClick={randomizeBaski}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                Aleatorio
              </button>
            </div>
          </div>

          {/* Right / Bottom: Customization Controls */}
          <div className="md:col-span-7 flex flex-col flex-1 min-h-0">
            {/* Category Tabs */}
            <div className="px-3 sm:px-4 pt-2.5 pb-2 border-b border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
              {(
                [
                  { id: 'identity', label: 'Identidad', icon: <User className="w-3.5 h-3.5" /> },
                  { id: 'body', label: 'Rostro y Cuerpo', icon: <Smile className="w-3.5 h-3.5" /> },
                  { id: 'hair', label: 'Pelo y Txapela', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  { id: 'outfit', label: 'Ropa y Estilo', icon: <Shirt className="w-3.5 h-3.5" /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setTab(t.id);
                    if (t.id === 'hair') setCloseup(true);
                    else if (t.id === 'outfit') setCloseup(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                    tab === t.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {tab === 'identity' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Nombre de tu Baski
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={draft.name}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        placeholder="Ej: Ander, Maite, Patxi..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Edad exacta (4–80 años)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={4}
                          max={80}
                          value={draft.age}
                          onChange={(e) => {
                            const nextAge = Math.max(4, Math.min(80, Number(e.target.value) || 4));
                            setDraft({ ...draft, age: nextAge });
                          }}
                          className="w-16 px-2 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-extrabold text-amber-300 text-center focus:outline-none focus:border-amber-400"
                        />
                        <span className="text-[11px] font-bold text-sky-300 truncate">
                          {draft.age < 12
                            ? 'Niño/a (x3)'
                            : draft.age < 18
                              ? 'Joven (x3)'
                              : draft.age >= 63
                                ? 'Mayor'
                                : 'Adulto/a'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Age Slider + Life Stage Quick Presets */}
                  <div className="p-3 rounded-2xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">
                        Elegir Edad: <span className="text-amber-300">{draft.age} años</span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {draft.age < 18
                          ? '🎒 Crece x3 · Va a la Escuela (9:00–16:00) y se independiza a los 18'
                          : draft.age >= 63
                            ? '✨ Etapa dorada con experiencia vital'
                            : '💼 Puede trabajar, invertir en bolsa, casarse y tener hijos'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={80}
                      value={draft.age}
                      onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) })}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { label: 'Niño/a (8a)', age: 8, hint: 'x3 + Escuela' },
                        { label: 'Joven (15a)', age: 15, hint: 'x3 + Escuela' },
                        { label: 'Adulto/a (28a)', age: 28, hint: 'Trabajo' },
                        { label: 'Mayor (68a)', age: 68, hint: 'Sabio/a' },
                      ].map((p) => {
                        const activePreset =
                          (p.age === 8 && draft.age < 12) ||
                          (p.age === 15 && draft.age >= 12 && draft.age < 18) ||
                          (p.age === 28 && draft.age >= 18 && draft.age < 63) ||
                          (p.age === 68 && draft.age >= 63);
                        return (
                          <button
                            key={p.age}
                            type="button"
                            onClick={() => setDraft({ ...draft, age: p.age })}
                            className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                              activePreset
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            <div>{p.label}</div>
                            <div className={`text-[9px] font-normal ${activePreset ? 'text-slate-900' : 'text-slate-400'}`}>
                              {p.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {mode !== 'edit_sim' && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>
                        Todo Baski nuevo comienza con <b>todas las habilidades en Nivel 0</b> (Lógica, Físico, Mecánica, Cocina, Carisma y Comercio) para entrenarlas viviendo en la ciudad.
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Vocación / Profesión
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ROLE_PRESETS.map((r) => (
                        <button
                          key={r}
                          onClick={() => setDraft({ ...draft, roleTitle: r })}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                            draft.roleTitle === r
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Rasgo de Personalidad
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {TRAIT_OPTIONS.map((tr) => (
                        <button
                          key={tr.id}
                          onClick={() => setDraft({ ...draft, trait: tr.id })}
                          className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                            draft.trait === tr.id
                              ? 'bg-emerald-500/20 border-emerald-400 text-white'
                              : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="text-xs font-bold">{tr.label}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{tr.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {tab === 'body' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">Tono de piel</label>
                    <div className="flex flex-wrap gap-2">
                      {SKIN_SWATCHES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setApp('skinColor', c)}
                          className={`w-8 h-8 rounded-full cursor-pointer transition ${
                            draft.appearance.skinColor === c ? 'ring-2 ring-amber-400 scale-110' : 'ring-1 ring-white/15'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">Color de ojos</label>
                    <div className="flex flex-wrap gap-2">
                      {EYE_SWATCHES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setApp('eyeColor', c)}
                          className={`w-7 h-7 rounded-full cursor-pointer transition ${
                            (draft.appearance.eyeColor || '#2c1e16') === c
                              ? 'ring-2 ring-sky-400 scale-110'
                              : 'ring-1 ring-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-300">Estatura</span>
                        <span className="font-mono text-sky-300">
                          {Math.round((draft.appearance.heightScale || 1) * 172)} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.88}
                        max={1.14}
                        step={0.01}
                        value={draft.appearance.heightScale || 1}
                        onChange={(e) => setApp('heightScale', parseFloat(e.target.value))}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-300">Complexión</span>
                        <span className="font-mono text-amber-300">
                          {Math.round((draft.appearance.buildScale || 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.86}
                        max={1.18}
                        step={0.02}
                        value={draft.appearance.buildScale || 1}
                        onChange={(e) => setApp('buildScale', parseFloat(e.target.value))}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                  </div>
                </>
              )}

              {tab === 'hair' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Peinado</label>
                    <div className="flex flex-wrap gap-1.5">
                      {HAIR_OPTIONS.map((o) => (
                        <button
                          key={o.id}
                          onClick={() => setApp('hairStyle', o.id)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            draft.appearance.hairStyle === o.id
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Color de pelo y barba</label>
                    <div className="flex flex-wrap gap-2">
                      {HAIR_SWATCHES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setApp('hairColor', c)}
                          className={`w-7 h-7 rounded-full cursor-pointer transition ${
                            draft.appearance.hairColor === c ? 'ring-2 ring-amber-400 scale-110' : 'ring-1 ring-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Barba / Bigote</label>
                      <div className="flex flex-wrap gap-1.5">
                        {FACIAL_OPTIONS.map((o) => (
                          <button
                            key={o.id}
                            onClick={() => setApp('facialHair', o.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                              (draft.appearance.facialHair || 'none') === o.id
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-900 border border-slate-800 text-slate-300'
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Gafas</label>
                      <div className="flex flex-wrap gap-1.5">
                        {GLASSES_OPTIONS.map((o) => (
                          <button
                            key={o.id}
                            onClick={() => setApp('glasses', o.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                              (draft.appearance.glasses || 'none') === o.id
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-900 border border-slate-800 text-slate-300'
                            }`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2.5">
                    <label className="text-xs font-bold text-amber-300">Sombrero / Txapela Vasca</label>
                    <div className="flex flex-wrap gap-1.5">
                      {HAT_OPTIONS.map((o) => (
                        <button
                          key={o.id}
                          onClick={() => setApp('hat', o.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            (draft.appearance.hat || 'none') === o.id
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    {(draft.appearance.hat || 'none') !== 'none' && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[11px] text-slate-400">Color:</span>
                        {HAT_SWATCHES.map((c) => (
                          <button
                            key={c}
                            onClick={() => setApp('hatColor', c)}
                            className={`w-6 h-6 rounded-full cursor-pointer ${
                              (draft.appearance.hatColor || '#111827') === c ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/20'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {tab === 'outfit' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Estilo de prenda superior</label>
                    <div className="flex flex-wrap gap-1.5">
                      {TOP_OPTIONS.map((o) => (
                        <button
                          key={o.id}
                          onClick={() => setApp('topStyle', o.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            (draft.appearance.topStyle || 'tshirt') === o.id
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-900 border border-slate-800 text-slate-300'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Color principal</label>
                    <div className="flex flex-wrap gap-2">
                      {SHIRT_SWATCHES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setApp('shirtColor', c)}
                          className={`w-7 h-7 rounded-full cursor-pointer transition ${
                            draft.appearance.shirtColor === c ? 'ring-2 ring-amber-400 scale-110' : 'ring-1 ring-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Color de detalle / cuello</label>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_SWATCHES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setApp('accentColor', c)}
                          className={`w-6 h-6 rounded-full cursor-pointer transition ${
                            draft.appearance.accentColor === c ? 'ring-2 ring-sky-400 scale-110' : 'ring-1 ring-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Pantalón</label>
                      <div className="flex flex-wrap gap-1.5">
                        {PANTS_SWATCHES.map((c) => (
                          <button
                            key={c}
                            onClick={() => setApp('pantsColor', c)}
                            className={`w-6 h-6 rounded-full cursor-pointer ${
                              draft.appearance.pantsColor === c ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/20'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">Calzado</label>
                      <div className="flex flex-wrap gap-1.5">
                        {SHOE_SWATCHES.map((c) => (
                          <button
                            key={c}
                            onClick={() => setApp('shoeColor', c)}
                            className={`w-6 h-6 rounded-full cursor-pointer ${
                              (draft.appearance.shoeColor || '#1c1917') === c ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/20'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-900/75 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            {authUser
              ? `Se guardará en tu cuenta (${authUser.email}) y se sincronizará en todos los servidores.`
              : 'Se guardará en este navegador. Crea una cuenta para llevar tu Baski a cualquier dispositivo.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={closeBaskiCreator}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Check className="w-4 h-4" />
              {saving
                ? 'Guardando...'
                : mode === 'spawn'
                  ? 'Crear y Mudar Baski'
                  : 'Guardar mi Baski 3D'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
