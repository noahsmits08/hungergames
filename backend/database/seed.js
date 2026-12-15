const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const databasePath = path.join(__dirname, "hungergames.db");
const database = new DatabaseSync(databasePath);
const tributeNames = [
  ["Mara", "Voss"], ["Eli", "Rowan"], ["Tessa", "Hale"], ["Nico", "Ashford"],
  ["Lena", "Morrow"], ["Finn", "Callow"], ["Sable", "Wren"], ["Kellan", "Reed"],
  ["Iris", "Vale"], ["Theo", "Mercer"], ["Nell", "Cairn"], ["Jude", "Farrow"],
  ["Rhea", "Sloan"], ["Emmett", "Pike"], ["Lyra", "Thorne"], ["Cal", "Briar"],
  ["Anya", "Sutter"], ["Wells", "Arden"], ["Cleo", "North"], ["Ronan", "Gray"],
  ["Mina", "Bell"], ["Dax", "Hollis"], ["Esme", "Quill"], ["Oren", "Frost"],
];

try {
  const existingTributes = database.prepare(
    "SELECT id, district FROM tributes ORDER BY id"
  ).all();
  const byDistrict = new Map();
  for (const tribute of existingTributes) {
    const district = Number(tribute.district);
    if (!Number.isInteger(district) || district < 1 || district > 12) continue;
    byDistrict.set(district, (byDistrict.get(district) || 0) + 1);
  }

  let nextId = existingTributes.reduce((largestId, tribute) => {
    const id = Number(tribute.id);
    return Number.isInteger(id) ? Math.max(largestId, id) : largestId;
  }, 0) + 1;
  let nextName = 0;
  const insertTribute = database.prepare(`
    INSERT INTO tributes
      (id, name, lastname, weapon, district, status, agression, hunger, thirst, popularity, location)
    VALUES (?, ?, ?, NULL, ?, 'Healthy', 20, 100, 100, 0, NULL)
  `);

  database.exec("BEGIN IMMEDIATE");
  for (let district = 1; district <= 12; district += 1) {
    let count = byDistrict.get(district) || 0;
    while (count < 2) {
      const [name, lastname] = tributeNames[nextName];
      insertTribute.run(nextId, name, lastname, district);
      nextId += 1;
      nextName += 1;
      count += 1;
    }
  }
  database.exec("COMMIT");

  const total = database.prepare("SELECT COUNT(*) AS count FROM tributes").get().count;
  console.log(`Arena roster ready: ${total} tributes seeded across 12 districts.`);
} catch (error) {
  try {
    database.exec("ROLLBACK");
  } catch (rollbackError) {
    console.error("Unable to roll back tribute seeding:", rollbackError);
  }
  throw error;
} finally {
  database.close();
}