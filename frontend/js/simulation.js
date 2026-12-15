import { DAY_DURATION, GIFT_OPTIONS, MUTT_ZONES, SIMULATION_DURATION, SPONSOR_NAMES } from "./config.js";

const AMBIENT_EVENTS = [
  (tribute) => `${tribute.name} ${tribute.lastname} scouts the treeline for supplies.`,
  (tribute) => `${tribute.name} ${tribute.lastname} moves toward higher ground.`,
  () => "A distant cannon echoes across the arena. The audience holds its breath.",
  (tribute) => `${tribute.name} ${tribute.lastname} searches the old field for shelter.`,
  () => "The Gamemakers shift the wind. Leaves scatter across the arena.",
];

const DONATION_EVENTS = [
  (tribute) => `Viewers from District ${tribute.district} send a small donation to ${tribute.name} ${tribute.lastname}.`,
  (tribute) => `A mystery sponsor contributes credits for ${tribute.name} ${tribute.lastname}'s survival.`,
  () => "Capitol viewers rally — a wave of micro-donations floods the sponsor line.",
  (tribute) => `District ${tribute.district} citizens pool credits for ${tribute.name} ${tribute.lastname}.`,
  () => "An anonymous benefactor matches the next hour of donations.",
];

export class ArenaSimulation {
  constructor(data, callbacks = {}) {
    this.tributes = data.tributes.map((tribute) => ({
      ...tribute,
      weapon: null,
      aggression: 20,
      popularity: 0,
      hunger: 100,
      thirst: 100,
      health: 100,
      condition: "Healthy",
      isOut: false,
      weaponSearchComplete: false,
      poisonedUntil: 0,
      bleedingUntil: 0,
      x: 0,
      y: 0,
    }));
    this.weapons = data.weapons;
    this.mutts = data.mutts;
    this.callbacks = {
      onChange: () => {},
      onEvent: () => {},
      onToast: () => {},
      onMapShake: () => {},
      onHazard: () => {},
      onMutt: () => {},
      onCombat: () => {},  // New callback for combat visual effects
      onDonation: () => {}, // New callback for donation events
      onReset: () => {},
      ...callbacks,
    };
    this.dayDuration = DAY_DURATION;
    this.running = false;
    this.paused = false;
    this.ended = false;
    this.simulationStartedAt = null;
    this.remainingAtPause = SIMULATION_DURATION;
    this.nightOverride = null;
    this.coins = 2000;
    this.giftsSent = 0;
    this.eventCount = 0;
    this.activeOffer = null;
    this.weaponCache = [];
    this.combatCooldowns = new Map();
    this.muttCooldowns = new Map();
    this.nextAmbientEventAt = 11000;
    this.nextMovementAt = 1600;
    this.nextMovementStepAt = 0; // New: frequent small movement steps
    this.nextNeedDrainAt = 6000;
    this.nextArenaCheckAt = 2200;
    this.nextSponsorAt = 15000;
    this.nextPopularityAt = 30000;
    this.nextDonationAt = 8000; // First donation opportunity
    this.dayPopularityAwarded = false;
    this.winnerDistrict = null;
    this.totalDonationsReceived = 0;
    this.donationMultiplier = 1.0; // Increases with popularity
    this.resetTributes();
  }

  getActiveTributes() {
    return this.tributes.filter((tribute) => !tribute.isOut);
  }

  getElapsedTime() {
    return Math.max(0, SIMULATION_DURATION - this.getRemainingTime());
  }

  getRemainingTime() {
    if (this.ended || this.paused) return this.remainingAtPause;
    if (!this.running || this.simulationStartedAt === null) return SIMULATION_DURATION;
    return Math.max(0, SIMULATION_DURATION - (Date.now() - this.simulationStartedAt));
  }

  resetTributes() {
    this.weaponCache = this.weapons.length
      ? Array.from({ length: 18 }, (_, index) => this.weapons[index % this.weapons.length])
      : [];
    this.combatCooldowns.clear();
    this.muttCooldowns.clear();
    this.winnerDistrict = null;
    this.tributes.forEach((tribute, index) => {
      tribute.weapon = null;
      tribute.weaponType = null;
      tribute.weaponProbability = 0;
      tribute.critChance = 0;
      tribute.weaponSearchComplete = false;
      tribute.aggression = 20;
      tribute.popularity = 0;
      tribute.hunger = 100;
      tribute.thirst = 100;
      tribute.health = 100;
      tribute.condition = "Healthy";
      tribute.isOut = false;
      tribute.poisonedUntil = 0;
      tribute.bleedingUntil = 0;
      const angle = (Math.PI * 2 * index) / Math.max(this.tributes.length, 1) - Math.PI / 2;
      const radius = Math.min(43, 16 + this.tributes.length * 1.15);
      tribute.x = 207 + Math.cos(angle) * radius;
      tribute.y = 176 + Math.sin(angle) * radius;
    });
  }

  emitEvent(message, kind = "normal") {
    this.eventCount += 1;
    this.callbacks.onEvent(message, kind, this.getElapsedTime());
  }

  notify() {
    this.callbacks.onChange(this);
  }

  toast(message, isError = false) {
    this.callbacks.onToast(message, isError);
  }

  startPause() {
    if (this.ended) return;
    if (this.paused) {
      const elapsedBeforePause = SIMULATION_DURATION - this.remainingAtPause;
      this.simulationStartedAt = Date.now() - elapsedBeforePause;
      this.paused = false;
      this.running = true;
      this.emitEvent("The simulation resumes. The cameras are rolling.");
    } else if (!this.running) {
      this.resetTributes();
      this.simulationStartedAt = Date.now();
      this.remainingAtPause = SIMULATION_DURATION;
      this.running = true;
      this.nextAmbientEventAt = 11000;
      this.nextMovementAt = 1600;
      this.nextMovementStepAt = 0;
      this.nextNeedDrainAt = 6000;
      this.nextArenaCheckAt = 2200;
      this.nextSponsorAt = 15000;
      this.nextPopularityAt = 30000;
      this.nextDonationAt = 8000;
      this.dayPopularityAwarded = false;
      this.forestFireActive = false;
      this.forestFireIntensity = 0;
      this.forestFireZones = [];
      this.rainAvailable = false;
      this.emitEvent("The gong sounds. The 74th Hunger Games are underway.");
      this.emitEvent("Every tribute starts healthy, unarmed, and with full food and water.");
    } else {
      this.remainingAtPause = this.getRemainingTime();
      this.paused = true;
      this.running = false;
      this.emitEvent("The Gamemakers pause the simulation.");
    }
    this.notify();
  }

  reset() {
    this.running = false;
    this.paused = false;
    this.ended = false;
    this.simulationStartedAt = null;
    this.remainingAtPause = SIMULATION_DURATION;
    this.nightOverride = null;
    this.giftsSent = 0;
    this.coins = 2000;
    this.eventCount = 0;
    this.activeOffer = null;
    this.nextAmbientEventAt = 11000;
    this.nextMovementAt = 1600;
    this.nextMovementStepAt = 0;
    this.nextNeedDrainAt = 6000;
    this.nextArenaCheckAt = 2200;
    this.nextSponsorAt = 15000;
    this.nextPopularityAt = 30000;
    this.nextDonationAt = 8000;
    this.dayPopularityAwarded = false;
    this.forestFireActive = false;
    this.forestFireIntensity = 0;
    this.forestFireZones = [];
    this.rainAvailable = false;
    this.totalDonationsReceived = 0;
    this.donationMultiplier = 1.0;
    this.resetTributes();
    this.callbacks.onReset();
    this.notify();
  }

  addPopularity(tribute, amount) {
    tribute.popularity = Math.max(0, Math.min(100, tribute.popularity + amount));
  }

  chooseTribute() {
    const active = this.getActiveTributes();
    return active[Math.floor(Math.random() * active.length)] || null;
  }

  moveTributes() {
    for (const tribute of this.getActiveTributes()) {
      const toCenterX = 207 - tribute.x;
      const toCenterY = 176 - tribute.y;
      const distanceToCenter = Math.hypot(toCenterX, toCenterY);
      const angle = tribute.weapon || distanceToCenter < 36
        ? Math.random() * Math.PI * 2
        : Math.atan2(toCenterY, toCenterX) + (Math.random() - 0.5) * 1.4;
      const distance = 11 + Math.random() * 17;
      let x = tribute.x + Math.cos(angle) * distance;
      let y = tribute.y + Math.sin(angle) * distance;
      const dx = x - 200;
      const dy = y - 200;
      const fromCenter = Math.hypot(dx, dy);
      if (fromCenter > 161) {
        x = 200 + (dx / fromCenter) * 161;
        y = 200 + (dy / fromCenter) * 161;
      }
      tribute.x = x;
      tribute.y = y;
    }
  }

  chooseWeapon() {
    if (!this.weaponCache.length) return null;
    const index = Math.floor(Math.random() * this.weaponCache.length);
    return this.weaponCache.splice(index, 1)[0];
  }

  checkCornucopia() {
    for (const tribute of this.getActiveTributes()) {
      if (tribute.weapon || tribute.weaponSearchComplete) continue;
      if (Math.hypot(tribute.x - 207, tribute.y - 176) > 31) continue;
      tribute.weaponSearchComplete = true;
      const weapon = this.chooseWeapon();
      if (!weapon) {
        this.emitEvent(`${tribute.name} ${tribute.lastname} reaches the Cornucopia, but the weapons are gone.`);
        continue;
      }
      tribute.weapon = weapon.name;
      tribute.weaponType = weapon.type;
      tribute.weaponProbability = Number(weapon.probability) || 0;
      tribute.critChance = Math.max(0, Math.min(100, Number(weapon.crit) || 0));
      tribute.aggression = Math.min(100, tribute.aggression + 32);
      this.addPopularity(tribute, 2);
      this.emitEvent(`${tribute.name} ${tribute.lastname} claims a ${weapon.name} at the Cornucopia.`, "combat");
    }
  }

  attackProbability(tribute) {
    const name = tribute.weapon.toLowerCase();
    const probabilities = {
      bow: 0.25,
      crossbow: 0.2,
      knife: 0.3,
      sickel: 0.25,
      sickle: 0.25,
      hammer: 0.24,
      machete: 0.23,
      spear: 0.2,
      mace: 0.23,
      sword: 0.23,
    };
    if (name === "bow") return 0.25;
    const baseChance = probabilities[name] ?? Math.min(0.35, 0.12 + tribute.weaponProbability * 0.02);
    return Math.min(0.55, baseChance + (tribute.aggression - 50) * 0.001);
  }

  checkCombat(now) {
    const active = this.getActiveTributes();
    for (let firstIndex = 0; firstIndex < active.length; firstIndex += 1) {
      const first = active[firstIndex];
      for (let secondIndex = firstIndex + 1; secondIndex < active.length; secondIndex += 1) {
        const second = active[secondIndex];
        if (first.district === second.district) continue;
        const armedTributes = [first, second].filter((tribute) => tribute.weapon);
        if (!armedTributes.length) continue;
        const ids = [first.id, second.id].sort((a, b) => Number(a) - Number(b));
        const key = `${ids[0]}:${ids[1]}`;
        if ((this.combatCooldowns.get(key) || 0) > now) continue;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const range = Math.max(...armedTributes.map((tribute) => tribute.weaponType === "range" ? 65 : 28));
        if (distance > range) continue;

        this.combatCooldowns.set(key, now + 8500);
        const attacker = armedTributes[Math.floor(Math.random() * armedTributes.length)];
        const defender = attacker === first ? second : first;
        if (Math.random() > this.attackProbability(attacker)) continue;

        const critical = Math.random() * 100 < attacker.critChance;
        const damage = Math.round((18 + Math.random() * 22) * (critical ? 2 : 1));
        const condition = critical ? "Bleeding" : "Hurt";
        attacker.aggression = Math.min(100, attacker.aggression + 4);
        this.addPopularity(attacker, 2);
        
        // Trigger combat visual effect on map
        this.callbacks.onCombat(attacker.x, attacker.y, defender.x, defender.y, critical);
        
        this.emitEvent(
          `${attacker.name} ${attacker.lastname} hits ${defender.name} ${defender.lastname} with a ${attacker.weapon}${critical ? " — a critical hit!" : "."}`,
          "combat",
        );
        this.injureTribute(defender, damage, condition, attacker);
        if (defender.isOut) return;
      }
    }
  }

  muttForSpecies(species) {
    const normalized = String(species || "").toLowerCase();
    return MUTT_ZONES.find((zone) => normalized.includes(zone.key.replace("trackerjackers", "tracker")))
      || MUTT_ZONES.find((zone) => normalized.includes(zone.key))
      || null;
  }

  checkMuttEncounters(now) {
    for (const tribute of this.getActiveTributes()) {
      for (const species of this.mutts) {
        const zone = this.muttForSpecies(species.species);
        if (!zone || Math.hypot(tribute.x - zone.x, tribute.y - zone.y) > zone.radius) continue;
        const key = `${tribute.id}:${zone.key}`;
        if ((this.muttCooldowns.get(key) || 0) > now) continue;
        this.muttCooldowns.set(key, now + 12000);
        if (Math.random() < 0.16) this.attackByMutt(tribute, zone);
        if (tribute.isOut) break;
      }
    }
  }

  attackByMutt(tribute, zone) {
    this.callbacks.onMutt(zone);
    if (Math.random() < 0.07) {
      this.killTribute(tribute, zone.label);
      return;
    }
    const damage = zone.key === "wolfmut" ? 24 : zone.key === "trackerjackers" ? 16 : 13;
    const condition = zone.key === "trackerjackers" ? "Poisoned" : zone.key === "wolfmut" ? "Bleeding" : "Hurt";
    if (zone.key === "trackerjackers") tribute.poisonedUntil = Date.now() + 18000;
    if (zone.key === "wolfmut") tribute.bleedingUntil = Date.now() + 15000;
    this.injureTribute(tribute, damage, condition, null, zone.label);
    if (!tribute.isOut) {
      this.addPopularity(tribute, 2);
      this.emitEvent(`${tribute.name} ${tribute.lastname} is ${condition.toLowerCase()} after encountering ${zone.label}.`, "disaster");
    }
  }

  injureTribute(tribute, damage, condition, attacker = null, cause = null) {
    if (tribute.isOut) return;
    tribute.health = Math.max(0, tribute.health - damage);
    if (tribute.health === 0) {
      this.killTribute(tribute, cause || (condition === "Poisoned" ? "tracker jackers" : "their injuries"), attacker);
      return;
    }
    const priority = { Healthy: 0, Hurt: 1, Poisoned: 2, Bleeding: 3 };
    if ((priority[condition] || 0) > (priority[tribute.condition] || 0)) tribute.condition = condition;
  }

  processConditions(now) {
    for (const tribute of this.getActiveTributes()) {
      if (tribute.poisonedUntil > now) {
        tribute.health = Math.max(0, tribute.health - 2);
        if (tribute.health === 0) this.killTribute(tribute, "tracker-jacker poison");
      } else if (tribute.condition === "Poisoned") {
        tribute.condition = tribute.health < 55 ? "Hurt" : "Healthy";
      }
      if (tribute.bleedingUntil > now && !tribute.isOut) {
        tribute.health = Math.max(0, tribute.health - 1);
        if (tribute.health === 0) this.killTribute(tribute, "blood loss");
      } else if (tribute.condition === "Bleeding") {
        tribute.condition = tribute.health < 55 ? "Hurt" : "Healthy";
      }
      if (tribute.hunger === 0 || tribute.thirst === 0) {
        tribute.health = Math.max(0, tribute.health - 2);
        tribute.condition = "Hurt";
        if (tribute.health === 0) this.killTribute(tribute, "starvation and dehydration");
      }
    }
  }

  killTribute(tribute, cause, attacker = null) {
    if (tribute.isOut) return;
    tribute.health = 0;
    tribute.condition = "Dead";
    tribute.isOut = true;
    if (attacker) {
      this.addPopularity(attacker, 24);
      attacker.aggression = Math.min(100, attacker.aggression + 12);
      this.emitEvent(`${attacker.name} ${attacker.lastname} eliminates ${tribute.name} ${tribute.lastname} with a ${attacker.weapon}.`, "out");
    } else {
      this.emitEvent(`${tribute.name} ${tribute.lastname} is killed by ${cause}. A cannon sounds.`, "out");
    }
    this.notify();
    this.checkForDistrictWinner();
  }

  checkForDistrictWinner() {
    const districts = new Set(this.getActiveTributes().map((tribute) => Number(tribute.district)));
    if (districts.size === 0) {
      this.end("Every tribute has fallen. The arena is silent.");
      return;
    }
    if (districts.size === 1) {
      this.winnerDistrict = [...districts][0];
      this.end(`District ${this.winnerDistrict} wins the Hunger Games!`);
    }
  }

  useDisaster(kind) {
    if (!this.running || this.ended) return;
    const target = this.chooseTribute();
    if (kind !== "night" && kind !== "forestfire" && kind !== "rain" && !target) {
      this.toast("There are no active tributes in the arena.", true);
      return;
    }
    this.callbacks.onMapShake();
    if (kind === "night") {
      const currentlyNight = this.nightOverride === null
        ? this.getElapsedTime() >= DAY_DURATION
        : this.nightOverride;
      this.nightOverride = !currentlyNight;
      this.emitEvent(
        this.nightOverride ? "The Gamemakers plunge the arena into darkness." : "The Gamemakers restore daylight to the arena.",
        "disaster",
      );
      this.toast(this.nightOverride ? "Night mode activated." : "Daylight restored.");
    } else if (kind === "fire") {
      this.callbacks.onHazard("/assets/FireBall.svg", target.x, target.y, 56, "fire-hazard");
      this.emitEvent(`${target.name} ${target.lastname} runs for cover as the fireballs race through the trees.`, "disaster");
      if (Math.random() < 0.2) this.injureTribute(target, 15, "Hurt", null, "the fireball wave");
      this.toast("Fireball wave unleashed.");
    } else if (kind === "wasps") {
      this.callbacks.onHazard("/assets/Wasps.svg", target.x, target.y, 60, "wasp-hazard");
      target.poisonedUntil = Date.now() + 18000;
      this.injureTribute(target, 12, "Poisoned");
      this.emitEvent(`${target.name} ${target.lastname} is running from the tracker jackers.`, "disaster");
      this.toast("Tracker jackers released.");
    } else if (kind === "forestfire") {
      // Start a forest fire that spreads across forest zones
      this.forestFireActive = true;
      this.forestFireIntensity = 1.0;
      this.forestFireZones = [
        { x: 320, y: 180, name: "Forest", radius: 80, burning: false },
        { x: 180, y: 100, name: "Forest2", radius: 60, burning: false },
        { x: 100, y: 300, name: "Jungle", radius: 90, burning: false },
        { x: 280, y: 290, name: "Field2 edge", radius: 50, burning: false },
      ];
      // Start at a random zone
      const startZone = this.forestFireZones[Math.floor(Math.random() * this.forestFireZones.length)];
      startZone.burning = true;
      startZone.intensity = 1.0;
      
      this.callbacks.onForestFireStart(this.forestFireZones);
      this.emitEvent("The Gamemakers ignite the forest. Flames spread rapidly through the trees.", "disaster");
      this.toast("FOREST FIRE STARTED — spreads to nearby zones!");
      
      // Enable rain button
      this.rainAvailable = true;
    } else if (kind === "rain") {
      // Rain extinguishes forest fire
      if (this.forestFireActive) {
        this.forestFireActive = false;
        this.forestFireIntensity = 0;
        this.rainAvailable = false;
        this.callbacks.onRain();
        this.emitEvent("The Gamemakers summon rain. Torrential downpour extinguishes the forest fire.", "disaster");
        this.toast("Rain summoned — forest fire extinguished.");
      } else {
        this.toast("No active forest fire to extinguish.", true);
      }
    }
    this.notify();
  }

  showSponsorOffer() {
    if (!this.running || this.activeOffer) return false;
    const target = this.getActiveTributes()
      .filter((tribute) => tribute.popularity >= GIFT_OPTIONS.supplies.threshold)
      .sort((first, second) => second.popularity - first.popularity)[0];
    if (!target) return false;

    const firstAvailable = Object.entries(GIFT_OPTIONS).find(([, gift]) =>
      target.popularity >= gift.threshold && this.coins >= gift.price
    );
    if (!firstAvailable) return false;
    this.activeOffer = {
      target,
      sponsor: SPONSOR_NAMES[Math.floor(Math.random() * SPONSOR_NAMES.length)],
      gift: firstAvailable[0],
    };
    this.notify();
    return true;
  }

  selectGift(kind) {
    if (!this.activeOffer || !GIFT_OPTIONS[kind]) return;
    this.activeOffer.gift = kind;
    this.notify();
  }

  acceptGift() {
    const offer = this.activeOffer;
    if (!offer) return;
    if (offer.target.isOut) {
      this.activeOffer = null;
      this.toast("That tribute is no longer in the arena.", true);
      this.notify();
      return;
    }
    const gift = GIFT_OPTIONS[offer.gift];
    if (!gift || offer.target.popularity < gift.threshold || this.coins < gift.price) {
      this.toast("This tribute has not unlocked that gift, or you do not have enough coins.", true);
      return;
    }

    this.activeOffer = null;
    this.coins -= gift.price;
    this.giftsSent += 1;
    if (offer.gift === "supplies") {
      offer.target.hunger = 100;
      offer.target.thirst = 100;
    } else if (offer.gift === "medicine") {
      offer.target.health = Math.min(100, offer.target.health + 50);
      offer.target.condition = "Healthy";
      offer.target.poisonedUntil = 0;
      offer.target.bleedingUntil = 0;
    } else {
      const weapon = this.chooseWeapon() || this.weapons[Math.floor(Math.random() * this.weapons.length)];
      if (!weapon) {
        this.toast("There are no weapons available to sponsor.", true);
        this.activeOffer = offer;
        return;
      }
      offer.target.weapon = weapon.name;
      offer.target.weaponType = weapon.type;
      offer.target.weaponProbability = Number(weapon.probability) || 0;
      offer.target.critChance = Math.max(0, Math.min(100, Number(weapon.crit) || 0));
      offer.target.aggression = Math.min(100, offer.target.aggression + 32);
    }
    const delivery = offer.gift === "supplies" ? "food and water supplies"
      : offer.gift === "medicine" ? "medicine"
        : `a ${offer.target.weapon}`;
    this.emitEvent(`${offer.sponsor} sends ${delivery} to District ${offer.target.district}.`, "sponsor");
    this.toast(`${gift.label} delivered to District ${offer.target.district}.`);
    this.notify();
  }

  declineGift() {
    if (!this.activeOffer) return;
    const district = this.activeOffer.target.district;
    this.activeOffer = null;
    this.emitEvent(`The Capitol declines to send a gift to District ${district}.`, "sponsor");
    this.toast("Sponsor offer declined.");
    this.notify();
  }

  end(message = "The ten-minute simulation is complete. The arena falls silent.") {
    if (this.ended) return;
    this.remainingAtPause = this.getRemainingTime();
    this.running = false;
    this.paused = false;
    this.ended = true;
    this.activeOffer = null;
    this.emitEvent(message);
    this.toast(this.winnerDistrict
      ? `District ${this.winnerDistrict} wins! Reset to play again.`
      : "Simulation complete. Reset the arena to play again.");
    this.notify();
  }

  tick() {
    if (!this.running) return;
    const now = Date.now();
    const elapsed = now - this.simulationStartedAt;
    if (elapsed >= SIMULATION_DURATION) {
      this.end();
      return;
    }

    // Frequent small movement steps for smooth animation (every ~300ms)
    if (elapsed >= this.nextMovementStepAt) {
      this.moveTributesStep();
      this.nextMovementStepAt = elapsed + 300 + Math.random() * 200;
    }

    // Larger strategic movements (every ~2.6s)
    if (elapsed >= this.nextMovementAt) {
      this.moveTributes();
      this.nextMovementAt = elapsed + 2600;
    }
    this.checkCornucopia();
    if (elapsed >= this.nextArenaCheckAt) {
      this.checkCombat(now);
      if (this.ended) return;
      this.checkMuttEncounters(now);
      if (this.ended) return;
      this.processConditions(now);
      this.nextArenaCheckAt = elapsed + 1000;
    }
    if (elapsed >= this.nextNeedDrainAt) {
      this.getActiveTributes().forEach((tribute) => {
        tribute.hunger = Math.max(0, tribute.hunger - 0.6);
        tribute.thirst = Math.max(0, tribute.thirst - 0.8);
      });
      this.processConditions(now);
      this.nextNeedDrainAt = elapsed + 6000;
    }
    if (elapsed >= this.nextAmbientEventAt) {
      const tribute = this.chooseTribute();
      const event = AMBIENT_EVENTS[Math.floor(Math.random() * AMBIENT_EVENTS.length)];
      this.emitEvent(tribute ? event(tribute) : "The Gamemakers shift the wind. Leaves scatter across the arena.");
      if (tribute) this.addPopularity(tribute, 4);
      this.nextAmbientEventAt = elapsed + 14000 + Math.random() * 9000;
    }
    if (elapsed >= this.nextPopularityAt) {
      this.getActiveTributes().forEach((tribute) => this.addPopularity(tribute, 1));
      this.nextPopularityAt = elapsed + 30000;
    }
    if (elapsed >= DAY_DURATION && !this.dayPopularityAwarded) {
      this.getActiveTributes().forEach((tribute) => this.addPopularity(tribute, 8));
      this.dayPopularityAwarded = true;
      this.emitEvent("Night falls. The surviving tributes earn the audience's attention.");
    }
    if (elapsed >= this.nextSponsorAt && !this.activeOffer) {
      const offerShown = this.showSponsorOffer();
      this.nextSponsorAt = elapsed + (offerShown ? 35000 : 8000);
    }
    
    // Forest fire spread and damage
    if (this.forestFireActive) {
      this.updateForestFire(elapsed);
    }
    
    // Donation system - viewers donate based on tribute popularity and game state
    if (elapsed >= this.nextDonationAt && this.running) {
      this.processDonations(elapsed);
      // Donations become more frequent as game progresses and popularity grows
      const baseInterval = 12000;
      const popularityFactor = this.getActiveTributes().reduce((sum, t) => sum + t.popularity, 0) / Math.max(1, this.getActiveTributes().length);
      const interval = baseInterval - Math.min(6000, popularityFactor * 50) + Math.random() * 5000;
      this.nextDonationAt = elapsed + Math.max(5000, interval);
    }
    
    this.notify();
  }

  // Small movement step for smooth animation
  moveTributesStep() {
    for (const tribute of this.getActiveTributes()) {
      // Small random movement (2-5px) for organic feel
      const angle = Math.random() * Math.PI * 2;
      const distance = 2 + Math.random() * 3;
      let x = tribute.x + Math.cos(angle) * distance;
      let y = tribute.y + Math.sin(angle) * distance;
      
      // Keep within arena bounds
      const dx = x - 200;
      const dy = y - 200;
      const fromCenter = Math.hypot(dx, dy);
      if (fromCenter > 161) {
        x = 200 + (dx / fromCenter) * 161;
        y = 200 + (dy / fromCenter) * 161;
      }
      
      // Forest fire avoidance behavior
      if (this.forestFireActive) {
        for (const zone of this.forestFireZones) {
          if (zone.burning) {
            const fireDx = x - zone.x;
            const fireDy = y - zone.y;
            const fireDist = Math.hypot(fireDx, fireDy);
            if (fireDist < zone.radius + 20) {
              // Move away from fire
              const fleeAngle = Math.atan2(fireDy, fireDx);
              x += Math.cos(fleeAngle) * 4;
              y += Math.sin(fleeAngle) * 4;
            }
          }
        }
      }
      
      tribute.x = x;
      tribute.y = y;
    }
  }

  updateForestFire(elapsed) {
    if (!this.forestFireZones || this.forestFireZones.length === 0) return;
    
    this.forestFireIntensity = Math.min(3.0, this.forestFireIntensity + 0.001);
    
    // Spread fire to nearby zones
    for (const zone of this.forestFireZones) {
      if (!zone.burning) {
        // Check if any burning zone is close enough to ignite this one
        for (const otherZone of this.forestFireZones) {
          if (otherZone.burning) {
            const dist = Math.hypot(zone.x - otherZone.x, zone.y - otherZone.y);
            const spreadThreshold = (zone.radius + otherZone.radius) * 0.6;
            if (dist < spreadThreshold && Math.random() < 0.02 * this.forestFireIntensity) {
              zone.burning = true;
              zone.intensity = 0.3;
              this.callbacks.onForestFireSpread(zone);
              this.emitEvent(`Fire spreads to the ${zone.name}!`, "disaster");
              break;
            }
          }
        }
      } else {
        // Increase intensity of burning zones
        zone.intensity = Math.min(1.5, zone.intensity + 0.002);
        
        // Damage tributes in burning zones
        for (const tribute of this.getActiveTributes()) {
          const dist = Math.hypot(tribute.x - zone.x, tribute.y - zone.y);
          if (dist < zone.radius) {
            // Heat damage
            const damage = Math.floor(2 + zone.intensity * 3);
            tribute.health = Math.max(0, tribute.health - damage);
            if (tribute.health < 40 && tribute.condition !== "Hurt" && tribute.condition !== "Poisoned" && tribute.condition !== "Bleeding") {
              tribute.condition = "Hurt";
            }
            if (tribute.health === 0) {
              this.killTribute(tribute, "the forest fire");
              break;
            }
          }
        }
      }
    }
    
    // Check if all fire is out (shouldn't happen unless rain)
    const anyBurning = this.forestFireZones.some(z => z.burning);
    if (!anyBurning && this.forestFireActive) {
      this.forestFireActive = false;
      this.rainAvailable = false;
      this.callbacks.onRain(); // Reuse rain callback for fire out
      this.emitEvent("The forest fire burns itself out.", "disaster");
    }
  }

  processDonations(elapsed) {
    const active = this.getActiveTributes();
    if (!active.length) return;
    
    // Calculate donation chance based on total popularity and viewer engagement
    const totalPopularity = active.reduce((sum, t) => sum + t.popularity, 0);
    const avgPopularity = totalPopularity / active.length;
    const donationChance = Math.min(0.7, 0.15 + avgPopularity * 0.005);
    
    if (Math.random() > donationChance) return;
    
    // Select tribute weighted by popularity
    const weights = active.map(t => Math.max(1, t.popularity));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let rand = Math.random() * totalWeight;
    let selectedTribute = active[0];
    
    for (let i = 0; i < active.length; i++) {
      rand -= weights[i];
      if (rand <= 0) {
        selectedTribute = active[i];
        break;
      }
    }
    
    // Calculate donation amount based on popularity and game phase
    const isNight = this.nightOverride === null ? elapsed >= DAY_DURATION : this.nightOverride;
    const nightBonus = isNight ? 1.5 : 1.0;
    const baseAmount = Math.floor(25 + Math.random() * 50 + avgPopularity * 0.8);
    const amount = Math.floor(baseAmount * nightBonus * this.donationMultiplier);
    
    this.coins += amount;
    this.totalDonationsReceived += amount;
    
    // Boost donor tribute's popularity slightly
    this.addPopularity(selectedTribute, 1);
    
    // Emit donation event
    const event = DONATION_EVENTS[Math.floor(Math.random() * DONATION_EVENTS.length)];
    this.emitEvent(event(selectedTribute), "donation");
    this.toast(`+${amount} credits from viewer donations!`, false);
    this.callbacks.onDonation(selectedTribute, amount);
    this.notify();
  }
  
  // Increase donation multiplier when major events happen
  boostDonationMultiplier(amount = 0.1) {
    this.donationMultiplier = Math.min(3.0, this.donationMultiplier + amount);
  }
}
