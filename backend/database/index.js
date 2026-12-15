const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const database = new DatabaseSync(path.join(__dirname, "hungergames.db"), { readOnly: true });
const tributeNames = [
  ["Mara", "Voss"], ["Eli", "Rowan"], ["Tessa", "Hale"], ["Nico", "Ashford"],
  ["Lena", "Morrow"], ["Finn", "Callow"], ["Sable", "Wren"], ["Kellan", "Reed"],
  ["Iris", "Vale"], ["Theo", "Mercer"], ["Nell", "Cairn"], ["Jude", "Farrow"],
  ["Rhea", "Sloan"], ["Emmett", "Pike"], ["Lyra", "Thorne"], ["Cal", "Briar"],
  ["Anya", "Sutter"], ["Wells", "Arden"], ["Cleo", "North"], ["Ronan", "Gray"],
  ["Mina", "Bell"], ["Dax", "Hollis"], ["Esme", "Quill"], ["Oren", "Frost"],
];

function getArenaData() {
  const databaseTributes = database.prepare(`
    SELECT
      t.id,
      t.name,
      t.lastname,
      t.district,
      t.status,
      t.agression AS aggression,
      t.hunger,
      t.thirst,
      t.popularity,
      t.location,
      w.name AS weapon
    FROM tributes AS t
    LEFT JOIN weapons AS w ON CAST(t.weapon AS INTEGER) = w.id
    ORDER BY t.id
  `).all();
  const weapons = database.prepare(
    "SELECT id, name, type, probability, crit FROM weapons ORDER BY id"
  ).all();
  const mutts = database.prepare(
    "SELECT id, species, location, status FROM mutts ORDER BY id"
  ).all();

  const tributesByDistrict = new Map();
  for (const tribute of databaseTributes) {
    const district = Number(tribute.district);
    if (!Number.isInteger(district) || district < 1 || district > 12) continue;
    const entries = tributesByDistrict.get(district) || [];
    if (entries.length < 2) entries.push(tribute);
    tributesByDistrict.set(district, entries);
  }

  let nextId = databaseTributes.reduce((largestId, tribute) => {
    const id = Number(tribute.id);
    return Number.isInteger(id) ? Math.max(largestId, id) : largestId;
  }, 0) + 1;
  let nextName = 0;
  const tributes = [];
  for (let district = 1; district <= 12; district += 1) {
    const entries = [...(tributesByDistrict.get(district) || [])];
    while (entries.length < 2) {
      const [name, lastname] = tributeNames[nextName];
      entries.push({
        id: nextId,
        name,
        lastname,
        weapon: null,
        district,
        status: "Healthy",
        aggression: 20,
        hunger: 100,
        thirst: 100,
        popularity: 0,
        location: null,
      });
      nextId += 1;
      nextName += 1;
    }
    tributes.push(...entries);
  }

  return { tributes, weapons, mutts };
}

function closeDatabase() {
  database.close();
}

module.exports = { closeDatabase, getArenaData };
