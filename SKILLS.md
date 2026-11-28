---
name: senangwebs-verse
description: A-Frame component for 3rd person player controls in WebXR/3D scenes with WASD movement, jump, crouch, and animation switching.
version: 1.0.4
package: senangwebs-verse
---

# SenangWebs Verse (SWV)

## Quick Reference

- **Purpose**: 3rd person player controller component for A-Frame scenes
- **Entry**: `src/js/swv.js` → `dist/swv.js` (main)
- **Global**: `SWV` (UMD name); the library registers the A-Frame component `data-swv-player`
- **Dependencies**: none bundled; requires A-Frame v1.5.0+ and aframe-extras at runtime
- **Scripts**: `npm run build`, `npm run dev`, `npm test`

## Workflow

Work from the repository root. Read `README.md`, `package.json`, and the source files you will touch before editing. Match existing patterns. After source changes, rebuild `dist/swv.js`. **A-Frame library — verify the scene loads and the player moves after changes.**

## HTML Data Attributes

`data-swv-player` is an A-Frame component configured with A-Frame property syntax:

```html
<a-entity data-swv-player="cameraRig: #rig; playerModel: #model;
  animWalking: walk; animIdle: idle; speed: 5.0;
  crouchSpeed: 2.5; jumpForce: 8.0; gravity: -19.6;
  playerHeight: 1.8; crouchHeight: 1.0"></a-entity>
```

### Options

| Option | Type | Default | Description |
|---|---|---|---|
| `cameraRig` | selector | `#camera-rig` | Camera rig element |
| `playerModel` | selector | `#player-model-entity` | Player model element |
| `animWalking` | string | `walking` | Walking animation name |
| `animIdle` | string | `idle` | Idle animation name |
| `speed` | number | `5.0` | Movement speed |
| `crouchSpeed` | number | `2.5` | Movement speed while crouching |
| `jumpForce` | number | `8.0` | Jump impulse force |
| `gravity` | number | `-19.6` | Gravity acceleration |
| `playerHeight` | number | `1.8` | Standing height (meters) |
| `crouchHeight` | number | `1.0` | Crouching height (meters) |

## JavaScript API

There is no separate JavaScript API; configure the player through the `data-swv-player` component.

## Controls

| Key | Action |
|---|---|
| W/A/S/D | Move forward/left/back/right |
| Space | Jump |
| C (hold) | Crouch |

## Focus Areas

- 3rd person camera following the player model
- WASD movement relative to camera facing direction
- Jump impulse, ground detection, and gravity integration
- Crouch height, model scale, and reduced movement speed
- Walking/idle animation transitions based on movement state
- Player model rotation toward movement direction
- Runtime integration with A-Frame and aframe-extras

## Implementation Guidance

- Preserve backward compatibility for all configuration option names
- Treat A-Frame and aframe-extras as runtime dependencies; they are not bundled
- Apply `animation-mixer` only when the animation clip changes. Reapplying it every tick resets work in aframe-extras
- Keep the `VERSION` constant in `src/js/swv.js` in sync with `package.json`
- Test movement responsiveness, animation transitions, and listener cleanup
- Verify jump ground detection and prevent unintended double jumps
- Test with different player model scales and animation clip names

## Validation

```bash
npm run build
npm run dev
npm test        # node --check syntax checks on the source and webpack config, then a production build
```

Ask the user before running any unit tests, including scripts that run them, unless they have already allowed it in this session.
