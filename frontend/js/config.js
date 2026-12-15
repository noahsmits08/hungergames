export const SIMULATION_DURATION = 10 * 60 * 1000;
export const DAY_DURATION = SIMULATION_DURATION / 2;

export const TRIBUTE_COLORS = [
  "#c6c552", "#678aa8", "#aa6035", "#a73936", "#b078c5", "#d78c4a",
  "#89bbeb", "#8f8c98", "#f0c356", "#636622", "#d39c82", "#2b6f5b",
];

export const GIFT_OPTIONS = {
  supplies: { label: "Supplies", threshold: 8, price: 250 },
  medicine: { label: "Medicine", threshold: 18, price: 350 },
  weapon: { label: "Weapon", threshold: 30, price: 500 },
};

export const SPONSOR_NAMES = [
  "Cressida Vale",
  "Octavia Bell",
  "Plutarch Heavensbee",
  "Venia Slate",
  "Caesar Flickerman",
];

export const MUTT_ZONES = [
  { key: "trackerjackers", label: "tracker jackers", x: 100, y: 286, radius: 39, asset: "/assets/Wasps.svg" },
  { key: "wolfmut", label: "wolfmuts", x: 329, y: 282, radius: 37, asset: null },
  { key: "monkeymuts", label: "monkeymuts", x: 207, y: 176, radius: 31, asset: null },
];

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}
