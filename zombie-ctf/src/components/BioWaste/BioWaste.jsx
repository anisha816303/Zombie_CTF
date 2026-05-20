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
      if (i >= text.length) { clearInterval(t); setDone(true); setTimeout(() => setHidden(true), 3000); }
    }, speed);
    return () => clearInterval(t);
  }, [text, active]);
  return { displayed, done, hidden };
};

// ─── Deterministic hash from room code ──────────────────────────
const hashCode = (str) => {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) & 0x7fffffff;
  }
  return hash;
};

// Generate puzzle data deterministically from room code
const generatePuzzle = (roomCode) => {
  const seed = hashCode(roomCode);

  // Correct gauge (0-3), barrel (0-5), junction (0-4)
  const correctGauge = seed % 4;
  const correctBarrel = (seed >> 4) % 6;
  const correctJunction = (seed >> 8) % 5;

  // Generate the 6-digit access code as 3 pairs
  const pair1 = 10 + ((seed * 7) % 90);       // 10-99
  const pair2 = 10 + ((seed * 13) % 90);      // 10-99
  const pair3 = 10 + ((seed * 19) % 90);      // 10-99

  // Generate decoy numbers for each element
  const gaugeSerials = [];
  for (let i = 0; i < 4; i++) {
    if (i === correctGauge) {
      gaugeSerials.push(String(pair1).padStart(2, '0'));
    } else {
      gaugeSerials.push(String(10 + ((seed * (i + 3) * 17) % 90)).padStart(2, '0'));
    }
  }

  const barrelBatches = [];
  for (let i = 0; i < 6; i++) {
    if (i === correctBarrel) {
      barrelBatches.push(String(pair2).padStart(2, '0'));
    } else {
      barrelBatches.push(String(10 + ((seed * (i + 7) * 23) % 90)).padStart(2, '0'));
    }
  }

  const junctionValves = [];
  for (let i = 0; i < 5; i++) {
    if (i === correctJunction) {
      junctionValves.push(String(pair3).padStart(2, '0'));
    } else {
      junctionValves.push(String(10 + ((seed * (i + 11) * 29) % 90)).padStart(2, '0'));
    }
  }

  const accessCode = `${String(pair1).padStart(2, '0')}${String(pair2).padStart(2, '0')}${String(pair3).padStart(2, '0')}`;

  return {
    correctGauge, correctBarrel, correctJunction,
    gaugeSerials, barrelBatches, junctionValves,
    accessCode
  };
};

const GAUGE_NAMES = ['PSI-A', 'PSI-B', 'PSI-C', 'PSI-D'];
const BARREL_IDS = ['BW-01', 'BW-02', 'BW-03', 'BW-04', 'BW-05', 'BW-06'];
const JUNCTION_IDS = ['J-α', 'J-β', 'J-γ', 'J-δ', 'J-ε'];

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
  const [longPressActive, setLongPressActive] = useState(false);

  const socketRef = useRef(null);

  const introText = 'BIO-WASTE PROCESSING — INCINERATOR CONTROL\n\nEmergency incinerators are online.\nThe ARC-7 inhibitor is queued for mass-burn.\n\nCorrupt the system. Find the override code hidden\nin the facility controls. Long-press to enter it.';
  const { displayed, done: twDone, hidden: twHidden } = useTypewriter(introText, 22);

  // Initialize puzzle from room code
  useEffect(() => {
    if (user?.roomCode) {
      setPuzzle(generatePuzzle(user.roomCode));
    }
  }, [user?.roomCode]);

  // Socket connection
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

  // Fetch vote status when solved
  useEffect(() => {
    if (solved && user.persona === 'zombie') fetchVoteStatus();
  }, [solved, user.persona]);

  const isFinalized = voteStatus?.finalized;

  // Auto-navigate back to map when vote is finalized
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

  // Long-press handlers
  const startLongPress = useCallback((e) => {
    if (solved || showCodeModal) return;
    // Don't trigger long-press on interactive elements
    if (e.target.closest('.bw-gauge, .bw-barrel, .bw-junction')) return;

    longPressRef.current = setTimeout(() => {
      setLongPressActive(true);
      setShowCodeModal(true);
      setCodeInput('');
      setCodeError('');
    }, 800);
  }, [solved, showCodeModal]);

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
    setLongPressActive(false);
  }, []);

  // Element click handlers
  const handleGaugeTap = (idx) => {
    setRevealedGauges(prev => new Set([...prev, idx]));
  };

  const handleBarrelTap = (idx) => {
    setRevealedBarrels(prev => new Set([...prev, idx]));
  };

  const handleJunctionTap = (idx) => {
    setRevealedJunctions(prev => new Set([...prev, idx]));
  };

  // Code submission
  const handleCodeSubmit = async () => {
    if (!puzzle || submitting) return;
    if (codeInput.length !== 6) {
      setCodeError('CODE MUST BE 6 DIGITS');
      return;
    }

    if (codeInput === puzzle.accessCode) {
      // Correct!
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
          // Fetch humans for voting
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

  // Clue tracking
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
      <div className="bw-scanlines" />

      {/* Ambient rust */}
      <div className="bw-rust-corner top-right" />
      <div className="bw-rust-corner bottom-left" />
      <div className="bw-pipe-deco horizontal" />
      <div className="bw-pipe-deco vertical" />

      {/* Header */}
      <div className="bw-header">
        <button className="bw-back-btn" onClick={onBack}>[ RETURN TO MAP ]</button>
        <span className="bw-title">BIO-WASTE PROCESSING</span>
      </div>

      {/* Typewriter intro */}
      <div className={`bw-typewriter ${twHidden ? 'hidden' : ''}`}>
        <pre className="bw-tw-text">{displayed}{!twDone && <span className="bw-tw-cur">█</span>}</pre>
      </div>

      {/* Facility Room */}
      {!solved && !showCorruption && (
        <div className="bw-facility">
          {/* Pressure Gauges */}
          <div className="bw-section-label">▸ PRESSURE MONITORING</div>
          <div className="bw-gauges">
            {GAUGE_NAMES.map((name, idx) => (
              <div
                key={idx}
                className={`bw-gauge ${idx === puzzle.correctGauge ? 'is-clue' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleGaugeTap(idx); }}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="bw-gauge-face">
                  <div className="bw-gauge-needle" />
                  <div className="bw-gauge-dot" />
                </div>
                <div className="bw-gauge-label">{name}</div>
                {revealedGauges.has(idx) && (
                  <div className="bw-gauge-serial">SN: {puzzle.gaugeSerials[idx]}</div>
                )}
              </div>
            ))}
          </div>

          {/* Bio-Hazard Barrels */}
          <div className="bw-section-label">▸ CONTAINMENT DRUMS</div>
          <div className="bw-barrels">
            {BARREL_IDS.map((id, idx) => (
              <div
                key={idx}
                className={`bw-barrel ${idx === puzzle.correctBarrel ? 'is-clue' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleBarrelTap(idx); }}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="bw-barrel-icon">☢️</div>
                <div className="bw-barrel-id">{id}</div>
                {revealedBarrels.has(idx) && (
                  <div className="bw-barrel-batch">BATCH: {puzzle.barrelBatches[idx]}</div>
                )}
              </div>
            ))}
          </div>

          {/* Pipe Junctions */}
          <div className="bw-section-label">▸ PIPE NETWORK</div>
          <div className="bw-pipes">
            {JUNCTION_IDS.map((id, idx) => (
              <div
                key={idx}
                className={`bw-junction ${idx === puzzle.correctJunction ? 'is-clue' : ''}`}
                onClick={(e) => { e.stopPropagation(); handleJunctionTap(idx); }}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="bw-junction-inner" />
                {revealedJunctions.has(idx) ? (
                  <div className="bw-junction-valve">V-{puzzle.junctionValves[idx]}</div>
                ) : (
                  <div className="bw-junction-label">{id}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Discovered clues bar */}
      {!solved && !showCorruption && (
        <div className="bw-clues-bar">
          <div className={`bw-clue-chip ${foundGauge ? 'found' : ''}`}>
            {foundGauge ? `GAUGE: ${puzzle.gaugeSerials[puzzle.correctGauge]}` : 'GAUGE: ??'}
          </div>
          <div className={`bw-clue-chip ${foundBarrel ? 'found' : ''}`}>
            {foundBarrel ? `BATCH: ${puzzle.barrelBatches[puzzle.correctBarrel]}` : 'BATCH: ??'}
          </div>
          <div className={`bw-clue-chip ${foundJunction ? 'found' : ''}`}>
            {foundJunction ? `VALVE: ${puzzle.junctionValves[puzzle.correctJunction]}` : 'VALVE: ??'}
          </div>
        </div>
      )}

      {/* Long-press hint */}
      {!solved && !showCorruption && !showCodeModal && (
        <div className="bw-longpress-hint">
          <div className="bw-hint-text">HOLD TO ACCESS TERMINAL</div>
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
                ☣ SUBMIT CODE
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

      {/* Voting panel — after puzzle solved */}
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
                    <p style={{ textAlign: 'center', color: '#665' }}>No humans remaining...</p>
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
