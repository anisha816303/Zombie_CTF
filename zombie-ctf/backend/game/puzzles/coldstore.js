// Hive room · Cold Storage. Watcher reads each cryo pod's temperature; Engineer reads its ID digit.
// Release code = the IDs of the three WARMEST pods (still alive), warmest first.
const PODS = [1, 2, 3, 4, 5];
module.exports = {
  id: "coldstore",
  hive: true,
  title: "Cold Storage",
  roles: [
    { id: "watcher", name: "Watcher", icon: "🌡️", blurb: "You can read the temperature on every cryo pod. Warm ones are still alive." },
    { id: "engineer", name: "Engineer", icon: "🔧", blurb: "You can read the ID digit stencilled on each pod." },
  ],
  intro: "The ARC-7 cold store, powered down at 01:47 last night. Some of the cryo pods are still occupied.",
  objective: "Release the three living sleepers: their pod IDs, warmest first.",
  reveal: "Three pods hiss open. Whatever was sleeping in them is awake now, and it follows you back into the vents.",
  hints: [
    "The Watcher finds the three warmest pods and puts them in order, warmest first.",
    "The Engineer reads the ID digit on each of those pods, in that order.",
  ],
  generate(rng) {
    const ids = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 5);
    const temps = rng.shuffle([-18.4, -11.2, -6.5, -2.1, 1.8, 4.3, 9.6, -14.7]).slice(0, 5);
    const pods = PODS.map((n, i) => ({ n, id: ids[i], temp: temps[i] }));
    const warm = pods.slice().sort((a, b) => b.temp - a.temp).slice(0, 3);
    return { pods, answer: warm.map((p) => p.id).join("") };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [], panels = {};
    for (const p of v.pods) {
      const t = `${p.temp > 0 ? "+" : ""}${p.temp.toFixed(1)}°C`;
      decals.push(has("watcher") ? { anchor: `temp_${p.n}`, kind: "screen", big: true, title: `POD ${p.n}`, lines: [t] } : { anchor: `temp_${p.n}`, kind: "locked", role: "watcher" });
      decals.push({ anchor: `podid_${p.n}`, kind: "label", text: has("engineer") ? String(p.id) : "", big: true });
      const lines = [];
      if (has("watcher")) lines.push(`Temperature: ${t}`);
      if (has("engineer")) lines.push(`Pod ID: ${p.id}`);
      panels[`pod_${p.n}`] = lines.length
        ? { label: `Cryo pod ${p.n}`, kind: "text", title: `CRYO POD ${p.n}`, text: lines.join("\n"), big: true }
        : { label: `Cryo pod ${p.n}`, kind: "locked", role: "watcher", also: "engineer", text: "Frosted over. The Watcher and the Engineer can read it." };
    }
    panels.log = { label: "Duty log", kind: "text", title: "COLD STORE · DUTY LOG", text: "01:46  Temperatures nominal.\n01:47  Power cut by DIRECTOR OVERRIDE.\n01:52  Pod 4 occupant moving.\n02:10  I'm locking myself in the office. Don't open the pods." };
    panels.release = { label: "Pod release", kind: "keypad", length: 3, title: "POD RELEASE", text: "IDs of the three warmest pods, warmest first." };
    return { decals, panels, answer: { hotspot: "release", kind: "digits", length: 3 } };
  },
  check: (v, input) => String(input) === v.answer,
};
