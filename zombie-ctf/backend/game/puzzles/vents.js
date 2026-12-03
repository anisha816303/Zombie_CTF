// Hive room · The Vents. Tracker smells which shafts the humans crawled through (and in what order);
// Crawler reads the damper dial in each shaft. Hatch code = the damper digits along the scent trail.
const SHAFTS = [1, 2, 3, 4, 5, 6];
module.exports = {
  id: "vents",
  hive: true,
  title: "The Vents",
  roles: [
    { id: "tracker", name: "Tracker", icon: "🐾", blurb: "You smell where the humans crawled. Three shafts glow with their scent, numbered in the order they passed." },
    { id: "crawler", name: "Crawler", icon: "🕷️", blurb: "You can read the damper dial inside each shaft: one digit each." },
  ],
  intro: "The ventilation crawlspace. It runs over every room on the station, and the humans have been through here.",
  objective: "Follow the scent trail and open the maintenance hatch: 3 digits.",
  reveal: "The hatch drops open over a human corridor. You can hear them breathing down there.",
  hints: [
    "The Tracker sees three glowing scent marks, numbered 1, 2, 3. Each one sits on a shaft.",
    "The Crawler reads the damper digit in those three shafts, in scent order. That's the hatch code.",
  ],
  generate(rng) {
    const trail = rng.shuffle(SHAFTS).slice(0, 3);
    const dampers = {}; for (const s of SHAFTS) dampers[s] = rng.int(0, 9);
    return { trail, dampers, answer: trail.map((s) => dampers[s]).join("") };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [], panels = {};
    for (const s of SHAFTS) {
      const pos = v.trail.indexOf(s);
      decals.push(has("tracker") && pos >= 0 ? { anchor: `scent_${s}`, kind: "uv", lines: ["", String(pos + 1), ""] } : { anchor: `scent_${s}`, kind: "none" });
      decals.push({ anchor: `damper_${s}`, kind: "label", text: has("crawler") ? String(v.dampers[s]) : "", big: true });
      const lines = [];
      if (has("tracker")) lines.push(pos >= 0 ? `Scent: strong. Mark ${pos + 1}.` : "Scent: none.");
      if (has("crawler")) lines.push(`Damper: ${v.dampers[s]}`);
      panels[`shaft_${s}`] = lines.length
        ? { label: `Shaft ${s}`, kind: "text", title: `SHAFT ${s}`, text: lines.join("\n"), big: true }
        : { label: `Shaft ${s}`, kind: "locked", role: "tracker", also: "crawler", text: "For the Tracker's nose and the Crawler's eyes." };
    }
    panels.nest = { label: "Nest", kind: "text", title: "SOMEONE SLEPT HERE", text: "Torn lab coats, a staff badge (B. OKAFOR, NIGHT SHIFT), and a ring of scratch marks all pointing the same way: down, towards the humans." };
    panels.hatch = { label: "Maintenance hatch", kind: "keypad", length: 3, title: "HATCH", text: "Damper digits along the scent trail, in scent order." };
    return { decals, panels, answer: { hotspot: "hatch", kind: "digits", length: 3 } };
  },
  check: (v, input) => String(input) === v.answer,
};
