# SPEC: Project Chrysalis opening film ("the hijacked induction tape")

GOAL:    In under 90 s every player knows the premise (Station 7-B, 01:47, ARC-7, the vector, room by room,
         the override, someone may already be infected) and the one rule of the night (no door opens for
         one team, so talk to strangers), laughs once, and looks up from the phone at the people around them.
OUTPUT:  HyperFrames, 1080 x 1920 (portrait: players only use phones), 30 fps. Shipped as
         public/intro/chrysalis.mp4 at 720 x 1280, H.264 + AAC, about 10 MB.
TIME:    ~88 s x 30 = ~2640 frames. The voice is the clock (film/voice_words.json word times).

LOOK:    Two worlds, one per medium.
         TAPE (the induction video): ground #F2F7F6 with 3% VHS noise, ink #0B3B3A, teal #12A39A bars,
           Poppins 700 for titles (96-120 px), 1990s ident: the Chrysalis mark (a cocoon in a ring) rotating in.
           The medium moves: tracking wobble, a 2-4 px chroma split, scanlines at 18% opacity, a PLAY counter.
         STATION (Marsh's message): the game's own Blender rooms, cold teal and emergency red; grade with
           crushed blacks, 6% grain, 14% vignette. Ink #D9FFF2 (the game's --g-fg), accent #FF4B3A (--g-red)
           only on the one word that matters (01:47, SEALED, FOREVER, the infected line). Display face
           League Gothic (hero words at 300-520 px), captions Inter 700 at 50 px, max 2 lines, centred low
           at y 1380-1560 with a 0.6 black shadow band. Mono (IBM Plex Mono 500, 34 px) only for the
           station log, which is diegetic.
OBJECTS: the induction tape (VHS frame, counter, tracking band); the pods with hands on the frost; the
         CONTAINMENT BREACH wall; the DECON GATE; the ward walker; the six rooms (real panoramas);
         a 4-digit door code that splits into the game's real team chips (KESTREL, VIPER, HALCYON, RAVEN in
         their game colours); a web of first names; a red station clock rolling 23:12 → 01:47; a blast door.
MOTION:  camera moves are in the footage (Blender, sine in-out). 2D: arrivals expo.out 0.5-0.8 s; slams
         power4.in 0.18 s then a 2-frame shake of 18 px; exits 0.2 s blur-out; titles land and hold still.
SHOTS:   (seconds)
  0.0-11.9  TAPE: ident, "Welcome to Station 7-B" title, a smiling slideshow of the induction, counter running.
 11.9-15.0  TEAR: picture rips sideways, red PRIORITY OVERRIDE, clearance MARSH, E. Sub boom. Black, a click.
 15.0-22.5  lab_tanks: "If you're seeing this, you're the new night shift. I'm so sorry…"
 22.5-29.5  cold_sign: "Last night at 01:47…" + typed station log (ARC-7 COLD STORAGE OFFLINE · AUTH MARSH, E.)
 29.5-34.0  lab_breach: "ARC-7 was the only thing holding the Chrysalis vector back."
 34.0-37.0  sector_gate: "The station sealed itself." door slam on "sealed".
 37.0-42.5  med_ward: "Most of the staff are… changed." snarl after "changed".
 42.5-49.0  ROOMS: six panorama strips light up one by one. "Room by room, you can rebuild it."
 49.0-55.5  CODE: 4 7 1 9 splits into four team chips. "No door opens for one team."
 55.5-61.0  WEB: first names join into a web. "Talk to each other. Especially the strangers."
 61.0-66.0  core_pillar + clock 23:12 rolls to 01:47. "the Director's override fires again."
 66.0-69.5  "sealed. Forever." blast door slams to black on FOREVER.
 69.5-76.5  black, "One more thing." → cold_pod push to the hands on the glass. "…and not know."
 76.5-78.3  TAPE snaps back, warped: "Enjoy your induction!"
 78.3-88.0  PROJECT CHRYSALIS title hit, then STAY HUMAN, then "Look up. Find your team."
BANNED:  dark void with small floating text (every station frame is footage or a full-bleed object);
         glow orbs and particles; purple/blue gradients; glass cards; everything fading and sliding up;
         titles that drift after landing; corner HUD decoration (the VHS OSD is the tape's own medium only);
         the logo docked in a corner; captions that repeat a big title on screen at the same time.
QA:      1.5 (ident), 8 (tape title), 13 (tear), 25 (log on pods), 38.5 (ward), 45 (rooms), 52 (split code),
         58 (web), 64 (clock 01:47), 68.6 (black FOREVER), 74 (hands), 77 (tape back), 81 (title), 86 (end).
