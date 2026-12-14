export const treeStyles = {
  classic: {
    image: new URL("./assets/tree-stardust-small.webp", import.meta.url).href,
    full: new URL("./assets/tree-stardust.webp", import.meta.url).href,
    original: new URL("./assets/tree-stardust.png", import.meta.url).href
  }
};

// Read-only mapping for previously created trees.
export const legacyAvatars = [
  { id: "pine", label: "松", background: "#365a54", ink: "#f3dfb5" },
  { id: "snow", label: "雪", background: "#455a7a", ink: "#f2f0f5" },
  { id: "star", label: "星", background: "#745445", ink: "#f6dca7" },
  { id: "moon", label: "月", background: "#63526f", ink: "#f2e3ed" }
];

export const posterSize = { width: 750, height: 1000, scale: 2 };

export const posterText = {
  firstLine: "来给我的圣诞树",
  secondLine: ["挂个", "祝福", "吧！"],
  scan: "长按识别",
  invitation: nickname => `给${nickname}挂个祝福`,
  subline: "独立域名，不易被封",
  brand: "枝间 · BRANCHES"
};
