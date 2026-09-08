# SenangWebs Verse: repository audit

**Date:** 2026-09-08  
**Version reviewed:** 1.0.4, current working tree  
**Verdict:** Not ready for a general production release. The repository is a small, buildable desktop controller prototype, but package consumption, camera integration, input lifecycle, and movement behavior need work before dependable reuse.

## Scope and confidence

Reviewed all application source, the committed distribution bundle, example HTML, build configuration, package metadata and lockfile, README, repository guidance, and basic GLB metadata. Existing changes in `package.json`, `package-lock.json`, and `SKILLS.md` were present before the audit and were preserved. This report describes the working tree, not just the last commit.

Findings below distinguish defects established by source inspection from integration risks requiring browser validation. Suggested reproduction steps were **not executed**. No unit tests, custom behavioral test harnesses, or browser/headset tests were run. Unit tests require prior permission under the supplied repository instruction.

This is a code and release-readiness audit, not a penetration test or certification of browser/WebXR compatibility.

## Checks performed

| Check | Result |
| --- | --- |
| JavaScript syntax | `node --check src/js/swv.js` and `node --check webpack.config.js` passed. |
| Production compilation | `node ./node_modules/webpack/bin/webpack.js --mode production --output-path ./.audit-build` passed with locally installed webpack 5.107.2 and Node 20.20.0. No unit tests were invoked. |
| Source/distribution consistency | Fresh output was byte-identical to committed `dist/swv.js`: SHA-256 `C68B68894E915C93768E9E41B653C1575CDBC7E8890C546D61EC4FF8F6E7D768`. The committed bundle was not overwritten. |
| Model metadata | Both GLB headers declare version 2 and correct file lengths. The robot contains the configured `RobotArmature|Robot_Idle` and `RobotArmature|Robot_Walking` clips. This does not validate rendering or every asset payload. |
| Dependency inventory | Lockfile contains 254 dependency records. Selected locked versions: webpack 5.107.2, webpack-cli 5.1.4, Babel core 7.29.7, preset-env 7.28.0, babel-loader 9.2.1. |
| npm vulnerability and package checks | `npm audit --package-lock-only --ignore-scripts` and `npm pack --dry-run --ignore-scripts` could not start: the local npm installation encountered `EPERM` while resolving `C:\Users\ahaki`. Direct CLI invocation had the same problem. Vulnerability status and actual package contents remain unverified. This is an environment limitation, not evidence of a repository defect. |
| Security-oriented source inspection | No application network requests, dynamic code execution, HTML injection sinks, or obvious embedded credentials were found in the small reviewed source/configuration/example surface. External CDN scripts and model loader dependencies remain outside that assurance. |
| Automated checks | No tracked test suite or CI workflow was found. `npm test` is a placeholder that exits with failure; it was not run. |

Severity: **High** means a major consumption failure, normal-use integration defect, or persistent loss of control; **Medium** means incorrect behavior under supported configuration or an important release gap; **Low** means a limited defect or maintainability issue. No critical security vulnerability was established.

## Findings

### F01 — High: package entry point does not exist

**Evidence:** `package.json:5` sets `main` to `index.js`; the repository has no such file. The built artifact is `dist/swv.js` (`webpack.config.js:5-10`).

**Impact:** Consumers resolving the package root cannot load the advertised entry. The relative browser script example avoids this path, so a working demo would not prove npm consumption works.

**Suggested reproduction:** Install a packed release into a browser bundler project and import `senangwebs-verse` by package name.

**Recommendation:** Point `main` at the actual distributable and define the supported browser/module consumption contract. Document that registration is a browser side effect and requires A-Frame to be loaded first. Verify the packed artifact resolves in an actual consumer application; merely correcting the filename does not make this browser-global component SSR-safe. The meaning of `main` and publication file selection are documented in [npm package metadata](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/).

**Confidence:** Confirmed metadata/file mismatch.

### F02 — High: missing camera rig causes an exception every tick

**Evidence:** `src/js/swv.js:3`, `77`, `97`, and `128`. The selector is dereferenced without validation, including the unconditional camera follow operation while idle.

**Impact:** A missing or mistyped `#camera-rig`, or a selector targeting an inappropriate element, breaks the controller update loop. Unlike `playerModel`, the camera reference has no guard.

**Suggested reproduction:** Add a player to a scene without the default rig or configure a nonexistent rig selector.

**Recommendation:** Validate the reference and `object3D`, provide one actionable diagnostic, and suspend dependent updates until a valid rig is available. Define how late-created or replaced references are handled.

**Confidence:** Confirmed unguarded access; browser exception frequency was not measured.

### F03 — High: example and README enable look controls on both rig and child camera

**Evidence:** `examples/index.html:66-77`; `README.md:74-89`; movement uses only rig-local yaw in `src/js/swv.js:77,97`.

**Impact:** The parent explicitly has `look-controls`; `<a-camera>` enables them by default. Both receive drag input, so their nested rotations compound, while movement follows only the parent's yaw. The view and movement headings can diverge. Disabling WASD on the child does not disable its look controls. The rig's `touchEnabled: false` also does not disable the child's touch handling.

**Recommendation:** Establish one owner for desktop orbit/look input. A desktop-only example can disable the child's look controls, but the WebXR arrangement needs a deliberate design that keeps headset tracking on the camera and locomotion/orbit responsibilities on the rig. Avoid presenting a desktop toggle as a complete XR fix.

**Confidence:** Integration defect supported by markup and upstream behavior; not visually reproduced. See [camera defaults](https://aframe.io/docs/1.7.0/primitives/a-camera.html), [look-controls behavior](https://aframe.io/docs/1.7.0/components/look-controls.html), and [A-Frame 1.7.0 implementation](https://raw.githubusercontent.com/aframevr/aframe/v1.7.0/src/components/look-controls.js).

### F04 — High: input remains stuck when focus is lost

**Evidence:** `src/js/swv.js:31-34,143-181,184-186`. Key state changes only on window keydown/keyup. No blur, visibility, or input-deactivation handler resets it.

**Impact:** Holding W or C, switching away, and releasing the key outside the page can leave movement or crouching active on return. This can persist until another matching key event.

**Recommendation:** Centralize input reset and invoke it on window blur, document hiding, and controller deactivation. Restore crouch visuals and clear horizontal movement state consistently; decide separately whether physics continues while focus is lost.

**Confidence:** Confirmed missing recovery path; focus-loss scenario requires browser validation.

### F05 — Medium: global keyboard handlers ignore UI focus and pause lifecycle

**Evidence:** `src/js/swv.js:33-34,143-181,184-187`; there are no `play` or `pause` handlers, editable-target checks, active-player gating, or handled-key default suppression.

**Impact:** Typing in a host application's input or editor also controls the player. Space can scroll an embedded page while jumping. Pausing the entity does not detach these manually registered listeners, so keyboard events can still mutate jump/crouch state. Multiple players all react to the same global keys and, with default selectors, can fight over one model and camera.

**Recommendation:** Scope input to the active player/canvas, ignore editable targets, and prevent browser defaults only for keys actively consumed by the controller. Attach/detach listeners through `play`/`pause` and clear state on deactivation. A-Frame provides these hooks specifically for lifecycle-sensitive work: [component lifecycle](https://aframe.io/docs/1.7.0/core/component.html).

**Confidence:** Confirmed from source and lifecycle contract.

### F06 — Medium: initialization discards the authored spawn position

**Evidence:** `src/js/swv.js:16` unconditionally sets position to `(0, playerHeight / 2, 0)`, while `47` defines the resting ground height as zero.

**Impact:** A player authored at another X/Z location or elevation is reset on initialization. Even the default player starts above its eventual resting position and falls during startup. Removing and reattaching the component resets the position again.

**Recommendation:** Preserve the entity's authored transform unless an explicit spawn option requests an override. Define whether the player origin is at its feet or center and use that convention consistently for initial position, height, and grounding.

**Confidence:** Confirmed unconditional transform overwrite.

### F07 — Medium: grounding happens before integration, allowing floor penetration

**Evidence:** `src/js/swv.js:43,47-57,125`. Ground contact is evaluated before applying velocity, and `timeDelta` has no upper bound.

**Impact:** A falling player can finish a frame below the floor; its camera copies that penetrated position. For example, inspecting the equations with `y = 0.01`, `velocity.y = -1`, and `delta = 0.016` yields a negative final Y before the following tick repairs it. Long frames magnify displacement and jump integration error; at speed 5, a one-second delta permits five units of movement in one update.

**Recommendation:** Use bounded substeps or a fixed simulation timestep and resolve floor penetration after integration. Update grounded/jumping state from the resolved position. Explicitly define how excess elapsed time is handled.

**Confidence:** Confirmed by update order and arithmetic; illustrative values were not run as a test.

### F08 — Medium: controller does not implement scene collision or terrain grounding

**Evidence:** `src/js/swv.js:47,125` always uses a local Y=0 floor and directly changes the transform. There are no collision queries or physics-body operations. `examples/index.html:21,44-62,82-106` presents a physics scene and labels the player a collision body.

**Impact:** Controller movement is not constrained by walls, raised platforms, terrain, or the finite ground plane. Adding physics scripts or bodies elsewhere in the example does not give this transform-driven controller collision response. The camera also has no obstacle avoidance and may enter scenery.

**Recommendation:** Either document a flat-ground, non-colliding controller as the supported scope and simplify the example, or integrate a kinematic character controller with shape sweeps/ground queries and a compatible physics-body contract. Validate camera obstruction separately. Do not treat this as a claim that every physics object in the example is broken.

**Confidence:** Confirmed capability gap; release priority depends on whether collision is part of the intended product.

### F09 — Medium: crouching overwrites model scale and unrelated animation state

**Evidence:** `src/js/swv.js:157-162,171-179`. Crouch targets `1 ratio 1`; release targets `1 1 1`, using the generic `animation` component.

**Impact:** A model with a custom scale loses its original dimensions after crouching. Releasing C restores unit scale even if crouching was rejected during a jump. Existing animations using the same unnamed component can also be overwritten. Only visual scale and movement speed change; camera height and any actual collider are not adjusted.

**Recommendation:** Capture and preserve the model's base scale, apply the crouch ratio relative to it, and restore only after a real crouch transition. Use a dedicated animation instance such as `animation__swv_crouch`. Document whether crouching changes visuals only or also collision/eye height.

**Confidence:** Confirmed attribute writes and missing base-scale tracking.

### F10 — Medium: transforms assume compatible, untransformed parents

**Evidence:** `src/js/swv.js:77,83,97-104,125-128`. Camera yaw, player movement, model rotation, and camera position use local transforms without converting between parents.

**Impact:** A player under a translated, rotated, or scaled parent and a rig elsewhere in the scene will not follow or move correctly in world space. For example, copying a player's local X=0 from a parent at world X=10 to a root-level rig places the rig at world X=0.

**Recommendation:** Compute movement and target positions in a defined space, convert world positions into each destination parent's local coordinates, and account for parent rotation/scale. Alternatively, explicitly require a shared untransformed parent and enforce that supported setup.

**Confidence:** Confirmed coordinate-space assumption.

### F11 — Medium: angle wrapping fails after sufficiently large accumulated rotations

**Evidence:** `src/js/swv.js:85` uses `((target - current + 3 * PI) % (2 * PI) - PI)`.

**Impact:** JavaScript remainder can be negative. Once the difference is sufficiently negative, adding a fixed three PI is insufficient. A difference of negative four PI represents the same orientation but produces a negative two PI adjustment before interpolation, causing an unnecessary turn. A-Frame's mouse yaw accumulates, so repeated turns can reach this case.

**Recommendation:** Normalize angular error with `Math.atan2(Math.sin(diff), Math.cos(diff))` or use quaternion interpolation. Also make the smoothing coefficient delta-dependent: the current fixed `0.2` per tick produces different turning response at different refresh rates.

**Confidence:** Confirmed arithmetic defect; upstream yaw accumulation is visible in the [versioned look-controls source](https://raw.githubusercontent.com/aframevr/aframe/v1.7.0/src/components/look-controls.js).

### F12 — Medium: configuration is typed but not constrained

**Evidence:** `src/js/swv.js:7-12,43,148,159`. There is no numeric range or finite-value validation.

**Impact:** `playerHeight: 0` makes crouch scale divide by zero. Negative heights produce invalid geometry behavior; unexpected gravity signs can prevent landing. Non-finite numeric state can spread into transforms.

**Recommendation:** Validate finite values and supported ranges at initialization and configuration changes. Require a positive standing height, define a valid crouch-height range, and specify whether zero/negative movement, jump, or gravity values are supported. Reject invalid configuration with actionable diagnostics.

**Confidence:** Confirmed missing constraints and division-by-zero path.

### F13 — Medium: replacing the model can leave its animation uninitialized

**Evidence:** `src/js/swv.js:37-38,131-140`; the animation cache stores only a clip name, and there is no `update` handler.

**Impact:** If `playerModel` changes while the same idle/walking clip remains active, `setAnimation` returns early because the clip name matches the old model's cache. The new entity may receive no mixer configuration until movement state changes. Old model animation/scale state also has no explicit handover policy.

**Recommendation:** Handle selector changes in `update`, reset animation caching when the target changes, capture the new model's base scale, and reconcile state immediately. Define ownership and restoration for attributes the controller modifies. Ordinary asynchronous GLB loading alone is not established as broken by this finding.

**Confidence:** Confirmed cache condition and missing target-change handling.

### F14 — Medium: release checks do not establish compatibility or dependency safety

**Evidence:** `package.json:6-9,14-22`; no tracked CI/test suite; `README.md:39,141-148` claims A-Frame 1.5.0+ and broad browser support. External example dependencies are loaded by HTML and are absent from the npm lockfile.

**Impact:** A successful build cannot detect input/camera/physics regressions or substantiate browser/headset claims. Dependency vulnerability status remains unknown because npm audit could not run; even a clean npm result would not cover the separately loaded CDN runtime scripts.

**Recommendation:** Establish supported A-Frame/aframe-extras combinations and browser/device targets. Add release checks for clean installation, compilation, package consumption, and key controller behavior, with unit-test execution subject to repository approval. Audit both locked build dependencies and separately managed browser runtime dependencies. Add a reproducible runtime dependency inventory and CI once the required checks are agreed.

**Confidence:** Confirmed repository coverage gap; no CVE or exploitable dependency vulnerability is asserted.

### F15 — Low: CSS extraction configuration is incomplete

**Evidence:** `webpack.config.js:2,26-29` uses `MiniCssExtractPlugin.loader` but does not instantiate `new MiniCssExtractPlugin()` in a `plugins` array.

**Impact:** The present JavaScript-only build succeeds, but adding a CSS import would exercise an incompletely configured pipeline. `style-loader` is also installed without being used in this configuration.

**Recommendation:** Remove unused CSS tooling from this JavaScript-only package or finish the extraction configuration when styles are needed. See the [official plugin configuration](https://webpack.js.org/plugins/mini-css-extract-plugin/).

**Confidence:** Confirmed configuration omission; a CSS-import build was not performed.

### F16 — Low: movement creates avoidable objects every frame

**Evidence:** `src/js/swv.js:78,101,104` allocates three vectors per moving frame when a model is present, despite persistent helper vectors at `26-28`.

**Impact:** Unnecessary allocation adds garbage-collection work, particularly with multiple controllers or high-refresh XR rendering. Its actual frame-time cost has not been profiled and should not be overstated.

**Recommendation:** Reuse a movement-direction vector and a constant up-axis vector, or compute the planar basis directly. Profile on target devices before pursuing broader optimization.

**Confidence:** Confirmed allocations; performance impact unmeasured.

## Additional improvements and product decisions

- **Define mobile and WebXR input support.** The controller only handles keyboard events. It offers no touch movement, gamepad, or XR-controller locomotion bindings. Rendering in WebXR does not establish usability on a standalone headset. Document desktop keyboard requirements now, or add a device-independent input layer and validate it on actual target hardware.
- **Make keyboard behavior predictable.** Opposing keys currently give S priority over W and D priority over A (`src/js/swv.js:63-66`). Consider subtracting opposing inputs so they cancel. Decide between configurable bindings and physical `event.code` keys; `event.key` depends on keyboard layout. Ignore key repeat for jump if holding Space should not retrigger after landing. Mark jump state when accepting a jump so another event before the next tick cannot accept a contradictory crouch transition.
- **Clarify runtime globals and registration.** Source assumes `AFRAME` and `THREE` globals and the animation-mixer component. Prefer A-Frame's bundled THREE reference, document script order, and provide actionable missing-dependency errors. Declare appropriate runtime compatibility metadata for the chosen distribution strategy. Browser-only side-effect registration should be explicit; the UMD `SWV` value currently exposes no meaningful public methods.
- **Restrict release contents.** There is no `files` allowlist or `.npmignore`. The two example models alone total 697,904 bytes compared with a 3,608-byte runtime bundle. Consider publishing only the intended runtime, license, and user documentation. Confirm actual inclusion with `npm pack --dry-run` after npm is available; do not assume development notes or this audit should ship to consumers.
- **Improve the example as a reference integration.** Remove or supply the undefined `modify-materials` component (`examples/index.html:54`, also copied into README). Disable physics debugging for a production-oriented example. Pin the environment script's `1.5.x` version range to an exact reviewed version; consider self-hosting reviewed runtime assets or integrity protection where supported. These are dependency-control suggestions, not evidence of compromise.
- **Align documentation with implemented camera behavior.** README advertises smooth camera follow, but `src/js/swv.js:128` directly copies position each tick. Either document immediate tracking or add configurable, delta-based follow smoothing. Clarify model forward axis/origin, flat-ground limitations, collider behavior, and browser/device support. Replace the placeholder CDN installation URL with a verified release URL and include a local HTTP serving example.
- **Clean up release metadata and guidance.** Correct the scrolling-related package keywords, add repository/issue links and a changelog, define supported Node/browser targets, and remove the machine-specific working-directory assumption from `SKILLS.md`. A portable contribution guide will help future maintainers.

## Recommended order of work

1. **Make consumption and the canonical demo dependable:** fix F01-F05, choose the desktop/XR camera architecture, and verify the package entry in a consuming application.
2. **Correct controller state and movement:** preserve spawn transforms, resolve grounding after integration, preserve crouch scale, and fix coordinate-space and angular wrapping behavior (F06-F13).
3. **Define the product boundary:** explicitly support a flat-ground keyboard controller or implement terrain/collision and additional input devices. Align example and README claims with that decision.
4. **Establish release evidence:** complete dependency/package checks, agree on automated checks, and validate browser/device behavior (F14). Then remove unused tooling and optimize measured hot paths (F15-F16).

## Validation still required before release

These are proposed acceptance checks, not completed tests. Obtain permission before running unit tests.

- Clean dependency installation and production build using the intended release Node version; confirm the packed artifact includes and resolves its entry point.
- Dependency advisory review covering the lockfile and each browser/CDN runtime dependency.
- Browser scene load with no controller exceptions; confirm model animation starts and movement follows the visible heading after repeated mouse turns.
- Missing/late camera rig, model replacement while idle, authored spawn positions, and different parent transforms.
- Hold movement/crouch, lose focus, release elsewhere, and return; use text fields, pause/resume, and remove/re-add the component.
- Non-unit model scale, crouch release during a jump, invalid heights, landing, low frame rates, and long frame gaps.
- Every claimed terrain/collision capability, supported browser, mobile input mode, and headset/controller configuration. If these are outside scope, make the limitation explicit in the release documentation.

The successful build and matching distribution are useful positives. They do not offset the confirmed consumption and controller defects or the remaining runtime/dependency validation gaps.
