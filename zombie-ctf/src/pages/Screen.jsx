import React, { useEffect, useState } from "react";
import { getSocket, useNow, fmtLeft, stationClock } from "../game/net";
import WakeNote from "../game/WakeNote";
import { getLayout } from "../game/layouts";
import "./screen.css";
import IntroFilm from "../game/IntroFilm";

// Projector / TV view. Public: shows nothing secret (no names of zombies until the end).
export default function Screen() {
  const [v, setV] = useState(null);
  const now = useNow(500);
  useEffect(() => {
    const s = getSocket();
    const on = (d) => setV(d);
    const hello = () => s.emit("screen");
    s.on("screen", on);
    s.on("connect", hello);
    if (s.connected) hello();
    return () => { s.off("screen", on); s.off("connect", hello); };
  }, []);
  if (!v) return <div className="scr"><div className="scr-center">Connecting…<WakeNote /></div></div>;
  const bg = v.phase !== "ended" && v.roomId && getLayout(v.roomId) ? `/rooms/${v.roomId}/main.jpg` : null;
  const solved = v.teams?.filter((t) => t.stage === "solved").length || 0;

  return (
    <div className={`scr ph-${v.phase} ${v.phase === "ended" ? "res-" + v.ended?.result : ""}`}>
      {bg && <div className="scr-bg" style={{ backgroundImage: `url(${bg})` }} />}
      <header className="scr-head">
        <span className="scr-clock">{stationClock(v.clockStart, now, v.phase)}</span>
        <span>STATION 7-B</span>
        {v.outbreak && <span className="scr-anom">☣ {v.anomalies} ANOMAL{v.anomalies === 1 ? "Y" : "IES"}{v.contained ? ` · ${v.contained} CONTAINED` : ""}</span>}
        <span className="scr-cure">ARC-7 {v.cure}%</span>
      </header>

      {v.phase === "lobby" && (
        <div className="scr-center">
          <div className="scr-title">ZOMBIE CTF</div>
          <div className="scr-sub">Project Chrysalis</div>
          <div className="scr-count">{v.playerCount} on the station</div>
          <div className="scr-names">{v.lobby?.names.slice(-40).map((n) => <span key={n}>{n}</span>)}</div>
          <div className="scr-hint">Join on your phone with your ticket code · try the Training Room while you wait</div>
        </div>
      )}

      {v.phase === "briefing" && <ScreenBriefing v={v} now={now} />}

      {v.phase === "round" && (
        <div className="scr-round">
          <div className="scr-k">Round {v.round} of {v.totalRounds}</div>
          <div className="scr-title">{v.roomTitle}</div>
          <p className="scr-intro">{v.intro}</p>
          <div className="scr-timer">{fmtLeft(v.phaseEndsAt - now)}</div>
          <div className="scr-teams">
            {v.teams.map((t) => (
              <div key={t.id} className={`scr-team st-${t.stage}`} style={{ borderColor: t.color }}>
                <span style={{ color: t.color }}>{t.name}</span>
                <span className="scr-stage">{t.stage === "keys" ? "🔑 finding keys" : t.stage === "solved" ? "✓ cleared" : t.stage === "hold" ? "⚡ breakers" : "🔍 in the room"}</span>
              </div>
            ))}
          </div>
          {v.hiveActivity && (
            <div className="scr-hive">☣ HIVE ACTIVITY IN THE VENTS · {v.hiveActivity.roundSolves} hunt{v.hiveActivity.roundSolves === 1 ? "" : "s"} this round{v.hiveActivity.marked ? ` · ${v.hiveActivity.marked} survivor${v.hiveActivity.marked === 1 ? "" : "s"} marked` : ""}</div>
          )}
          <div className="scr-foot">{solved}/{v.teams.length} teams cleared{v.outbreak ? " · cleared teams are sealed from the Hive" : " · Help other teams with the method, not the answer"}</div>
        </div>
      )}

      {v.phase === "intermission" && (
        <div className="scr-center">
          {v.outbreakNews ? (
            <>
              <div className="scr-alert">☣ {v.outbreakNews.title}</div>
              <p className="scr-story">{v.outbreakNews.text}</p>
            </>
          ) : (
            <>
              <div className="scr-k">Round {v.round} complete</div>
              <p className="scr-story">{v.reveal}</p>
            </>
          )}
          {v.vote && !v.vote.result && (
            <div className="scr-vote">
              <div className="scr-alert small">QUARANTINE VOTE · {fmtLeft(v.vote.endsAt - now)}</div>
              <div>{v.vote.count} votes cast. Vote on your phone.</div>
            </div>
          )}
          {v.vote?.result && (
            <div className={`scr-vote ${v.vote.result.infected ? "inf" : ""}`}>
              <div className="scr-k">Scan result</div>
              <div className="scr-big">{v.vote.result.text}</div>
            </div>
          )}
          <div className="scr-next">Next: {v.nextRoom}</div>
        </div>
      )}

      {v.phase === "finale" && (
        <div className="scr-center">
          <div className="scr-alert">01:47 · THE REVERSAL</div>
          <div className="scr-title">HOLD THE BREAKER</div>
          <div className="scr-hold"><b>{v.finale.holding}</b> / {v.finale.required}</div>
          <div className="scr-bar"><span style={{ transform: `scaleX(${Math.min(1, v.finale.holding / v.finale.required)})` }} /></div>
          <p className="scr-story">Every survivor holds at once. ARC-7 synthesis {Math.round(v.finale.rate * 100)}% → {v.finale.required} of {v.finale.active} needed. {fmtLeft(v.phaseEndsAt - now)} left.</p>
          {v.finale.allHands && <div className="scr-alert small">THE HIVE IS EVERYWHERE · EVERY SURVIVOR MUST HOLD</div>}
          {v.finale.okSince && <div className="scr-ok">STABILISING…</div>}
        </div>
      )}

      {v.phase === "ended" && (
        <div className="scr-center">
          <div className="scr-k">{v.ended.result === "humans" ? "HUMANS WIN" : "THE HIVE WINS"}</div>
          <div className="scr-title">{v.ended.title}</div>
          <p className="scr-story">{v.ended.text}</p>
          <div className="scr-k" style={{ marginTop: 30 }}>The infected were</div>
          <div className="scr-names z">{v.ended.zombies.map((z) => <span key={z.name}>{z.zero ? "☣☣ " : "☣ "}{z.name}</span>)}</div>
        </div>
      )}

      {v.feed?.length > 0 && v.phase === "round" && (
        <div className="scr-feed">{v.feed.slice(0, 4).map((f, i) => <div key={i}>{f}</div>)}</div>
      )}
    </div>
  );
}

// The projector plays the film in sync with the phones (click once for sound), then the text lines
function ScreenBriefing({ v, now }) {
  const [out, setOut] = useState(false);
  const f = v.film;
  if (f && !out && (now - v.phaseStartedAt) / 1000 - f.lead < f.seconds) return <IntroFilm film={f} startedAt={v.phaseStartedAt} big onExit={() => setOut(true)} />;
  return <Briefing lines={v.briefing} />;
}

function Briefing({ lines }) {
  const [n, setN] = useState(1);
  useEffect(() => {
    if (n >= lines.length) return;
    const t = setTimeout(() => setN(n + 1), 5200);
    return () => clearTimeout(t);
  }, [n, lines.length]);
  return (
    <div className="scr-center scr-brief">
      {lines.slice(0, n).map((l, i) => <p key={i} className={i === n - 1 ? "now" : ""}>{l}</p>)}
    </div>
  );
}
