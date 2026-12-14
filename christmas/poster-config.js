function treeStyle(id, label) {
  const asset = suffix => new URL("./assets/tree-" + id + suffix, import.meta.url).href;
  return { label, image: asset("-small.webp"), full: asset(".webp"), original: asset(".png") };
}

export const treeStyles = {
  classic: treeStyle("classic", "经典红绿"),
  frost: treeStyle("frost", "梦幻蓝白")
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
