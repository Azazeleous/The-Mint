import React, { useState, useEffect, useRef, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  FACE_CONFIGS,
  GOLDEN_PI_INTERSECTION,
  isOuterFourPercentCorner,
  PARTITION_SCHEMES,
  PI,
  solve64x64Rubik,
  solveVrpMatrix,
  VRP_BASE_EDGES,
  VRP_NODES,
  type CubeFaceKey,
  type PartitionModeKey,
} from '../engines/vrpRubikEngine';

export default function VrpRubikPanel() {
  const [viewMode, setViewMode] = useState<'split' | 'vrp' | 'cube'>('split');

  // VRP state
  const [scenario, setScenario] = useState<'normal' | 'rush' | 'incident'>('normal');
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | 'TRUCK-01' | 'TRUCK-02'>('ALL');
  const vrpCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // 64x64 Rubik Solvant state
  const [primeInput, setPrimeInput] = useState('2305843009213693951');
  const [maxDigits, setMaxDigits] = useState(24);
  const [faceKey, setFaceKey] = useState<CubeFaceKey>('U');
  const [partKey, setPartKey] = useState<PartitionModeKey>('8x2');
  const [cycleSeed, setCycleSeed] = useState(1);
  const cubeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const vrpPlans = useMemo(() => solveVrpMatrix(scenario), [scenario]);
  const cubeResult = useMemo(
    () => solve64x64Rubik(primeInput, maxDigits, faceKey, partKey, cycleSeed),
    [primeInput, maxDigits, faceKey, partKey, cycleSeed]
  );

  const vrpStats = useMemo(() => {
    let totalKm = 0;
    let totalFuel = 0;
    let sumRe = 0;
    let sumHelm = 0;
    let count = 0;
    const rows: Array<{
      vehId: string;
      vehColor: string;
      from: string;
      to: string;
      instr: string;
      deltaZ: number;
      etaMin: number;
      fuel: number;
      cfSkin: number;
    }> = [];

    vrpPlans.forEach((plan) => {
      if (vehicleFilter !== 'ALL' && plan.veh.id !== vehicleFilter) return;
      plan.legs.forEach((step) => {
        count++;
        totalKm += step.edge.dist / 1000;
        totalFuel += step.phys.fuelLiters;
        sumRe += step.phys.reynolds;
        sumHelm += step.phys.helmholtz;
        rows.push({
          vehId: plan.veh.id,
          vehColor: plan.veh.color,
          from: step.edge.from,
          to: step.edge.to,
          instr: step.edge.instr,
          deltaZ: step.phys.deltaZ,
          etaMin: step.phys.predTimeS / 60,
          fuel: step.phys.fuelLiters,
          cfSkin: step.phys.cfSkin,
        });
      });
    });

    return {
      totalKm,
      totalFuel,
      meanRe: count ? sumRe / count : 0,
      meanHelmMj: count ? sumHelm / count / 1e6 : 0,
      rows,
    };
  }, [vrpPlans, vehicleFilter]);

  // Draw VRP canvas
  useEffect(() => {
    if (viewMode === 'cube') return;
    const canvas = vrpCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 40) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = 40; gy < h; gy += 40) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    VRP_BASE_EDGES.forEach((e) => {
      const n1 = VRP_NODES.find((n) => n.id === e.from)!;
      const n2 = VRP_NODES.find((n) => n.id === e.to)!;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(n1.x * w, n1.y * h);
      ctx.lineTo(n2.x * w, n2.y * h);
      ctx.stroke();
    });

    vrpPlans.forEach((plan, pIdx) => {
      if (vehicleFilter !== 'ALL' && plan.veh.id !== vehicleFilter) return;
      const offset = pIdx === 0 ? -3 : 3;
      ctx.strokeStyle = plan.veh.color;
      ctx.lineWidth = 3;
      plan.legs.forEach((step) => {
        const n1 = VRP_NODES.find((n) => n.id === step.edge.from)!;
        const n2 = VRP_NODES.find((n) => n.id === step.edge.to)!;
        ctx.beginPath();
        ctx.moveTo(n1.x * w + offset, n1.y * h + offset);
        ctx.lineTo(n2.x * w + offset, n2.y * h + offset);
        ctx.stroke();
      });
    });

    VRP_NODES.forEach((n) => {
      const nx = n.x * w;
      const ny = n.y * h;
      ctx.fillStyle = n.id === 'DEPOT' ? '#f59e0b' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(nx, ny, n.id === 'DEPOT' ? 7 : 5.5, 0, PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(`${n.name} (${n.z}m)`, nx + 9, ny - 4);
      if (n.demand > 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.fillText(`${n.demand} kg`, nx + 9, ny + 9);
      }
    });
  }, [vrpPlans, vehicleFilter, viewMode]);

  // Draw 64x64 Rubik Solvant canvas
  useEffect(() => {
    if (viewMode === 'vrp') return;
    const canvas = cubeCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const pad = 14;
    const size = Math.min(w - pad * 2, h - pad * 2);
    const offsetX = (w - size) / 2;
    const offsetY = (h - size) / 2;
    const cellW = size / 64;
    const cellH = size / 64;
    const face = FACE_CONFIGS[faceKey];
    const part = PARTITION_SCHEMES[partKey];

    for (let r = 0; r < 64; r++) {
      for (let c = 0; c < 64; c++) {
        const val = cubeResult.grid[r][c];
        if (!cubeResult.reduction.cornerReachable && isOuterFourPercentCorner(r, c)) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
        } else {
          const norm = Math.min(1, Math.max(0, (val - 1.0) / 2.8));
          ctx.fillStyle = `rgba(56, 189, 248, ${(0.12 + norm * 0.45).toFixed(2)})`;
        }
        ctx.fillRect(offsetX + c * cellW, offsetY + r * cellH, cellW + 0.3, cellH + 0.3);
      }
    }

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 1;
    const stepR = 64 / part.blockRows;
    const stepC = 64 / part.blockCols;
    for (let br = 0; br <= part.blockRows; br++) {
      const y = offsetY + br * stepR * cellH;
      ctx.beginPath(); ctx.moveTo(offsetX, y); ctx.lineTo(offsetX + size, y); ctx.stroke();
    }
    for (let bc = 0; bc <= part.blockCols; bc++) {
      const x = offsetX + bc * stepC * cellW;
      ctx.beginPath(); ctx.moveTo(x, offsetY); ctx.lineTo(x, offsetY + size); ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(139, 92, 246, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(offsetX + 32 * cellW, offsetY);
    ctx.lineTo(offsetX + 32 * cellW, offsetY + size);
    ctx.moveTo(offsetX, offsetY + 32 * cellH);
    ctx.lineTo(offsetX + size, offsetY + 32 * cellH);
    ctx.stroke();

    if (cubeResult.path.length > 1) {
      ctx.strokeStyle = face.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      cubeResult.path.forEach((pt, i) => {
        const px = offsetX + (pt.c + 0.5) * cellW;
        const py = offsetY + (pt.r + 0.5) * cellH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      const first = cubeResult.path[0];
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(offsetX + (first.c + 0.5) * cellW, offsetY + (first.r + 0.5) * cellH, 4.5, 0, PI * 2);
      ctx.fill();

      const [ar, ac] = cubeResult.reduction.translatedAnchor;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(offsetX + (ac + 0.5) * cellW, offsetY + (ar + 0.5) * cellH, 5, 0, PI * 2);
      ctx.fill();

      const last = cubeResult.path[cubeResult.path.length - 1];
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(offsetX + (last.c + 0.5) * cellW, offsetY + (last.r + 0.5) * cellH, 4.5, 0, PI * 2);
      ctx.fill();
    }
  }, [cubeResult, faceKey, partKey, viewMode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-semibold text-white tracking-tight">Physics VRP & 64×64 Rubik Prime-Reduction Matrix</h2>
          <p className="text-sm text-slate-400 mt-1">
            Lorentz-Hamiltonian fleet routing paired with an algebraic/logarithmic/differential numeral compiler and 64×64 dual-parity cube traversal.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg shrink-0">
          {([
            ['split', 'Split View'],
            ['vrp', 'VRP Matrix'],
            ['cube', '64×64 Rubik'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setViewMode(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === key ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-6 ${viewMode === 'split' ? 'xl:grid-cols-2' : ''}`}>
        {/* PANEL 1: VRP */}
        {viewMode !== 'cube' && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Physics-Grounded VRP & Fleet Fuel Matrix</h3>
              <span className="text-xs font-mono text-emerald-400">Matrix Converged</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Traffic Matrix Scenario</label>
                <select
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value as 'normal' | 'rush' | 'incident')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="normal">Nominal Flow (1.15x)</option>
                  <option value="rush">Peak Congestion (1.75x)</option>
                  <option value="incident">Bridge Incident Reroute (2.40x)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Inspect Fleet Vehicle</label>
                <select
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value as 'ALL' | 'TRUCK-01' | 'TRUCK-02')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="ALL">All Vehicles (Fleet View)</option>
                  <option value="TRUCK-01">TRUCK-01 (4,200 kg Tare)</option>
                  <option value="TRUCK-02">TRUCK-02 (3,800 kg Tare)</option>
                </select>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
              <canvas ref={vrpCanvasRef} className="w-full h-72 block" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Fleet Distance</div>
                <div className="text-base font-semibold text-white mt-0.5">{vrpStats.totalKm.toFixed(1)} km</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Predicted Fuel</div>
                <div className="text-base font-semibold text-emerald-400 mt-0.5">{vrpStats.totalFuel.toFixed(2)} L</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Mean Reynolds</div>
                <div className="text-base font-semibold text-cyan-400 mt-0.5">{vrpStats.meanRe.toExponential(2)}</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Helmholtz Energy</div>
                <div className="text-base font-semibold text-amber-400 mt-0.5">{vrpStats.meanHelmMj.toFixed(2)} MJ</div>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto border border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 sticky top-0">
                    <th className="py-2 px-3 font-medium">Vehicle</th>
                    <th className="py-2 px-3 font-medium">Leg Guidance</th>
                    <th className="py-2 px-3 font-medium text-right">Δz</th>
                    <th className="py-2 px-3 font-medium text-right">Fuel (L)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                  {vrpStats.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-800/30">
                      <td className="py-1.5 px-3 font-semibold" style={{ color: r.vehColor }}>{r.vehId}</td>
                      <td className="py-1.5 px-3 font-sans text-slate-300">{r.from} → {r.to}: {r.instr}</td>
                      <td className="py-1.5 px-3 text-right text-slate-400">{r.deltaZ >= 0 ? `+${r.deltaZ}` : r.deltaZ}m</td>
                      <td className="py-1.5 px-3 text-right text-emerald-400">{r.fuel.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* PANEL 2: 64x64 RUBIK SOLVANT */}
        {viewMode !== 'vrp' && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">64×64 Rubik Solvant & Prime-Reduction Traversal</h3>
              <span className={`text-xs font-mono ${cubeResult.reduction.cornerReachable ? 'text-emerald-400' : 'text-rose-400'}`}>
                {cubeResult.reduction.cornerReachable
                  ? `${faceKey}-Face · Corners Open`
                  : `4% Corner Guard (mod7=${cubeResult.reduction.residueMod7})`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs text-slate-400 mb-1">Long Prime / Numeral</label>
                <input
                  type="text"
                  value={primeInput}
                  onChange={(e) => setPrimeInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Max Digits</label>
                <input
                  type="number"
                  min={4}
                  max={256}
                  value={maxDigits}
                  onChange={(e) => setMaxDigits(Number(e.target.value) || 24)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono tabular-nums text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Face</label>
                <select
                  value={faceKey}
                  onChange={(e) => setFaceKey(e.target.value as CubeFaceKey)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-xs text-white"
                >
                  {(Object.keys(FACE_CONFIGS) as CubeFaceKey[]).map((fk) => (
                    <option key={fk} value={fk}>{fk}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3 flex items-end gap-1.5">
                <div className="flex-1">
                  <label className="block text-xs text-slate-400 mb-1">Partition</label>
                  <select
                    value={partKey}
                    onChange={(e) => setPartKey(e.target.value as PartitionModeKey)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-xs text-white"
                  >
                    <option value="8x2">8x²</option>
                    <option value="16x2">16x²</option>
                    <option value="128_2">128/2</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setCycleSeed((s) => s + 3)}
                  title="Reseed cube traversal"
                  className="p-2 bg-slate-950 border border-slate-800 hover:bg-slate-800 rounded-lg text-slate-300"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
              <canvas ref={cubeCanvasRef} className="w-full h-72 block" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Reduction R(N)</div>
                <div className="text-sm font-semibold text-cyan-400 mt-0.5 truncate">{cubeResult.reduction.algebraicExpr}</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Log / Exp k</div>
                <div className="text-sm font-semibold text-white mt-0.5">ln={cubeResult.reduction.lnVal.toFixed(2)}</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">Stride Scale</div>
                <div className="text-sm font-semibold text-amber-400 mt-0.5">{cubeResult.maxStrideScale.toFixed(2)}x</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400 font-sans">4% Guard Ω_∩</div>
                <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                  {cubeResult.reduction.cornerReachable ? 'Open' : GOLDEN_PI_INTERSECTION.toFixed(5)}
                </div>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto border border-slate-800 rounded-lg">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 font-sans sticky top-0">
                    <th className="py-2 px-3 font-medium">Seq</th>
                    <th className="py-2 px-3 font-medium">Quad · Parity</th>
                    <th className="py-2 px-3 font-medium">Coord</th>
                    <th className="py-2 px-3 font-medium">Rubik Twist</th>
                    <th className="py-2 px-3 font-medium text-right">Cost J</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {cubeResult.path.slice(0, 40).map((step, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/30">
                      <td className="py-1.5 px-3 text-slate-400">#{idx + 1}</td>
                      <td className="py-1.5 px-3 text-slate-300">Q{step.macroQuad + 1} · P{step.dualParity}</td>
                      <td className="py-1.5 px-3 text-slate-400">({step.r},{step.c})</td>
                      <td className="py-1.5 px-3 text-cyan-400">{step.op}</td>
                      <td className="py-1.5 px-3 text-right text-white">{step.scaledCost.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
