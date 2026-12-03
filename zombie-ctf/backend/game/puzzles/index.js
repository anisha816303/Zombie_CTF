// Human rooms are played one per round, in order. Hive rooms are the zombies' own chain.
const list = [require("./lab"), require("./sectorb"), require("./archives"), require("./medbay"), require("./control"), require("./core")];
const hiveList = [require("./vents"), require("./biowaste"), require("./coldstore")];
const byId = Object.fromEntries([...list, ...hiveList].map((p) => [p.id, p]));
module.exports = { list, hiveList, byId, order: list.map((p) => p.id), hive: hiveList.map((p) => p.id) };
