// Round 3 · The Archives. Who opened ARC-7 cold storage at 01:47 with Marsh's token?
// Archivist: the raw door log (codes only). Clerk: badge roster + door legend. Analyst: Marsh's note (time, door, whose token).
const STAFF = [
  ["Dr. Evelyn Marsh", "Virology"], ["Director Alan Voss", "Command"], ["Dr. Ravi Menon", "Genetics"],
  ["Nurse Ines Kaur", "MedBay"], ["Tomas Reyes", "Security"], ["Mei Lin", "Systems"],
];
const DOORS = ["ARC-7 COLD STORAGE", "WING C", "MARSH QUARTERS", "SERVER CORE", "MEDBAY", "SECTOR B"];

module.exports = {
  id: "archives",
  title: "The Archives",
  roles: [
    { id: "archivist", name: "Archivist", icon: "💾", blurb: "Only you can decrypt the access log on the terminal. It lists times, door codes and badges." },
    { id: "clerk", name: "Clerk", icon: "📇", blurb: "Only you can read the staff roster: who owns which badge, and which door each code means." },
    { id: "analyst", name: "Analyst", icon: "📝", blurb: "You found Marsh's handwritten note. It says exactly what to look for." },
  ],
  intro: "The access-control archive logged every door opened that night. Somewhere in here is 01:47.",
  objective: "Find the log record of the 01:47 override and enter its record number.",
  reveal: "Marsh's badge opened two doors in the same minute. Her token was cloned, and the clone was issued from terminal DIR-01. The Director's terminal.",
  hints: [
    "The Analyst's note gives the time, the door and whose badge. The Clerk turns the door into a code and the person into a badge number.",
    "The Archivist looks for the line with that time, that door code AND that badge. Enter its REC number.",
  ],
  generate(rng) {
    const badges = rng.shuffle(Array.from({ length: 900 }, (_, i) => 100 + i)).slice(0, STAFF.length);
    const codes = rng.shuffle(["D-11", "D-14", "D-27", "D-30", "D-42", "D-56", "D-63", "D-78"]).slice(0, DOORS.length);
    const door = {}; DOORS.forEach((d, i) => (door[d] = codes[i]));
    const b = {}; STAFF.forEach(([n], i) => (b[n] = badges[i]));
    const recs = rng.shuffle(Array.from({ length: 900 }, (_, i) => 100 + i)).slice(0, 9);
    const M = b["Dr. Evelyn Marsh"];
    const raw = [
      ["01:12", door["MARSH QUARTERS"], M],
      ["01:31", door["WING C"], b["Dr. Ravi Menon"]],
      ["01:44", door["ARC-7 COLD STORAGE"], b["Tomas Reyes"]],
      ["01:47", door["ARC-7 COLD STORAGE"], M], // the override
      ["01:47", door["SERVER CORE"], M], // same minute: cloned token
      ["01:47", door["ARC-7 COLD STORAGE"], b["Director Alan Voss"]],
      ["01:47", door["MEDBAY"], b["Nurse Ines Kaur"]],
      ["01:52", door["ARC-7 COLD STORAGE"], b["Tomas Reyes"]],
      ["02:05", door["SECTOR B"], b["Mei Lin"]],
    ];
    const log = raw.map((r, i) => ({ t: r[0], door: r[1], badge: r[2], rec: recs[i] }));
    const answer = String(log[3].rec);
    const shown = [...log.slice(0, 3), ...rng.shuffle(log.slice(3, 7)), ...log.slice(7)];
    return { badges: b, door, log: shown, answer };
  },
  view(v, roles) {
    const has = (r) => roles.includes(r);
    const logLines = v.log.map((l) => `${l.t}  ${l.door}  BADGE ${l.badge}  REC ${l.rec}`);
    const roster = STAFF.map(([n, d]) => [n, d, String(v.badges[n])]);
    const legend = DOORS.map((d) => [v.door[d], d]);
    const decals = [
      has("archivist")
        ? { anchor: "accesslog", kind: "screen", title: "ACCESS LOG", lines: logLines, small: true }
        : { anchor: "accesslog", kind: "locked", role: "Archivist" },
      has("clerk")
        ? { anchor: "roster", kind: "board", dark: true, title: "STAFF · BADGES · DOORS", columns: 2,
            lines: [...roster.map((r) => `${r[0]} · ${r[2]}`), ...legend.map((l) => `${l[0]} = ${l[1]}`)] }
        : { anchor: "roster", kind: "none" },
    ];
    return {
      decals,
      panels: {
        accesslog: has("archivist")
          ? { label: "Access log", kind: "table", title: "ACCESS LOG", head: ["TIME", "DOOR", "BADGE", "REC"], rows: v.log.map((l) => [l.t, l.door, String(l.badge), String(l.rec)]) }
          : { label: "Access log", kind: "locked", role: "archivist", text: "ENCRYPTED. Archivist clearance only." },
        roster: has("clerk")
          ? { label: "Staff roster", kind: "table", title: "STAFF ROSTER", head: ["NAME", "DEPT", "BADGE"], rows: roster, extraTitle: "DOOR CODES", extra: legend }
          : { label: "Staff roster", kind: "locked", role: "clerk", text: "Faded photos and pins. The Clerk knows this board." },
        note: has("analyst")
          ? { label: "Marsh's note", kind: "note", text: "Someone used MY clearance token at 01:47.\nThe ARC-7 cold storage door.\nI was asleep in my quarters.\nFind the record. Prove it wasn't me.\n— E.M." }
          : { label: "A handwritten note", kind: "locked", role: "analyst", text: "It's addressed to the Analyst. Ask them what it says." },
        terminal: { label: "Archive terminal", kind: "keypad", length: 3, title: "RECORD LOOKUP", text: "Enter the REC number of the 01:47 override." },
      },
      answer: { hotspot: "terminal", kind: "digits", length: 3 },
    };
  },
  check: (v, input) => String(input) === v.answer,
};
