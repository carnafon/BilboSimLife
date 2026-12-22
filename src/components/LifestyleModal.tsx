import React, { useState } from 'react';
import {
  Car,
  HeartPulse,
  PartyPopper,
  PawPrint,
  ShieldCheck,
  TrainFront,
  Users,
  X,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  PET_ADOPTION_COST,
  PET_BREEDS,
  VEHICLE_CATALOG,
  VEHICLE_LIST,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { PetSpecies } from '../types/game';

type LifestyleTab = 'pets' | 'transit' | 'parties' | 'services';

export const LifestyleModal: React.FC = () => {
  const show = useGameStore((s) => s.showLifestyleModal);
  const setShow = useGameStore((s) => s.setShowLifestyleModal);
  const sims = useGameStore((s) => s.sims);
  const buildings = useGameStore((s) => s.buildings);
  const pets = useGameStore((s) => s.pets ?? []);
  const activeParties = useGameStore((s) => s.activeParties ?? []);
  const townSafetyScore = useGameStore((s) => s.townSafetyScore ?? 85);
  const selectedSimId = useGameStore((s) => s.selectedSimId);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);

  const adoptPet = useGameStore((s) => s.adoptPet);
  const carePet = useGameStore((s) => s.carePet);
  const buyVehicle = useGameStore((s) => s.buyVehicle);
  const useMetro = useGameStore((s) => s.useMetro);
  const hostParty = useGameStore((s) => s.hostParty);
  const visitHospital = useGameStore((s) => s.visitHospital);

  const [tab, setTab] = useState<LifestyleTab>('pets');
  const [species, setSpecies] = useState<PetSpecies>('dog');
  const [petName, setPetName] = useState('Txiki');
  const [breedColor, setBreedColor] = useState(PET_BREEDS.dog[0].color);
  const [partyTheme, setPartyTheme] = useState<'cena' | 'cumpleanos' | 'fiesta'>('cena');
  const [selectedGuests, setSelectedGuests] = useState<string[]>([]);

  if (!show) return null;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const activeSim =
    sims.find((s) => s.id === selectedSimId && s.ownerPlayerId === myPlayerId) ??
    sims.find((s) => s.ownerPlayerId === myPlayerId) ??
    sims.find((s) => s.id === selectedSimId) ??
    null;

  if (!activeSim) return null;

  const myPets = pets.filter((p) => p.ownerSimId === activeSim.id);
  const metroStations = buildings.filter((b) => b.typeId === 'metro_station');
  const hospitals = buildings.filter((b) => b.typeId === 'hospital');
  const fireStations = buildings.filter((b) => b.typeId === 'fire_station');
  const policeStations = buildings.filter((b) => b.typeId === 'police_station');
  const myHome = buildings.find((b) => b.id === activeSim.homeBuildingId);
  const potentialGuests = sims.filter((s) => s.id !== activeSim.id);
  const liquidFunds = activeSim.wallet + (activeSim.bankSavings ?? 0);

  const toggleGuest = (id: string) => {
    setSelectedGuests((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 6 ? [...prev, id] : prev,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60">
          <div>
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
              <PawPrint className="w-5 h-5 text-amber-400" />
              Vida en Bilbao · {activeSim.name}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Cartera: <b className="text-emerald-400">€{Math.round(activeSim.wallet).toLocaleString('es-ES')}</b>
              {(activeSim.bankSavings ?? 0) > 0 && (
                <span> · Ahorros: €{Math.round(activeSim.bankSavings ?? 0).toLocaleString('es-ES')}</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShow(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'pets', label: `Mascotas (${myPets.length})`, icon: <PawPrint className="w-3.5 h-3.5" /> },
              { id: 'transit', label: 'Vehículos y Metro', icon: <TrainFront className="w-3.5 h-3.5" /> },
              { id: 'parties', label: 'Fiestas y Visitas', icon: <PartyPopper className="w-3.5 h-3.5" /> },
              { id: 'services', label: 'Salud y Servicios', icon: <HeartPulse className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                tab === t.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-900/75 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col gap-4">
          {tab === 'pets' && (
            <>
              {myPets.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Tus Mascotas 3D</div>
                  {myPets.map((pet) => (
                    <div
                      key={pet.id}
                      className="rounded-2xl p-3 bg-slate-900/75 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center text-lg border-2 border-white/25"
                          style={{ backgroundColor: pet.breedColor }}
                        >
                          {pet.species === 'dog' ? '🐶' : '🐱'}
                        </span>
                        <div>
                          <div className="font-display font-bold text-sm text-white">
                            {pet.name} <span className="text-[11px] font-normal text-slate-400">· {pet.moodLabel}</span>
                          </div>
                          <div className="text-[11px] text-slate-300 flex items-center gap-2 mt-0.5">
                            <span>Felicidad {Math.round(pet.happiness)}%</span>
                            <span>·</span>
                            <span>Comida {Math.round(pet.hunger)}%</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => carePet(activeSim.id, pet.id, 'feed')}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
                        >
                          🍖 Comer (€10)
                        </button>
                        <button
                          type="button"
                          onClick={() => carePet(activeSim.id, pet.id, 'walk')}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[11px] font-bold cursor-pointer"
                        >
                          🐾 Pasear
                        </button>
                        <button
                          type="button"
                          onClick={() => carePet(activeSim.id, pet.id, 'play')}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer"
                        >
                          🎾 Jugar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl p-4 bg-slate-900/75 border border-slate-800 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-white">Adoptar Mascota Baski (máx. 2)</span>
                  <span className="text-xs font-extrabold text-emerald-400">€{PET_ADOPTION_COST}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSpecies('dog');
                      setBreedColor(PET_BREEDS.dog[0].color);
                      if (petName === 'Misu') setPetName('Txiki');
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      species === 'dog'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-950 text-slate-300 border-slate-700'
                    }`}
                  >
                    🐶 Perro
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSpecies('cat');
                      setBreedColor(PET_BREEDS.cat[0].color);
                      if (petName === 'Txiki') setPetName('Misu');
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      species === 'cat'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-950 text-slate-300 border-slate-700'
                    }`}
                  >
                    🐱 Gato
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {PET_BREEDS[species].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => setBreedColor(b.color)}
                      className={`p-2 rounded-xl border text-left text-[11px] flex items-center gap-1.5 cursor-pointer ${
                        breedColor === b.color
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full shrink-0 border border-white/30" style={{ backgroundColor: b.color }} />
                      <span className="truncate">{b.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={petName}
                    maxLength={18}
                    onChange={(e) => setPetName(e.target.value)}
                    placeholder="Nombre de tu mascota..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={myPets.length >= 2 || activeSim.wallet < PET_ADOPTION_COST}
                    onClick={() => adoptPet(activeSim.id, species, petName, breedColor)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Adoptar (€{PET_ADOPTION_COST})
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'transit' && (
            <>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5" /> Vehículo Propio (Actual: {VEHICLE_CATALOG[activeSim.ownedVehicle ?? 'none'].icon}{' '}
                  {VEHICLE_CATALOG[activeSim.ownedVehicle ?? 'none'].name})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {VEHICLE_LIST.map((v) => {
                    const owned = activeSim.ownedVehicle === v.type;
                    const canAfford = liquidFunds >= v.cost;
                    return (
                      <div
                        key={v.type}
                        className={`rounded-2xl p-3 border flex flex-col justify-between gap-2 ${
                          owned ? 'bg-emerald-500/15 border-emerald-400/50' : 'bg-slate-900/75 border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xl">{v.icon}</span>
                            <span className="text-xs font-extrabold text-emerald-400">€{v.cost.toLocaleString('es-ES')}</span>
                          </div>
                          <div className="font-display font-bold text-xs text-white mt-1">{v.name}</div>
                          <p className="text-[10px] text-slate-400 mt-0.5">{v.desc}</p>
                        </div>
                        <button
                          type="button"
                          disabled={owned || !canAfford}
                          onClick={() => buyVehicle(activeSim.id, v.type)}
                          className="w-full py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                        >
                          {owned ? 'En propiedad ✓' : 'Comprar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                  <TrainFront className="w-3.5 h-3.5" /> Red Metro Bilbao · Fosteritos ({metroStations.length})
                </div>
                {metroStations.length === 0 ? (
                  <p className="text-xs text-slate-400">Construye bocas de Metro Bilbao (Fosterito) desde el menú Construir → Cívico.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {metroStations.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          useMetro(activeSim.id, st.id);
                          setShow(false);
                        }}
                        className="p-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-left flex items-center justify-between cursor-pointer transition"
                      >
                        <div>
                          <div className="font-display font-bold text-xs text-white">🚇 {st.name}</div>
                          <div className="text-[10px] text-rose-200/80">Viaje instantáneo · Billete €2</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-extrabold">Viajar</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'parties' && (
            <div className="flex flex-col gap-3">
              {activeParties.length > 0 && (
                <div className="rounded-2xl p-3 bg-fuchsia-500/15 border border-fuchsia-400/40 text-xs text-fuchsia-100">
                  🎉 Fiestas activas ahora:{' '}
                  {activeParties.map((p) => `${p.hostName} en ${p.buildingName} (${p.guestSimIds.length} inv.)`).join(' · ')}
                </div>
              )}

              <div className="rounded-2xl p-4 bg-slate-900/75 border border-slate-800 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-white">
                    Organizar visita o fiesta en {myHome ? myHome.name : 'tu casa'}
                  </span>
                  <span className="text-xs font-extrabold text-amber-300">€95 catering</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'cena', label: '🍽️ Cena' },
                      { id: 'cumpleanos', label: '🎂 Cumpleaños' },
                      { id: 'fiesta', label: '🪩 Fiesta' },
                    ] as const
                  ).map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setPartyTheme(th.id)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        partyTheme === th.id
                          ? 'bg-fuchsia-500 text-white border-fuchsia-300'
                          : 'bg-slate-950 text-slate-300 border-slate-700'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="text-[11px] text-slate-400 mb-1.5 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Invita hasta 6 jugadores online o vecinos (vacío = invita a todos):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {potentialGuests.map((g) => {
                      const picked = selectedGuests.includes(g.id);
                      const isOnlineHuman = Boolean(g.ownerPlayerId);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleGuest(g.id)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                            picked
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {isOnlineHuman ? '🟢 ' : ''}
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!myHome || activeSim.wallet < 95}
                  onClick={() => {
                    if (!myHome) return;
                    hostParty(myHome.id, activeSim.id, partyTheme, selectedGuests);
                    setShow(false);
                  }}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-amber-500 hover:from-fuchsia-400 hover:to-amber-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  🎉 ¡Invitar a casa y celebrar! (€95)
                </button>
              </div>
            </div>
          )}

          {tab === 'services' && (
            <div className="flex flex-col gap-3">
              <div
                className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  activeSim.illness
                    ? 'bg-rose-500/15 border-rose-400/50'
                    : 'bg-emerald-500/15 border-emerald-400/40'
                }`}
              >
                <div>
                  <div className="font-display font-bold text-sm text-white">
                    {activeSim.illness ? `🤒 Enfermo: ${activeSim.illness.name}` : '💚 Salud Baski excelente'}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {activeSim.illness
                      ? 'La enfermedad drena tu Energía poco a poco. Acude al Hospital Basurto para curarte al instante.'
                      : 'Puedes hacerte un chequeo en Hospital Basurto en cualquier momento para recargar vitalidad.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={hospitals.length === 0}
                  onClick={() => {
                    visitHospital(activeSim.id, hospitals[0]?.id);
                    setShow(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  🏥 Ir al Hospital (€45)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-2xl p-3 bg-slate-900/75 border border-slate-800">
                  <div className="text-xs font-bold text-rose-300">🏥 Hospitales</div>
                  <div className="font-display font-extrabold text-lg text-white mt-0.5">{hospitals.length}</div>
                  <div className="text-[10px] text-slate-400">
                    {hospitals.length > 0 ? BUILDING_CATALOG.hospital.name + ' activo' : 'Sin hospital aún'}
                  </div>
                </div>
                <div className="rounded-2xl p-3 bg-slate-900/75 border border-slate-800">
                  <div className="text-xs font-bold text-amber-300">🚒 Bomberos</div>
                  <div className="font-display font-extrabold text-lg text-white mt-0.5">{fireStations.length}</div>
                  <div className="text-[10px] text-slate-400">
                    {fireStations.length > 0 ? 'Camión 3D listo ante incendios' : 'Sin parque de bomberos'}
                  </div>
                </div>
                <div className="rounded-2xl p-3 bg-slate-900/75 border border-slate-800">
                  <div className="text-xs font-bold text-sky-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Seguridad
                  </div>
                  <div className="font-display font-extrabold text-lg text-emerald-400 mt-0.5">
                    {Math.round(townSafetyScore)}%
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {policeStations.length > 0 ? `${policeStations.length} Comisaría(s) patrullando` : 'Construye Comisaría'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
