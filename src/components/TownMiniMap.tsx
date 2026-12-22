import React from 'react';
import { Compass, X } from 'lucide-react';
import {
  BUILDING_CATALOG,
  CELL_SIZE,
  getActiveBridgeXs,
  getRotatedFootprint,
  getUnlockedWorldBounds,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';

function sampleDeliveryPos(waypoints: Array<{ x: number; z: number }>, progress: number) {
  if (waypoints.length === 0) return { x: 0, z: 0 };
  if (waypoints.length === 1) return waypoints[0];
  let total = 0;
  const segs: number[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
    segs.push(d);
    total += d;
  }
  if (total <= 0.001) return waypoints[0];
  let target = Math.max(0, Math.min(1, progress)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const t = segs[i] > 0 ? target / segs[i] : 0;
      return {
        x: waypoints[i].x + (waypoints[i + 1].x - waypoints[i].x) * t,
        z: waypoints[i].z + (waypoints[i + 1].z - waypoints[i].z) * t,
      };
    }
    target -= segs[i];
  }
  return waypoints[waypoints.length - 1];
}

export const TownMiniMap: React.FC = () => {
  const showMiniMap = useGameStore((s) => s.showMiniMap);
  const setShowMiniMap = useGameStore((s) => s.setShowMiniMap);
  const photoMode = useGameStore((s) => s.photoMode);
  const mode = useGameStore((s) => s.mode);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const deliveries = useGameStore((s) => s.deliveries);
  const schoolBus = useGameStore((s) => s.schoolBus);
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (!showMiniMap || photoMode || mode === 'interior') return null;

  // Frame snugly around active buildings + core town (expanding smoothly when buildings spread into outer sectors)
  const wb = getUnlockedWorldBounds(unlockedSectors);
  let minX = -56;
  let maxX = 56;
  let minZ = -50;
  let maxZ = 48;
  for (const b of buildings) {
    const def = BUILDING_CATALOG[b.typeId];
    const fp = getRotatedFootprint(def, b.rotation);
    minX = Math.min(minX, (b.gx - 2) * CELL_SIZE);
    maxX = Math.max(maxX, (b.gx + fp.widthCells + 2) * CELL_SIZE);
    minZ = Math.min(minZ, (b.gz - 2) * CELL_SIZE);
    maxZ = Math.max(maxZ, (b.gz + fp.depthCells + 2) * CELL_SIZE);
  }
  minX = Math.max(wb.minX - 6, minX);
  maxX = Math.min(wb.maxX + 6, maxX);
  minZ = Math.max(wb.minZ - 6, minZ);
  maxZ = Math.min(wb.maxZ + 6, maxZ);
  const spanX = Math.max(20, maxX - minX);
  const spanZ = Math.max(20, maxZ - minZ);

  const svgW = 248;
  const svgH = 210;
  const toSvgX = (wx: number) => ((wx - minX) / spanX) * svgW;
  const toSvgY = (wz: number) => ((wz - minZ) / spanZ) * svgH;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const mySim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;
  const bridges = getActiveBridgeXs(unlockedSectors);

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const worldX = minX + rx * spanX;
    const worldZ = minZ + ry * spanZ;
    requestCameraFocus(worldX, worldZ, 38, 0.85);
  };

  return (
    <div
      className={`pointer-events-auto fixed top-[4.5rem] right-2 sm:right-3 z-20 glass-panel rounded-2xl p-2.5 w-[264px] border border-sky-400/35 shadow-2xl flex flex-col gap-2 transition-all ${
        selectedBuildingId ? 'md:right-[21.5rem]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-display font-bold text-white">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          Radar de BilboSim
          <span className="text-[10px] font-normal text-slate-400">(clic para viajar)</span>
        </div>
        <button
          type="button"
          onClick={() => setShowMiniMap(false)}
          title="Cerrar radar (M)"
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        onClick={handleMapClick}
        className="w-full h-[185px] rounded-xl bg-emerald-950/85 border border-slate-700/70 cursor-crosshair select-none"
      >
        {/* Subtle terrain grid */}
        <rect x={0} y={0} width={svgW} height={svgH} fill="#143227" />

        {/* Main paved avenue guide lines (base sector) */}
        <line
          x1={toSvgX(-48)}
          y1={toSvgY(-4)}
          x2={toSvgX(48)}
          y2={toSvgY(-4)}
          stroke="#334155"
          strokeWidth={3.5}
        />
        <line
          x1={toSvgX(-48)}
          y1={toSvgY(-28)}
          x2={toSvgX(48)}
          y2={toSvgY(-28)}
          stroke="#334155"
          strokeWidth={3}
        />
        <line
          x1={toSvgX(-48)}
          y1={toSvgY(20)}
          x2={toSvgX(48)}
          y2={toSvgY(20)}
          stroke="#334155"
          strokeWidth={3.5}
        />
        <line
          x1={toSvgX(-32)}
          y1={toSvgY(40)}
          x2={toSvgX(40)}
          y2={toSvgY(40)}
          stroke="#334155"
          strokeWidth={2.5}
        />
        {[-24, 0, 28].map((vx) => (
          <React.Fragment key={vx}>
            <line
              x1={toSvgX(vx)}
              y1={toSvgY(-44)}
              x2={toSvgX(vx)}
              y2={toSvgY(-4)}
              stroke="#334155"
              strokeWidth={3}
            />
            <line
              x1={toSvgX(vx)}
              y1={toSvgY(20)}
              x2={toSvgX(vx)}
              y2={toSvgY(40)}
              stroke="#334155"
              strokeWidth={3}
            />
          </React.Fragment>
        ))}

        {/* La Ría del Nervión */}
        <rect
          x={0}
          y={toSvgY(1)}
          width={svgW}
          height={Math.max(8, toSvgY(15) - toSvgY(1))}
          fill="#0c4a6e"
          opacity={0.92}
        />

        {/* Bridges over La Ría */}
        {bridges.map((bx) => (
          <line
            key={bx}
            x1={toSvgX(bx)}
            y1={toSvgY(-1)}
            x2={toSvgX(bx)}
            y2={toSvgY(17)}
            stroke="#e2e8f0"
            strokeWidth={4.2}
            strokeLinecap="round"
          />
        ))}

        {/* Buildings */}
        {buildings.map((b) => {
          const def = BUILDING_CATALOG[b.typeId];
          if (b.typeId === 'road_tile') {
            const x = toSvgX((b.gx - 0.5) * CELL_SIZE);
            const y = toSvgY((b.gz - 0.5) * CELL_SIZE);
            return (
              <rect
                key={b.id}
                x={x}
                y={y}
                width={Math.max(2, (CELL_SIZE / spanX) * svgW)}
                height={Math.max(2, (CELL_SIZE / spanZ) * svgH)}
                fill="#475569"
              />
            );
          }
          const fp = getRotatedFootprint(def, b.rotation);
          const x = toSvgX((b.gx - 0.5) * CELL_SIZE);
          const y = toSvgY((b.gz - 0.5) * CELL_SIZE);
          const w = Math.max(4, ((fp.widthCells * CELL_SIZE) / spanX) * svgW);
          const h = Math.max(4, ((fp.depthCells * CELL_SIZE) / spanZ) * svgH);
          const isEnergy = b.typeId === 'solar_plant' || b.typeId === 'wind_turbine_park';
          const fill =
            def.category === 'residential'
              ? b.ownerSimId
                ? '#fbbf24'
                : '#34d399'
              : def.category === 'shop'
                ? '#f97316'
                : isEnergy
                  ? '#2dd4bf'
                  : def.category === 'industry'
                    ? '#818cf8'
                    : '#38bdf8';
          return (
            <rect
              key={b.id}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={1.5}
              fill={fill}
              stroke="#0f172a"
              strokeWidth={0.7}
              opacity={0.92}
            >
              <title>{b.name}</title>
            </rect>
          );
        })}

        {/* Live Delivery Trucks */}
        {deliveries.map((d) => {
          const pos = sampleDeliveryPos(d.waypoints, d.progress);
          return (
            <rect
              key={d.id}
              x={toSvgX(pos.x) - 2.2}
              y={toSvgY(pos.z) - 2.2}
              width={4.4}
              height={4.4}
              rx={1}
              fill="#fb923c"
              stroke="#fff"
              strokeWidth={0.6}
            />
          );
        })}

        {/* School Bus */}
        {schoolBus && schoolBus.active && (
          <circle
            cx={toSvgX(schoolBus.x)}
            cy={toSvgY(schoolBus.z)}
            r={3.6}
            fill="#facc15"
            stroke="#0f172a"
            strokeWidth={1}
          />
        )}

        {/* Neighbor Baskis */}
        {sims
          .filter((s) => s.id !== mySim?.id)
          .map((s) => (
            <circle
              key={s.id}
              cx={toSvgX(s.x)}
              cy={toSvgY(s.z)}
              r={2.2}
              fill="#e2e8f0"
              opacity={0.85}
            />
          ))}

        {/* Player's Own Baski (Highlighted Ring) */}
        {mySim && (
          <g>
            <circle
              cx={toSvgX(mySim.x)}
              cy={toSvgY(mySim.z)}
              r={6.2}
              fill="none"
              stroke="#4ade80"
              strokeWidth={1.3}
              opacity={0.85}
            />
            <circle
              cx={toSvgX(mySim.x)}
              cy={toSvgY(mySim.z)}
              r={3.2}
              fill="#4ade80"
              stroke="#ffffff"
              strokeWidth={1.1}
            />
          </g>
        )}
      </svg>

      {/* Compact Color Legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[9px] text-slate-300 px-0.5">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Tu Baski / Casas
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-amber-400 inline-block" /> Propia
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-orange-500 inline-block" /> Tiendas
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-indigo-400 inline-block" /> Industria
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" /> Bus
        </span>
      </div>
    </div>
  );
};
