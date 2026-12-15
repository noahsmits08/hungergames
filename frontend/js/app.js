import { loadArenaData } from "./api.js";
import { ArenaMap } from "./arena-map.js";
import { ArenaUI } from "./arena-ui.js";
import { ArenaSimulation } from "./simulation.js";

const ui = new ArenaUI();
const arenaMap = new ArenaMap({
  stage: ui.mapStage,
  viewport: ui.mapViewport,
  loading: ui.mapLoading,
});
let simulation = null;

function render() {
  if (!simulation) return;
  ui.render(simulation);
  arenaMap.render(simulation);
}

ui.bind({
  onStart: () => simulation?.startPause(),
  onReset: () => simulation?.reset(),
  onDisaster: (kind) => simulation?.useDisaster(kind),
  onGiftSelect: (kind) => simulation?.selectGift(kind),
  onGiftAccept: () => simulation?.acceptGift(),
  onGiftDecline: () => simulation?.declineGift(),
});

async function initializeArena() {
  try {
    const [data] = await Promise.all([loadArenaData(), arenaMap.load()]);
    simulation = new ArenaSimulation(data, {
      onChange: render,
      onEvent: (message, kind, elapsed) => ui.addFeedEvent(message, kind, elapsed),
      onToast: (message, isError) => ui.showToast(message, isError),
      onMapShake: () => arenaMap.shake(),
      onHazard: (asset, x, y, size, className) => arenaMap.addHazard(asset, x, y, size, className),
      onMutt: (zone) => arenaMap.showMutt(zone),
      onCombat: (ax, ay, dx, dy, critical) => arenaMap.showCombatEffect(ax, ay, dx, dy, critical),
      onDonation: (tribute, amount) => {
        // Boost donation multiplier when donations happen
        simulation.boostDonationMultiplier(0.05);
        ui.showToast(`District ${tribute.district} donors contributed!`, false);
      },
      onForestFireStart: (zones) => arenaMap.onForestFireStart(zones),
      onForestFireSpread: (zone) => arenaMap.onForestFireSpread(zone),
      onRain: () => arenaMap.onRain(),
      onReset: () => ui.resetFeed(),
    });
    simulation.emitEvent("24 tributes enter the arena: two from each of the 12 districts.");
    render();
  } catch (error) {
    console.error("Arena setup failed:", error);
    ui.showLoadError(error);
  }
}

initializeArena();
window.setInterval(() => simulation?.tick(), 250);
