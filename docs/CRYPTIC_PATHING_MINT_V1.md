# CRYPTIC Pathing & Feature Integration — The Mint

**Canonical engine port:** `src/mining/universal.py`  
**Geometry port:** `src/geometry/riemannian.py` and `src/geometry/hash_grid.py`

| Feature | Function / symbol | Path | Integration |
|---|---|---|---|
| Discovery engine | `UniversalMiningEngine.register_source()`, `.run()` | `src/mining/universal.py` | Bounded six-domain read-only adapter coordination |
| Receipt identity | `DiscoveryRecord.to_dict()`, `DiscoveryBatch.to_dict()` | same | Canonical observation payload serialization |
| Metric validation | `metric_tensor()` | `src/geometry/riemannian.py` | Symmetric positive-definite metric |
| Geodesics | `christoffel_symbols()`, `exp_map()` | same | Finite-difference connection and RK4 exponential map |
| Field model | `gaussian_sine_field()`, `laplace_beltrami()`, `riemannian_field_residual()` | same | Continuous scalar field and elliptic residual |
| Spatial grid | `cell_coordinates()`, `hash_cell()`, `multi_resolution_hash()` | `src/geometry/hash_grid.py` | Deterministic multiresolution coordinate hashes |

## Canonical source links

- CRYPTIC mining source: https://github.com/Azazeleous/CRYPTIC/blob/enhancement/universal-mining-v1-20261203/src/mining/universal.py
- CRYPTIC geometry source: https://github.com/Azazeleous/CRYPTIC/blob/enhancement/riemannian-field-core-v1-20261203/src/geometry/riemannian.py
- CRYPTIC hash grid: https://github.com/Azazeleous/CRYPTIC/blob/enhancement/riemannian-field-core-v1-20261203/src/geometry/hash_grid.py

## Port status

This is a source port into The Mint. Its own CI must pass before the port is promoted; the CRYPTIC source repository's passing tests do not validate this repository's independent integration.