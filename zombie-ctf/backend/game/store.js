// Persistence: MongoDB when MONGO_URI is set, otherwise a local JSON file (for offline testing).
// Two things are stored: registrations (tickets) and one snapshot of the live game state.
const fs = require("fs");
const path = require("path");

let mode = "file";
let Reg, State, Ev, Secret;
// STORE_FILE lets a second local server (e.g. the simulator) keep its own file instead of fighting over this one.
const FILE = process.env.STORE_FILE ? path.resolve(process.env.STORE_FILE) : path.join(__dirname, "..", ".data", "store.json");
let fileData = { registrations: {}, events: {}, secrets: {}, state: null };

async function init() {
  const useMongo = process.env.MONGO_URI && process.env.STORE !== "file" && !process.argv.includes("--file-store");
  if (useMongo) {
    const mongoose = require("mongoose");
    await mongoose.connect(process.env.MONGO_URI);
    const regSchema = new mongoose.Schema({
      ticket: { type: String, unique: true, index: true },
      name: String,
      phone: String,
      paid: { type: Boolean, default: false },
      paidAt: Date,
      walkIn: Boolean,
      eventId: { type: String, index: true },
      createdAt: { type: Date, default: Date.now },
    });
    const stateSchema = new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed, updatedAt: Date }, { minimize: false });
    const evSchema = new mongoose.Schema({
      id: { type: String, unique: true, index: true },
      title: String,
      date: String, // YYYY-MM-DD (India time)
      phoneRequired: { type: Boolean, default: true },
      open: { type: Boolean, default: true },
      createdAt: { type: Date, default: Date.now },
    });
    const secretSchema = new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed, updatedAt: Date }, { minimize: false });
    Ev = mongoose.models.Event || mongoose.model("Event", evSchema);
    Secret = mongoose.models.Secret || mongoose.model("Secret", secretSchema);
    Reg = mongoose.models.Registration || mongoose.model("Registration", regSchema);
    State = mongoose.models.GameState || mongoose.model("GameState", stateSchema);
    mode = "mongo";
  } else {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    if (fs.existsSync(FILE)) fileData = { ...fileData, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
    fileData.events = fileData.events || {};
    fileData.secrets = fileData.secrets || {};
    mode = "file";
  }
  console.log(`[store] using ${mode}${mode === "file" ? " (" + FILE + ")" : ""}`);
}

let writeTimer = null;
function flushFile() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    // keep a password set by the setup script while this server was running
    try { const disk = JSON.parse(fs.readFileSync(FILE, "utf8")); fileData.secrets = { ...fileData.secrets, ...(disk.secrets || {}) }; } catch { /* no file yet */ }
    fs.writeFile(FILE, JSON.stringify(fileData), () => {});
  }, 200);
}

async function loadRegistrations() {
  if (mode === "mongo") return (await Reg.find({}).lean()).map(({ _id, __v, ...r }) => r);
  return Object.values(fileData.registrations);
}
async function saveRegistration(r) {
  if (mode === "mongo") return Reg.updateOne({ ticket: r.ticket }, { $set: r }, { upsert: true });
  fileData.registrations[r.ticket] = r;
  flushFile();
}
async function deleteRegistration(ticket) {
  if (mode === "mongo") return Reg.deleteOne({ ticket });
  delete fileData.registrations[ticket];
  flushFile();
}
async function loadState() {
  if (mode === "mongo") {
    const d = await State.findById("current").lean();
    return d ? d.data : null;
  }
  return fileData.state;
}
async function saveState(data) {
  if (mode === "mongo") return State.updateOne({ _id: "current" }, { $set: { data, updatedAt: new Date() } }, { upsert: true });
  fileData.state = data;
  flushFile();
}

async function loadEvents() {
  if (mode === "mongo") return (await Ev.find({}).lean()).map(({ _id, __v, ...e }) => e);
  return Object.values(fileData.events);
}
async function saveEvent(e) {
  if (mode === "mongo") return Ev.updateOne({ id: e.id }, { $set: e }, { upsert: true });
  fileData.events[e.id] = e;
  flushFile();
}
async function deleteEvent(id) {
  if (mode === "mongo") return Ev.deleteOne({ id });
  delete fileData.events[id];
  flushFile();
}
// secrets (the host password hash). Read fresh every time so a password change applies without a restart.
async function loadSecret(id) {
  if (mode === "mongo") { const d = await Secret.findById(id).lean(); return d ? d.data : null; }
  if (fs.existsSync(FILE)) { try { const disk = JSON.parse(fs.readFileSync(FILE, "utf8")); if (disk.secrets?.[id]) fileData.secrets[id] = disk.secrets[id]; } catch { /* keep memory copy */ } }
  return fileData.secrets[id] || null;
}
async function saveSecret(id, data) {
  if (mode === "mongo") return Secret.updateOne({ _id: id }, { $set: { data, updatedAt: new Date() } }, { upsert: true });
  fileData.secrets[id] = data;
  fs.writeFileSync(FILE, JSON.stringify(fileData));
}

module.exports = { loadEvents, saveEvent, deleteEvent, loadSecret, saveSecret, init, loadRegistrations, saveRegistration, deleteRegistration, loadState, saveState, mode: () => mode };
