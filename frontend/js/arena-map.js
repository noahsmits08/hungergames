import { TRIBUTE_COLORS } from "./config.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export class ArenaMap {
  constructor({ stage, viewport, loading }) {
    this.stage = stage;
    this.viewport = viewport;
    this.loading = loading;
    this.svg = null;
    this.markers = new Map();
    this.previousPositions = new Map();
    this.combatEffects = new Map();
    this.movementTrails = new Map();
  }

  async load() {
    const response = await fetch("/assets/Map.svg");
    if (!response.ok) {
      throw new Error(`Arena map returned HTTP ${response.status}.`);
    }

    const markup = await response.text();
    const document = new DOMParser().parseFromString(markup, "image/svg+xml");
    if (document.querySelector("parsererror") || document.documentElement.localName !== "svg") {
      throw new Error("The arena SVG could not be read.");
    }

    this.svg = document.importNode(document.documentElement, true);
    this.svg.querySelectorAll('circle[id^="Tribuut-"]').forEach((marker) => marker.remove());
    
    // Add animation definitions to SVG
    this.addAnimationDefs();
    
    this.viewport.replaceChildren(this.svg);
    this.loading.classList.add("is-hidden");
  }

  addAnimationDefs() {
    const defs = document.createElementNS(SVG_NAMESPACE, "defs");
    defs.innerHTML = `
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
        <feMerge>
          <feMergeNode in="coloredBlur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <filter id="pulse" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <filter id="combat-flash" x="-50%" y="-50%" width="200%" height="200%">
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
      </filter>
      <animate id="pulse-anim" attributeName="stdDeviation" values="1;4;1" dur="1.5s" repeatCount="indefinite"/>
      <radialGradient id="trail-gradient" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-opacity="0.6"/>
        <stop offset="100%" stop-opacity="0"/>
      </radialGradient>
      <marker id="direction-arrow" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" opacity="0.7"/>
      </marker>
    `;
    this.svg.insertBefore(defs, this.svg.firstChild);
  }

  render(simulation) {
    if (!this.svg) return;

    const knownIds = new Set(simulation.tributes.map((tribute) => String(tribute.id)));
    for (const [id, marker] of this.markers) {
      if (!knownIds.has(id)) {
        this.removeMarkerWithAnimation(id);
      }
    }

    simulation.tributes.forEach((tribute, index) => {
      const id = String(tribute.id);
      let marker = this.markers.get(id);
      const isNew = !marker;
      
      if (!marker) {
        marker = this.createTributeMarker(id, index, tribute);
        this.markers.set(id, marker);
      }

      // Animate position change
      this.animateTributeMovement(marker, tribute, id, isNew);
      
      // Update visual state
      marker.setAttribute("fill", TRIBUTE_COLORS[index % TRIBUTE_COLORS.length]);
      marker.setAttribute("class", tribute.isOut ? "tribute-departed" : "tribute-active");
      marker.firstElementChild.textContent = `District ${tribute.district}: ${tribute.name} ${tribute.lastname}`;
      
      // Add status indicators
      this.updateStatusIndicators(marker, tribute);
      
      // Store previous position for trail
      this.previousPositions.set(id, { x: tribute.x, y: tribute.y });
    });

    // Render movement trails
    this.renderMovementTrails(simulation);

    const elapsed = simulation.getElapsedTime();
    const isNight = simulation.nightOverride === null
      ? elapsed >= simulation.dayDuration
      : simulation.nightOverride;
    this.stage.classList.toggle("is-night", isNight);
  }

  createTributeMarker(id, index, tribute) {
    const g = document.createElementNS(SVG_NAMESPACE, "g");
    g.setAttribute("id", `Tribuut-${id}`);
    g.setAttribute("class", "tribute-group");
    
    const circle = document.createElementNS(SVG_NAMESPACE, "circle");
    circle.setAttribute("r", "5");
    circle.setAttribute("stroke", "#f2efe8");
    circle.setAttribute("stroke-width", "1.1");
    circle.setAttribute("filter", "url(#glow)");
    
    const title = document.createElementNS(SVG_NAMESPACE, "title");
    
    // Direction indicator (small triangle)
    const direction = document.createElementNS(SVG_NAMESPACE, "path");
    direction.setAttribute("class", "tribute-direction");
    direction.setAttribute("d", "M 0 -10 L -4 -4 L 4 -4 Z");
    direction.setAttribute("fill", TRIBUTE_COLORS[index % TRIBUTE_COLORS.length]);
    direction.setAttribute("opacity", "0");
    direction.setAttribute("transform", "translate(0, -12)");
    
    // Status ring
    const statusRing = document.createElementNS(SVG_NAMESPACE, "circle");
    statusRing.setAttribute("class", "status-ring");
    statusRing.setAttribute("r", "9");
    statusRing.setAttribute("stroke-width", "1.5");
    statusRing.setAttribute("fill", "none");
    statusRing.setAttribute("opacity", "0");
    
    g.append(circle, direction, statusRing, title);
    this.svg.append(g);
    return g;
  }

  animateTributeMovement(marker, tribute, id, isNew) {
    const circle = marker.querySelector("circle");
    const direction = marker.querySelector(".tribute-direction");
    const prevPos = this.previousPositions.get(id);
    
    // Initialize smooth position tracking
    if (!this.smoothPositions) this.smoothPositions = new Map();
    let smoothPos = this.smoothPositions.get(id);
    
    if (!smoothPos) {
      smoothPos = { x: tribute.x, y: tribute.y, vx: 0, vy: 0 };
      this.smoothPositions.set(id, smoothPos);
    }
    
    if (prevPos && !isNew) {
      const dx = tribute.x - prevPos.x;
      const dy = tribute.y - prevPos.y;
      const distance = Math.hypot(dx, dy);
      
      if (distance > 0.5) {
        // Smooth interpolation using spring physics
        const targetX = tribute.x;
        const targetY = tribute.y;
        const stiffness = 0.15;
        const damping = 0.85;
        
        smoothPos.vx += (targetX - smoothPos.x) * stiffness;
        smoothPos.vy += (targetY - smoothPos.y) * stiffness;
        smoothPos.vx *= damping;
        smoothPos.vy *= damping;
        smoothPos.x += smoothPos.vx;
        smoothPos.y += smoothPos.vy;
        
        // If close enough, snap to target
        if (Math.hypot(smoothPos.x - targetX, smoothPos.y - targetY) < 0.3) {
          smoothPos.x = targetX;
          smoothPos.y = targetY;
          smoothPos.vx = 0;
          smoothPos.vy = 0;
        }
        
        circle.setAttribute("cx", Number(smoothPos.x).toFixed(2));
        circle.setAttribute("cy", Number(smoothPos.y).toFixed(2));
        
        // Show direction indicator briefly
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        direction.setAttribute("transform", `translate(0, -12) rotate(${angle})`);
        direction.setAttribute("opacity", "0.9");
        direction.setAttribute("fill", circle.getAttribute("fill"));
        
        // Fade out direction indicator
        setTimeout(() => {
          direction.setAttribute("opacity", "0");
        }, 800);
        
        // Add trail
        this.addTrailPoint(id, smoothPos.x, smoothPos.y, circle.getAttribute("fill"));
      } else {
        circle.setAttribute("cx", Number(tribute.x).toFixed(2));
        circle.setAttribute("cy", Number(tribute.y).toFixed(2));
        smoothPos.x = tribute.x;
        smoothPos.y = tribute.y;
      }
    } else {
      // Initial position
      circle.setAttribute("cx", Number(tribute.x).toFixed(2));
      circle.setAttribute("cy", Number(tribute.y).toFixed(2));
      smoothPos.x = tribute.x;
      smoothPos.y = tribute.y;
      smoothPos.vx = 0;
      smoothPos.vy = 0;
      
      // Entrance animation
      if (isNew) {
        circle.setAttribute("r", "0");
        circle.style.transition = "r 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)";
        requestAnimationFrame(() => {
          circle.setAttribute("r", "5");
        });
      }
    }
  }

  addTrailPoint(id, x, y, color) {
    if (!this.movementTrails.has(id)) {
      this.movementTrails.set(id, []);
    }
    const trails = this.movementTrails.get(id);
    trails.push({ x, y, color, life: 1.0, created: Date.now() });
    // Keep only recent trails
    if (trails.length > 20) trails.shift();
  }

  renderMovementTrails(simulation) {
    // Clean old trails
    const activeIds = new Set(simulation.tributes.filter(t => !t.isOut).map(t => String(t.id)));
    for (const [id, trails] of this.movementTrails) {
      if (!activeIds.has(id)) {
        this.movementTrails.delete(id);
      }
    }
    
    // Render trails as fading circles
    // This is handled by SVG elements added to the map
    // For performance, we'll use a simpler approach - add trail elements to SVG
  }

  updateStatusIndicators(marker, tribute) {
    const statusRing = marker.querySelector(".status-ring");
    const circle = marker.querySelector("circle");
    
    if (tribute.isOut) {
      statusRing.setAttribute("stroke", "#e60012");
      statusRing.setAttribute("opacity", "0.6");
      statusRing.setAttribute("stroke-dasharray", "4 4");
      circle.setAttribute("filter", "none");
      circle.style.opacity = "0.3";
    } else if (tribute.condition === "Poisoned") {
      statusRing.setAttribute("stroke", "#e6a700");
      statusRing.setAttribute("opacity", "0.8");
      statusRing.setAttribute("stroke-dasharray", "none");
      circle.setAttribute("filter", "url(#pulse)");
    } else if (tribute.condition === "Bleeding") {
      statusRing.setAttribute("stroke", "#e60012");
      statusRing.setAttribute("opacity", "0.8");
      statusRing.setAttribute("stroke-dasharray", "none");
      circle.setAttribute("filter", "url(#pulse)");
    } else if (tribute.condition === "Hurt") {
      statusRing.setAttribute("stroke", "#ffaa00");
      statusRing.setAttribute("opacity", "0.5");
      statusRing.setAttribute("stroke-dasharray", "none");
      circle.setAttribute("filter", "url(#glow)");
    } else if (tribute.weapon) {
      statusRing.setAttribute("stroke", "#0047ff");
      statusRing.setAttribute("opacity", "0.4");
      statusRing.setAttribute("stroke-dasharray", "none");
      circle.setAttribute("filter", "url(#glow)");
    } else {
      statusRing.setAttribute("opacity", "0");
      circle.setAttribute("filter", "url(#glow)");
      circle.style.opacity = "1";
    }
  }

  removeMarkerWithAnimation(id) {
    const marker = this.markers.get(id);
    if (marker) {
      const circle = marker.querySelector("circle");
      circle.style.transition = "r 0.3s ease-out, opacity 0.3s ease-out";
      circle.setAttribute("r", "0");
      circle.style.opacity = "0";
      setTimeout(() => {
        marker.remove();
        this.markers.delete(id);
        this.previousPositions.delete(id);
        this.movementTrails.delete(id);
      }, 300);
    }
  }

  addHazard(assetPath, x, y, size, className) {
    if (!this.svg) return;
    const image = document.createElementNS(SVG_NAMESPACE, "image");
    image.setAttribute("href", assetPath);
    image.setAttribute("x", String(x - size / 2));
    image.setAttribute("y", String(y - size / 2));
    image.setAttribute("width", String(size));
    image.setAttribute("height", String(size));
    image.setAttribute("class", `hazard-image ${className}`);
    image.style.opacity = "0";
    image.style.transformOrigin = "center";
    this.svg.append(image);
    
    if (className === "fire-hazard") {
      this.animateFireballImpact(image, x, y, size);
    } else if (className === "wasp-hazard") {
      this.animateWasps(image, x, y, size);
    } else {
      // Default animation
      image.style.transform = "scale(0.5)";
      image.style.transition = "opacity 0.3s ease-out, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)";
      requestAnimationFrame(() => {
        image.style.opacity = "1";
        image.style.transform = "scale(1)";
      });
      setTimeout(() => {
        image.style.opacity = "0";
        image.style.transform = "scale(0.3)";
        setTimeout(() => image.remove(), 300);
      }, 7500);
    }
  }

  animateFireballImpact(image, x, y, size) {
    // Start from above the map (sky)
    const startY = -size * 2;
    const endY = y - size / 2;
    const startX = x - size / 2;
    
    image.setAttribute("x", String(startX));
    image.setAttribute("y", String(startY));
    image.style.transform = "scale(0.3) rotate(-15deg)";
    image.style.transition = "none";
    image.style.opacity = "1";
    
    // Add fire trail particles
    this.createFireTrail(x, startY, endY);
    
    // Animate falling
    requestAnimationFrame(() => {
      image.style.transition = "transform 0.8s cubic-bezier(0.55, 0, 0.68, 0.19), opacity 0.8s ease-out";
      image.style.transform = `translate(${0}px, ${endY - startY}px) scale(1.2) rotate(0deg)`;
    });
    
    // BOOM effect on impact
    setTimeout(() => {
      this.createExplosion(x, y, size);
      image.style.transition = "transform 0.15s ease-out, opacity 0.15s ease-out";
      image.style.transform = `translate(${0}px, ${endY - startY}px) scale(1.5) rotate(5deg)`;
      image.style.opacity = "0.8";
      
      // Lingering fire effect
      this.createLingeringFire(x, y, size);
      
      // Forest fire spread
      this.createForestFire(x, y);
      
      // Fade out main fireball
      setTimeout(() => {
        image.style.transition = "opacity 0.5s ease-out, transform 0.5s ease-out";
        image.style.opacity = "0";
        image.style.transform = `translate(${0}px, ${endY - startY}px) scale(0.5)`;
        setTimeout(() => image.remove(), 500);
      }, 200);
    }, 800);
  }

  createForestFire(originX, originY) {
    // Create multiple fire clusters that spread across the forest areas
    // Forest areas based on the map SVG: Forest (top-right), Forest2 (top-left), Jungle (bottom-left)
    const forestZones = [
      { x: 320, y: 180, name: "Forest", radius: 80 },
      { x: 180, y: 100, name: "Forest2", radius: 60 },
      { x: 100, y: 300, name: "Jungle", radius: 90 },
      { x: 280, y: 290, name: "Field2 edge", radius: 50 },
    ];
    
    // Initial fire cluster at impact site
    this.createFireCluster(originX, originY, 40, 0);
    
    // Spread to nearby forest zones with delay
    forestZones.forEach((zone, i) => {
      const distance = Math.hypot(zone.x - originX, zone.y - originY);
      const delay = 1000 + (distance / 150) * 2000 + Math.random() * 500;
      
      setTimeout(() => {
        // Fire spreads from zone to zone
        this.createFireCluster(zone.x, zone.y, zone.radius, i * 300);
        
        // Add smoke plumes
        this.createSmokePlume(zone.x, zone.y, zone.radius);
      }, delay);
    });
    
    // Ongoing ember drift across the map
    this.startEmberDrift(forestZones);
  }

  createFireCluster(centerX, centerY, radius, startDelay = 0) {
    const clusterGroup = document.createElementNS(SVG_NAMESPACE, "g");
    clusterGroup.setAttribute("class", "forest-fire-cluster");
    clusterGroup.style.opacity = "0";
    
    const flameCount = Math.floor(radius / 8) + 5;
    
    for (let i = 0; i < flameCount; i++) {
      const angle = (Math.PI * 2 * i) / flameCount + Math.random() * 0.5;
      const dist = radius * (0.3 + Math.random() * 0.7);
      const fx = centerX + Math.cos(angle) * dist;
      const fy = centerY + Math.sin(angle) * dist;
      const flameSize = 12 + Math.random() * 18;
      
      const flame = document.createElementNS(SVG_NAMESPACE, "path");
      flame.setAttribute("d", `M ${fx} ${fy} Q ${fx - flameSize/2} ${fy - flameSize} ${fx} ${fy - flameSize * 1.4} Q ${fx + flameSize/2} ${fy - flameSize} ${fx} ${fy}`);
      flame.setAttribute("fill", `hsl(${10 + Math.random() * 25}, 95%, ${40 + Math.random() * 20}%)`);
      flame.setAttribute("opacity", "0.85");
      flame.setAttribute("class", "forest-flame");
      flame.style.filter = "url(#glow)";
      flame.style.transition = "opacity 0.4s ease-out, transform 0.4s ease-out";
      flame.style.transformOrigin = `${fx}px ${fy}px`;
      clusterGroup.append(flame);
      
      // Add smaller inner flame
      const innerFlame = document.createElementNS(SVG_NAMESPACE, "path");
      innerFlame.setAttribute("d", `M ${fx} ${fy} Q ${fx - flameSize/3} ${fy - flameSize * 0.6} ${fx} ${fy - flameSize * 0.9} Q ${fx + flameSize/3} ${fy - flameSize * 0.6} ${fx} ${fy}`);
      innerFlame.setAttribute("fill", `hsl(${35 + Math.random() * 15}, 100%, ${60 + Math.random() * 15}%)`);
      innerFlame.setAttribute("opacity", "0.7");
      innerFlame.setAttribute("class", "forest-flame-inner");
      innerFlame.style.transformOrigin = `${fx}px ${fy}px`;
      innerFlame.style.transition = "opacity 0.3s ease-out, transform 0.3s ease-out";
      clusterGroup.append(innerFlame);
    }
    
    this.svg.append(clusterGroup);
    
    // Animate in
    setTimeout(() => {
      clusterGroup.style.transition = "opacity 0.6s ease-out";
      clusterGroup.style.opacity = "1";
      
      // Flicker animation
      const flickerInterval = setInterval(() => {
        if (!document.body.contains(clusterGroup)) {
          clearInterval(flickerInterval);
          return;
        }
        clusterGroup.querySelectorAll(".forest-flame, .forest-flame-inner").forEach(flame => {
          const scale = 0.9 + Math.random() * 0.2;
          const skew = (Math.random() - 0.5) * 0.1;
          flame.style.transform = `scale(${scale}) skewX(${skew})`;
        });
      }, 200);
      
      // Store interval for cleanup
      clusterGroup._flickerInterval = flickerInterval;
    }, startDelay);
    
    // Remove after duration (fire burns for a while)
    setTimeout(() => {
      if (clusterGroup._flickerInterval) clearInterval(clusterGroup._flickerInterval);
      clusterGroup.style.transition = "opacity 2s ease-out";
      clusterGroup.style.opacity = "0";
      setTimeout(() => clusterGroup.remove(), 2000);
    }, 15000 + startDelay);
  }

  createSmokePlume(x, y, radius) {
    const smokeCount = 8;
    for (let i = 0; i < smokeCount; i++) {
      setTimeout(() => {
        const smoke = document.createElementNS(SVG_NAMESPACE, "ellipse");
        const sx = x + (Math.random() - 0.5) * radius * 0.8;
        const sy = y - radius * 0.3 - Math.random() * radius * 0.4;
        smoke.setAttribute("cx", String(sx));
        smoke.setAttribute("cy", String(sy));
        smoke.setAttribute("rx", String(15 + Math.random() * 20));
        smoke.setAttribute("ry", String(10 + Math.random() * 15));
        smoke.setAttribute("fill", "rgba(30, 25, 20, 0.4)");
        smoke.setAttribute("class", "smoke-plume");
        smoke.style.transformOrigin = `${sx}px ${sy}px`;
        smoke.style.transition = "transform 3s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 2s ease-out, rx 3s ease-out, ry 3s ease-out";
        this.svg.append(smoke);
        
        requestAnimationFrame(() => {
          smoke.style.transform = `translate(${Math.random() - 0.5} * 60, ${-80 - Math.random() * 40}px) scale(2)`;
          smoke.style.opacity = "0";
          smoke.setAttribute("rx", String(40 + Math.random() * 30));
          smoke.setAttribute("ry", String(25 + Math.random() * 20));
        });
        
        setTimeout(() => smoke.remove(), 3500);
      }, i * 200);
    }
  }

  startEmberDrift(forestZones) {
    let emberCount = 0;
    const maxEmbers = 30;
    
    const emberInterval = setInterval(() => {
      if (!this.svg || !document.body.contains(this.svg) || emberCount >= maxEmbers) {
        if (emberCount >= maxEmbers) {
          // Continue checking if we can spawn more
        } else {
          clearInterval(emberInterval);
          return;
        }
      }
      
      // Pick a random forest zone
      const zone = forestZones[Math.floor(Math.random() * forestZones.length)];
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * zone.radius * 0.8;
      const ex = zone.x + Math.cos(angle) * dist;
      const ey = zone.y + Math.sin(angle) * dist;
      
      // Only spawn if zone is "burning" (has active fire clusters)
      const activeFires = this.svg.querySelectorAll(".forest-fire-cluster");
      let nearFire = false;
      activeFires.forEach(fire => {
        const fireRect = fire.getBoundingClientRect();
        const svgRect = this.svg.getBoundingClientRect();
        // Simple check - if there are active fires, allow embers
        nearFire = true;
      });
      
      if (!nearFire && activeFires.length === 0) return;
      
      const ember = document.createElementNS(SVG_NAMESPACE, "circle");
      ember.setAttribute("cx", String(ex));
      ember.setAttribute("cy", String(ey));
      ember.setAttribute("r", String(1.5 + Math.random() * 2));
      ember.setAttribute("fill", `hsl(${15 + Math.random() * 25}, 100%, ${55 + Math.random() * 20}%)`);
      ember.setAttribute("class", "drift-ember");
      ember.style.transition = "transform 4s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 2s ease-out, r 2s ease-out";
      this.svg.append(ember);
      
      const driftX = (Math.random() - 0.5) * 100;
      const driftY = -60 - Math.random() * 80;
      
      requestAnimationFrame(() => {
        ember.style.transform = `translate(${driftX}px, ${driftY}px)`;
        ember.style.opacity = "0";
        ember.setAttribute("r", "0.3");
      });
      
      setTimeout(() => ember.remove(), 4500);
      emberCount++;
    }, 400);
    
    // Stop ember drift after fire dies down
    setTimeout(() => clearInterval(emberInterval), 25000);
  }

  createFireTrail(startX, startY, endY) {
    const particleCount = 12;
    for (let i = 0; i < particleCount; i++) {
      const delay = i * 50;
      setTimeout(() => {
        const particle = document.createElementNS(SVG_NAMESPACE, "circle");
        const px = startX + (Math.random() - 0.5) * 30;
        const py = startY + (endY - startY) * (i / particleCount) + Math.random() * 20;
        particle.setAttribute("cx", String(px));
        particle.setAttribute("cy", String(py));
        particle.setAttribute("r", String(2 + Math.random() * 3));
        particle.setAttribute("fill", `hsl(${15 + Math.random() * 20}, 100%, ${50 + Math.random() * 30}%)`);
        particle.setAttribute("opacity", "0.9");
        particle.setAttribute("class", "fire-particle");
        particle.style.transition = "opacity 0.6s ease-out, r 0.4s ease-out, transform 0.6s ease-out";
        particle.style.transformOrigin = "center";
        this.svg.append(particle);
        
        requestAnimationFrame(() => {
          particle.style.opacity = "0";
          particle.style.transform = `translate(${Math.random() - 0.5} * 20, ${Math.random() * 30 + 10}) scale(0)`;
        });
        
        setTimeout(() => particle.remove(), 800);
      }, delay);
    }
  }

  createExplosion(x, y, size) {
    const ringCount = 3;
    for (let i = 0; i < ringCount; i++) {
      const ring = document.createElementNS(SVG_NAMESPACE, "circle");
      ring.setAttribute("cx", String(x));
      ring.setAttribute("cy", String(y));
      ring.setAttribute("r", String(size * 0.3));
      ring.setAttribute("stroke", `hsl(${15 + i * 10}, 100%, ${55 - i * 10}%)`);
      ring.setAttribute("stroke-width", String(3 - i));
      ring.setAttribute("fill", "none");
      ring.setAttribute("class", "explosion-ring");
      ring.style.transition = `r ${0.4 + i * 0.1}s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity ${0.3 + i * 0.1}s ease-out`;
      ring.style.transformOrigin = "center";
      this.svg.append(ring);
      
      requestAnimationFrame(() => {
        ring.setAttribute("r", String(size * (1.5 + i * 0.5)));
        ring.style.opacity = "0";
      });
      
      setTimeout(() => ring.remove(), 600 + i * 100);
    }
    
    // Shockwave ring
    const shockwave = document.createElementNS(SVG_NAMESPACE, "circle");
    shockwave.setAttribute("cx", String(x));
    shockwave.setAttribute("cy", String(y));
    shockwave.setAttribute("r", String(size * 0.5));
    shockwave.setAttribute("stroke", "#ffaa00");
    shockwave.setAttribute("stroke-width", "2");
    shockwave.setAttribute("fill", "none");
    shockwave.setAttribute("stroke-dasharray", "8 4");
    shockwave.setAttribute("class", "shockwave");
    shockwave.style.transition = "r 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.5s ease-out, stroke-dashoffset 0.5s linear";
    this.svg.append(shockwave);
    
    requestAnimationFrame(() => {
      shockwave.setAttribute("r", String(size * 3));
      shockwave.style.opacity = "0";
      shockwave.style.strokeDashoffset = "50";
    });
    
    setTimeout(() => shockwave.remove(), 600);
    
    // Ember particles
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 * i) / 20 + Math.random() * 0.3;
      const velocity = 30 + Math.random() * 40;
      const ember = document.createElementNS(SVG_NAMESPACE, "circle");
      ember.setAttribute("cx", String(x));
      ember.setAttribute("cy", String(y));
      ember.setAttribute("r", String(1.5 + Math.random() * 2));
      ember.setAttribute("fill", `hsl(${10 + Math.random() * 25}, 100%, ${50 + Math.random() * 20}%)`);
      ember.setAttribute("class", "ember");
      ember.style.transition = `transform 0.8s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.6s ease-out, r 0.4s ease-out`;
      this.svg.append(ember);
      
      const tx = Math.cos(angle) * velocity;
      const ty = Math.sin(angle) * velocity;
      
      requestAnimationFrame(() => {
        ember.style.transform = `translate(${tx}px, ${ty}px)`;
        ember.style.opacity = "0";
        ember.setAttribute("r", "0.5");
      });
      
      setTimeout(() => ember.remove(), 900);
    }
  }

  createLingeringFire(x, y, size) {
    const fireGroup = document.createElementNS(SVG_NAMESPACE, "g");
    fireGroup.setAttribute("class", "lingering-fire");
    
    for (let i = 0; i < 8; i++) {
      const flame = document.createElementNS(SVG_NAMESPACE, "path");
      const offsetX = (Math.random() - 0.5) * size * 0.8;
      const offsetY = (Math.random() - 0.5) * size * 0.6;
      const flameSize = 8 + Math.random() * 8;
      flame.setAttribute("d", `M ${x + offsetX} ${y + offsetY} Q ${x + offsetX - flameSize/2} ${y + offsetY - flameSize} ${x + offsetX} ${y + offsetY - flameSize * 1.5} Q ${x + offsetX + flameSize/2} ${y + offsetY - flameSize} ${x + offsetX} ${y + offsetY}`);
      flame.setAttribute("fill", `hsl(${15 + Math.random() * 20}, 90%, ${45 + Math.random() * 15}%)`);
      flame.setAttribute("opacity", "0.7");
      flame.setAttribute("class", "flame");
      flame.style.transition = "opacity 2s ease-out, transform 2s ease-out";
      fireGroup.append(flame);
    }
    
    this.svg.append(fireGroup);
    
    requestAnimationFrame(() => {
      fireGroup.querySelectorAll(".flame").forEach((flame, i) => {
        setTimeout(() => {
          flame.style.opacity = "0";
          flame.style.transform = "translate(0, -20px) scale(0.5)";
        }, i * 100);
      });
    });
    
    setTimeout(() => fireGroup.remove(), 3000);
  }

  animateWasps(image, x, y, size) {
    image.setAttribute("x", String(x - size / 2));
    image.setAttribute("y", String(y - size / 2));
    image.style.transformOrigin = "center";
    image.style.opacity = "0";
    image.style.transform = "scale(0.5)";
    
    // Wasp swarm entrance - multiple wasps appearing
    const waspCount = 6;
    const wasps = [];
    
    for (let i = 0; i < waspCount; i++) {
      const wasp = image.cloneNode(true);
      const angle = (Math.PI * 2 * i) / waspCount;
      const radius = size * 0.8;
      const startX = x + Math.cos(angle) * radius * 1.5;
      const startY = y + Math.sin(angle) * radius * 1.5;
      
      wasp.setAttribute("x", String(startX - size/4));
      wasp.setAttribute("y", String(startY - size/4));
      wasp.setAttribute("width", String(size/2));
      wasp.setAttribute("height", String(size/2));
      wasp.style.transformOrigin = "center";
      wasp.style.opacity = "0";
      wasp.style.transform = "scale(0)";
      wasp.style.transition = "opacity 0.3s ease-out, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)";
      wasp.setAttribute("class", "hazard-image wasp-swarm");
      this.svg.append(wasp);
      wasps.push({ element: wasp, angle, radius, startX, startY, phase: Math.random() * Math.PI * 2 });
    }
    
    // Remove original image
    image.remove();
    
    // Animate wasps in
    wasps.forEach((wasp, i) => {
      setTimeout(() => {
        wasp.element.style.opacity = "1";
        wasp.element.style.transform = "scale(1)";
      }, i * 80);
    });
    
    // Wiggle animation
    const wiggleInterval = setInterval(() => {
      if (!this.svg || !document.body.contains(this.svg)) {
        clearInterval(wiggleInterval);
        return;
      }
      
      let allRemoved = true;
      wasps.forEach((wasp) => {
        if (wasp.element && document.body.contains(wasp.element)) {
          allRemoved = false;
          wasp.phase += 0.15 + Math.random() * 0.1;
          const wobbleX = Math.sin(wasp.phase) * 8;
          const wobbleY = Math.cos(wasp.phase * 0.7) * 5;
          const targetX = wasp.startX + Math.cos(wasp.angle) * wasp.radius + wobbleX;
          const targetY = wasp.startY + Math.sin(wasp.angle) * wasp.radius + wobbleY;
          wasp.element.style.transform = `translate(${targetX - wasp.startX}px, ${targetY - wasp.startY}px) rotate(${Math.sin(wasp.phase) * 15}deg)`;
          wasp.element.style.transition = "transform 0.15s ease-out";
        }
      });
      
      if (allRemoved) clearInterval(wiggleInterval);
    }, 120);
    
    // Remove after duration
    setTimeout(() => {
      clearInterval(wiggleInterval);
      wasps.forEach((wasp) => {
        if (wasp.element && document.body.contains(wasp.element)) {
          wasp.element.style.transition = "opacity 0.4s ease-out, transform 0.4s ease-out";
          wasp.element.style.opacity = "0";
          wasp.element.style.transform += " scale(0.3)";
          setTimeout(() => wasp.element.remove(), 400);
        }
      });
    }, 7500);
  }

  showMutt(zone) {
    if (!this.svg) return;
    if (zone.asset) {
      this.addHazard(zone.asset, zone.x, zone.y, 52, "mutt-hazard");
      return;
    }

    const marker = document.createElementNS(SVG_NAMESPACE, "g");
    marker.setAttribute("class", "hazard-image mutt-hazard");
    marker.style.opacity = "0";
    marker.style.transform = "scale(0.5)";
    marker.style.transformOrigin = "center";
    marker.style.transition = "opacity 0.3s ease-out, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)";
    
    const circle = document.createElementNS(SVG_NAMESPACE, "circle");
    circle.setAttribute("cx", String(zone.x));
    circle.setAttribute("cy", String(zone.y));
    circle.setAttribute("r", "11");
    circle.setAttribute("fill", "#7d4438");
    circle.setAttribute("stroke", "#f0c6a9");
    circle.setAttribute("stroke-width", "1.5");
    const label = document.createElementNS(SVG_NAMESPACE, "text");
    label.setAttribute("x", String(zone.x));
    label.setAttribute("y", String(zone.y + 4));
    label.setAttribute("fill", "#fff4db");
    label.setAttribute("font-size", "11");
    label.setAttribute("font-weight", "700");
    label.setAttribute("text-anchor", "middle");
    label.textContent = "!";
    const title = document.createElementNS(SVG_NAMESPACE, "title");
    title.textContent = zone.label;
    marker.append(circle, label, title);
    this.svg.append(marker);
    
    requestAnimationFrame(() => {
      marker.style.opacity = "1";
      marker.style.transform = "scale(1)";
    });
    
    setTimeout(() => {
      marker.style.opacity = "0";
      marker.style.transform = "scale(0.3)";
      setTimeout(() => marker.remove(), 300);
    }, 7500);
  }

  showCombatEffect(attackerX, attackerY, defenderX, defenderY, isCritical) {
    if (!this.svg) return;
    
    // Draw combat line
    const line = document.createElementNS(SVG_NAMESPACE, "line");
    line.setAttribute("x1", String(attackerX));
    line.setAttribute("y1", String(attackerY));
    line.setAttribute("x2", String(defenderX));
    line.setAttribute("y2", String(defenderY));
    line.setAttribute("stroke", isCritical ? "#e60012" : "#ffaa00");
    line.setAttribute("stroke-width", isCritical ? "3" : "2");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("opacity", "0.9");
    line.setAttribute("class", "combat-line");
    line.style.transition = "opacity 0.4s ease-out, stroke-width 0.2s ease-out";
    this.svg.append(line);
    
    // Add impact flash at defender
    const flash = document.createElementNS(SVG_NAMESPACE, "circle");
    flash.setAttribute("cx", String(defenderX));
    flash.setAttribute("cy", String(defenderY));
    flash.setAttribute("r", "8");
    flash.setAttribute("fill", isCritical ? "#e60012" : "#ffaa00");
    flash.setAttribute("opacity", "0.8");
    flash.setAttribute("class", "combat-flash");
    flash.style.transition = "r 0.3s ease-out, opacity 0.3s ease-out";
    this.svg.append(flash);
    
    // Animate flash
    requestAnimationFrame(() => {
      flash.setAttribute("r", isCritical ? "24" : "16");
      flash.style.opacity = "0";
    });
    
    // Cleanup
    setTimeout(() => {
      line.style.opacity = "0";
      setTimeout(() => {
        line.remove();
        flash.remove();
      }, 400);
    }, 100);
  }

  shake() {
    this.stage.classList.remove("is-shaking", "is-glitching");
    void this.stage.offsetWidth;
    this.stage.classList.add("is-shaking", "is-glitching");
    window.setTimeout(() => this.stage.classList.remove("is-shaking"), 500);
    window.setTimeout(() => this.stage.classList.remove("is-glitching"), 640);
  }

  clearHazards() {
    this.svg?.querySelectorAll(".hazard-image").forEach((hazard) => {
      hazard.style.opacity = "0";
      setTimeout(() => hazard.remove(), 300);
    });
    this.svg?.querySelectorAll(".combat-line, .combat-flash").forEach((el) => el.remove());
  }

  // Forest fire visual effects
  onForestFireStart(zones) {
    this.forestFireZones = zones;
    this.forestFireActive = true;
    this.renderForestFire();
    
    // Show rain button
    const rainBtn = document.querySelector('[data-disaster="rain"]');
    if (rainBtn) rainBtn.hidden = false;
  }

  onForestFireSpread(zone) {
    if (!this.forestFireZones) return;
    const z = this.forestFireZones.find(fz => fz === zone);
    if (z) z.burning = true;
    this.renderForestFire();
  }

  onRain() {
    this.forestFireActive = false;
    this.forestFireZones = null;
    
    // Create rain effect
    this.createRainEffect();
    
    // Hide rain button
    const rainBtn = document.querySelector('[data-disaster="rain"]');
    if (rainBtn) rainBtn.hidden = true;
    
    // Remove fire visuals
    this.svg?.querySelectorAll(".forest-fire-zone, .forest-flame, .forest-flame-inner, .smoke-plume, .drift-ember, .fire-particle, .ember, .explosion-ring, .shockwave, .lingering-fire").forEach(el => {
      el.style.transition = "opacity 1.5s ease-out";
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 1500);
    });
  }

  renderForestFire() {
    if (!this.svg || !this.forestFireZones) return;
    
    // Remove existing fire zones
    this.svg.querySelectorAll(".forest-fire-zone").forEach(el => el.remove());
    
    for (const zone of this.forestFireZones) {
      if (!zone.burning) continue;
      
      const intensity = zone.intensity || 0.3;
      const radius = zone.radius * (0.7 + intensity * 0.5);
      
      // Fire zone glow
      const glow = document.createElementNS(SVG_NAMESPACE, "circle");
      glow.setAttribute("class", "forest-fire-zone");
      glow.setAttribute("cx", String(zone.x));
      glow.setAttribute("cy", String(zone.y));
      glow.setAttribute("r", String(radius));
      glow.setAttribute("fill", `rgba(255, 60, 0, ${0.08 + intensity * 0.12})`);
      glow.setAttribute("filter", "url(#glow)");
      glow.style.transition = "r 2s ease-out, opacity 2s ease-out";
      this.svg.append(glow);
      
      // Pulsing ring
      const ring = document.createElementNS(SVG_NAMESPACE, "circle");
      ring.setAttribute("class", "forest-fire-zone fire-ring");
      ring.setAttribute("cx", String(zone.x));
      ring.setAttribute("cy", String(zone.y));
      ring.setAttribute("r", String(radius * 0.6));
      ring.setAttribute("stroke", `rgba(255, 100, 0, ${0.4 + intensity * 0.3})`);
      ring.setAttribute("stroke-width", "2");
      ring.setAttribute("fill", "none");
      ring.setAttribute("stroke-dasharray", "8 4");
      ring.style.transition = "stroke-dashoffset 1s linear, r 2s ease-out, opacity 2s ease-out";
      ring.style.animation = "fire-ring-pulse 2s ease-out infinite";
      this.svg.append(ring);
    }
    
    // Add keyframe animation for pulsing rings
    this.addFireRingAnimation();
  }

  addFireRingAnimation() {
    if (this.svg.querySelector("#fire-ring-style")) return;
    
    const style = document.createElementNS(SVG_NAMESPACE, "style");
    style.setAttribute("id", "fire-ring-style");
    style.textContent = `
      @keyframes fire-ring-pulse {
        0% { r: attr(r); opacity: 0.5; stroke-dashoffset: 0; }
        50% { r: calc(attr(r) * 1.3); opacity: 0.2; stroke-dashoffset: 12; }
        100% { r: attr(r); opacity: 0.5; stroke-dashoffset: 0; }
      }
    `;
    this.svg.insertBefore(style, this.svg.firstChild);
  }

  createRainEffect() {
    if (!this.svg) return;
    
    // Create rain overlay
    const rainGroup = document.createElementNS(SVG_NAMESPACE, "g");
    rainGroup.setAttribute("class", "rain-effect");
    
    // Dark rain cloud overlay
    const cloudOverlay = document.createElementNS(SVG_NAMESPACE, "rect");
    cloudOverlay.setAttribute("x", "0");
    cloudOverlay.setAttribute("y", "0");
    cloudOverlay.setAttribute("width", "400");
    cloudOverlay.setAttribute("height", "400");
    cloudOverlay.setAttribute("fill", "rgba(30, 40, 60, 0.4)");
    cloudOverlay.setAttribute("class", "rain-cloud-overlay");
    cloudOverlay.style.transition = "opacity 1s ease-out";
    rainGroup.append(cloudOverlay);
    
    // Rain drops
    const dropCount = 80;
    for (let i = 0; i < dropCount; i++) {
      const drop = document.createElementNS(SVG_NAMESPACE, "line");
      const x = Math.random() * 400;
      const y = -20 - Math.random() * 200;
      const length = 15 + Math.random() * 25;
      drop.setAttribute("x1", String(x));
      drop.setAttribute("y1", String(y));
      drop.setAttribute("x2", String(x + (Math.random() - 0.5) * 4));
      drop.setAttribute("y2", String(y + length));
      drop.setAttribute("stroke", "rgba(100, 150, 255, 0.6)");
      drop.setAttribute("stroke-width", "1.5");
      drop.setAttribute("stroke-linecap", "round");
      drop.setAttribute("class", "rain-drop");
      drop.style.transformOrigin = `${x}px ${y}px`;
      drop.style.transition = `transform ${0.5 + Math.random() * 0.5}s linear, opacity ${0.5 + Math.random() * 0.5}s ease-out`;
      rainGroup.append(drop);
      
      // Animate rain drop falling
      setTimeout(() => {
        drop.style.transform = `translate(0, 450px)`;
        drop.style.opacity = "0";
      }, Math.random() * 500);
    }
    
    this.svg.append(rainGroup);
    
    // Steam/sizzle effect where rain hits fire
    if (this.forestFireZones) {
      this.createSizzleEffect();
    }
    
    // Remove rain effect after duration
    setTimeout(() => {
      rainGroup.style.transition = "opacity 1s ease-out";
      rainGroup.style.opacity = "0";
      setTimeout(() => rainGroup.remove(), 1000);
    }, 4000);
  }

  createSizzleEffect() {
    if (!this.svg || !this.forestFireZones) return;
    
    for (const zone of this.forestFireZones) {
      if (!zone.burning) continue;
      
      const sizzleCount = 15;
      for (let i = 0; i < sizzleCount; i++) {
        setTimeout(() => {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.random() * zone.radius * 0.8;
          const sx = zone.x + Math.cos(angle) * dist;
          const sy = zone.y + Math.sin(angle) * dist;
          
          const sizzle = document.createElementNS(SVG_NAMESPACE, "g");
          sizzle.setAttribute("class", "sizzle-effect");
          
          // Steam puff
          for (let p = 0; p < 3; p++) {
            const puff = document.createElementNS(SVG_NAMESPACE, "circle");
            puff.setAttribute("cx", String(sx + (Math.random() - 0.5) * 10));
            puff.setAttribute("cy", String(sy + (Math.random() - 0.5) * 10));
            puff.setAttribute("r", String(3 + Math.random() * 5));
            puff.setAttribute("fill", "rgba(200, 220, 255, 0.5)");
            puff.setAttribute("class", "steam-puff");
            puff.style.transition = "transform 1.5s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 1s ease-out, r 1s ease-out";
            sizzle.append(puff);
            
            requestAnimationFrame(() => {
              puff.style.transform = `translate(${Math.random() - 0.5} * 30, ${-40 - Math.random() * 30}px) scale(2)`;
              puff.style.opacity = "0";
              puff.setAttribute("r", "1");
            });
          }
          
          this.svg.append(sizzle);
          setTimeout(() => sizzle.remove(), 2000);
        }, i * 100);
      }
    }
  }
}
