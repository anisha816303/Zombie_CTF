// Persistence: MongoDB when MONGO_URI is set, otherwise a local JSON file (for offline testing).
// Two things are stored: registrations (tickets) and one snapshot of the live game state.
const fs = require("fs");
const path = require("path");

let mode = "file";
let Reg, State;
// STORE_FILE lets a second local server (e.g. the simulator) keep its own file instead of fighting over this one.
const FILE = process.env.STORE_FILE ? path.resolve(process.env.STORE_FILE) : path.join(__dirname, "..", ".data", "store.json");
let fileData = { registrations: {}, state: null };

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
      createdAt: { type: Date, default: Date.now },
    });
    const stateSchema = new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed, updatedAt: Date }, { minimize: false });
    Reg = mongoose.models.Registration || mongoose.model("Registration", regSchema);
    State = mongoose.models.GameState || mongoose.model("GameState", stateSchema);
    mode = "mongo";
  } else {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    if (fs.existsSync(FILE)) fileData = JSON.parse(fs.readFileSync(FILE, "utf8"));
    mode = "file";
  }
  console.log(`[store] using ${mode}${mode === "file" ? " (" + FILE + ")" : ""}`);
}

let writeTimer = null;
function flushFile() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => fs.writeFile(FILE, JSON.stringify(fileData), () => {}), 200);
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

module.exports = { init, loadRegistrations, saveRegistration, deleteRegistration, loadState, saveState, mode: () => mode };
