// Round 6 · Server Core. Navigator: 4 compass bearings. Scanner: digits on 8 bulkhead plates.
// Then every human in the team holds the master breaker together for 3 seconds.
const BEARINGS = [0, 45, 90, 135, 180, 225, 270, 315];
const fmt = (b) => String(b).padStart(3, "0") + "°";
module.exports = {
  id: "core",
  title: "Server Core",
  roles: [
    { id: "navigator", name: "Navigator", icon: "🧭", blurb: "You have the override's bearing sequence. Everyone's screen shows a compass heading: turn and point together." },
    { id: "scanner", name: "Scanner", icon: "📡", blurb: "You can see the digits on the bulkhead plates high on the walls." },
  ],
  intro: "Server Core. The Director's override lives here. Enter the reversal code, then throw the master breakers together.",
  objective: "Enter the reversal code, then everyone holds the breaker at once.",
  reveal: "Reversal code accepted. Breakers thrown. Core 7 is yours… for now. The override clock still reads 01:47.",
  hints: [
    "Navigator reads out a bearing. Everyone turns until the compass at the top shows it. The Scanner reads the plate they're facing.",
    "After the code, EVERY teammate presses and holds the breaker at the same time for 3 seconds. Count down out loud.",
  ],
  hold: true,
  generate(rng) {
    const plates = {}; BEARINGS.forEach((b) => (plates[b] = rng.int(0, 9)));
    const seq = rng.shuffle(BEARINGS).slice(0, 4);
    return { plates, seq, answer: seq.map((b) => plates[b]).join("") };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const panels = {
      override: { label: "Override console", kind: "keypad", length: 4, title: "01:47 REVERSAL", text: "Navigator's bearings, in order → the plate digit at each bearing." },
      valve: { label: "Coolant valve", kind: "text", title: "COOLANT LOOP B", text: "Chained shut. Someone wrote on the pipe in marker: “When the core runs hot, the override has to go through the breakers. All of them, all at once. Bring everyone. E.M.”" },
      breaker: { label: "Master breaker", kind: "hold", text: "Every teammate must hold this together for 3 seconds." },
    };
    return {
      compass: true,
      navInfo: has("navigator") ? v.seq.map(fmt) : null,
      decals: BEARINGS.map((b) => ({ anchor: `bearing_${b}`, kind: "label", text: has("scanner") ? String(v.plates[b]) : "", big: true })),
      panels,
      answer: { hotspot: "override", kind: "digits", length: 4 },
    };
  },
  check: (v, input) => String(input) === v.answer,
};
