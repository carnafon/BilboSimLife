import { BuildingTypeId, GameStateData, Sim, SkillKey } from '../types/game';
import { FURNITURE_CATALOG, SKILL_KEYS, getSimSkillValue } from './catalog';

export const CAREER_RANKS = [
  { rank: 0, title: 'Aprendiz', minSkill: 0, salaryMult: 1.0 },
  { rank: 1, title: 'Oficial', minSkill: 2, salaryMult: 1.18 },
  { rank: 2, title: 'Especialista', minSkill: 4, salaryMult: 1.38 },
  { rank: 3, title: 'Jefe/a de Área', minSkill: 6, salaryMult: 1.62 },
  { rank: 4, title: 'Director/a Bilbo', minSkill: 8, salaryMult: 1.92 },
] as const;

export function getJobSkillForBuilding(typeId: BuildingTypeId): SkillKey {
  switch (typeId) {
    case 'bakery_cafe':
    case 'pintxos_bar':
      return 'culinary';
    case 'agro_mill':
    case 'txakoli_winery':
    case 'recycling_ecopark':
      return 'gardening';
    case 'supermarket':
    case 'logistics_hub':
      return 'commerce';
    case 'fashion_boutique':
    case 'bookstore_cafe':
      return 'creativity';
    case 'cinema_arcade':
      return 'music';
    case 'pharmacy_wellness':
      return 'charisma';
    case 'tech_home_shop':
    case 'tech_factory':
      return 'technology';
    case 'school':
      return 'logic';
    case 'craft_workshop':
    case 'shipyard_metal':
    case 'solar_plant':
    case 'wind_turbine_park':
      return 'mechanics';
    default:
      return 'commerce';
  }
}

export interface LifeMilestoneDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  reward: number;
  category: 'economia' | 'hogar' | 'vida' | 'ciudad';
}

export interface MilestoneEvaluation {
  progress: number;
  target: number;
  completed: boolean;
  progressLabel: string;
}

export const LIFE_MILESTONES: LifeMilestoneDef[] = [
  {
    id: 'first_savings',
    title: 'Primeros Ahorros',
    description: 'Reúne al menos €1.500 entre tu cartera personal y tu caja de ahorros.',
    icon: '💰',
    reward: 280,
    category: 'economia',
  },
  {
    id: 'cozy_home',
    title: 'Hogar con Encanto',
    description: 'Decora tu casa con 8 o más muebles (o alcanza +75 de Confort interior).',
    icon: '🛋️',
    reward: 350,
    category: 'hogar',
  },
  {
    id: 'first_promotion',
    title: 'Ascenso Profesional',
    description: 'Alcanza el rango de Oficial o superior entrenando la habilidad de tu empleo (Nv.2+).',
    icon: '💼',
    reward: 320,
    category: 'vida',
  },
  {
    id: 'home_owner',
    title: 'Propietario Bilbaíno',
    description: 'Compra tu propia vivienda a la Alcaldía y despídete del alquiler diario.',
    icon: '🔑',
    reward: 650,
    category: 'hogar',
  },
  {
    id: 'skill_master',
    title: 'Talento de La Ría',
    description: 'Entrena cualquiera de tus 10 habilidades hasta el Nivel 4 o superior.',
    icon: '🎓',
    reward: 420,
    category: 'vida',
  },
  {
    id: 'house_expansion',
    title: 'Arquitecto de tu Hogar',
    description: 'Amplía tu casa en propiedad al menos una vez para ganar más m².',
    icon: '🏗️',
    reward: 550,
    category: 'hogar',
  },
  {
    id: 'bilbo_investor',
    title: 'Inversor del Índice BilboSim',
    description: 'Posee 3 o más acciones en Bolsa o €1.000 depositados en tu caja de ahorros.',
    icon: '📈',
    reward: 480,
    category: 'economia',
  },
  {
    id: 'family_roots',
    title: 'Raíces en Bilbao',
    description: 'Cásate o forma una familia con descendencia en el poblado.',
    icon: '💍',
    reward: 500,
    category: 'vida',
  },
  {
    id: 'prosperous_town',
    title: 'Metrópoli Viva',
    description: 'Impulsa el pueblo hasta superar 18 edificios y 10+ Baskis vecinos.',
    icon: '🏙️',
    reward: 750,
    category: 'ciudad',
  },
];

export const MILESTONE_BY_ID: Record<string, LifeMilestoneDef> = Object.fromEntries(
  LIFE_MILESTONES.map((m) => [m.id, m]),
);

export function evaluateMilestone(
  milestoneId: string,
  sim: Sim,
  state: Pick<GameStateData, 'buildings' | 'sims'>,
): MilestoneEvaluation {
  const home = sim.homeBuildingId
    ? state.buildings.find((b) => b.id === sim.homeBuildingId)
    : undefined;
  const ownedHome = state.buildings.find((b) => b.ownerSimId === sim.id);

  switch (milestoneId) {
    case 'first_savings': {
      const liquid = Math.round(Math.max(0, sim.wallet) + Math.max(0, sim.bankSavings ?? 0));
      return {
        progress: Math.min(1500, liquid),
        target: 1500,
        completed: liquid >= 1500,
        progressLabel: `€${liquid.toLocaleString('es-ES')} / €1.500`,
      };
    }
    case 'cozy_home': {
      const furnCount = home?.furniture.length ?? 0;
      const comfort = home
        ? home.furniture.reduce((sum, f) => sum + FURNITURE_CATALOG[f.type].comfortBonus, 0)
        : 0;
      const done = furnCount >= 8 || comfort >= 75;
      return {
        progress: done ? 8 : Math.min(8, furnCount),
        target: 8,
        completed: done,
        progressLabel: `${furnCount}/8 muebles (Confort +${comfort})`,
      };
    }
    case 'first_promotion': {
      const rank = sim.careerRank ?? 0;
      return {
        progress: Math.min(1, rank),
        target: 1,
        completed: rank >= 1,
        progressLabel: rank >= 1 ? CAREER_RANKS[Math.min(4, rank)].title : 'Rango Aprendiz (entrena Nv.2)',
      };
    }
    case 'home_owner': {
      const owns = Boolean(ownedHome);
      return {
        progress: owns ? 1 : 0,
        target: 1,
        completed: owns,
        progressLabel: owns ? `Dueño de ${ownedHome!.name}` : 'Aún en alquiler municipal',
      };
    }
    case 'skill_master': {
      const best = Math.max(
        0,
        ...SKILL_KEYS.map((k) => Math.floor(getSimSkillValue(sim.skills, k))),
      );
      return {
        progress: Math.min(4, best),
        target: 4,
        completed: best >= 4,
        progressLabel: `Mejor habilidad: Nv.${best} / 4`,
      };
    }
    case 'house_expansion': {
      const exp = ownedHome?.expansionLevel ?? 0;
      return {
        progress: Math.min(1, exp),
        target: 1,
        completed: Boolean(ownedHome && exp >= 1),
        progressLabel: ownedHome ? `Ampliación nivel ${exp} / 1` : 'Compra tu casa primero',
      };
    }
    case 'bilbo_investor': {
      const shares = sim.stockShares ?? 0;
      const savings = Math.round(sim.bankSavings ?? 0);
      const done = shares >= 3 || savings >= 1000;
      return {
        progress: done ? 3 : Math.min(3, shares),
        target: 3,
        completed: done,
        progressLabel: `${shares}/3 acc. · €${savings.toLocaleString('es-ES')}/€1.000 ahorros`,
      };
    }
    case 'family_roots': {
      const hasFam = Boolean(sim.spouseId || (sim.childrenIds && sim.childrenIds.length > 0));
      return {
        progress: hasFam ? 1 : 0,
        target: 1,
        completed: hasFam,
        progressLabel: hasFam ? 'Familia formada' : 'Soltero/a sin descendencia',
      };
    }
    case 'prosperous_town': {
      const bCount = state.buildings.length;
      const pCount = state.sims.length;
      const done = bCount >= 18 && pCount >= 10;
      return {
        progress: Math.min(18, bCount),
        target: 18,
        completed: done,
        progressLabel: `${bCount}/18 edificios · ${pCount}/10 Baskis`,
      };
    }
    default:
      return { progress: 0, target: 1, completed: false, progressLabel: '0/1' };
  }
}

export function countClaimableMilestones(
  sim: Sim,
  state: Pick<GameStateData, 'buildings' | 'sims'>,
): number {
  const claimed = new Set(sim.claimedMilestones ?? []);
  let count = 0;
  for (const m of LIFE_MILESTONES) {
    if (claimed.has(m.id)) continue;
    if (evaluateMilestone(m.id, sim, state).completed) count++;
  }
  return count;
}
