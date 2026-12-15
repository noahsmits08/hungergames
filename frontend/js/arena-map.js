import { TRIBUTE_COLORS } from "./config.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export class ArenaMap {
  constructor({ stage, viewport, loading }) {
    this.stage = stage;
    this.viewport = viewport;
    this.loading = loading;
    this.svg = null;
    this.markers = new Map();
  }

  async load() {
    const response = await fetch("/Assets/Map.svg");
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
    this.viewport.replaceChildren(this.svg);
    this.loading.classList.add("is-hidden");
  }

  render(simulation) {
    if (!this.svg) return;

    const knownIds = new Set(simulation.tributes.map((tribute) => String(tribute.id)));
    for (const [id, marker] of this.markers) {
      if (!knownIds.has(id)) {
        marker.remove();
        this.markers.delete(id);
      }
    }

    simulation.tributes.forEach((tribute, index) => {
      const id = String(tribute.id);
      let marker = this.markers.get(id);
      if (!marker) {
        marker = document.createElementNS(SVG_NAMESPACE, "circle");
        marker.setAttribute("id", `Tribuut-${id}`);
        marker.setAttribute("r", "5");
        marker.setAttribute("stroke", "#f7f1df");
        marker.setAttribute("stroke-width", "1.1");
        const title = document.createElementNS(SVG_NAMESPACE, "title");
        marker.append(title);
        this.svg.append(marker);
        this.markers.set(id, marker);
      }

      marker.setAttribute("cx", Number(tribute.x).toFixed(2));
      marker.setAttribute("cy", Number(tribute.y).toFixed(2));
      marker.setAttribute("fill", TRIBUTE_COLORS[index % TRIBUTE_COLORS.length]);
      marker.setAttribute("class", tribute.isOut ? "tribute-departed" : "tribute-active");
      marker.firstElementChild.textContent = `District ${tribute.district}: ${tribute.name} ${tribute.lastname}`;
    });

    const elapsed = simulation.getElapsedTime();
    const isNight = simulation.nightOverride === null
      ? elapsed >= simulation.dayDuration
      : simulation.nightOverride;
    this.stage.classList.toggle("is-night", isNight);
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
    this.svg.append(image);
    window.setTimeout(() => image.remove(), 7500);
  }

  showMutt(zone) {
    if (!this.svg) return;
    if (zone.asset) {
      this.addHazard(zone.asset, zone.x, zone.y, 52, "mutt-hazard");
      return;
    }

    const marker = document.createElementNS(SVG_NAMESPACE, "g");
    marker.setAttribute("class", "hazard-image mutt-hazard");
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
    window.setTimeout(() => marker.remove(), 7500);
  }

  shake() {
    this.stage.classList.remove("is-shaking");
    void this.stage.offsetWidth;
    this.stage.classList.add("is-shaking");
    window.setTimeout(() => this.stage.classList.remove("is-shaking"), 500);
  }

  clearHazards() {
    this.svg?.querySelectorAll(".hazard-image").forEach((hazard) => hazard.remove());
  }
}
