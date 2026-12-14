// Light positions use the 360 × 480 painting as their coordinate system.
// The SVG and the image both use "contain", including on short screens.
const bulbs = [
  [104, 444], [182, 419], [298, 409], [95, 382], [241, 365], [137, 364],
  [97, 311], [221, 289], [153, 285], [243, 269], [126, 258], [198, 246],
  [243, 229], [158, 201], [206, 184], [135, 177], [158, 146], [200, 134], [190, 102]
];

export function lightTree(button) {
  if (!button || button.querySelector("svg")) return;
  button.insertAdjacentHTML("beforeend", `
    <svg viewBox="0 0 360 480" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="postal-halo">
          <stop stop-color="#fff8ce"/>
          <stop offset=".18" stop-color="#ffd277" stop-opacity=".82"/>
          <stop offset="1" stop-color="#ffb856" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${bulbs.map(([x,y], i) => `
        <g class="postal-bulb" transform="translate(${x} ${y})" style="--phase:-${i * .71}s;--delay:${i * 34}ms">
          <circle r="${i % 3 === 0 ? 17 : 12}" fill="url(#postal-halo)"/>
          <circle r="2.4" fill="#fff8db"/>
        </g>`).join("")}
      <g class="postal-bulb postal-star" transform="translate(176 42)" style="--phase:-1s;--delay:660ms">
        <circle r="42" fill="url(#postal-halo)"/>
        <path fill="#fff3c8" d="M0-28 Q2-3 23 0 Q2 3 0 28 Q-2 3-23 0 Q-2-3 0-28Z"/>
      </g>
    </svg>`);
  const spark = () => {
    button.classList.remove("is-lit");
    // Replay the trail even for a second tap while the first one is finishing.
    void button.offsetWidth;
    button.classList.add("is-lit");
  };
  button.addEventListener("click", spark);
  button.addEventListener("animationend", event => {
    if (event.animationName === "postal-flare" && event.target.classList.contains("postal-star")) {
      button.classList.remove("is-lit");
    }
  });
  return spark;
}

let noticeTimer;
export function notice(text) {
  const region = document.getElementById("postal-notice");
  if (!region) return;
  clearTimeout(noticeTimer);
  region.textContent = "";
  if (!text) return;
  void region.offsetWidth;
  region.textContent = text;
  noticeTimer = setTimeout(() => { region.textContent = ""; }, 2400);
}
