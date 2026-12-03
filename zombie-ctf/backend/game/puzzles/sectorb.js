// Round 2 · Sector B decon gate. UV Scout: purge order. Engineer: valve tags. Inspector: gauge corrections.
const HAZ = ["BIO", "RAD", "CHEM", "GAS", "ACID", "FIRE"];
module.exports = {
  id: "sectorb",
  title: "Sector B · Decontamination",
  roles: [
    { id: "uv", name: "UV Scout", icon: "🔦", blurb: "Your torch shows UV writing nobody else can see. Search the walls." },
    { id: "engineer", name: "Engineer", icon: "🔧", blurb: "You can read the number tag beside each valve." },
    { id: "inspector", name: "Inspector", icon: "🩺", blurb: "You can read the pressure gauges. Each one is a correction: −2 to +2." },
  ],
  intro: "The decontamination gate out of the Chrysalis wing is stuck in purge mode. Six valves, one right order.",
  objective: "Open the decon gate: 4 digits, one per valve, in purge order.",
  reveal: "The gate grinds open onto the production floor. Sector B was making Chrysalis by the tonne. This was never a lab accident. Someone was manufacturing it.",
  hints: [
    "The UV Scout's wall gives four hazards in purge order. Each hazard is a valve (its name is on the yellow sign).",
    "Digit = valve tag + gauge correction, wrapping past 9 (tag 9, gauge +2 → 1; tag 0, gauge −1 → 9).",
  ],
  generate(rng) {
    const order = rng.shuffle(HAZ).slice(0, 4);
    const tags = {}, gauges = {};
    for (const h of HAZ) { tags[h] = rng.int(0, 9); gauges[h] = rng.int(-2, 2); }
    const answer = order.map((h) => (tags[h] + gauges[h] + 10) % 10).join("");
    return { order, tags, gauges, answer };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const decals = [];
    decals.push(has("uv")
      ? { anchor: "uvwall", kind: "uv", lines: ["PURGE ORDER", v.order.join("  ▸  "), "— they were inside the vents. E.M."] }
      : { anchor: "uvwall", kind: "none" });
    for (const h of HAZ) {
      decals.push({ anchor: `tag_${h}`, kind: "label", text: has("engineer") ? String(v.tags[h]) : "" , big: true });
      decals.push({ anchor: `gauge_${h}`, kind: "gauge", value: has("inspector") ? v.gauges[h] : null });
    }
    const panels = {
      uvwall: has("uv")
        ? { label: "UV writing", kind: "text", title: "UV · PURGE ORDER", text: v.order.join("  ▸  "), big: true }
        : { label: "Bare wall", kind: "locked", role: "uv", text: "Something's written here, but only under UV." },
      locker: { label: "Locker B-14", kind: "text", title: "LOCKER B-14", text: "A spare hazmat hood, a cold cup of chai, and a phone with 23 missed calls from “Amma”. The last message: “Shift change is late. Something is wrong with the volunteers.”" },
      gate: { label: "Decon gate", kind: "keypad", length: 4, title: "GATE PROTOCOL", text: "For each hazard in purge order: valve tag + gauge correction (wrap past 9). Enter 4 digits." },
    };
    for (const h of HAZ) {
      const lines = [];
      if (has("engineer")) lines.push(`Tag: ${v.tags[h]}`);
      if (has("inspector")) lines.push(`Gauge: ${v.gauges[h] > 0 ? "+" : ""}${v.gauges[h]}`);
      panels[`valve_${h}`] = lines.length
        ? { label: `${h} valve`, kind: "text", title: `${h} VALVE`, text: lines.join("\n"), big: true }
        : { label: `${h} valve`, kind: "locked", role: "engineer", also: "inspector", text: "The tag and gauge are for the Engineer and the Inspector." };
    }
    return { decals, panels, answer: { hotspot: "gate", kind: "digits", length: 4 } };
  },
  check: (v, input) => String(input) === v.answer,
};
