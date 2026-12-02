// Motion-sensor helpers shared by every 360° room.
// iOS needs an explicit permission request, and it MUST be called from a tap handler.

const KEY = "zctf.controlMode"; // 'gyro' | 'touch'

export function getControlMode() {
  try {
    return localStorage.getItem(KEY) === "touch" ? "touch" : "gyro";
  } catch {
    return "gyro";
  }
}

export function setControlMode(mode) {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new CustomEvent("zctf-control-mode", { detail: mode }));
}

export function motionSupported() {
  return typeof window !== "undefined" && "DeviceOrientationEvent" in window && window.isSecureContext;
}

// Call from a click/tap handler. Resolves true if motion events are allowed.
export async function requestMotionPermission() {
  if (!motionSupported()) return false;
  const DOE = window.DeviceOrientationEvent;
  if (typeof DOE.requestPermission === "function") {
    try {
      return (await DOE.requestPermission()) === "granted";
    } catch {
      return false;
    }
  }
  return true;
}
