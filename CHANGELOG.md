# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.4] - 2026-09-08

Production readiness release based on the repository audit.

### Fixed

- **Package entry point**: `main` now points to the built `dist/swv.js`; added a `files` allowlist so packages only ship runtime, docs, and license.
- **Missing camera rig**: a missing/invalid `cameraRig` no longer throws every tick; it logs one actionable warning and suspends camera follow and camera-relative movement until a valid rig is available.
- **Duplicate look controls**: the example and docs disable `look-controls` on the child camera (`look-controls="enabled: false"`); the rig is the single owner of desktop look input.
- **Stuck input**: keyboard state now resets on window blur, tab hide, and component pause; crouch visuals are restored.
- **Input lifecycle**: listeners are attached in `play()` and detached in `pause()`; typing in inputs/textareas/content-editable elements no longer moves the player; browser defaults (e.g. Space page-scroll) are suppressed only for consumed keys; jump ignores key repeat.
- **Spawn position**: the authored entity position is preserved (origin convention: player's feet); no more startup fall from an overwritten position.
- **Floor penetration**: velocity is integrated first and ground contact is resolved afterwards; long frame gaps are clamped to 100 ms.
- **Crouch scale**: crouching scales relative to the model's captured base scale (custom model scales are preserved) via a dedicated `animation__swv_crouch` component; unrelated `animation` components are no longer overwritten.
- **Parent transforms**: movement and camera follow are computed in world space and converted into each destination's parent-local space.
- **Angle wrapping**: model rotation uses `atan2`-based angular error so accumulated yaw never causes spurious full turns; turn smoothing is frame-rate independent.
- **Config validation**: numeric options are validated (finite, positive height, crouch within range, non-positive gravity) with warnings; `playerHeight: 0` no longer divides by zero.
- **Model replacement**: changing `playerModel` resets the animation cache, recaptures base scale, and reconciles animation state.
- **Per-frame allocations**: movement now reuses persistent vectors instead of allocating every frame.

### Changed

- Movement keys use physical `event.code` bindings (layout independent); opposing keys cancel instead of giving priority to the later-pressed key.
- The UMD global `SWV` now exposes `{ version }`.
- Removed unused CSS tooling (`css-loader`, `style-loader`, `mini-css-extract-plugin`) from the build.
- `npm test` runs syntax checks and a production build.

### Documentation

- Added an explicit scope statement: flat-ground, desktop-keyboard controller; no collision/terrain; immediate camera follow; single player per page.
- Documented script order, player origin/feet convention, +Z model facing, and local serving instructions.
- Example: removed undefined `modify-materials` component, disabled physics debug, pinned `aframe-environment-component` to `1.5.0`.

## [1.0.3] and earlier

See git history for earlier changes.
