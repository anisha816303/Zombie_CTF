import React, { Suspense, lazy, useEffect, useState } from "react";

// Each page loads on demand, so the registration page (shared on social media) doesn't pull in three.js.
const Player = lazy(() => import("./game/Player"));
const TutorialRoom = lazy(() => import("./components/Tutorial/TutorialRoom"));
const Register = lazy(() => import("./pages/Register"));
const Host = lazy(() => import("./pages/Host"));
const Screen = lazy(() => import("./pages/Screen"));

// Routes (hash or path both work):
//   /             the game (players join with their ticket code)
//   #tutorial     training room, no login, no server
//   #howto        "How the night works" walkthrough (also reached from the training room)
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

const Loading = () => (
  <div style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", background: "#030504", color: "#8fffd9", fontFamily: "'Share Tech Mono', monospace", letterSpacing: "0.3em" }}>
    STATION 7-B…
  </div>
);

export default function App() {
  const [route, setRoute] = useState(currentRoute());
  useEffect(() => {
    const on = () => setRoute(currentRoute());
    window.addEventListener("hashchange", on);
    window.addEventListener("popstate", on);
    return () => { window.removeEventListener("hashchange", on); window.removeEventListener("popstate", on); };
  }, []);
  let page;
  if (route === "tutorial" || route === "howto") page = <TutorialRoom key={route} startManual={route === "howto"} onExit={() => { window.location.hash = ""; }} />;
  else if (route === "register") page = <Register />;
  else if (route === "host") page = <Host />;
  else if (route === "screen") page = <Screen />;
  else page = <Player />;
  return <Suspense fallback={<Loading />}>{page}</Suspense>;
}
