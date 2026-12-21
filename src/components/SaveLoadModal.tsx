import React, { useRef, useState } from 'react';
import { Download, FolderOpen, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const SaveLoadModal: React.FC = () => {
  const show = useGameStore((s) => s.showSaveModal);
  const setShow = useGameStore((s) => s.setShowSaveModal);
  const saveToSlot = useGameStore((s) => s.saveToSlot);
  const loadFromSlot = useGameStore((s) => s.loadFromSlot);
  const listSaveSlots = useGameStore((s) => s.listSaveSlots);
  const deleteSaveSlot = useGameStore((s) => s.deleteSaveSlot);
  const exportSaveJson = useGameStore((s) => s.exportSaveJson);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const resetWorld = useGameStore((s) => s.resetWorld);

  const [slotName, setSlotName] = useState('Mi Ciudad Bilbao');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [, setRefresh] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!show) return null;

  const slots = listSaveSlots();

  const handleSave = () => {
    const clean = slotName.trim() || 'partida_1';
    if (saveToSlot(clean)) {
      setStatusMsg(`Guardado en "${clean}".`);
      setRefresh((x) => x + 1);
    }
  };

  const handleExport = () => {
    const json = exportSaveJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bilbosimlife_save_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Archivo JSON exportado correctamente.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importSaveJson(String(reader.result ?? ''));
      if (res.ok) {
        setStatusMsg('¡Partida importada con éxito!');
        setShow(false);
      } else {
        setStatusMsg(res.error ?? 'Error al importar.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-700/60 gap-2">
          <h2 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2 truncate">
            <Save className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="truncate">Guardar y Cargar Partida</span>
          </h2>
          <button
            onClick={() => setShow(false)}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* Save new slot */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={slotName}
              onChange={(e) => setSlotName(e.target.value)}
              placeholder="Nombre de la partida..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
            />
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Save className="w-4 h-4" />
              Guardar
            </button>
          </div>

          {statusMsg && (
            <div className="text-xs px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-200">
              {statusMsg}
            </div>
          )}

          {/* LocalStorage Slots */}
          <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Partidas en este navegador (LocalStorage)
            </div>
            {slots.length === 0 ? (
              <div className="text-xs text-slate-500 py-3">
                Todavía no hay ranuras guardadas. El autoguardado se crea automáticamente cada día.
              </div>
            ) : (
              slots.map((slot) => (
                <div
                  key={slot.key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex flex-wrap items-center gap-x-2">
                      <span className="truncate">{slot.name === 'autosave' ? 'Autoguardado' : slot.name}</span>
                      <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                        Día {slot.day} · €{Math.round(slot.treasury).toLocaleString('es-ES')}
                      </span>
                    </div>
                    {slot.savedAt && (
                      <div className="text-[10px] text-slate-500">
                        {new Date(slot.savedAt).toLocaleString('es-ES')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        if (loadFromSlot(slot.name)) setShow(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Cargar
                    </button>
                    {slot.name !== 'autosave' && (
                      <button
                        onClick={() => {
                          deleteSaveSlot(slot.name);
                          setRefresh((x) => x + 1);
                        }}
                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Export / Import JSON + Reset */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={handleExport}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              Exportar JSON
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              Importar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              onClick={() => {
                resetWorld();
                setShow(false);
              }}
              className="py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
