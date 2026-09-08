# SenangWebs Verse (SWV)

SenangWebs Verse (SWV) is a lightweight A-Frame component for creating 3rd person player controls in WebXR and 3D web scenes. It provides movement, jumping, crouching, and animation switching for your player model, making it easy to build interactive 3D experiences.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Scope and Limitations

Please read this before integrating SWV:

- **Flat ground only.** The controller moves the player on an infinite plane at Y=0. It does **not** implement scene collision, walls, platforms, or terrain grounding. Use it in open, flat-ground scenes.
- **Desktop keyboard input only.** Movement is bound to physical WASD keys, Space (jump), and C (crouch) via `KeyboardEvent.code`. There is no touch, gamepad, or XR-controller locomotion.
- **Immediate camera follow.** The camera rig copies the player position every frame; there is no smoothing or lag.
- **Single active player.** All SWV instances listen to the same global keyboard input. Run one player per page.
- **Player origin is at its feet.** The player entity's position represents the point on the ground it stands on. Place your visible model as a child so its feet align with the entity origin (glTF models typically face +Z).
- **Desktop look controls belong to the rig.** The rig owns `look-controls`; disable them on the child camera (`look-controls="enabled: false"`) so drag input is not applied twice.

## Features

- Simple 3rd person player movement (WASD, camera-relative)
- Jump (Space) and hold-to-crouch (C) with configurable speeds
- Immediate camera rig follow
- Efficient animation switching on idle/walking state changes
- Model rotation toward movement direction with frame-rate-independent smoothing
- Input state resets on window blur / tab hide / pause (no stuck keys)
- Config validation with actionable console warnings

## Example

See a live example in the [`examples/index.html`](examples/index.html) file. To run it locally:

```bash
# from the repository root
npx http-server . -p 8080
# then open http://localhost:8080/examples/
```

## Installation

### Using a CDN

Include the SWV script in your HTML file:

```html
<script src="path/to/swv.js"></script>
```

Or use a relative path if you cloned/downloaded this repo:

```html
<script src="../dist/swv.js"></script>
```

### Requirements

Script order matters — A-Frame must be loaded **before** SWV:

1. [A-Frame](https://aframe.io/) (v1.5.0+)
2. [aframe-extras](https://github.com/c-frame/aframe-extras) (provides `animation-mixer`)
3. `swv.js` (registers the `data-swv-player` component as a browser side effect)

## Usage

1. **Add the SWV script and dependencies to your HTML:**

```html
<script src="https://aframe.io/releases/1.7.0/aframe.min.js"></script>
<script src="https://cdn.jsdelivr.net/gh/c-frame/aframe-extras@7.6.0/dist/aframe-extras.min.js"></script>
<script src="../dist/swv.js"></script>
```

2. **Set up your A-Frame scene and assets:**

```html
<a-assets>
  <a-asset-item id="player-model" src="./robot.glb"></a-asset-item>
</a-assets>
```

3. **Add the player entity and camera rig:**

```html
<!-- Player entity: origin at the player's feet -->
<a-entity
  id="player"
  data-swv-player="animWalking: RobotArmature|Robot_Walking; animIdle: RobotArmature|Robot_Idle; playerHeight: 1; speed: 3; crouchHeight: 0.8; jumpForce: 8;"
>
  <!-- Visible player model: child of the player, feet at the origin -->
  <a-entity id="player-model-entity" gltf-model="#player-model"></a-entity>
</a-entity>

<!-- Camera rig: the single owner of desktop look controls -->
<a-entity
  id="camera-rig"
  position="0 0 0"
  look-controls="pointerLockEnabled: true; reverseMouseDrag: false; touchEnabled: false;"
>
  <a-camera
    id="camera"
    position="0 1.6 3"
    fov="90"
    look-controls="enabled: false"
    wasd-controls-enabled="false"
  ></a-camera>
</a-entity>
```

4. **Add a ground plane and environment:**

```html
<a-plane
  position="0 0 0"
  rotation="-90 0 0"
  width="100"
  height="100"
  material="color: #7BC8A4; roughness: 0.8;"
></a-plane>
<a-sky color="#AED7E0"></a-sky>
<a-light type="ambient" color="#888"></a-light>
<a-light type="directional" intensity="0.8" position="-1 1 2"></a-light>
```

## Configuration Options

You can configure the player component via the `data-swv-player` attribute. Values are validated at initialization; invalid values fall back to defaults with a console warning.

| Option         | Type     | Default   | Constraints                | Description                                      |
| -------------- | -------- | --------- | -------------------------- | ------------------------------------------------ |
| cameraRig      | selector | #camera-rig | must resolve to an entity | Selector for the camera rig entity              |
| playerModel    | selector | #player-model-entity | —                | Selector for the player model entity            |
| animWalking    | string   | walking   | —                          | Animation clip name for walking                  |
| animIdle       | string   | idle      | —                          | Animation clip name for idle                     |
| speed          | number   | 5.0       | >= 0                       | Walking speed (units/second)                     |
| crouchSpeed    | number   | 2.5       | >= 0                       | Speed while crouching (units/second)             |
| jumpForce      | number   | 8.0       | >= 0                       | Upward velocity for jump                         |
| gravity        | number   | -19.6     | <= 0                       | Gravity applied to the player (units/s²)         |
| playerHeight   | number   | 1.8       | > 0                        | Standing player height (used for crouch ratio)   |
| crouchHeight   | number   | 1.0       | (0, playerHeight]          | Height while crouching                           |

Example:

```html
<a-entity
  data-swv-player="animWalking: RobotArmature|Robot_Walking; animIdle: RobotArmature|Robot_Idle; playerHeight: 1; speed: 3; crouchHeight: 0.8; jumpForce: 8;"
>
  ...
</a-entity>
```

## Controls

- **WASD**: Move player (opposing keys cancel out; movement is relative to the camera rig's heading)
- **Space**: Jump (ignored while airborne or crouching; key repeat does not retrigger)
- **C**: Crouch (hold to crouch, release to stand; ignored while airborne)

Crouching scales the model's Y axis relative to its authored base scale. It is visual only — it does not change camera height or any collider.

## Animation

The component uses the `animation-mixer` system from aframe-extras to switch between idle and walking animations based on movement. It updates the mixer only when the movement state changes, avoiding unnecessary animation resets on every frame. Specify model-specific clip names with the `animWalking` and `animIdle` options.

## Browser Support

SWV targets desktop browsers that support A-Frame 1.5.0+ and WebGL:

- Chrome
- Firefox
- Safari
- Edge

Mobile and headset input are not supported by the current controller; keyboard input is required.

## Contributing

Contributions are welcome! Please submit a Pull Request or open an issue.

## License

This project is licensed under the MIT License.

## Acknowledgments

- Built with [A-Frame](https://aframe.io/) and [aframe-extras](https://github.com/c-frame/aframe-extras)
- Model and animation credits: Quaternius ([poly.pizza](https://poly.pizza/))
