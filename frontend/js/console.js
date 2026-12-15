// Broadcast chrome: running program timecode, hazard flash, night cross-fade.
const timecode = document.getElementById("timecode");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Timecode ticker
if (timecode) {
  const startedAt = performance.now();
  const pad = (v) => String(v).padStart(2, "0");

  const paint = () => {
    const elapsed = performance.now() - startedAt;
    const s = Math.floor(elapsed / 1000);
    timecode.textContent = [
      pad(Math.floor(s / 3600)),
      pad(Math.floor(s / 60) % 60),
      pad(s % 60),
      pad(Math.floor((elapsed % 1000) / 40)),
    ].join(":");
  };

  if (reduceMotion.matches) {
    timecode.textContent = "00:00:00:00";
  } else {
    paint();
    window.setInterval(paint, 100);
  }
}

// Hazard flash: add .hazard-flash to body for 120ms when a hazard key is pressed
let flashTimer = 0;
document.querySelectorAll("[data-disaster]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (reduceMotion.matches) return;
    document.body.classList.add("hazard-flash");
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => document.body.classList.remove("hazard-flash"), 120);
  });
});

// Night cross-fade handled by CSS transition on body:has(.map-stage.is-night)
// prefers-reduced-motion disables it via media query.

// Roster modal toggle
const rosterTab = document.getElementById("roster-tab");
const rosterModal = document.getElementById("roster-modal");
const rosterClose = document.getElementById("roster-close");
const rosterList = document.getElementById("roster-modal-list");
const rosterDistrictFilter = document.getElementById("roster-district-filter");
const rosterStatusFilter = document.getElementById("roster-status-filter");
const rosterTabCount = document.getElementById("roster-tab-count");
let currentTributes = [];

function openRoster() {
  rosterModal.hidden = false;
  rosterTab.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
  renderRosterList();
}

function closeRoster() {
  rosterModal.hidden = true;
  rosterTab.setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
}

if (rosterTab && rosterModal && rosterClose) {
  rosterTab.addEventListener("click", openRoster);
  rosterClose.addEventListener("click", closeRoster);
  rosterModal.addEventListener("click", (e) => {
    if (e.target === rosterModal) closeRoster();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !rosterModal.hidden) closeRoster();
  });
}

// Filter handlers
if (rosterDistrictFilter) {
  rosterDistrictFilter.addEventListener("change", renderRosterList);
}
if (rosterStatusFilter) {
  rosterStatusFilter.addEventListener("change", renderRosterList);
}

// Exported for arena-ui.js to update tribute data
export function setRosterData(tributes) {
  currentTributes = tributes;
  if (rosterTabCount) rosterTabCount.textContent = String(tributes.length);
  renderRosterList();
}

function renderRosterList() {
  if (!rosterList) return;
  const districtFilter = rosterDistrictFilter?.value || "all";
  const statusFilter = rosterStatusFilter?.value || "all";

  const filtered = currentTributes.filter((t) => {
    if (districtFilter !== "all" && String(t.district) !== districtFilter) return false;
    if (statusFilter === "alive" && t.isOut) return false;
    if (statusFilter === "deceased" && !t.isOut) return false;
    return true;
  });

  if (filtered.length === 0) {
    rosterList.innerHTML = '<div class="roster-loading">No tributes match the current filters.</div>';
    return;
  }

  rosterList.innerHTML = filtered.map((tribute, index) => {
    const color = TRIBUTE_COLORS[index % TRIBUTE_COLORS.length];
    const condition = tribute.condition || "Healthy";
    const health = Math.max(0, Math.min(100, Math.round(tribute.health)));
    const hunger = Math.max(0, Math.min(100, Math.round(tribute.hunger)));
    const thirst = Math.max(0, Math.min(100, Math.round(tribute.thirst)));
    const weapon = tribute.weapon ? escapeHtml(tribute.weapon) : "Unarmed";
    const statusClass = tribute.isOut ? "is-out" : `is-${condition.toLowerCase()}`;
    const statusLabel = tribute.isOut ? "DECEASED" : condition.toUpperCase();
    return `
      <article class="roster-item" role="listitem">
        <span class="roster-avatar" style="--tribute-color:${color}">${escapeHtml(tribute.district)}</span>
        <div class="roster-info">
          <span class="roster-name">${escapeHtml(tribute.name)} ${escapeHtml(tribute.lastname)}</span>
          <div class="roster-meta">
            <span><span class="meta-label">D</span><span class="meta-value">${escapeHtml(tribute.district)}</span></span>
            <span><span class="meta-label">WP</span><span class="meta-value">${weapon}</span></span>
            <span><span class="meta-label">FAME</span><span class="meta-value">${Math.round(tribute.popularity)}</span></span>
            <span><span class="meta-label">HP</span><span class="meta-value">${health}%</span></span>
            <span><span class="meta-label">FOOD</span><span class="meta-value">${hunger}%</span></span>
            <span><span class="meta-label">WATER</span><span class="meta-value">${thirst}%</span></span>
          </div>
          <span class="roster-status ${statusClass}">${statusLabel}</span>
        </div>
      </article>
    `;
  }).join("");
}

// Import TRIBUTE_COLORS and escapeHtml for the module
import { TRIBUTE_COLORS, escapeHtml } from "./config.js";