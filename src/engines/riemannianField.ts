/**
 * CRYPTIC Riemannian Field Model v1 + Deterministic Multi-Resolution Spatial Hash Grid
 * + Rotational Dynamics Torsional Oscillator Model v1.0.0
 *
 * Faithful TypeScript port of src/geometry/riemannian.py, src/geometry/hash_grid.py,
 * and docs/CRYPTIC_ROTATIONAL_DYNAMICS_INTEGRATION_V1.md.
 */
import { sha256Hex } from './sha256';

export type Vector3 = [number, number, number];
export type Matrix3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];
export type MetricField = (point: Vector3) => Matrix3;
export type ScalarField = (point: Vector3) => number;

export function determinant3(m: Matrix3): number {
  const [a, b, c] = m;
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

export function validateMetricTensor(metric: MetricField, point: Vector3): Matrix3 {
  const g = metric(point);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (!Number.isFinite(g[i][j])) throw new Error('metric_must_be_finite');
      if (Math.abs(g[i][j] - g[j][i]) > 1e-9) throw new Error('metric_must_be_symmetric');
    }
  }
  const minor1 = g[0][0];
  const minor2 = g[0][0] * g[1][1] - g[0][1] * g[1][0];
  const det = determinant3(g);
  if (minor1 <= 0 || minor2 <= 0 || det <= 0) {
    throw new Error('metric_must_be_positive_definite');
  }
  return g;
}

export function metricInverse(metric: MetricField, point: Vector3): Matrix3 {
  const g = validateMetricTensor(metric, point);
  const det = determinant3(g);
  const [a, b, c] = g;
  return [
    [
      (b[1] * c[2] - b[2] * c[1]) / det,
      (b[2] * c[0] - b[0] * c[2]) / det,
      (b[0] * c[1] - b[1] * c[0]) / det,
    ],
    [
      (a[2] * c[1] - a[1] * c[2]) / det,
      (a[0] * c[2] - a[2] * c[0]) / det,
      (a[1] * c[0] - a[0] * c[1]) / det,
    ],
    [
      (a[1] * b[2] - a[2] * b[1]) / det,
      (a[2] * b[0] - a[0] * b[2]) / det,
      (a[0] * b[1] - a[1] * b[0]) / det,
    ],
  ];
}

export function christoffelSymbols(metric: MetricField, point: Vector3, step = 1e-5): number[][][] {
  const gInv = metricInverse(metric, point);
  const deriv: number[][][] = Array.from({ length: 3 }, () =>
    Array.from({ length: 3 }, () => [0, 0, 0])
  );

  for (let coord = 0; coord < 3; coord++) {
    const plus: Vector3 = [...point] as Vector3;
    const minus: Vector3 = [...point] as Vector3;
    plus[coord] += step;
    minus[coord] -= step;
    const gPlus = validateMetricTensor(metric, plus);
    const gMinus = validateMetricTensor(metric, minus);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        deriv[coord][i][j] = (gPlus[i][j] - gMinus[i][j]) / (2 * step);
      }
    }
  }

  const gamma: number[][][] = Array.from({ length: 3 }, () =>
    Array.from({ length: 3 }, () => [0, 0, 0])
  );
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let sum = 0;
        for (let ell = 0; ell < 3; ell++) {
          sum += gInv[k][ell] * (deriv[i][ell][j] + deriv[j][ell][i] - deriv[ell][i][j]);
        }
        gamma[k][i][j] = 0.5 * sum;
      }
    }
  }
  return gamma;
}

function geodesicRhs(metric: MetricField, state: number[]): number[] {
  const point: Vector3 = [state[0], state[1], state[2]];
  const vel: Vector3 = [state[3], state[4], state[5]];
  const gamma = christoffelSymbols(metric, point);
  const acc: Vector3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    let s = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        s += gamma[k][i][j] * vel[i] * vel[j];
      }
    }
    acc[k] = -s;
  }
  return [vel[0], vel[1], vel[2], acc[0], acc[1], acc[2]];
}

export function expMapWithTrajectory(
  metric: MetricField,
  basePoint: Vector3,
  tangentVector: Vector3,
  steps = 64
): { endpoint: Vector3; trajectory: Vector3[] } {
  const clampedSteps = Math.max(4, Math.min(512, Math.floor(steps)));
  validateMetricTensor(metric, basePoint);
  let state: number[] = [...basePoint, ...tangentVector];
  const dt = 1 / clampedSteps;
  const trajectory: Vector3[] = [[basePoint[0], basePoint[1], basePoint[2]]];

  for (let s = 0; s < clampedSteps; s++) {
    const k1 = geodesicRhs(metric, state);
    const k2 = geodesicRhs(metric, state.map((v, i) => v + (dt / 2) * k1[i]));
    const k3 = geodesicRhs(metric, state.map((v, i) => v + (dt / 2) * k2[i]));
    const k4 = geodesicRhs(metric, state.map((v, i) => v + dt * k3[i]));
    state = state.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    trajectory.push([state[0], state[1], state[2]]);
  }

  return {
    endpoint: [state[0], state[1], state[2]],
    trajectory,
  };
}

export function gaussianSineField(point: Vector3, t: number, expScalar = 1.0): number {
  const [x, y, z] = point;
  return expScalar * Math.exp(-(x * x + y * y)) * Math.sin(z * t);
}

export function gaussianSineGradient(point: Vector3, t: number, expScalar = 1.0): [number, number, number, number] {
  const [x, y, z] = point;
  const env = expScalar * Math.exp(-(x * x + y * y));
  const wave = Math.sin(z * t);
  const cross = Math.cos(z * t);
  return [-2 * x * env * wave, -2 * y * env * wave, env * t * cross, env * z * cross];
}

export function laplaceBeltrami(metric: MetricField, field: ScalarField, point: Vector3, step = 1e-3): number {
  const gradient = (at: Vector3): Vector3 => {
    const out: Vector3 = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      const plus: Vector3 = [...at] as Vector3;
      const minus: Vector3 = [...at] as Vector3;
      plus[axis] += step;
      minus[axis] -= step;
      out[axis] = (field(plus) - field(minus)) / (2 * step);
    }
    return out;
  };

  const flux = (at: Vector3): Vector3 => {
    const inv = metricInverse(metric, at);
    const rootDet = Math.sqrt(determinant3(validateMetricTensor(metric, at)));
    const grad = gradient(at);
    return [
      rootDet * (inv[0][0] * grad[0] + inv[0][1] * grad[1] + inv[0][2] * grad[2]),
      rootDet * (inv[1][0] * grad[0] + inv[1][1] * grad[1] + inv[1][2] * grad[2]),
      rootDet * (inv[2][0] * grad[0] + inv[2][1] * grad[1] + inv[2][2] * grad[2]),
    ];
  };

  let div = 0;
  for (let axis = 0; axis < 3; axis++) {
    const plus: Vector3 = [...point] as Vector3;
    const minus: Vector3 = [...point] as Vector3;
    plus[axis] += step;
    minus[axis] -= step;
    div += (flux(plus)[axis] - flux(minus)[axis]) / (2 * step);
  }
  return div / Math.sqrt(determinant3(validateMetricTensor(metric, point)));
}

export function createPresetMetric(kind: 'euclidean' | 'diagonal' | 'conformal', curvature = 0.45): MetricField {
  if (kind === 'euclidean') {
    return () => [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }
  if (kind === 'diagonal') {
    return () => [
      [2, 0, 0],
      [0, 4, 0],
      [0, 0, 8],
    ];
  }
  return (point: Vector3) => {
    const r2 = point[0] * point[0] + point[1] * point[1] + point[2] * point[2];
    const scale = Math.exp(2 * curvature * Math.exp(-r2));
    return [
      [scale, 0, 0],
      [0, scale, 0],
      [0, 0, scale],
    ];
  };
}

// Multi-Resolution Deterministic Spatial Hash Grid
export interface HashGridLevel {
  resolution: number;
  cell: [number, number, number];
  hashHex: string;
}

export function multiResolutionHash(
  point: Vector3,
  resolutions: number[] = [4, 8, 16, 32],
  seed = 73,
  bounds: [number, number] = [-1, 1]
): HashGridLevel[] {
  const [lower, upper] = bounds;
  return resolutions.map((resolution) => {
    const cell: [number, number, number] = [
      Math.floor(((point[0] - lower) * resolution) / (upper - lower)),
      Math.floor(((point[1] - lower) * resolution) / (upper - lower)),
      Math.floor(((point[2] - lower) * resolution) / (upper - lower)),
    ];
    const hashHex = sha256Hex(`CRYPTIC-HASHGRID|${seed}|${resolution}|${cell.join(',')}`).slice(0, 32);
    return { resolution, cell, hashHex };
  });
}

// Rotational Dynamics Torsional Oscillator (v1.0.0)
export interface RotationalDynamicsResult {
  c: number;
  kappa: number;
  inertia: number;
  cCrit: number;
  zeta: number;
  omega0: number;
  regime: 'underdamped' | 'critical' | 'overdamped';
}

export function evaluateRotationalDynamics(c: number, kappa: number, inertia: number): RotationalDynamicsResult {
  if (!Number.isFinite(c) || c < 0) throw new Error('damping_c_must_be_non_negative');
  if (!Number.isFinite(kappa) || kappa <= 0) throw new Error('stiffness_kappa_must_be_positive');
  if (!Number.isFinite(inertia) || inertia <= 0) throw new Error('inertia_I_must_be_positive');

  const cCrit = 2 * Math.sqrt(kappa * inertia);
  const zeta = c / cCrit;
  const omega0 = Math.sqrt(kappa / inertia);
  const regime: RotationalDynamicsResult['regime'] =
    Math.abs(zeta - 1) < 1e-6 ? 'critical' : zeta < 1 ? 'underdamped' : 'overdamped';

  return { c, kappa, inertia, cCrit, zeta, omega0, regime };
}
