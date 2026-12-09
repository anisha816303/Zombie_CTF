// Host login. The host password is never stored or sent anywhere in plain text:
//   - the database keeps only a salted scrypt hash (set it with scripts/set-host-password.js)
//   - logging in returns a signed token that expires after 12 hours
//   - changing the password invalidates every token at once (the hash is part of the signing key)
// Local testing with the file store (no password in the store yet) falls back to HOST_KEY or "chrysalis".
// With MongoDB there is NO fallback: until the password is set, nobody can open the host console.
const crypto = require("crypto");
const store = require("./store");

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const TOKEN_HOURS = 12;

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64, SCRYPT).toString("hex");
  return { salt, hash, algo: "scrypt", N: SCRYPT.N, updatedAt: new Date().toISOString() };
}

async function record() {
  const rec = await store.loadSecret("hostPassword");
  if (rec && rec.hash && rec.salt) return rec;
  if (store.mode() === "file") {
    const pw = process.env.HOST_KEY || "chrysalis";
    return { fallback: true, ...hashPassword(pw, "local-fallback") };
  }
  return null;
}

async function checkPassword(password) {
  const rec = await record();
  if (!rec) return { error: "No host password is set yet. Run the setup script (see DEPLOY.md, “Host password”)." };
  const got = crypto.scryptSync(String(password || ""), rec.salt, 64, SCRYPT);
  const want = Buffer.from(rec.hash, "hex");
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return { error: "Wrong password" };
  return { ok: true, rec };
}

const sign = (rec, exp) => crypto.createHmac("sha256", `${rec.salt}:${rec.hash}`).update(`host:${exp}`).digest("hex");

async function issueToken(rec) {
  const exp = Date.now() + TOKEN_HOURS * 3600e3;
  return `${exp}.${sign(rec, exp)}`;
}

async function verifyToken(token) {
  const [expS, sig] = String(token || "").split(".");
  const exp = Number(expS);
  if (!exp || !sig || exp < Date.now()) return false;
  const rec = await record();
  if (!rec) return false;
  const want = Buffer.from(sign(rec, exp), "hex");
  const got = Buffer.from(sig, "hex");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// failed-login limiter: 8 wrong passwords per 15 minutes per IP
const fails = new Map();
// plus a global cap of 60 wrong passwords per 15 minutes from everyone together
let allFails = [];
function limited(ip) {
  const list = (fails.get(ip) || []).filter((t) => Date.now() - t < 15 * 60e3);
  fails.set(ip, list);
  allFails = allFails.filter((t) => Date.now() - t < 15 * 60e3);
  return list.length >= 8 || allFails.length >= 60;
}
function noteFail(ip) { fails.set(ip, [...(fails.get(ip) || []), Date.now()]); allFails.push(Date.now()); }

module.exports = { hashPassword, checkPassword, issueToken, verifyToken, limited, noteFail };
