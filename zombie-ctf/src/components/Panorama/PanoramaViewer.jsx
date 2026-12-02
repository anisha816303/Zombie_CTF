import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from "react";
import * as THREE from "three";
import { getControlMode } from "./motion";
import "./PanoramaViewer.css";

/*
  360° room viewer.
  - Each "node" is one rendered equirectangular panorama (a viewpoint in the room).
  - Hotspots are 3D points (three.js coords, same space as node positions) that get
    projected to screen each frame and drawn as DOM buttons.
  - Look direction comes from the phone gyro (default) or swipe/drag (fallback toggle).

  Props
    nodes:      { [id]: { position:[x,y,z], image:url, startYaw?:radians } }
    nodeId:     current node id
    hotspots:   [{ id, position:[x,y,z], label, kind:'inspect'|'nav'|'focus', onTap, hidden }]
    onFocus(id|null): called when the hotspot nearest the view centre changes (within ~14°)
    onGyroUnavailable(): called if gyro mode is on but no sensor events arrive
    tint: 0..1   red infection tint
*/

const DEG = Math.PI / 180;
const FOCUS_ANGLE = 14 * DEG;

const vert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform sampler2D tA;
  uniform sampler2D tB;
  uniform float mixAmt;
  uniform float tint;
  uniform float fade;
  varying vec3 vDir;
  vec2 eq(vec3 d) {
    d = normalize(d);
    return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  }
  void main() {
    vec2 uv = eq(vDir);
    vec3 a = texture2D(tA, uv).rgb;
    vec3 b = texture2D(tB, uv).rgb;
    vec3 c = mix(a, b, mixAmt);
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, vec3(l * 1.25, l * 0.25, l * 0.2), tint);
    gl_FragColor = vec4(c * fade, 1.0);
  }
`;

function yawOfQuat(q) {
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  return Math.atan2(-f.x, -f.z);
}

const PanoramaViewer = forwardRef(function PanoramaViewer(
  { nodes, nodeId, hotspots = [], onFocus, onGyroUnavailable, tint = 0 },
  ref
) {
  const mountRef = useRef(null);
  const hotspotEls = useRef({});
  const st = useRef({
    yaw: -Math.PI / 2, // facing +X (centre of every render)
    pitch: 0,
    mode: getControlMode(),
    gyroQ: null,
    gyroOffset: null,
    lastGyroAt: 0,
    focusId: null,
    hotspots: [],
    nodePos: new THREE.Vector3(),
  });
  const [loading, setLoading] = useState(true);
  const [mode, setModeState] = useState(getControlMode());
  const three = useRef({});
  const texCache = useRef({});
  const cbRef = useRef({ onFocus, onGyroUnavailable });
  cbRef.current = { onFocus, onGyroUnavailable };

  // keep latest hotspots for the render loop
  st.current.hotspots = hotspots;

  useImperativeHandle(ref, () => ({
    hasGyro() {
      return !!st.current.gyroQ;
    },
    // Make "forward" the current look direction for gyro, or reset drag view.
    recenter(yaw = -Math.PI / 2) {
      const s = st.current;
      if (s.mode === "gyro" && s.gyroQ) s.gyroOffset = yaw - yawOfQuat(s.gyroQ);
      else {
        s.yaw = yaw;
        s.pitch = 0;
      }
    },
    lookAt(position) {
      const s = st.current;
      const d = new THREE.Vector3(...position).sub(s.nodePos).normalize();
      const yaw = Math.atan2(-d.x, -d.z);
      if (s.mode === "gyro" && s.gyroQ) s.gyroOffset = yaw - yawOfQuat(s.gyroQ);
      else {
        s.yaw = yaw;
        s.pitch = Math.asin(d.y);
      }
    },
  }));

  // ── one-time three.js setup ─────────────────────────────────────────
  useEffect(() => {
    const mount = mountRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, mount.clientWidth / mount.clientHeight, 0.1, 100);
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    const material = new THREE.ShaderMaterial({
      uniforms: { tA: { value: blank }, tB: { value: blank }, mixAmt: { value: 0 }, tint: { value: 0 }, fade: { value: 1 } },
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(50, 96, 48), material);
    scene.add(sphere);
    three.current = { renderer, scene, camera, material };

    // ── input: drag / swipe ──
    const s = st.current;
    const textures = texCache.current;
    let dragging = false, lx = 0, ly = 0;
    const down = (e) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
    };
    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      const k = (camera.fov * DEG) / mount.clientHeight;
      if (s.mode === "gyro" && s.gyroQ) {
        // in gyro mode a horizontal swipe nudges the heading (handy when seated)
        s.gyroOffset += dx * k;
      } else {
        s.yaw += dx * k;
        s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch + dy * k));
      }
    };
    const up = () => (dragging = false);
    const el = renderer.domElement;
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    // ── input: gyro ──
    const euler = new THREE.Euler();
    const q0 = new THREE.Quaternion();
    const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // camera looks out the back of the device
    const zee = new THREE.Vector3(0, 0, 1);
    const onOrient = (e) => {
      if (e.alpha == null) return;
      const orient = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * DEG;
      euler.set(e.beta * DEG, e.alpha * DEG, -e.gamma * DEG, "YXZ");
      const q = new THREE.Quaternion().setFromEuler(euler);
      q.multiply(q1);
      q.multiply(q0.setFromAxisAngle(zee, -orient));
      if (!s.gyroQ || s.gyroOffset == null) {
        s.gyroOffset = s.yaw - yawOfQuat(q); // keep looking where we were looking
      }
      s.gyroQ = q;
      s.lastGyroAt = performance.now();
    };
    window.addEventListener("deviceorientation", onOrient);

    const modeListener = (e) => {
      const m = e.detail;
      if (m === "touch" && s.gyroQ) {
        // carry the current view over to drag mode
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.gyroOffset).multiply(s.gyroQ);
        const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
        s.yaw = Math.atan2(-f.x, -f.z);
        s.pitch = Math.asin(Math.max(-1, Math.min(1, f.y)));
      }
      if (m === "gyro") s.gyroOffset = null;
      s.mode = m;
      setModeState(m);
    };
    window.addEventListener("zctf-control-mode", modeListener);

    // if gyro is chosen but the device never sends data, fall back
    const gyroCheck = setTimeout(() => {
      if (s.mode === "gyro" && !s.gyroQ) cbRef.current.onGyroUnavailable?.();
    }, 2500);

    const onResize = () => {
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.fov = camera.aspect < 1 ? 90 : 70; // portrait phones need a taller FOV to see enough of the room
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);
    onResize();

    // ── render loop ──
    const tmp = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (s.mode === "gyro" && s.gyroQ) {
        camera.quaternion.setFromAxisAngle(yAxis, s.gyroOffset).multiply(s.gyroQ);
      } else {
        camera.rotation.set(s.pitch, s.yaw, 0, "YXZ");
      }
      camera.updateMatrixWorld();
      renderer.render(scene, camera);

      // project hotspots
      camera.getWorldDirection(fwd);
      let best = null, bestAng = FOCUS_ANGLE;
      const w = mount.clientWidth, h = mount.clientHeight;
      for (const hs of s.hotspots) {
        const elh = hotspotEls.current[hs.id];
        if (!elh) continue;
        tmp.set(...hs.position).sub(s.nodePos);
        const dir = tmp.clone().normalize();
        const ang = dir.angleTo(fwd);
        if (!hs.hidden && ang < bestAng) {
          bestAng = ang;
          best = hs.id;
        }
        tmp.normalize().multiplyScalar(10).project(camera);
        const visible = !hs.hidden && ang < Math.PI / 2 && Math.abs(tmp.x) < 1.3 && Math.abs(tmp.y) < 1.3;
        if (visible) {
          const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
          elh.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          elh.style.opacity = "1";
          elh.style.pointerEvents = "auto";
        } else {
          elh.style.opacity = "0";
          elh.style.pointerEvents = "none";
        }
      }
      if (best !== s.focusId) {
        s.focusId = best;
        for (const hs of s.hotspots) hotspotEls.current[hs.id]?.classList.toggle("focused", hs.id === best);
        cbRef.current.onFocus?.(best);
      }
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(gyroCheck);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("zctf-control-mode", modeListener);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      material.dispose();
      Object.values(textures).forEach((t) => t.dispose && t.dispose());
      mount.removeChild(renderer.domElement);
    };
  }, []);

  // ── texture loading + node transitions ──────────────────────────────
  useEffect(() => {
    const node = nodes[nodeId];
    if (!node) return;
    const { material } = three.current;
    let cancelled = false;
    const loadTex = (url) =>
      texCache.current[url]
        ? Promise.resolve(texCache.current[url])
        : new Promise((res, rej) =>
            new THREE.TextureLoader().load(
              url,
              (t) => {
                t.colorSpace = THREE.SRGBColorSpace;
                t.generateMipmaps = false; // avoids a seam where the panorama wraps
                t.minFilter = THREE.LinearFilter;
                t.magFilter = THREE.LinearFilter;
                texCache.current[url] = t;
                res(t);
              },
              undefined,
              rej
            )
          );

    setLoading(true);
    loadTex(node.image).then((tex) => {
      if (cancelled) return;
      setLoading(false);
      const first = material.uniforms.tA.value.image?.width === 1 || !material.uniforms.tA.value.image;
      st.current.nodePos.set(...node.position);
      if (first) {
        material.uniforms.tA.value = tex;
        material.uniforms.tB.value = tex;
        material.uniforms.mixAmt.value = 0;
        material.uniforms.fade.value = 0;
        const t0 = performance.now();
        const fadeIn = () => {
          const k = Math.min(1, (performance.now() - t0) / 700);
          material.uniforms.fade.value = k;
          if (k < 1 && !cancelled) requestAnimationFrame(fadeIn);
        };
        fadeIn();
        return;
      }
      // cross-fade + small zoom between viewpoints
      material.uniforms.tB.value = tex;
      const { camera } = three.current;
      const baseFov = camera.fov;
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 650);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        material.uniforms.mixAmt.value = e;
        camera.fov = baseFov - Math.sin(e * Math.PI) * 10;
        camera.updateProjectionMatrix();
        if (k < 1 && !cancelled) requestAnimationFrame(step);
        else {
          material.uniforms.tA.value = tex;
          material.uniforms.mixAmt.value = 0;
          camera.fov = baseFov;
          camera.updateProjectionMatrix();
        }
      };
      step();
    });
    // preload neighbours
    Object.values(nodes).forEach((n) => n.image !== node.image && loadTex(n.image).catch(() => {}));
    return () => {
      cancelled = true;
    };
  }, [nodes, nodeId]);

  useEffect(() => {
    if (three.current.material) three.current.material.uniforms.tint.value = tint;
  }, [tint]);

  return (
    <div className="pano-root">
      <div className="pano-canvas" ref={mountRef} />
      <div className="pano-hotspots">
        {hotspots.map((hs) => (
          <button
            key={hs.id}
            ref={(el) => (hotspotEls.current[hs.id] = el)}
            className={`pano-hotspot kind-${hs.kind || "inspect"}`}
            style={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              hs.onTap?.();
            }}
            aria-label={hs.label}
          >
            <span className="hs-ring" />
            <span className="hs-dot">{hs.kind === "nav" ? "▲" : ""}</span>
            {hs.label && <span className="hs-label">{hs.label}</span>}
          </button>
        ))}
      </div>
      {mode === "gyro" && <div className="pano-reticle" />}
      {loading && (
        <div className="pano-loading">
          <div className="pano-spinner" />
          <span>Restoring visual feed…</span>
        </div>
      )}
    </div>
  );
});

export default PanoramaViewer;
