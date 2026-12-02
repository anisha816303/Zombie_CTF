import React, { useRef, useState } from "react";

// Reusable door keypad. onSubmit(code) returns true if accepted.
export default function Keypad({ length = 3, hint, onSubmit, title = "Door keypad" }) {
  const [code, _setCode] = useState("");
  const [state, _setState] = useState("idle"); // idle | bad | ok
  // refs so rapid taps never read a stale value
  const codeRef = useRef("");
  const stateRef = useRef("idle");
  const setCode = (v) => { codeRef.current = v; _setCode(v); };
  const setState = (v) => { stateRef.current = v; _setState(v); };

  const press = (k) => {
    if (stateRef.current === "ok" || stateRef.current === "busy") return;
    setState("idle");
    const cur = codeRef.current;
    if (k === "CLR") return setCode("");
    if (k === "OK") {
      if (cur.length < length || stateRef.current === "busy") return;
      const finish = (ok) => {
        setState(ok ? "ok" : "bad");
        if (!ok) setTimeout(() => setCode(""), 500);
      };
      const r = onSubmit(cur);
      if (r && typeof r.then === "function") {
        setState("busy");
        r.then((ok) => finish(!!ok), () => finish(false));
      } else finish(r);
      return;
    }
    if (cur.length < length) setCode(cur + k);
  };

  return (
    <div className={`keypad state-${state}`}>
      <div className="sheet-kicker">{title}</div>
      <div className="kp-display">
        {Array.from({ length }).map((_, i) => (
          <span key={i} className={code[i] ? "set" : ""}>{code[i] || "·"}</span>
        ))}
      </div>
      {hint && <div className="kp-hint">{hint}</div>}
      <div className="kp-grid">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "CLR", "0", "OK"].map((k) => (
          <button key={k} className={`kp-key ${k === "OK" ? "ok" : ""} ${k === "CLR" ? "clr" : ""}`} onClick={() => press(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="kp-status">{state === "bad" ? "ACCESS DENIED" : state === "ok" ? "ACCESS GRANTED" : " "}</div>
    </div>
  );
}
