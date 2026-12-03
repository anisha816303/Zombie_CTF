import React, { useEffect, useState } from "react";
import { MISCONFIGURED } from "../config";

// Free hosting naps: if connecting takes more than a few seconds, say why instead of spinning silently.
export default function WakeNote({ after = 5000 }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), after); return () => clearTimeout(t); }, [after]);
  if (MISCONFIGURED) return <p className="wake-note bad">This site was built without the game server address (VITE_API_URL). The organiser needs to set it on Cloudflare Pages and redeploy.</p>;
  return slow ? <p className="wake-note">The station server is waking up. The first visit after a quiet spell can take up to a minute. Keep this page open.</p> : null;
}
