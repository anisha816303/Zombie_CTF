// Round 5 · Control Room (the co-creator's wave sync, made asymmetric).
// Observer sees the target wave plus the Operator's wave, live. Calibrator reads the phase. Operator turns the dials.
module.exports = {
  id: "control",
  title: "Control Room",
  roles: [
    { id: "operator", name: "Operator", icon: "🎛️", blurb: "Your hands are on the dials: frequency, amplitude, phase. You can't see the target. Listen to your team." },
    { id: "observer", name: "Observer", icon: "👁️", blurb: "The main screen shows you the target carrier wave AND the Operator's wave, live. Guide them." },
    { id: "calibrator", name: "Calibrator", icon: "📐", blurb: "Your calibration screen shows the exact phase offset. Nobody else has it." },
  ],
  intro: "The containment field around the core is out of phase. Sync the carrier wave before it collapses.",
  objective: "Match the target wave exactly, then lock the carrier.",
  reveal: "Field synced. The station map lights up: every exit is wired to the Director's override, set to fire again at 01:47. When it fires, nobody leaves Station 7-B. Ever.",
  hints: [
    "Observer: count the target's peaks (frequency) and read its height on the grid (amplitude).",
    "The Calibrator's screen gives the phase. The Operator sets all three and taps LOCK.",
  ],
  generate(rng) {
    const target = { f: rng.int(1, 5), a: rng.int(3, 10) * 10, p: rng.int(1, 7) * 45 };
    return { target, answer: `${target.f}/${target.a}/${target.p}` };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    return {
      decals: [
        has("observer") ? { anchor: "mainscreen", kind: "wave", target: v.target } : { anchor: "mainscreen", kind: "noise", text: "OBSERVER FEED ONLY" },
        has("calibrator") ? { anchor: "calib", kind: "screen", title: "CALIBRATION", lines: [`PHASE OFFSET  ${v.target.p}°`], big: true } : { anchor: "calib", kind: "locked", role: "Calibrator" },
      ],
      panels: {
        mainscreen: has("observer")
          ? { label: "Main display", kind: "wave", target: v.target, title: "TARGET (cyan) vs OPERATOR (orange)" }
          : { label: "Main display", kind: "locked", role: "observer", text: "Static. The feed is keyed to the Observer." },
        calib: has("calibrator")
          ? { label: "Calibration", kind: "text", title: "CALIBRATION", text: `PHASE OFFSET\n${v.target.p}°`, big: true }
          : { label: "Calibration", kind: "locked", role: "calibrator", text: "Locked to the Calibrator." },
        console: has("operator")
          ? { label: "Carrier dials", kind: "dials" }
          : { label: "Carrier dials", kind: "locked", role: "operator", text: "The Operator has the dials. Watch the main screen with the Observer and call it out." },
        radio: { label: "Comms desk", kind: "text", title: "LAST BROADCAST · LOOPING", text: "“This is Station 7-B. All clear. All clear. No assistance required.”\nThe voice is calm and friendly. It has been playing on a loop since 01:52. The operator's headset is lying in a pool of something dark." },
      },
      answer: { hotspot: "console", kind: "wave" },
    };
  },
  check: (v, input) => {
    if (!input || typeof input !== "object") return false;
    return Number(input.f) === v.target.f && Number(input.a) === v.target.a && Number(input.p) === v.target.p;
  },
};
