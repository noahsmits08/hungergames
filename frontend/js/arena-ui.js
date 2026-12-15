import { DAY_DURATION, GIFT_OPTIONS, SIMULATION_DURATION, TRIBUTE_COLORS, escapeHtml } from "./config.js";
import { setRosterData } from "./console.js";

function getElement(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Missing page element: ${selector}`);
  return element;
}

function formatCoins(value) {
  return new Intl.NumberFormat("en-US").format(value);
}

export class ArenaUI {
  constructor() {
    this.aliveCount = getElement("#alive-count");
    this.coinCount = getElement("#coin-count");
    this.cycleCaption = getElement("#cycle-caption");
    this.declineOffer = getElement("#decline-offer");
    this.districtCount = getElement("#district-count");
    this.eventCount = getElement("#event-count");
    this.eventFeed = getElement("#event-feed");
    this.giftSelect = getElement("#gift-select");
    this.giftsSent = getElement("#gifts-sent");
    this.mapLoading = getElement("#map-loading");
    this.mapStage = getElement("#map-stage");
    this.mapViewport = getElement("#map-viewport");
    this.modalClose = getElement("#modal-close");
    this.offerDescription = getElement("#offer-description");
    this.offerPrice = getElement("#offer-price");
    this.acceptOffer = getElement("#accept-offer");
    this.phaseIcon = getElement("#phase-icon");
    this.phasePill = getElement("#phase-pill");
    this.phaseText = getElement("#phase-text");
    this.resetButton = getElement("#reset-button");
    this.rosterCount = getElement("#roster-count");
    this.rosterList = getElement("#roster-list");
    this.startButton = getElement("#start-button");
    this.startIcon = getElement("#start-icon");
    this.startLabel = getElement("#start-label");
    this.statusDot = getElement("#status-dot");
    this.statusText = getElement("#status-text");
    this.sponsorModal = getElement("#sponsor-modal");
    this.timer = getElement("#timer");
    this.timerProgress = getElement("#timer-progress");
    this.toastRegion = getElement("#toast-region");
    this.weaponSummary = getElement("#weapon-summary");
    this.currentOffer = null;
  }

  bind(actions) {
    this.startButton.addEventListener("click", actions.onStart);
    this.resetButton.addEventListener("click", actions.onReset);
    document.querySelectorAll("[data-disaster]").forEach((button) => {
      button.addEventListener("click", () => actions.onDisaster(button.dataset.disaster));
    });
    this.giftSelect.addEventListener("change", () => actions.onGiftSelect(this.giftSelect.value));
    this.acceptOffer.addEventListener("click", actions.onGiftAccept);
    this.declineOffer.addEventListener("click", actions.onGiftDecline);
    this.modalClose.addEventListener("click", actions.onGiftDecline);
    this.sponsorModal.addEventListener("click", (event) => {
      if (event.target === this.sponsorModal) actions.onGiftDecline();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.sponsorModal.hidden) actions.onGiftDecline();
    });
  }

  showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.className = `toast${isError ? " error" : ""}`;
    toast.textContent = message;
    this.toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  addFeedEvent(message, kind, elapsed) {
    this.eventFeed.querySelector(".empty-feed")?.remove();
    const item = document.createElement("div");
    item.className = `feed-event${kind === "normal" ? "" : ` event-${kind}`}`;
    const totalSeconds = Math.floor(elapsed / 1000);
    const timestamp = `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;
    const time = document.createElement("span");
    time.className = "feed-time";
    time.textContent = timestamp;
    
    // Add icon based on event kind
    const icon = document.createElement("span");
    icon.className = "feed-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = this.getEventIcon(kind);
    
    const text = document.createElement("p");
    text.textContent = message;
    item.append(time, icon, text);
    this.eventFeed.prepend(item);
    while (this.eventFeed.children.length > 18) this.eventFeed.lastElementChild.remove();
    this.eventCount.textContent = String(Number(this.eventCount.textContent) + 1).padStart(2, "0");
  }

  getEventIcon(kind) {
    const icons = {
      normal: "▸",
      combat: "⚔",
      out: "☠",
      disaster: "⚠",
      sponsor: "★",
      donation: "◇",
    };
    return icons[kind] || "▸";
  }

  resetFeed() {
    this.eventFeed.innerHTML = '<div class="empty-feed"><span class="empty-mark">--:--</span><p>Nothing to report.<br>The arena is holding its breath.</p></div>';
    this.eventCount.textContent = "00";
  }

  render(simulation) {
    const activeTributes = simulation.getActiveTributes();
    this.aliveCount.textContent = String(activeTributes.length).padStart(2, "0");
    this.districtCount.textContent = String(new Set(activeTributes.map((tribute) => tribute.district)).size).padStart(2, "0");
    this.rosterCount.textContent = String(simulation.tributes.length).padStart(2, "0");
    setRosterData(simulation.tributes);
    this.coinCount.textContent = formatCoins(simulation.coins);
    this.giftsSent.textContent = String(simulation.giftsSent).padStart(2, "0");
    this.weaponSummary.textContent = `${simulation.weapons.length} weapons · ${simulation.mutts.length} mutt species`;

    this.rosterList.innerHTML = simulation.tributes.map((tribute, index) => {
      const color = TRIBUTE_COLORS[index % TRIBUTE_COLORS.length];
      const condition = tribute.condition || "Healthy";
      const health = Math.max(0, Math.min(100, Math.round(tribute.health)));
      const hunger = Math.max(0, Math.min(100, Math.round(tribute.hunger)));
      const thirst = Math.max(0, Math.min(100, Math.round(tribute.thirst)));
      const weapon = tribute.weapon ? escapeHtml(tribute.weapon) : "Unarmed";
      const statusClass = tribute.isOut ? "is-out" : `is-${condition.toLowerCase()}`;
      return `<article class="tribute-row">
        <span class="tribute-avatar" style="--tribute-color:${color}">${escapeHtml(tribute.district)}</span>
        <span><span class="tribute-name">${escapeHtml(tribute.name)} ${escapeHtml(tribute.lastname)}</span><span class="tribute-details">D${escapeHtml(tribute.district)} · ${weapon} · ${Math.round(tribute.popularity)} FAME</span>
        ${this.renderBar("HP", health)}${this.renderBar("FOOD", hunger)}${this.renderBar("WATER", thirst)}</span>
        <span class="tribute-health ${statusClass}">${escapeHtml(condition)}</span>
      </article>`;
    }).join("");

    const remaining = simulation.getRemainingTime();
    const totalSeconds = Math.ceil(remaining / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    this.timer.innerHTML = `${String(minutes).padStart(2, "0")}<span>:</span>${String(seconds).padStart(2, "0")}`;
    this.timer.setAttribute("aria-label", `${minutes} minutes ${seconds} seconds remaining`);
    this.timerProgress.style.width = `${((SIMULATION_DURATION - remaining) / SIMULATION_DURATION) * 100}%`;

    const isNight = simulation.nightOverride === null
      ? simulation.getElapsedTime() >= DAY_DURATION
      : simulation.nightOverride;
    this.phasePill.classList.toggle("night", isNight);
    this.mapStage.classList.toggle("is-night", isNight);
    this.phaseIcon.textContent = isNight ? "N" : "D";
    this.phaseText.textContent = isNight ? "NIGHT" : "DAY";
    this.cycleCaption.textContent = isNight
      ? (simulation.nightOverride === null ? "NIGHTFALL · 05:00" : "CAPITOL-TRIGGERED NIGHT")
      : "DAYLIGHT · 05:00";

    const label = simulation.running ? "SIMULATION LIVE"
      : simulation.paused ? "SIMULATION PAUSED"
        : simulation.ended ? "SIMULATION COMPLETE" : "READY TO BEGIN";
    this.statusText.textContent = label;
    this.statusDot.classList.toggle("is-live", simulation.running);
    this.statusDot.classList.toggle("is-paused", simulation.paused);
    document.querySelectorAll("[data-disaster]").forEach((button) => {
      button.disabled = !simulation.running || simulation.ended;
    });
    this.startButton.disabled = simulation.ended;
    this.startIcon.textContent = simulation.ended ? "✓" : simulation.running ? "Ⅱ" : "▶";
    this.startLabel.textContent = simulation.ended ? "Simulation complete"
      : simulation.paused ? "Resume simulation"
        : simulation.running ? "Pause simulation" : "Start simulation";

    this.renderSponsorOffer(simulation.activeOffer, simulation.coins);
  }

  renderBar(label, value) {
    const lowClass = value <= 25 ? "is-low" : "";
    return `<span class="hunger-row"><span class="hunger-label">${label}</span><span class="hunger-track"><span class="${lowClass}" style="width:${value}%"></span></span><span class="hunger-value">${value}%</span></span>`;
  }

  renderSponsorOffer(offer, coins) {
    if (!offer) {
      this.sponsorModal.hidden = true;
      this.currentOffer = null;
      return;
    }

    this.offerDescription.textContent = `${offer.sponsor} is impressed by District ${offer.target.district}'s favorite tribute, ${offer.target.name} ${offer.target.lastname} (${Math.round(offer.target.popularity)} popularity). Choose a gift to send.`;
    for (const [kind, gift] of Object.entries(GIFT_OPTIONS)) {
      const option = this.giftSelect.querySelector(`option[value="${kind}"]`);
      option.disabled = offer.target.popularity < gift.threshold || coins < gift.price;
    }
    this.giftSelect.value = offer.gift;
    const gift = GIFT_OPTIONS[offer.gift];
    this.offerPrice.textContent = formatCoins(gift.price);
    this.acceptOffer.disabled = offer.target.isOut
      || offer.target.popularity < gift.threshold
      || coins < gift.price;
    this.acceptOffer.textContent = this.acceptOffer.disabled ? "Gift unavailable" : "Accept gift";

    if (this.currentOffer !== offer) {
      this.sponsorModal.hidden = false;
      this.acceptOffer.focus({ preventScroll: true });
      this.currentOffer = offer;
      this.showToast(`${offer.sponsor} is on the line — see the underwriter desk.`);
    }
  }

  showLoadError(error) {
    this.mapLoading.textContent = "Unable to load the arena. Check the server and try again.";
    this.rosterList.textContent = "Tribute data could not be loaded.";
    this.statusText.textContent = "DATA ERROR";
    this.statusDot.classList.add("is-paused");
    this.showToast(error.message || "Unable to load arena data.", true);
  }
}
