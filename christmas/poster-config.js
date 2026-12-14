export const treeStyles = {
  classic: { label: "经典红绿", image: new URL("./assets/tree-classic.png", import.meta.url).href },
  frost: { label: "梦幻蓝白", image: new URL("./assets/tree-frost.png", import.meta.url).href }
};

export const nicknameParts = {
  adjectives: ["安静的", "温柔的", "闪闪的", "迷糊的", "勇敢的", "暖呼呼的"],
  nouns: ["雪松", "小鹿", "灯盏", "雪球", "橘子", "月亮", "星星", "梅花"]
};

// Add image: "./assets/avatars/example.png" to replace a temporary monogram.
export const avatarPresets = [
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
