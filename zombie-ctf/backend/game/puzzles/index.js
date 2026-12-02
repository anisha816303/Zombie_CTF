const list = [require("./lab"), require("./sectorb"), require("./archives"), require("./medbay"), require("./control"), require("./core")];
const byId = Object.fromEntries(list.map((p) => [p.id, p]));
module.exports = { list, byId, order: list.map((p) => p.id) };
