export async function loadArenaData() {
  const response = await fetch("/api/arena-data");
  if (!response.ok) {
    throw new Error(`Tribute database returned HTTP ${response.status}.`);
  }

  const data = await response.json();
  if (!Array.isArray(data.tributes) || data.tributes.length !== 24) {
    throw new Error("The arena needs exactly 24 tributes.");
  }
  if (!Array.isArray(data.weapons) || !Array.isArray(data.mutts)) {
    throw new Error("Weapon or mutt data is missing from the database.");
  }
  return data;
}
