import React, { useState, useMemo } from 'react';
import { Compass, Grid, Gauge } from 'lucide-react';
import {
  christoffelSymbols,
  createPresetMetric,
  determinant3,
  evaluateRotationalDynamics,
  expMapWithTrajectory,
  gaussianSineField,
  gaussianSineGradient,
  laplaceBeltrami,
  multiResolutionHash,
  validateMetricTensor,
  type Vector3,
} from '../engines/riemannianField';

export default function RiemannianFieldPanel() {
  const [metricKind, setMetricKind] = useState<'conformal' | 'euclidean' | 'diagonal'>('conformal');
  const [curvature, setCurvature] = useState(0.45);
  const [baseX, setBaseX] = useState(0.3);
  const [baseY, setBaseY] = useState(0.2);
  const [baseZ, setBaseZ] = useState(0.1);
  const [velX, setVelX] = useState(0.0);
  const [velY, setVelY] = useState(0.8);
  const [velZ, setVelZ] = useState(0.15);
  const [rkSteps, setRkSteps] = useState(96);
  const [timeVal, setTimeVal] = useState(1.25);
  const [expScalar, setExpScalar] = useState(1.0);
  const [sourceJ, setSourceJ] = useState(0.0);
  const [gridSeed, setGridSeed] = useState(73);

  // Rotational Dynamics v1.0.0 — explicitly opt-in model parameters per contract
  const [showRotationalModel, setShowRotationalModel] = useState(false);
  const [dampingC, setDampingC] = useState(0.8);
  const [stiffnessK, setStiffnessK] = useState(2.5);
  const [inertiaI, setInertiaI] = useState(1.2);

  const computed = useMemo(() => {
    const metric = createPresetMetric(metricKind, curvature);
    const basePoint: Vector3 = [baseX, baseY, baseZ];
    const tangent: Vector3 = [velX, velY, velZ];

    const g = validateMetricTensor(metric, basePoint);
    const det = determinant3(g);
    const gamma = christoffelSymbols(metric, basePoint);
    let gammaNormSq = 0;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          gammaNormSq += gamma[k][i][j] * gamma[k][i][j];
        }
      }
    }
    const { endpoint, trajectory } = expMapWithTrajectory(metric, basePoint, tangent, rkSteps);
    const flatEnd: Vector3 = [baseX + velX, baseY + velY, baseZ + velZ];
    const geodesicDeviation = Math.hypot(
      endpoint[0] - flatEnd[0],
      endpoint[1] - flatEnd[1],
      endpoint[2] - flatEnd[2]
    );

    const fieldVal = gaussianSineField(basePoint, timeVal, expScalar);
    const grad = gaussianSineGradient(basePoint, timeVal, expScalar);
    const lapVal = laplaceBeltrami(metric, (p) => gaussianSineField(p, timeVal, expScalar), basePoint, 1e-3);
    const residual = lapVal - sourceJ;
    const hashLevels = multiResolutionHash(basePoint, [4, 8, 16, 32], gridSeed);

    return {
      det,
      gammaNorm: Math.sqrt(gammaNormSq),
      endpoint,
      flatEnd,
      trajectory,
      geodesicDeviation,
      fieldVal,
      grad,
      lapVal,
      residual,
      hashLevels,
    };
  }, [metricKind, curvature, baseX, baseY, baseZ, velX, velY, velZ, rkSteps, timeVal, expScalar, sourceJ, gridSeed]);

  const rotationalResult = useMemo(() => {
    if (!showRotationalModel) return null;
    try {
      return { data: evaluateRotationalDynamics(dampingC, stiffnessK, inertiaI), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Invalid oscillator parameters' };
    }
  }, [showRotationalModel, dampingC, stiffnessK, inertiaI]);

  // Project 3D trajectory onto 2D SVG canvas (X-Y plane)
  const svgPoints = useMemo(() => {
    const allPts = [...computed.trajectory, computed.flatEnd];
    const xs = allPts.map((p) => p[0]);
    const ys = allPts.map((p) => p[1]);
    const minX = Math.min(...xs) - 0.15;
    const maxX = Math.max(...xs) + 0.15;
    const minY = Math.min(...ys) - 0.15;
    const maxY = Math.max(...ys) + 0.15;
    const spanX = Math.max(0.4, maxX - minX);
    const spanY = Math.max(0.4, maxY - minY);
    const mapPt = (p: Vector3): [number, number] => [
      24 + ((p[0] - minX) / spanX) * 352,
      216 - ((p[1] - minY) / spanY) * 192,
    ];
    return {
      pathD: computed.trajectory.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapPt(p)[0].toFixed(1)} ${mapPt(p)[1].toFixed(1)}`).join(' '),
      start: mapPt([baseX, baseY, baseZ]),
      curvedEnd: mapPt(computed.endpoint),
      flatEnd: mapPt(computed.flatEnd),
    };
  }, [computed.trajectory, computed.endpoint, computed.flatEnd, baseX, baseY, baseZ]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-semibold text-white tracking-tight">Riemannian Field Model & Spatial Hash Grid</h2>
        <p className="text-sm text-slate-400 mt-1">
          3D positive-definite metric validation (Sylvester criterion), central-difference Christoffel connection, fixed-step RK4 exponential map, Laplace–Beltrami elliptic residual, and deterministic multi-resolution hashing.
        </p>
      </div>

      {/* Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs text-slate-400 mb-1.5">Positive-Definite Metric Tensor</label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(['conformal', 'euclidean', 'diagonal'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setMetricKind(k)}
                className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  metricKind === k ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Curvature ({curvature.toFixed(2)})</label>
          <input
            type="range"
            min="-0.8"
            max="0.9"
            step="0.05"
            disabled={metricKind !== 'conformal'}
            value={curvature}
            onChange={(e) => setCurvature(Number(e.target.value))}
            className="w-full accent-cyan-400 mt-2"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">RK4 Steps</label>
          <input
            type="number"
            min={8}
            max={256}
            value={rkSteps}
            onChange={(e) => setRkSteps(Number(e.target.value) || 64)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-white"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Field Time t</label>
          <input
            type="number"
            step="0.1"
            value={timeVal}
            onChange={(e) => setTimeVal(Number(e.target.value))}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-white"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Source J / Scalar a</label>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              value={sourceJ}
              onChange={(e) => setSourceJ(Number(e.target.value))}
              aria-label="Source J"
              className="w-1/2 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-white"
            />
            <input
              type="number"
              step="0.1"
              value={expScalar}
              onChange={(e) => setExpScalar(Number(e.target.value))}
              aria-label="Scalar a"
              className="w-1/2 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-white"
            />
          </div>
        </div>

        {/* Base Point & Tangent Inputs */}
        <div className="md:col-span-3 grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Base x</label>
            <input type="number" step="0.1" value={baseX} onChange={(e) => setBaseX(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Base y</label>
            <input type="number" step="0.1" value={baseY} onChange={(e) => setBaseY(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Base z</label>
            <input type="number" step="0.1" value={baseZ} onChange={(e) => setBaseZ(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
        </div>

        <div className="md:col-span-3 grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tangent vx</label>
            <input type="number" step="0.1" value={velX} onChange={(e) => setVelX(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tangent vy</label>
            <input type="number" step="0.1" value={velY} onChange={(e) => setVelY(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tangent vz</label>
            <input type="number" step="0.1" value={velZ} onChange={(e) => setVelZ(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono tabular-nums text-white" />
          </div>
        </div>
      </div>

      {/* Geodesic Plot + Field Operator Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span>RK4 Geodesic Projection Exp_p(v)</span>
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              Deviation: {computed.geodesicDeviation.toFixed(5)}
            </span>
          </div>

          <svg viewBox="0 0 400 240" className="w-full h-60 bg-slate-950 rounded-lg border border-slate-800">
            <line x1={svgPoints.start[0]} y1={svgPoints.start[1]} x2={svgPoints.flatEnd[0]} y2={svgPoints.flatEnd[1]} stroke="#475569" strokeDasharray="4 4" strokeWidth="1.5" />
            <path d={svgPoints.pathD} fill="none" stroke="#06b6d4" strokeWidth="2.5" />
            <circle cx={svgPoints.start[0]} cy={svgPoints.start[1]} r="5" fill="#10b981" />
            <circle cx={svgPoints.flatEnd[0]} cy={svgPoints.flatEnd[1]} r="4" fill="#64748b" />
            <circle cx={svgPoints.curvedEnd[0]} cy={svgPoints.curvedEnd[1]} r="5.5" fill="#f59e0b" />
          </svg>

          <div className="flex flex-wrap gap-4 text-xs text-slate-400 font-mono tabular-nums">
            <span>Start: ({baseX.toFixed(2)}, {baseY.toFixed(2)}, {baseZ.toFixed(2)})</span>
            <span className="text-amber-400">
              Exp_p(v): ({computed.endpoint.map((v) => v.toFixed(3)).join(', ')})
            </span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-white border-b border-slate-800 pb-3">
            Metric, Connection & Laplace–Beltrami Residual
          </h3>
          <div className="grid grid-cols-2 gap-3 font-mono tabular-nums text-xs">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Metric det(g)</div>
              <div className="text-lg font-semibold text-white mt-0.5">{computed.det.toFixed(5)}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Christoffel ‖Γ‖_F</div>
              <div className="text-lg font-semibold text-cyan-400 mt-0.5">{computed.gammaNorm.toFixed(5)}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Scalar Field φ(x,y,z,t)</div>
              <div className="text-lg font-semibold text-white mt-0.5">{computed.fieldVal.toFixed(6)}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Elliptic Residual R = Δ_gφ - J</div>
              <div className="text-lg font-semibold text-amber-400 mt-0.5">{computed.residual.toFixed(5)}</div>
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-xs text-slate-300 space-y-1">
            <div className="text-slate-400 font-sans">Analytic Gradient (∂x, ∂y, ∂z, ∂t)</div>
            <div>({computed.grad.map((v) => v.toFixed(5)).join(', ')})</div>
            <div className="text-slate-400 pt-1">Δ_g φ = {computed.lapVal.toFixed(6)}</div>
          </div>
        </div>
      </div>

      {/* Deterministic Multi-Resolution Spatial Hash Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Grid className="w-4 h-4 text-cyan-400" />
            <span>Deterministic Multi-Resolution Spatial Hash Grid</span>
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Seed</span>
            <input
              type="number"
              value={gridSeed}
              onChange={(e) => setGridSeed(Number(e.target.value) || 73)}
              className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 font-mono text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-sans">
                <th className="py-2 pr-4 font-medium">Resolution</th>
                <th className="py-2 pr-4 font-medium">Integer Cell (i, j, k)</th>
                <th className="py-2 font-medium">Deterministic 128-Bit Spatial Digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {computed.hashLevels.map((lvl) => (
                <tr key={lvl.resolution}>
                  <td className="py-2 pr-4 text-white">{lvl.resolution}³</td>
                  <td className="py-2 pr-4 text-slate-300">({lvl.cell.join(', ')})</td>
                  <td className="py-2 text-cyan-400">{lvl.hashHex}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rotational Dynamics Integration v1.0.0 (Explicitly opt-in model view) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-400" />
              <span>Rotational Dynamics Torsional Oscillator Model (v1.0.0)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Optional analytical mechanics model (ζ = c / 2√(κI)). Strictly separated from measured telemetry and exposed only when parameters are supplied.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRotationalModel((v) => !v)}
            className="px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {showRotationalModel ? 'Hide Oscillator Model' : 'Supply Oscillator Parameters'}
          </button>
        </div>

        {showRotationalModel && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Damping Coefficient c (≥ 0)</label>
                <input type="number" step="0.1" min="0" value={dampingC} onChange={(e) => setDampingC(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Torsional Stiffness κ (&gt; 0)</label>
                <input type="number" step="0.1" min="0.01" value={stiffnessK} onChange={(e) => setStiffnessK(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Moment of Inertia I (&gt; 0)</label>
                <input type="number" step="0.1" min="0.01" value={inertiaI} onChange={(e) => setInertiaI(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white" />
              </div>
            </div>

            {rotationalResult?.error && (
              <div className="text-xs text-rose-400 font-mono">{rotationalResult.error}</div>
            )}

            {rotationalResult?.data && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400 font-sans">Damping Ratio ζ (Model)</div>
                  <div className="text-lg font-semibold text-white mt-0.5">{rotationalResult.data.zeta.toFixed(5)}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400 font-sans">Critical Coeff c_crit</div>
                  <div className="text-lg font-semibold text-cyan-400 mt-0.5">{rotationalResult.data.cCrit.toFixed(5)}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400 font-sans">Natural Freq ω₀ (rad/s)</div>
                  <div className="text-lg font-semibold text-slate-200 mt-0.5">{rotationalResult.data.omega0.toFixed(4)}</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400 font-sans">Analytical Regime</div>
                  <div className="text-lg font-semibold capitalize text-amber-400 mt-0.5">{rotationalResult.data.regime}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
