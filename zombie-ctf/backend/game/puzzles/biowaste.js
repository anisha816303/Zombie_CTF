// Hive room · Bio-waste Incinerator (the co-creator's level). Manifest has the burn order by drum colour;
// Scanner reads the tag digit on each drum. Burn code = the tags in burn order.
const COLORS = ["RED", "GREEN", "BLUE", "YELLOW", "WHITE", "BLACK"];
module.exports = {
  id: "biowaste",
  hive: true,
  title: "Bio-waste Incinerator",
  roles: [
    { id: "manifest", name: "Manifest", icon: "📋", blurb: "You hold the burn manifest: which coloured drums go into the furnace, in order." },
    { id: "scanner", name: "Scanner", icon: "📟", blurb: "You can read the hazard tag digit on every drum." },
  ],
  intro: "The incinerator where the station burned what it didn't want found. The furnace is still warm.",
  objective: "Feed the furnace the four drums on the manifest, in order: 4 digits.",
  reveal: "The furnace roars. In the glow, a half-burned roster: every new hire this week, with a tick next to each name.",
  hints: [
    "The Manifest lists four drum colours in burn order. Everyone can see the drum colours.",
    "The Scanner reads each of those drums' tag digit, in the Manifest's order.",
  ],
  generate(rng) {
    const order = rng.shuffle(COLORS).slice(0, 4);
    const tags = {}; for (const c of COLORS) tags[c] = rng.int(0, 9);
    return { order, tags, answer: order.map((c) => tags[c]).join("") };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [], panels = {};
    decals.push(has("manifest")
      ? { anchor: "manifest", kind: "board", dark: true, title: "BURN MANIFEST", lines: v.order.map((c, i) => `${i + 1}. ${c} drum`) }
      : { anchor: "manifest", kind: "smudge" });
    for (const c of COLORS) {
      decals.push({ anchor: `tag_${c}`, kind: "label", text: has("scanner") ? String(v.tags[c]) : "", big: true });
      panels[`drum_${c}`] = has("scanner")
        ? { label: `${c} drum`, kind: "text", title: `${c} DRUM`, text: `Hazard tag: ${v.tags[c]}`, big: true }
        : { label: `${c} drum`, kind: "locked", role: "scanner", text: "The tag is scorched. Only the Scanner can read it." };
    }
    panels.manifest = has("manifest")
      ? { label: "Burn manifest", kind: "table", title: "BURN ORDER", rows: v.order.map((c, i) => [String(i + 1), `${c} drum`]) }
      : { label: "Clipboard", kind: "locked", role: "manifest", text: "Water-damaged. Only the Manifest can make it out." };
    panels.chute = { label: "Disposal chute", kind: "text", title: "CHUTE 3", text: "Someone scratched a tally into the steel beside the chute. Forty-one marks. The last one is still wet." };
    panels.furnace = { label: "Furnace", kind: "keypad", length: 4, title: "INCINERATOR", text: "Drum tags in burn order." };
    return { decals, panels, answer: { hotspot: "furnace", kind: "digits", length: 4 } };
  },
  check: (v, input) => String(input) === v.answer,
};
