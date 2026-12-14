// The countdown is advisory. Only a configured, in-stock product can enable checkout.
export function openingText(now = Date.now()) {
  const days = Math.ceil((Date.parse("2026-12-17T00:00:00+08:00") - now) / 86400000);
  return days > 0 ? days + "天后开启" : "即将开启";
}
