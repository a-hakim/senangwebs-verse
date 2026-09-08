const VERSION = "1.0.4";

// Simulation constants
const MAX_DELTA = 0.1; // clamp long frame gaps (seconds)
const GROUND_Y = 0; // flat ground; player origin is at its feet
const SMOOTH_TURN_RATE = 0.2; // turn smoothing per 1/60s frame
const CODE_TO_KEY = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyC: "c" };
const CONSUMED_CODES = {
  KeyW: true,
  KeyA: true,
  KeyS: true,
  KeyD: true,
  Space: true,
  KeyC: true,
};

function isEditableTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable === true
  );
}

AFRAME.registerComponent("data-swv-player", {
  schema: {
    cameraRig: { type: "selector", default: "#camera-rig" },
    playerModel: { type: "selector", default: "#player-model-entity" },
    animWalking: { type: "string", default: "walking" },
    animIdle: { type: "string", default: "idle" },
    speed: { type: "number", default: 5.0 },
    crouchSpeed: { type: "number", default: 2.5 },
    jumpForce: { type: "number", default: 8.0 },
    gravity: { type: "number", default: -19.6 },
    playerHeight: { type: "number", default: 1.8 },
    crouchHeight: { type: "number", default: 1.0 },
  },

  init: function () {
    this.cfg = this.validateConfig(this.data);

    // State
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.keys = { w: false, a: false, s: false, d: false };
    this.grounded = this.el.object3D.position.y <= GROUND_Y;
    this.isJumping = !this.grounded;
    this.isCrouching = false;

    // Reusable helpers (no per-frame allocations)
    this.forwardVector = new THREE.Vector3();
    this.rightVector = new THREE.Vector3();
    this.moveVector = new THREE.Vector3();
    this.upAxis = new THREE.Vector3(0, 1, 0);
    this.worldDisp = new THREE.Vector3();
    this.worldPos = new THREE.Vector3();
    this.quatA = new THREE.Quaternion();
    this.quatB = new THREE.Quaternion();
    this.eulerA = new THREE.Euler(0, 0, 0, "YXZ");
    this.scaleVec = new THREE.Vector3();

    // Model tracking
    this.modelEntity = this.data.playerModel || null;
    this.baseScale = null;
    this.activeAnimation = null;
    this.captureBaseScale();
    this.setAnimation(this.data.animIdle);

    // Rig diagnostics
    this.rigWarned = false;

    // Bindings (attached in play(), detached in pause())
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onBlur = this.onBlur.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
  },

  update: function (oldData) {
    this.cfg = this.validateConfig(this.data);

    if (oldData && oldData.playerModel !== this.data.playerModel) {
      this.modelEntity = this.data.playerModel || null;
      this.activeAnimation = null;
      this.baseScale = null;
      this.captureBaseScale();
      this.setAnimation(this.data.animIdle);
    }
    if (oldData && oldData.cameraRig !== this.data.cameraRig) {
      this.rigWarned = false;
    }
  },

  play: function () {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  },

  pause: function () {
    this.resetInputState();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
  },

  remove: function () {
    this.pause();
    const model = this.modelEntity;
    if (model) {
      model.removeAttribute("animation__swv_crouch");
      if (this.baseScale && model.object3D) {
        model.object3D.scale.copy(this.baseScale);
      }
    }
  },

  tick: function (_unused, timeDelta) {
    const delta = Math.min(timeDelta / 1000, MAX_DELTA);
    const pos = this.el.object3D.position;

    const rig = this.data.cameraRig;
    const rigObject = rig && rig.object3D ? rig.object3D : null;
    if (!rigObject) {
      if (!this.rigWarned) {
        console.warn(
          '[senangwebs-verse] cameraRig "' +
            (rig ? rig.id || this.data.cameraRig : this.data.cameraRig) +
            '" not found or invalid. Camera follow and camera-relative movement are suspended until a valid rig is available.'
        );
        this.rigWarned = true;
      }
    }

    // Keep model tracking in sync (cheap identity check)
    if (this.data.playerModel !== this.modelEntity) {
      this.modelEntity = this.data.playerModel || null;
      this.activeAnimation = null;
      this.baseScale = null;
      this.captureBaseScale();
    }

    // --- Vertical physics (integration happens below; ground is resolved after) ---
    if (this.grounded) {
      this.velocity.y = 0;
      pos.y = GROUND_Y;
    } else {
      this.velocity.y += this.cfg.gravity * delta;
    }

    // --- Horizontal movement (camera-relative; requires a valid rig) ---
    // Opposing keys cancel naturally (e.g. W+S = no movement).
    this.direction.set(
      (this.keys.d ? 1 : 0) - (this.keys.a ? 1 : 0),
      0,
      (this.keys.s ? 1 : 0) - (this.keys.w ? 1 : 0)
    );

    const moving = this.direction.lengthSq() > 0;
    const modelObject =
      this.modelEntity && this.modelEntity.object3D
        ? this.modelEntity.object3D
        : null;

    let cameraWorldYaw = 0;
    if (rigObject) {
      rigObject.getWorldQuaternion(this.quatA);
      this.eulerA.setFromQuaternion(this.quatA);
      cameraWorldYaw = this.eulerA.y;
    }

    if (moving && rigObject) {
      if (modelObject) {
        this.setAnimation(this.data.animWalking);

        // Face the movement direction. Model front axis is assumed +Z (glTF convention).
        const angle = Math.atan2(this.direction.x, this.direction.z);
        const worldTargetYaw = cameraWorldYaw + angle;

        // Convert world yaw into the model's parent-local yaw
        let localTargetYaw = worldTargetYaw;
        const modelParent = modelObject.parent;
        if (modelParent) {
          modelParent.getWorldQuaternion(this.quatB);
          this.eulerA.setFromQuaternion(this.quatB);
          localTargetYaw = worldTargetYaw - this.eulerA.y;
        }

        // Wrap angular error to [-PI, PI] and smooth frame-rate independently
        const diff = Math.atan2(
          Math.sin(localTargetYaw - modelObject.rotation.y),
          Math.cos(localTargetYaw - modelObject.rotation.y)
        );
        const smoothing = 1 - Math.pow(1 - SMOOTH_TURN_RATE, delta * 60);
        modelObject.rotation.y += diff * smoothing;
      }

      // Camera-relative movement basis in world space (reused vectors)
      this.forwardVector
        .set(0, 0, -1)
        .applyAxisAngle(this.upAxis, cameraWorldYaw);
      this.rightVector
        .set(1, 0, 0)
        .applyAxisAngle(this.upAxis, cameraWorldYaw);

      this.moveVector
        .set(0, 0, 0)
        .addScaledVector(this.forwardVector, -this.direction.z)
        .addScaledVector(this.rightVector, this.direction.x)
        .normalize()
        .multiplyScalar(this.isCrouching ? this.cfg.crouchSpeed : this.cfg.speed);

      this.velocity.x = this.moveVector.x;
      this.velocity.z = this.moveVector.z;
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
      if (modelObject) {
        this.setAnimation(this.data.animIdle);
      }
    }

    // --- Integrate velocity, converting world displacement into parent-local space ---
    this.worldDisp.set(
      this.velocity.x * delta,
      this.velocity.y * delta,
      this.velocity.z * delta
    );
    const playerParent = this.el.object3D.parent;
    if (playerParent) {
      playerParent.getWorldQuaternion(this.quatB).invert();
      this.worldDisp.applyQuaternion(this.quatB);
      playerParent.getWorldScale(this.scaleVec);
      if (this.scaleVec.x) this.worldDisp.x /= this.scaleVec.x;
      if (this.scaleVec.y) this.worldDisp.y /= this.scaleVec.y;
      if (this.scaleVec.z) this.worldDisp.z /= this.scaleVec.z;
    }
    pos.x += this.worldDisp.x;
    pos.y += this.worldDisp.y;
    pos.z += this.worldDisp.z;

    // --- Resolve ground contact AFTER integration (prevents floor penetration) ---
    if (pos.y <= GROUND_Y && this.velocity.y <= 0) {
      pos.y = GROUND_Y;
      this.velocity.y = 0;
      this.grounded = true;
      this.isJumping = false;
    } else {
      this.grounded = false;
      this.isJumping = true;
    }

    // Guard against non-finite state spreading into transforms
    if (!isFinite(pos.x) || !isFinite(pos.y) || !isFinite(pos.z)) {
      console.error(
        "[senangwebs-verse] Player position became non-finite; resetting to origin."
      );
      pos.set(0, GROUND_Y, 0);
      this.velocity.set(0, 0, 0);
      this.grounded = true;
      this.isJumping = false;
    }

    // --- Camera follow: copy the player's world position into the rig's parent space ---
    if (rigObject) {
      this.el.object3D.getWorldPosition(this.worldPos);
      const rigParent = rigObject.parent;
      if (rigParent) {
        rigParent.worldToLocal(this.worldPos);
        rigObject.position.copy(this.worldPos);
      }
    }
  },

  setAnimation: function (clip) {
    const model = this.modelEntity;
    if (!model || !model.object3D || !clip || this.activeAnimation === clip) {
      return;
    }
    model.setAttribute("animation-mixer", {
      clip: clip,
      loop: "repeat",
    });
    this.activeAnimation = clip;
  },

  captureBaseScale: function () {
    if (this.modelEntity && this.modelEntity.object3D && !this.baseScale) {
      this.baseScale = this.modelEntity.object3D.scale.clone();
    }
  },

  validateConfig: function (data) {
    const cfg = {};
    const readNumber = (value, fallback, name) => {
      if (typeof value === "number" && isFinite(value)) return value;
      console.warn(
        '[senangwebs-verse] "' + name + '" must be a finite number; using ' + fallback + "."
      );
      return fallback;
    };

    cfg.speed = Math.max(0, readNumber(data.speed, 5, "speed"));
    cfg.crouchSpeed = Math.max(0, readNumber(data.crouchSpeed, 2.5, "crouchSpeed"));
    cfg.jumpForce = Math.max(0, readNumber(data.jumpForce, 8, "jumpForce"));

    cfg.gravity = readNumber(data.gravity, -19.6, "gravity");
    if (cfg.gravity > 0) {
      console.warn(
        '[senangwebs-verse] "gravity" must be zero or negative; using -19.6.'
      );
      cfg.gravity = -19.6;
    }

    cfg.playerHeight = readNumber(data.playerHeight, 1.8, "playerHeight");
    if (cfg.playerHeight <= 0) {
      console.warn(
        '[senangwebs-verse] "playerHeight" must be greater than 0; using 1.8.'
      );
      cfg.playerHeight = 1.8;
    }

    cfg.crouchHeight = readNumber(data.crouchHeight, 1.0, "crouchHeight");
    if (cfg.crouchHeight <= 0 || cfg.crouchHeight > cfg.playerHeight) {
      console.warn(
        '[senangwebs-verse] "crouchHeight" must be within (0, playerHeight]; using ' +
          cfg.playerHeight +
          "."
      );
      cfg.crouchHeight = cfg.playerHeight;
    }

    return cfg;
  },

  resetInputState: function () {
    this.keys.w = false;
    this.keys.a = false;
    this.keys.s = false;
    this.keys.d = false;
    this.velocity.x = 0;
    this.velocity.z = 0;
    this.endCrouch();
  },

  onKeyDown: function (event) {
    if (isEditableTarget(event.target)) return;
    const code = event.code;

    if (CODE_TO_KEY[code]) {
      this.keys[CODE_TO_KEY[code]] = true;
    }

    // Jump on physical Space; key repeat cannot retrigger while airborne
    if (code === "Space" && !event.repeat) {
      if (!this.isJumping && !this.isCrouching) {
        this.velocity.y = this.cfg.jumpForce;
        this.grounded = false;
        this.isJumping = true;
      }
    }

    if (code === "KeyC" && !event.repeat) {
      this.startCrouch();
    }

    // Suppress browser defaults (e.g. page scroll on Space) only for consumed keys
    if (CONSUMED_CODES[code]) event.preventDefault();
  },

  onKeyUp: function (event) {
    if (isEditableTarget(event.target)) return;
    const code = event.code;

    if (CODE_TO_KEY[code]) {
      this.keys[CODE_TO_KEY[code]] = false;
    }
    if (code === "KeyC") {
      this.endCrouch();
    }
  },

  startCrouch: function () {
    if (this.isCrouching || this.isJumping) return;
    this.isCrouching = true;

    const model = this.modelEntity;
    if (model && model.object3D) {
      this.captureBaseScale();
      if (this.baseScale) {
        const ratio = this.cfg.crouchHeight / this.cfg.playerHeight;
        model.setAttribute("animation__swv_crouch", {
          property: "scale",
          to:
            this.baseScale.x +
            " " +
            this.baseScale.y * ratio +
            " " +
            this.baseScale.z,
          dur: 200,
          easing: "easeOutQuad",
        });
      }
    }
  },

  endCrouch: function () {
    if (!this.isCrouching) return;
    this.isCrouching = false;

    const model = this.modelEntity;
    if (model && this.baseScale) {
      model.setAttribute("animation__swv_crouch", {
        property: "scale",
        to: this.baseScale.x + " " + this.baseScale.y + " " + this.baseScale.z,
        dur: 200,
        easing: "easeOutQuad",
      });
    }
  },

  onBlur: function () {
    this.resetInputState();
  },

  onVisibilityChange: function () {
    if (document.hidden) this.resetInputState();
  },
});

if (typeof module !== "undefined" && module.exports) {
  module.exports = { version: VERSION };
}
