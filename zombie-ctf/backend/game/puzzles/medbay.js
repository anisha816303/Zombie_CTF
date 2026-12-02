// Round 4 · MedBay. Monitor Tech: live ECG per bed. Medic: rhythm → dose digit. Orderly: order of the rounds.
const STAGES = [
  { name: "CLEAN", desc: "steady, normal beat" },
  { name: "EXPOSED", desc: "racing, very fast beat" },
  { name: "TURNING", desc: "stumbling double-spikes" },
  { name: "TURNED", desc: "flat… then one huge spike" },
];
module.exports = {
  id: "medbay",
  title: "MedBay",
  roles: [
    { id: "monitor", name: "Monitor Tech", icon: "📈", blurb: "Only your visor syncs with the bedside monitors. Describe each heartbeat." },
    { id: "medic", name: "Medic", icon: "⚕️", blurb: "You have the Chrysalis staging chart: which heartbeat means which stage, and its dose." },
    { id: "orderly", name: "Orderly", icon: "📋", blurb: "You have the night-rounds board: the order the beds must be dosed." },
  ],
  intro: "Four patients. Four heartbeats. The ARC-7 doses have to go to the right beds, in the right order.",
  objective: "Program the dispensary: one dose digit per bed, in rounds order.",
  reveal: "The doses take. One heartbeat steadies: the cure works on the early-stage infected. Marsh's note on the chart: “Stage two can still come back. Stage three cannot.”",
  hints: [
    "Monitor Tech describes each bed's heartbeat. The Medic matches it to a stage on the chart and reads its dose digit.",
    "Enter the four dose digits in the Orderly's rounds order (not bed 1-2-3-4).",
  ],
  generate(rng) {
    // four beds, four different stages: no "are these two the same?" doubt, and the Medic must still
    // match all four (the last one isn't free, the dose order comes from the rounds sheet)
    const stages = rng.shuffle([0, 1, 2, 3]);
    const dose = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
    const rounds = rng.shuffle([1, 2, 3, 4]);
    const answer = rounds.map((b) => dose[stages[b - 1]]).join("");
    return { stages, dose, rounds, answer };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [];
    for (let b = 1; b <= 4; b++) decals.push(has("monitor") ? { anchor: `ecg_${b}`, kind: "ecg", stage: v.stages[b - 1], bed: b } : { anchor: `ecg_${b}`, kind: "noise", text: "NO SIGNAL" });
    decals.push(has("medic") ? { anchor: "chart", kind: "chart", items: STAGES.map((s, i) => ({ stage: i, name: s.name, digit: v.dose[i] })) } : { anchor: "chart", kind: "none" });
    decals.push(has("orderly") ? { anchor: "rounds", kind: "board", title: "NIGHT ROUNDS", lines: v.rounds.map((b, i) => `${i + 1}.  BED ${b}`), hand: true } : { anchor: "rounds", kind: "smudge" });
    const panels = {
      chart: has("medic")
        ? { label: "Staging chart", kind: "chart", items: STAGES.map((s, i) => ({ stage: i, name: s.name, desc: s.desc, digit: v.dose[i] })) }
        : { label: "Staging chart", kind: "locked", role: "medic", text: "Clinical shorthand. The Medic can read it." },
      rounds: has("orderly")
        ? { label: "Night rounds", kind: "text", title: "NIGHT ROUNDS", text: v.rounds.map((b) => `Bed ${b}`).join("  →  "), big: true }
        : { label: "Triage board", kind: "locked", role: "orderly", text: "Scrawled in a hurry. The Orderly knows the rounds." },
      dispensary: { label: "Dose dispensary", kind: "keypad", length: 4, title: "ARC-7 DISPENSARY", text: "One dose digit per bed, in rounds order." },
    };
    for (let b = 1; b <= 4; b++) {
      panels[`bed_${b}`] = has("monitor")
        ? { label: `Bed ${b}`, kind: "ecg", stage: v.stages[b - 1], title: `BED ${b} · LIVE` }
        : { label: `Bed ${b}`, kind: "locked", role: "monitor", text: "The monitor shows static. The Monitor Tech's visor is synced to it." };
    }
    return { decals, panels, answer: { hotspot: "dispensary", kind: "digits", length: 4 } };
  },
  check: (v, input) => String(input) === v.answer,
};
