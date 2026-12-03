// Round 1 · Dr. Marsh's Lab. Listener hears 3 elements → Chemist maps them to rack positions → Lab Tech reads the digits.
const ELEMENTS = ["COBALT", "ARGON", "ZINC", "NEON", "IRON", "SODIUM", "COPPER", "HELIUM", "CARBON", "SILVER", "RADIUM", "XENON"];
// Must match scenes/make_audio.ps1 (one recording per set).
const AUDIO_SETS = [
  ["COBALT", "ARGON", "ZINC"], ["NEON", "IRON", "SODIUM"], ["COPPER", "HELIUM", "CARBON"],
  ["SILVER", "RADIUM", "XENON"], ["ZINC", "NEON", "COPPER"], ["IRON", "SILVER", "ARGON"],
];
const POSITIONS = ["A1", "B1", "C1", "D1", "A2", "B2", "C2", "D2", "A3", "B3", "C3", "D3"];

module.exports = {
  id: "lab",
  title: "Dr. Marsh's Lab",
  roles: [
    { id: "listener", name: "Listener", icon: "🎧", blurb: "You have Marsh's recorder. Play it for your team. She names three elements, in order." },
    { id: "chemist", name: "Chemist", icon: "🧪", blurb: "Only you can read the batch index on the whiteboard. It turns each element into a rack position." },
    { id: "tech", name: "Lab Tech", icon: "🔬", blurb: "Only you can read the tiny labels under each vial in the rack." },
  ],
  intro: "Marsh's lab. Twelve vials, all catalogued. Three of them hold the last stable ARC-7 precursor.",
  objective: "Load the three stable vials into the synthesizer.",
  reveal: "Precursor recovered. The synthesizer prints Marsh's last batch note: “Growth marked our beginning. Errors accumulate. The vector mutated faster than any model predicted.”",
  hints: [
    "The Listener's recording names three elements. The Chemist's whiteboard turns each one into a rack position (like B2).",
    "The Lab Tech reads the label digit under each of those vials, in the order Marsh says them. That's the 3-digit code.",
  ],
  generate(rng) {
    const audio = rng.int(0, AUDIO_SETS.length - 1);
    const pos = rng.shuffle(POSITIONS);
    const index = {}; ELEMENTS.forEach((e, i) => (index[e] = pos[i]));
    const labels = {}; POSITIONS.forEach((p) => (labels[p] = rng.int(0, 9)));
    const answer = AUDIO_SETS[audio].map((e) => labels[index[e]]).join("");
    return { audio, index, labels, answer };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [];
    const indexLines = ELEMENTS.map((e) => `${e.padEnd(8, " ")} → ${v.index[e]}`);
    decals.push(has("chemist")
      ? { anchor: "whiteboard", kind: "board", title: "BATCH INDEX", columns: 2, lines: indexLines }
      : { anchor: "whiteboard", kind: "smudge" });
    for (const p of POSITIONS) decals.push({ anchor: `vial_${p}`, kind: "label", text: has("tech") ? String(v.labels[p]) : "" });
    return {
      decals,
      panels: {
        recorder: has("listener")
          ? { label: "Marsh's recorder", kind: "audio", src: `/audio/marsh_lab_${v.audio}.mp3`, fallback: `“…only three vials are still stable. ${AUDIO_SETS[v.audio].join(", then ")}. In that order…”`, text: "Play it loud so your team hears. It's damaged: listen 2–3 times." }
          : { label: "Marsh's recorder", kind: "locked", role: "listener", text: "The recorder only answers to the Listener's badge. Gather round when they play it." },
        whiteboard: has("chemist")
          ? { label: "Batch index", kind: "table", title: "BATCH INDEX", rows: ELEMENTS.map((e) => [e, v.index[e]]) }
          : { label: "Whiteboard", kind: "locked", role: "chemist", text: "Smeared. Only the Chemist's visor corrects for the UV ink." },
        rack: has("tech")
          ? { label: "Vial rack", kind: "grid", title: "VIAL LABELS", cols: ["A", "B", "C", "D"], rows: ["1", "2", "3"], cells: POSITIONS.map((p) => String(v.labels[p])) }
          : { label: "Vial rack", kind: "locked", role: "tech", text: "The labels are microprint. Only the Lab Tech's scope can read them." },
        tank: { label: "Specimen tank", kind: "text", title: "SUBJECT 11", text: "Tag: “Volunteer · Night Shift”. The shape inside is curled up like it's sleeping. Its fingers twitch when you get close." },
        corkboard: { label: "Marsh's corkboard", kind: "text", title: "PINNED NOTES", text: "A shift rota with one slot circled in red: THE DIRECTOR, 01:00 to 02:00.\nA photo of the night-shift volunteers: eleven faces, ten crossed out.\nA sticky note in Marsh's hand: “If I'm wrong about the Director, burn this.”" },
        cell: { label: "Containment cell", kind: "text", title: "CELL 2 · DO NOT OPEN", text: "It presses its face to the glass every time you move. The door log shows it was opened from the inside at 01:49. Then closed again. From the inside." },
        synth: { label: "Synthesizer", kind: "keypad", length: 3, title: "ARC-7 SYNTHESIZER", text: "Enter the three vial readings in Marsh's order." },
      },
      answer: { hotspot: "synth", kind: "digits", length: 3 },
    };
  },
  check: (v, input) => String(input) === v.answer,
};
