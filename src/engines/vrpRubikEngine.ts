/**
 * Lorentz-Hamiltonian Physics VRP Optimizer & 64x64 Rubik Prime-Reduction Solvant Matrix
 * Ported from AdvancedModulesDashboard (T_831f31ef.txt) into strict TypeScript.
 */

export const PI = Math.PI;
export const PHI = (1 + Math.sqrt(5)) / 2;
export const GOLDEN_ANGLE = PI * (3 - Math.sqrt(5));
export const GOLDEN_ANGLE_DEC = GOLDEN_ANGLE - Math.floor(GOLDEN_ANGLE);
export const INV_GOLDEN_DEC_EXP = Math.exp(-GOLDEN_ANGLE_DEC * PHI);
export const GOLDEN_PI_INTERSECTION = (INV_GOLDEN_DEC_EXP * PI) / (INV_GOLDEN_DEC_EXP + PI);

const G_NEWTON = 6.6743e-11;
const M_EARTH = 5.972e24;
const R_EARTH = 6.371e6;
const C_LIGHT = 299792458.0;
const RHO_AIR = 1.225;
const MU_AIR = 1.81e-5;

export interface PhysicsSegmentMetrics {
  cost: number;
  predTimeS: number;
  fuelLiters: number;
  reynolds: number;
  cfSkin: number;
  hamiltonian: number;
  lagrangian: number;
  helmholtz: number;
  deltaZ: number;
}

export function evaluatePhysicsSegment(
  distM: number,
  speedLimitMps: number,
  z1: number,
  z2: number,
  congestion: number,
  totalMassKg: number,
  frontalArea: number,
  charLen: number,
  cdBase: number
): PhysicsSegmentMetrics {
  const liveSpeed = Math.max(2.0, speedLimitMps / congestion);
  const predTimeS = distM / liveSpeed;
  const zMid = 0.5 * (z1 + z2);
  const r1 = R_EARTH + z1;
  const r2 = R_EARTH + z2;
  const rMid = R_EARTH + zMid;

  const gLocal = (G_NEWTON * M_EARTH) / (rMid * rMid);
  const deltaUg = G_NEWTON * M_EARTH * totalMassKg * (1 / r1 - 1 / r2);
  const sinGrade = Math.max(-0.3, Math.min(0.3, (z2 - z1) / Math.max(1, distM)));
  const cosGrade = Math.sqrt(1 - sinGrade * sinGrade);

  const reynolds = (RHO_AIR * liveSpeed * charLen) / MU_AIR;
  const cfSkin = 1.328 / Math.sqrt(Math.max(1, reynolds));
  const fAero = 0.5 * RHO_AIR * liveSpeed ** 2 * frontalArea * (cdBase + cfSkin);
  const fRoll = 0.011 * totalMassKg * gLocal * cosGrade;
  const fGrade = totalMassKg * gLocal * sinGrade;
  const fInertial = totalMassKg * 0.35 * (congestion - 1.0);

  const powers = [
    Math.abs(fAero * liveSpeed),
    Math.abs(fRoll * liveSpeed),
    Math.max(0, fGrade * liveSpeed),
    Math.abs(fInertial * liveSpeed),
  ].map((p) => p + 1e-6);

  const totalPower = powers.reduce((a, b) => a + b, 0);
  const betaSq = Math.min(0.999999, (liveSpeed / C_LIGHT) ** 2);
  const lorentzGamma = 1 / Math.sqrt(1 - betaSq);
  const T_kin = 0.5 * totalMassKg * liveSpeed ** 2 * lorentzGamma;
  const V_pot = G_NEWTON * M_EARTH * totalMassKg * (1 / R_EARTH - 1 / r2);
  const H = T_kin + V_pot;
  const L = T_kin - V_pot;

  const pProbs = powers.map((p) => p / totalPower);
  const S_entropy = -pProbs.reduce((acc, p) => acc + p * Math.log(p), 0);
  const T_kelvin = 295.15 + 12.0 * (congestion - 1.0);
  const F_helmholtz = H - T_kelvin * S_entropy * (totalMassKg / 100);

  const mechWorkJ = totalPower * predTimeS + Math.max(0, deltaUg);
  const fuelLiters = mechWorkJ / 0.38 / 34.2e6;

  const cost =
    0.45 * (predTimeS / 60) +
    0.35 * (fuelLiters * 10) +
    0.2 * (Math.abs(F_helmholtz) / (totalMassKg * gLocal * 100 + 1));

  return {
    cost,
    predTimeS,
    fuelLiters,
    reynolds,
    cfSkin,
    hamiltonian: H,
    lagrangian: L,
    helmholtz: F_helmholtz,
    deltaZ: z2 - z1,
  };
}

export interface VrpNode {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  demand: number;
}

export interface VrpEdge {
  from: string;
  to: string;
  dist: number;
  v: number;
  baseCong: number;
  instr: string;
  cong?: number;
}

export interface FleetVehicle {
  id: string;
  tare: number;
  maxLoad: number;
  area: number;
  len: number;
  cd: number;
  color: string;
}

export const VRP_NODES: VrpNode[] = [
  { id: 'DEPOT', name: 'Midtown Hub', x: 0.46, y: 0.52, z: 105, demand: 0 },
  { id: 'S1', name: 'River Market', x: 0.72, y: 0.48, z: 82, demand: 650 },
  { id: 'S2', name: 'West Logistics', x: 0.14, y: 0.3, z: 168, demand: 920 },
  { id: 'S3', name: 'NLR Rail Yard', x: 0.78, y: 0.25, z: 80, demand: 540 },
  { id: 'S4', name: 'South Industrial', x: 0.38, y: 0.84, z: 118, demand: 780 },
  { id: 'S5', name: 'Airport Freight', x: 0.88, y: 0.68, z: 78, demand: 610 },
];

export const VRP_BASE_EDGES: VrpEdge[] = [
  { from: 'DEPOT', to: 'S1', dist: 5200, v: 22, baseCong: 1.25, instr: 'Merge onto I-630 E toward Downtown' },
  { from: 'S1', to: 'S3', dist: 2800, v: 18, baseCong: 1.15, instr: 'Cross Main St Bridge N into NLR' },
  { from: 'S3', to: 'DEPOT', dist: 7400, v: 24, baseCong: 1.2, instr: 'Take I-30 W to I-630 W Midtown' },
  { from: 'S1', to: 'S5', dist: 4600, v: 21, baseCong: 1.18, instr: 'Take I-440 E to Airport Freight Pkwy' },
  { from: 'S5', to: 'S4', dist: 8800, v: 24, baseCong: 1.12, instr: 'Follow I-440 W to Springer / South Ind.' },
  { from: 'DEPOT', to: 'S2', dist: 8900, v: 26, baseCong: 1.35, instr: 'Climb I-630 W toward Chenal Pkwy' },
  { from: 'S2', to: 'S4', dist: 9600, v: 24, baseCong: 1.1, instr: 'Take I-430 S to Asher / University Exit' },
  { from: 'S4', to: 'DEPOT', dist: 5600, v: 20, baseCong: 1.22, instr: 'Head north on S University Ave to Hub' },
  { from: 'S1', to: 'S4', dist: 8100, v: 21, baseCong: 1.28, instr: 'Take I-30 S to Roosevelt / University' },
  { from: 'S3', to: 'S5', dist: 5400, v: 22, baseCong: 1.14, instr: 'Follow I-40 E to I-440 S River Crossing' },
  { from: 'S2', to: 'DEPOT', dist: 8900, v: 26, baseCong: 1.2, instr: 'Descend I-630 E to Midtown Hub' },
];

export const FLEET_PROFILES: FleetVehicle[] = [
  { id: 'TRUCK-01', tare: 4200, maxLoad: 1800, area: 6.2, len: 7.5, cd: 0.62, color: '#06b6d4' },
  { id: 'TRUCK-02', tare: 3800, maxLoad: 1600, area: 5.8, len: 6.8, cd: 0.58, color: '#10b981' },
];

export interface VrpLegStep {
  prev: string;
  edge: VrpEdge;
  phys: PhysicsSegmentMetrics;
  vehicle: FleetVehicle;
}

export interface VrpVehiclePlan {
  veh: FleetVehicle;
  load: number;
  legs: VrpLegStep[];
}

export function solveVrpMatrix(scenario: 'normal' | 'rush' | 'incident'): VrpVehiclePlan[] {
  const mult = scenario === 'rush' ? 1.52 : scenario === 'incident' ? 2.05 : 1.0;
  const adj: Record<string, VrpEdge[]> = {};
  VRP_NODES.forEach((n) => (adj[n.id] = []));
  VRP_BASE_EDGES.forEach((e) => {
    const cong = e.baseCong * (e.from === 'DEPOT' || e.to === 'S1' ? mult : 1 + (mult - 1) * 0.5);
    adj[e.from].push({ ...e, cong });
    adj[e.to].push({
      from: e.to,
      to: e.from,
      dist: e.dist,
      v: e.v,
      baseCong: e.baseCong,
      cong,
      instr: `Return via ${e.instr.split(' ').slice(-2).join(' ')}`,
    });
  });

  function shortestPhysicsLeg(startId: string, goalId: string, totalMass: number, veh: FleetVehicle) {
    const distMap: Record<string, number> = {};
    const prevMap: Record<string, { prev: string; edge: VrpEdge; phys: PhysicsSegmentMetrics }> = {};
    const visited = new Set<string>();
    VRP_NODES.forEach((n) => (distMap[n.id] = Infinity));
    distMap[startId] = 0;

    while (visited.size < VRP_NODES.length) {
      let u: string | null = null;
      let best = Infinity;
      for (const id of Object.keys(distMap)) {
        if (!visited.has(id) && distMap[id] < best) {
          best = distMap[id];
          u = id;
        }
      }
      if (!u || u === goalId) break;
      visited.add(u);

      const n1 = VRP_NODES.find((n) => n.id === u)!;
      for (const edge of adj[u]) {
        const n2 = VRP_NODES.find((n) => n.id === edge.to)!;
        const phys = evaluatePhysicsSegment(edge.dist, edge.v, n1.z, n2.z, edge.cong ?? 1, totalMass, veh.area, veh.len, veh.cd);
        if (distMap[u] + phys.cost < distMap[edge.to]) {
          distMap[edge.to] = distMap[u] + phys.cost;
          prevMap[edge.to] = { prev: u, edge, phys };
        }
      }
    }

    const path: Array<{ prev: string; edge: VrpEdge; phys: PhysicsSegmentMetrics }> = [];
    let curr = goalId;
    while (curr && curr !== startId && prevMap[curr]) {
      path.unshift(prevMap[curr]);
      curr = prevMap[curr].prev;
    }
    return path;
  }

  const stops = VRP_NODES.filter((n) => n.id !== 'DEPOT').sort((a, b) => b.demand - a.demand);
  const state = FLEET_PROFILES.map((v) => ({ veh: v, load: 0, stops: [] as VrpNode[] }));

  stops.forEach((stop) => {
    let bestIdx = 0;
    let bestScore = Infinity;
    state.forEach((st, idx) => {
      if (st.load + stop.demand > st.veh.maxLoad) return;
      const lastId = st.stops.length ? st.stops[st.stops.length - 1].id : 'DEPOT';
      const leg = shortestPhysicsLeg(lastId, stop.id, st.veh.tare + st.load + stop.demand, st.veh);
      const legFuel = leg.reduce((s, step) => s + step.phys.fuelLiters, 0);
      const util = (st.load + stop.demand) / st.veh.maxLoad;
      const score = legFuel * 3.0 + util ** 2 * 4.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    state[bestIdx].load += stop.demand;
    state[bestIdx].stops.push(stop);
  });

  return state.map((st) => {
    let cursor = 'DEPOT';
    let remainingLoad = st.load;
    const allLegs: VrpLegStep[] = [];
    const sequence = [...st.stops, VRP_NODES[0]];
    sequence.forEach((target) => {
      const pathSteps = shortestPhysicsLeg(cursor, target.id, st.veh.tare + remainingLoad, st.veh);
      pathSteps.forEach((s) => allLegs.push({ ...s, vehicle: st.veh }));
      remainingLoad = Math.max(0, remainingLoad - target.demand);
      cursor = target.id;
    });
    return { veh: st.veh, load: st.load, legs: allLegs };
  });
}

// ============================================================================
// 64x64 RUBIK SOLVANT & PRIME-REDUCTION TRAVERSAL
// ============================================================================
export type CubeFaceKey = 'U' | 'F' | 'R' | 'L' | 'B' | 'D';
export type PartitionModeKey = '8x2' | '16x2' | '128_2' | 'hybrid';

export interface FaceConfig {
  label: string;
  axisPerm: [number, number, number];
  phaseShift: number;
  color: string;
  laneOrder: number[];
  startCorner: [number, number];
  targetCorner: [number, number];
}

export const FACE_CONFIGS: Record<CubeFaceKey, FaceConfig> = {
  U: { label: 'UP (+Z) — [X,Y,Z] Zenith', axisPerm: [0, 1, 2], phaseShift: 0, color: '#06b6d4', laneOrder: [0, 1, 2, 3, 4, 5, 6, 7], startCorner: [0, 0], targetCorner: [63, 63] },
  F: { label: 'FRONT (+Y) — [Y,Z,X] Meridian', axisPerm: [1, 2, 0], phaseShift: GOLDEN_ANGLE, color: '#10b981', laneOrder: [2, 3, 4, 5, 6, 7, 0, 1], startCorner: [0, 63], targetCorner: [63, 0] },
  R: { label: 'RIGHT (+X) — [Z,X,Y] Orthogonal', axisPerm: [2, 0, 1], phaseShift: 2 * GOLDEN_ANGLE, color: '#f59e0b', laneOrder: [4, 5, 6, 7, 0, 1, 2, 3], startCorner: [63, 0], targetCorner: [0, 63] },
  L: { label: 'LEFT (-X) — [Z,Y,X] Counter', axisPerm: [2, 1, 0], phaseShift: 3 * GOLDEN_ANGLE, color: '#8b5cf6', laneOrder: [7, 6, 5, 4, 3, 2, 1, 0], startCorner: [63, 63], targetCorner: [0, 0] },
  B: { label: 'BACK (-Y) — [Y,X,Z] Antipodal', axisPerm: [1, 0, 2], phaseShift: 4 * GOLDEN_ANGLE, color: '#ec4899', laneOrder: [5, 4, 7, 6, 1, 0, 3, 2], startCorner: [0, 31], targetCorner: [63, 32] },
  D: { label: 'DOWN (-Z) — [X,Z,Y] Nadir', axisPerm: [0, 2, 1], phaseShift: 5 * GOLDEN_ANGLE, color: '#3b82f6', laneOrder: [3, 2, 1, 0, 7, 6, 5, 4], startCorner: [31, 0], targetCorner: [32, 63] },
};

export const PARTITION_SCHEMES: Record<PartitionModeKey, { formula: string; blockRows: number; blockCols: number }> = {
  '8x2': { formula: '8x²(8x²) = 8×8 Macro-Blocks × 64 Sub-Cells', blockRows: 8, blockCols: 8 },
  '16x2': { formula: '(16x² + 16x²) × (16x² + 16x²) = 4 Macro-Quadrants', blockRows: 2, blockCols: 2 },
  '128_2': { formula: '(128/2) × (128/2) = 64 × 64 Dual-Parity Eigen-Lanes', blockRows: 16, blockCols: 16 },
  hybrid: { formula: '(128/2)(16x² + 16x²) = 64 × (32 + 32) Hybrid Lanes', blockRows: 8, blockCols: 16 },
};

export interface NumeralReduction {
  originalDigits: number;
  usedDigits: number;
  wasDigitCapped: boolean;
  expK: number;
  algebraicExpr: string;
  lnVal: number;
  diffExpr: string;
  translatedAnchor: [number, number];
  cornerReachable: boolean;
  residueMod7: number;
}

export interface RubikPathStep {
  r: number;
  c: number;
  op: string;
  baseCost: number;
  macroQuad: number;
  dualParity: number;
  strideSwitches: number;
  expStrideScale: number;
  scaledCost: number;
}

export function isOuterFourPercentCorner(r: number, c: number): boolean {
  const band = 6;
  return (r < band || r >= 64 - band) && (c < band || c >= 64 - band);
}

export function compileNumeralReduction(rawInputStr: string, maxDigits: number, faceKey: CubeFaceKey): NumeralReduction {
  const cleaned = (rawInputStr || '').replace(/[^0-9]/g, '') || '2305843009213693951';
  const truncatedStr = cleaned.slice(0, Math.max(1, maxDigits));
  const wasDigitCapped = cleaned.length > truncatedStr.length;

  let nBig = BigInt(truncatedStr);
  if (nBig < 2n) nBig = 2n;

  const bitLen = nBig.toString(2).length;
  const kLow = BigInt(bitLen - 1);
  const kHigh = BigInt(bitLen);
  const powLow = 1n << kLow;
  const powHigh = 1n << kHigh;
  const diffLow = nBig - powLow;
  const diffHigh = powHigh - nBig;

  let expK: number;
  let remainderBig: bigint;
  let signStr: string;
  if (diffLow <= diffHigh) {
    expK = Number(kLow);
    remainderBig = diffLow;
    signStr = remainderBig === 0n ? '' : ` + ${remainderBig.toString()}`;
  } else {
    expK = Number(kHigh);
    remainderBig = -diffHigh;
    signStr = ` - ${diffHigh.toString()}`;
  }

  const ratio = Number(remainderBig) / Math.max(1, Number(powLow));
  const lnVal = expK * Math.LN2 + Math.log1p(Math.max(-0.99, ratio));
  const diffExpr = `d/dx(x^${expK}${signStr ? ' + r' : ''}) = ${expK}x^${Math.max(0, expK - 1)}`;

  const absRemStr = (remainderBig < 0n ? -remainderBig : remainderBig).toString();
  const algebraicExpr =
    signStr.length > 14
      ? `2^${expK} ${remainderBig >= 0n ? '+' : '-'} 10^${absRemStr.length - 1}`
      : `2^${expK}${signStr}`;

  const face = FACE_CONFIGS[faceKey];
  const modRow = Number(nBig % 64n);
  const modCol = Number((nBig / 64n) % 64n);
  const coords = [modRow, modCol, (expK * 7 + Math.abs(Number(remainderBig % 64n))) % 64];
  const translatedAnchor: [number, number] = [coords[face.axisPerm[0]], coords[face.axisPerm[1]]];
  const residueMod7 = Number(nBig % 7n);
  const cornerReachable = residueMod7 !== 0 && residueMod7 !== 4;

  return {
    originalDigits: cleaned.length,
    usedDigits: truncatedStr.length,
    wasDigitCapped,
    expK,
    algebraicExpr,
    lnVal,
    diffExpr,
    translatedAnchor,
    cornerReachable,
    residueMod7,
  };
}

export function solve64x64Rubik(
  rawPrime: string,
  maxDigits: number,
  faceKey: CubeFaceKey,
  partKey: PartitionModeKey,
  cycleSeed = 1
): {
  grid: Float64Array[];
  path: RubikPathStep[];
  reduction: NumeralReduction;
  maxStrideScale: number;
  strideSwitches: number;
} {
  const face = FACE_CONFIGS[faceKey];
  const part = PARTITION_SCHEMES[partKey];
  const reduction = compileNumeralReduction(rawPrime, maxDigits, faceKey);
  const grid = Array.from({ length: 64 }, () => new Float64Array(64));

  const sectorH = 64 / part.blockRows;
  const sectorW = 64 / part.blockCols;
  const [ar, ac] = reduction.translatedAnchor;

  for (let r = 0; r < 64; r++) {
    for (let c = 0; c < 64; c++) {
      const macroQuad = (r >= 32 ? 2 : 0) + (c >= 32 ? 1 : 0);
      const bRow = Math.floor(r / sectorH);
      const bCol = Math.floor(c / sectorW);
      const mappedLane = face.laneOrder[(bRow + bCol + macroQuad) % 8];
      const dualParity = (mappedLane + macroQuad) % 2;
      const distAnchor = Math.hypot(r - ar, c - ac);
      const logWave = Math.sin((distAnchor / 64) * 2 * PI + reduction.lnVal * 0.1 + face.phaseShift + cycleSeed * 0.25);

      if (!reduction.cornerReachable && isOuterFourPercentCorner(r, c)) {
        grid[r][c] = GOLDEN_PI_INTERSECTION;
      } else {
        const parityShift = dualParity === 0 ? 1.0 : PHI / 1.5;
        grid[r][c] = 1.0 + Math.abs(logWave) * 2.1 * parityShift + mappedLane * 0.08;
      }
    }
  }

  const start = face.startCorner;
  const anchor = reduction.translatedAnchor;
  const goal: [number, number] = reduction.cornerReachable
    ? face.targetCorner
    : [Math.min(57, Math.max(6, face.targetCorner[0])), Math.min(57, Math.max(6, face.targetCorner[1]))];

  function aStarLeg(pStart: [number, number], pEnd: [number, number]) {
    const gScore = Array.from({ length: 64 }, () => new Float64Array(64).fill(Infinity));
    const parent: Array<Array<{ r: number; c: number; op: string } | null>> = Array.from({ length: 64 }, () =>
      new Array(64).fill(null)
    );
    gScore[pStart[0]][pStart[1]] = 0;
    const open: Array<[number, number, number]> = [[0, pStart[0], pStart[1]]];
    const dirs: Array<[number, number, string]> = [
      [1, 0, 'R-Slice (+r)'],
      [0, 1, 'U-Slice (+c)'],
      [-1, 0, 'L-Slice (-r)'],
      [0, -1, 'D-Slice (-c)'],
      [1, 1, 'Diag-Twist (R·U)'],
      [-1, 1, "Conj-Twist (R'·U)"],
      [1, -1, "Inv-Twist (R·U')"],
      [-1, -1, "Dual-Twist (R'·U')"],
    ];

    let guard = 0;
    while (open.length > 0 && guard++ < 14000) {
      open.sort((a, b) => a[0] - b[0]);
      const [, r, c] = open.shift()!;
      if (r === pEnd[0] && c === pEnd[1]) {
        const leg: Array<{ r: number; c: number; op: string; baseCost: number }> = [];
        let curr: [number, number] | null = [r, c];
        while (curr) {
          const p: { r: number; c: number; op: string } | null = parent[curr[0]][curr[1]];
          leg.unshift({ r: curr[0], c: curr[1], op: p ? p.op : `INIT(${faceKey})`, baseCost: gScore[curr[0]][curr[1]] });
          curr = p ? [p.r, p.c] : null;
        }
        return leg;
      }

      for (const [dr, dc, opName] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= 64 || nc < 0 || nc >= 64) continue;
        const cornerPenalty =
          !reduction.cornerReachable && isOuterFourPercentCorner(nr, nc)
            ? (1 / GOLDEN_PI_INTERSECTION) * 25
            : 0;
        const phys = evaluatePhysicsSegment(100, 22, grid[r][c] * 20, grid[nr][nc] * 20, grid[nr][nc], 1200, 2.5, 4.0, 0.45);
        const tentG = gScore[r][c] + phys.cost + cornerPenalty;
        if (tentG < gScore[nr][nc]) {
          gScore[nr][nc] = tentG;
          parent[nr][nc] = { r, c, op: opName };
          open.push([tentG + Math.hypot(pEnd[0] - nr, pEnd[1] - nc) * 0.14, nr, nc]);
        }
      }
    }
    return [];
  }

  const leg1 = aStarLeg(start, anchor);
  const leg2 = aStarLeg(anchor, goal);
  const combined = [...leg1, ...leg2.slice(1)];

  let strideSwitches = 0;
  let prevParity: number | null = null;
  let prevQuad: number | null = null;
  let maxStrideScale = 1.0;

  const path: RubikPathStep[] = combined.map((step) => {
    const macroQuad = (step.r >= 32 ? 2 : 0) + (step.c >= 32 ? 1 : 0);
    const laneIdx = face.laneOrder[(Math.floor(step.r / 8) + Math.floor(step.c / 8) + macroQuad) % 8];
    const dualParity = (laneIdx + macroQuad) % 2;
    if (prevParity !== null && (dualParity !== prevParity || macroQuad !== prevQuad)) strideSwitches++;
    prevParity = dualParity;
    prevQuad = macroQuad;

    const distFromStart = Math.hypot(step.r - start[0], step.c - start[1]);
    const distToAnchor = Math.hypot(step.r - anchor[0], step.c - anchor[1]);
    const expStrideScale = Math.exp((strideSwitches / 16) * ((distFromStart + distToAnchor) / 90.51) * (1 / PHI));
    if (expStrideScale > maxStrideScale) maxStrideScale = expStrideScale;

    return {
      ...step,
      macroQuad,
      dualParity,
      strideSwitches,
      expStrideScale,
      scaledCost: step.baseCost * expStrideScale,
    };
  });

  return { grid, path, reduction, maxStrideScale, strideSwitches };
}
