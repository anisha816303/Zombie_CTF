// Story text shared by phones and the projector screen.
module.exports = {
  // The opening film (zombie-ctf/film/, rendered to public/intro/). Phones play it in sync on the server clock,
  // starting `lead` seconds after the briefing begins. The briefing lines below are its text version.
  film: { src: "/intro/chrysalis.mp4", poster: "/intro/chrysalis.jpg", seconds: 95, lead: 8 },
  briefing: [
    "STATION 7-B. 23:12, station time.",
    "You were hired this week. Tonight was meant to be your induction.",
    "Last night at 01:47, someone used Dr. Evelyn Marsh's clearance to shut down the ARC-7 cold storage. ARC-7 was the only thing holding the Chrysalis vector back.",
    "The station sealed itself. Most of the staff are… changed.",
    "Marsh left recordings for whoever survived. Rebuild ARC-7 from what she hid, room by room.",
    "At 01:47 tonight the Director's override fires again. When it does, Station 7-B is sealed forever.",
    "One more thing. The vector incubates. Some of you may already carry it… and not know.",
  ],
  outbreak: {
    title: "BIOMETRIC ANOMALIES DETECTED",
    text: "The station scanners finish their sweep and flag it: the vector is already inside your group. Some of you have turned. They look like you. They talk like you. They want what you want… until the hunger starts.",
  },
  zombieWelcome:
    "Your skin is cold. Your thoughts feel… clearer. You are INFECTED. Tell no one. From the next round you leave the humans and hunt with the HIVE: your own rooms, your own puzzles. Every room the Hive clears earns bites. Open ☰ → Bio-monitor.",
  bittenText:
    "The round ends and the sting at the back of your neck finally makes sense. Somewhere in the vents, the Hive marked you. You've TURNED. Keep it secret: from the next round you hunt with them. Open ☰ → Bio-monitor.",
  curedText:
    "The scanner caught it early. A shot of ARC-7, a minute of shaking… and the hunger is gone. You're HUMAN again. Back to your team.",
  hiveIntro:
    "The vents connect every room on the station. The humans can't see you in here. Clear your rooms faster than they clear theirs: every room you clear is a bite, and a bitten human turns at the end of the round. Teams that seal their own room first are out of reach.",
  ending: {
    humans: {
      title: "OVERRIDE REVERSED",
      text: "At 01:47 the override fires… backwards. ARC-7 floods the vents. Across the station the infected collapse, gasping, and wake up as themselves. The blast doors open on a grey Bangalore dawn. You walk out together.",
    },
    zombies: {
      title: "STATION 7-B IS SEALED",
      text: "Not enough hands on the breakers. At 01:47 the blast doors drop. In the dark, the Hive takes the comms and broadcasts a calm, friendly ALL CLEAR. Rescue teams are already on their way down.",
    },
  },
  teams: [
    ["KESTREL", "#4fd1c5"], ["VIPER", "#f6ad55"], ["HALCYON", "#90cdf4"], ["RAVEN", "#b794f4"],
    ["COBALT", "#63b3ed"], ["EMBER", "#fc8181"], ["ONYX", "#cbd5e0"], ["LYNX", "#f6e05e"],
    ["TALON", "#68d391"], ["NOMAD", "#f687b3"], ["ATLAS", "#ed8936"], ["MAMBA", "#9ae6b4"],
    ["ORCA", "#81e6d9"], ["FALCON", "#fbd38d"], ["JACKAL", "#d6bcfa"], ["MANTIS", "#c6f6d5"],
  ],
  botNames: ["Arjun", "Meera", "Kabir", "Ananya", "Rohan", "Isha", "Vikram", "Tara", "Nikhil", "Zoya", "Dev", "Pooja", "Sameer", "Leela", "Aditya", "Riya", "Karan", "Sana", "Varun", "Neha"],
};
