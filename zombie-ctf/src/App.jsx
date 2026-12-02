import React, { useEffect, useState } from "react";
import Player from "./game/Player";
import TutorialRoom from "./components/Tutorial/TutorialRoom";
import Register from "./pages/Register";
import Host from "./pages/Host";
import Screen from "./pages/Screen";

// Routes (hash or path both work):
//   /             the game (players join with their ticket code)
//   #tutorial     training room, no login, no server
//   #register     public sign-up page (separate from the game)
//   #host         host console: check-in, game control, live answers
//   #screen       projector / TV view
function currentRoute() {
  const h = window.location.hash.replace("#", "").split("?")[0];
  const p = window.location.pathname.replace(/^\/+|\/+$/g, "");
  const q = new URLSearchParams(window.location.search);
  if (q.has("tutorial")) return "tutorial";
  return h || p || "play";
}

export default function App() {
  const [route, setRoute] = useState(currentRoute());
  useEffect(() => {
    const on = () => setRoute(currentRoute());
    window.addEventListener("hashchange", on);
    window.addEventListener("popstate", on);
    return () => { window.removeEventListener("hashchange", on); window.removeEventListener("popstate", on); };
  }, []);
  if (route === "tutorial") return <TutorialRoom onExit={() => { window.location.hash = ""; }} />;
  if (route === "register") return <Register />;
  if (route === "host") return <Host />;
  if (route === "screen") return <Screen />;
  return <Player />;
}
