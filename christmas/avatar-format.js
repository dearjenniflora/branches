export const avatarSize = 192;
export const jpegPrefix = "data:image/jpeg;base64,";
export const maxAvatarLength = 32768;

// Accept a single emoji, including flags, skin tones and joined families.
const emoji = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
export function isEmoji(value) {
  return typeof value === "string" && value.length <= 64 && emoji.test(value);
}
