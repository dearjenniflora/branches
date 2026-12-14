// Coordinates on the four turns of the gold garland in tree-stardust.
const bulbs = [
  [900, 954], [806, 960], [650, 955], [467, 950], [296, 924], [196, 873],
  [128, 859], [784, 740], [691, 737], [554, 704], [421, 703], [307, 684],
  [247, 654], [702, 520], [642, 507], [568, 520], [470, 482], [389, 470],
  [329, 461], [589, 298], [549, 285], [502, 259], [452, 275], [403, 263]
];

export function lightTree(button) {
  if (!button || button.querySelector("svg")) return;
  button.insertAdjacentHTML("beforeend", `
    <svg viewBox="0 0 1000 1160" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="postal-halo">
          <stop stop-color="#fff8ce"/>
          <stop offset=".18" stop-color="#ffd277" stop-opacity=".82"/>
          <stop offset="1" stop-color="#ffb856" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${bulbs.map(([x,y], i) => `
        <g class="postal-bulb" transform="translate(${x} ${y})" style="--phase:-${i * .71}s;--delay:${i * 34}ms">
          <circle r="${i % 3 === 0 ? 43 : 30}" fill="url(#postal-halo)"/>
          <circle r="4.5" fill="#fff8db"/>
        </g>`).join("")}
      <g class="postal-bulb postal-star" transform="translate(500 118) scale(2.25)" style="--phase:-1s;--delay:820ms">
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
