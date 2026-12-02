import React, { useEffect, useState } from "react";
import { getControlMode, setControlMode, requestMotionPermission } from "../Panorama/motion";
import "./SettingsSheet.css";

// Tucked-away settings. Gyro is the default; swipe is the escape hatch.
export default function SettingsSheet({ open, onClose, onRecenter, onExit }) {
  const [mode, setMode] = useState(getControlMode());

  useEffect(() => {
    const l = (e) => setMode(e.detail);
    window.addEventListener("zctf-control-mode", l);
    return () => window.removeEventListener("zctf-control-mode", l);
  }, []);

  if (!open) return null;

  const toggleSwipe = async () => {
    if (mode === "touch") {
      const ok = await requestMotionPermission();
      if (ok) setControlMode("gyro");
    } else setControlMode("touch");
  };

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div className="settings" onClick={(e) => e.stopPropagation()}>
        <div className="settings-title">Settings</div>
        <button className="settings-row" onClick={toggleSwipe}>
          <span>
            Swipe to look
            <small>Use instead of moving your phone</small>
          </span>
          <span className={`switch ${mode === "touch" ? "on" : ""}`}><span /></span>
        </button>
        <button className="settings-row" onClick={() => { onRecenter?.(); onClose(); }}>
          <span>
            Recenter view
            <small>Face forward again</small>
          </span>
          <span className="chev">›</span>
        </button>
        {onExit && (
          <button className="settings-row danger" onClick={onExit}>
            <span>Exit room</span>
            <span className="chev">›</span>
          </button>
        )}
        <button className="settings-done" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
