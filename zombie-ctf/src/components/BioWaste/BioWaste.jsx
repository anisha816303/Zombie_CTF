import React, { useState, useEffect, useRef, useCallback } from "react";
import { io } from "socket.io-client";
import "./BioWaste.css";
import API_BASE_URL from "../../config";

// ─── Typewriter hook ────────────────────────────────────────────
const useTypewriter = (text, speed = 28, active = true) => {
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!active) return;
    setDisplayed(''); setDone(false); setHidden(false);
    let i = 0;
    const t = setInterval(() => {
      setDisplayed(text.slice(0, i + 1)); i++;
      if (i >= text.length) { clearInterval(t); setDone(true); setTimeout(() => setHidden(true), 4000); }
    }, speed);
    return () => clearInterval(t);
  }, [text, active]);
  return { displayed, done, hidden };
};

// ─── Deterministic hash ─────────────────────────────────────────
const hashCode = (str) => {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) & 0x7fffffff;
  }
  return hash;
};

// ─── Puzzle generator ───────────────────────────────────────────
// Positions are % coordinates matching elements in the background image:
//   Gauges: 4 gauges in a 2x2 grid on the left wall (~20-35% x, ~35-55% y)
//   Barrels: 6 barrels in the lower area (~20-55% x, ~65-85% y)
//   Junctions: 5 valve wheels along the ceiling pipes (~15-80% x, ~8-22% y)
const GAUGE_POSITIONS = [
  { x: 22, y: 40, size: 36 },  // top-left gauge
  { x: 34, y: 40, size: 36 },  // top-right gauge
  { x: 22, y: 52, size: 36 },  // bottom-left gauge
  { x: 34, y: 52, size: 36 },  // bottom-right gauge
];

const BARREL_POSITIONS = [
  { x: 22, y: 68, size: 32 },  // row1 left
  { x: 32, y: 68, size: 32 },  // row1 center
  { x: 42, y: 68, size: 32 },  // row1 right
  { x: 22, y: 80, size: 32 },  // row2 left
  { x: 32, y: 80, size: 32 },  // row2 center
  { x: 42, y: 80, size: 32 },  // row2 right
];

const JUNCTION_POSITIONS = [
  { x: 18, y: 12, size: 34 },  // far left pipe
  { x: 35, y: 10, size: 34 },  // left-center pipe
  { x: 50, y: 14, size: 34 },  // center pipe
  { x: 65, y: 11, size: 34 },  // right-center pipe
  { x: 80, y: 15, size: 34 },  // far right pipe
];

const generatePuzzle = (roomCode) => {
  const seed = hashCode(roomCode);

  const correctGauge = seed % 4;
  const correctBarrel = (seed >> 4) % 6;
  const correctJunction = (seed >> 8) % 5;

  const pair1 = 10 + ((seed * 7) % 90);
  const pair2 = 10 + ((seed * 13) % 90);
  const pair3 = 10 + ((seed * 19) % 90);

  const gaugeSerials = [];
  for (let i = 0; i < 4; i++) {
    gaugeSerials.push(i === correctGauge
      ? String(pair1).padStart(2, '0')
      : String(10 + ((seed * (i + 3) * 17) % 90)).padStart(2, '0'));
  }

  const barrelBatches = [];
  for (let i = 0; i < 6; i++) {
    barrelBatches.push(i === correctBarrel
      ? String(pair2).padStart(2, '0')
      : String(10 + ((seed * (i + 7) * 23) % 90)).padStart(2, '0'));
  }

  const junctionValves = [];
  for (let i = 0; i < 5; i++) {
    junctionValves.push(i === correctJunction
      ? String(pair3).padStart(2, '0')
      : String(10 + ((seed * (i + 11) * 29) % 90)).padStart(2, '0'));
  }

  const accessCode = `${String(pair1).padStart(2, '0')}${String(pair2).padStart(2, '0')}${String(pair3).padStart(2, '0')}`;

  return {
    correctGauge, correctBarrel, correctJunction,
    gaugeSerials, barrelBatches, junctionValves,
    accessCode
  };
};

// ─── Main Component ─────────────────────────────────────────────
const BioWaste = ({ onBack, user, setUser }) => {
  const [puzzle, setPuzzle] = useState(null);
  const [revealedGauges, setRevealedGauges] = useState(new Set());
  const [revealedBarrels, setRevealedBarrels] = useState(new Set());
  const [revealedJunctions, setRevealedJunctions] = useState(new Set());
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [solved, setSolved] = useState(false);
  const [showCorruption, setShowCorruption] = useState(false);

  // Voting state
  const [humans, setHumans] = useState([]);
  const [myVote, setMyVote] = useState(null);
  const [voteStatus, setVoteStatus] = useState(null);
  const [voteSubmitting, setVoteSubmitting] = useState(false);

  // Long-press detection
  const longPressRef = useRef(null);

  const socketRef = useRef(null);

  // Cryptic intro — no mention of "long press" or "hold"
  const introText = 'BIO-WASTE PROCESSING — INCINERATOR CONTROL\n\nEmergency incinerators are primed for mass-burn.\nThe ARC-7 inhibitor must not be cleansed.\n\nThe facility remembers those who persist.\nSome systems only yield under sustained pressure.\nInspect. Observe. The code is in the walls.';
  const { displayed, done: twDone, hidden: twHidden } = useTypewriter(introText, 22);

  // Initialize puzzle
  useEffect(() => {
    if (user?.roomCode) setPuzzle(generatePuzzle(user.roomCode));
  }, [user?.roomCode]);

  // Socket
  useEffect(() => {
    const socket = io(API_BASE_URL);
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join-room', user.roomCode));

    socket.on('biowaste-vote-update', (data) => {
      setVoteStatus(prev => ({
        ...prev,
        votesCount: data.votes.length,
        totalZombies: data.totalZombies,
        finalized: data.finalized,
        targetName: data.targetName,
        targetId: data.targetId
      }));
    });

    return () => socket.disconnect();
  }, [user.roomCode]);

  useEffect(() => {
    if (solved && user.persona === 'zombie') fetchVoteStatus();
  }, [solved, user.persona]);

  const isFinalized = voteStatus?.finalized;

  useEffect(() => {
    if (isFinalized) {
      const t = setTimeout(() => onBack(), 4000);
      return () => clearTimeout(t);
    }
  }, [isFinalized]);

  const fetchVoteStatus = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/puzzles/biowaste-vote-status/${user.roomCode}`);
      const data = await res.json();
      if (data.success) setVoteStatus(data);
    } catch (e) { console.error('Failed to fetch vote status', e); }
  };

  // Long-press on the background to open terminal
  const startLongPress = useCallback((e) => {
    if (solved || showCodeModal || showCorruption) return;
    // Don't trigger on hotspots — they handle their own taps
    if (e.target.closest('.bw-hotspot') || e.target.closest('.bw-back-btn') || e.target.closest('.bw-code-panel')) return;

    longPressRef.current = setTimeout(() => {
      setShowCodeModal(true);
      setCodeInput('');
      setCodeError('');
    }, 800);
  }, [solved, showCodeModal, showCorruption]);

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }, []);

  // Hotspot tap handlers
  const handleGaugeTap = (idx) => setRevealedGauges(prev => new Set([...prev, idx]));
  const handleBarrelTap = (idx) => setRevealedBarrels(prev => new Set([...prev, idx]));
  const handleJunctionTap = (idx) => setRevealedJunctions(prev => new Set([...prev, idx]));

  // Code submission
  const handleCodeSubmit = async () => {
    if (!puzzle || submitting) return;
    if (codeInput.length !== 6) {
      setCodeError('CODE MUST BE 6 DIGITS');
      return;
    }

    if (codeInput === puzzle.accessCode) {
      setShowCodeModal(false);
      setShowCorruption(true);
      setSubmitting(true);

      try {
        const res = await fetch(`${API_BASE_URL}/api/puzzles/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uniqueId: user.uniqueId, puzzleId: 'bio_waste', answer: 'corrupt' })
        });
        const data = await res.json();
        if (data.success) {
          setUser(data.user);
          setTimeout(() => {
            setShowCorruption(false);
            setSolved(true);
          }, 2500);
          const hRes = await fetch(`${API_BASE_URL}/api/puzzles/humans/${user.roomCode}`);
          const hData = await hRes.json();
          if (hData.success) setHumans(hData.humans);
          fetchVoteStatus();
        } else {
          setShowCorruption(false);
          setCodeError(data.message || 'SUBMISSION REJECTED.');
          setShowCodeModal(true);
        }
      } catch {
        setShowCorruption(false);
        setCodeError('SERVER ERROR.');
        setShowCodeModal(true);
      }
      setSubmitting(false);
    } else {
      setCodeError('ACCESS DENIED — INVALID CODE');
      setCodeInput('');
    }
  };

  // Voting
  const handleVote = async (targetId) => {
    if (voteSubmitting) return;
    setVoteSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/puzzles/biowaste-vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voterId: user.uniqueId, targetId, roomCode: user.roomCode })
      });
      const data = await res.json();
      if (data.success || data.finalized) {
        setMyVote(targetId);
        setVoteStatus(prev => ({
          ...prev,
          finalized: data.finalized || false,
          targetName: data.targetName,
          votesCount: data.votesCount,
          totalZombies: data.totalZombies
        }));
      }
    } catch (e) { console.error('Vote failed', e); }
    setVoteSubmitting(false);
  };

  const foundGauge = puzzle && revealedGauges.has(puzzle.correctGauge);
  const foundBarrel = puzzle && revealedBarrels.has(puzzle.correctBarrel);
  const foundJunction = puzzle && revealedJunctions.has(puzzle.correctJunction);

  if (!puzzle) return null;

  return (
    <div
      className="biowaste-container"
      onMouseDown={startLongPress}
      onMouseUp={cancelLongPress}
      onMouseLeave={cancelLongPress}
      onTouchStart={startLongPress}
      onTouchEnd={cancelLongPress}
      onTouchCancel={cancelLongPress}
    >
      {/* Background image — the actual facility room */}
      <img
        src="/biowaste-bg.png"
        alt=""
        className="bw-room-img"
        draggable={false}
      />

      <div className="bw-scanlines" />
      <div className="bw-vignette" />

      {/* Header */}
      <div className="bw-header">
        <button className="bw-back-btn" onClick={onBack}>[ RETURN TO MAP ]</button>
        <span className="bw-title">BIO-WASTE PROC.</span>
      </div>

      {/* Typewriter — cryptic, no hints about long-press */}
      <div className={`bw-typewriter ${twHidden ? 'hidden' : ''}`}>
        <pre className="bw-tw-text">{displayed}{!twDone && <span className="bw-tw-cur">█</span>}</pre>
      </div>

      {/* ── HOTSPOT LAYER — invisible taps over the image ── */}
      {!solved && !showCorruption && (
        <div className="bw-hotspot-layer">
          {/* Gauge hotspots */}
          {GAUGE_POSITIONS.map((pos, idx) => (
            <div
              key={`g-${idx}`}
              className={`bw-hotspot ${idx === puzzle.correctGauge ? 'gauge-clue' : ''}`}
              style={{
                left: `${pos.x}%`, top: `${pos.y}%`,
                width: `${pos.size}px`, height: `${pos.size}px`,
                transform: 'translate(-50%, -50%)'
              }}
              onClick={(e) => { e.stopPropagation(); handleGaugeTap(idx); }}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {revealedGauges.has(idx) && (
                <div className="bw-hotspot-tag">SN: {puzzle.gaugeSerials[idx]}</div>
              )}
            </div>
          ))}

          {/* Barrel hotspots */}
          {BARREL_POSITIONS.map((pos, idx) => (
            <div
              key={`b-${idx}`}
              className={`bw-hotspot ${idx === puzzle.correctBarrel ? 'barrel-clue' : ''}`}
              style={{
                left: `${pos.x}%`, top: `${pos.y}%`,
                width: `${pos.size}px`, height: `${pos.size}px`,
                transform: 'translate(-50%, -50%)'
              }}
              onClick={(e) => { e.stopPropagation(); handleBarrelTap(idx); }}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {revealedBarrels.has(idx) && (
                <div className="bw-hotspot-tag">BT: {puzzle.barrelBatches[idx]}</div>
              )}
            </div>
          ))}

          {/* Junction hotspots */}
          {JUNCTION_POSITIONS.map((pos, idx) => (
            <div
              key={`j-${idx}`}
              className={`bw-hotspot ${idx === puzzle.correctJunction ? 'junction-clue' : ''}`}
              style={{
                left: `${pos.x}%`, top: `${pos.y}%`,
                width: `${pos.size}px`, height: `${pos.size}px`,
                transform: 'translate(-50%, -50%)'
              }}
              onClick={(e) => { e.stopPropagation(); handleJunctionTap(idx); }}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {revealedJunctions.has(idx) && (
                <div className="bw-hotspot-tag">V-{puzzle.junctionValves[idx]}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Discovered clues — minimal, at bottom */}
      {!solved && !showCorruption && (
        <div className="bw-clues-bar">
          <div className={`bw-clue-chip ${foundGauge ? 'found' : ''}`}>
            {foundGauge ? puzzle.gaugeSerials[puzzle.correctGauge] : '??'}
          </div>
          <div className={`bw-clue-chip ${foundBarrel ? 'found' : ''}`}>
            {foundBarrel ? puzzle.barrelBatches[puzzle.correctBarrel] : '??'}
          </div>
          <div className={`bw-clue-chip ${foundJunction ? 'found' : ''}`}>
            {foundJunction ? puzzle.junctionValves[puzzle.correctJunction] : '??'}
          </div>
        </div>
      )}

      {/* Access Code Modal */}
      {showCodeModal && (
        <div className="bw-code-overlay" onClick={() => setShowCodeModal(false)}>
          <div className="bw-code-panel" onClick={(e) => e.stopPropagation()}>
            <div className="bw-code-title">☣ INCINERATOR OVERRIDE</div>
            <div className="bw-code-sub">ENTER 6-DIGIT ACCESS CODE</div>
            <input
              className="bw-code-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="------"
              value={codeInput}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                setCodeInput(v);
                setCodeError('');
              }}
              autoFocus
            />
            <div className="bw-code-btns">
              <button className="bw-code-cancel" onClick={() => setShowCodeModal(false)}>
                CANCEL
              </button>
              <button
                className="bw-code-submit"
                onClick={handleCodeSubmit}
                disabled={submitting || codeInput.length !== 6}
              >
                ☣ OVERRIDE
              </button>
            </div>
            {codeError && <div className="bw-code-error">{codeError}</div>}
          </div>
        </div>
      )}

      {/* Corruption Animation */}
      {showCorruption && (
        <div className="bw-corrupt-overlay">
          <div className="bw-corrupt-content">
            <div className="bw-corrupt-icon">🔥</div>
            <div className="bw-corrupt-text">CORRUPTING INCINERATORS...</div>
          </div>
        </div>
      )}

      {/* Voting panel */}
      {solved && (
        <div className="bw-vote-overlay">
          <div className="bw-vote-panel">
            {isFinalized ? (
              <div>
                <h2 className="bw-vote-finalized-title">☠ TARGET SELECTED ☠</h2>
                <div className="bw-vote-finalized-name">{voteStatus.targetName}</div>
                <p className="bw-vote-finalized-sub">
                  The incinerators burn for the horde now.
                  <br />Returning to map...
                </p>
              </div>
            ) : (
              <>
                <div className="bw-vote-banner">
                  <div className="bw-vote-icon">🧟‍♂️</div>
                  <h2>HORDE COUNCIL III</h2>
                  <p>
                    The facility reeks of decay.
                    <br />Vote together to select the next operative to assimilate.
                  </p>
                </div>

                {voteStatus && (
                  <div className="bw-vote-progress">
                    <div className="bw-vote-progress-bar">
                      <div
                        className="bw-vote-progress-fill"
                        style={{ width: `${(voteStatus.votesCount / Math.max(voteStatus.totalZombies, 1)) * 100}%` }}
                      />
                    </div>
                    <div className="bw-vote-progress-label">
                      {voteStatus.votesCount} / {voteStatus.totalZombies} zombies voted
                    </div>
                  </div>
                )}

                <div className="bw-vote-list">
                  {humans.length === 0 ? (
                    <p style={{ textAlign: 'center', color: '#554' }}>No humans remaining...</p>
                  ) : (
                    humans.map(h => {
                      const voteCount = voteStatus?.tally?.[h.uniqueId] || 0;
                      const isMyVote = myVote === h.uniqueId;
                      return (
                        <button
                          key={h.uniqueId}
                          className={`bw-vote-btn ${isMyVote ? 'voted' : ''}`}
                          onClick={() => handleVote(h.uniqueId)}
                          disabled={voteSubmitting}
                        >
                          <span>
                            {isMyVote && <span className="bw-vote-check">✓ </span>}
                            {h.name}
                          </span>
                          {voteCount > 0 && (
                            <span className="bw-vote-count">{voteCount} vote{voteCount !== 1 ? 's' : ''}</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {myVote && (
                  <div className="bw-vote-waiting">
                    Waiting for all zombies to vote...
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BioWaste;
