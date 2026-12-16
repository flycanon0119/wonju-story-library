// Keep the stored slot label unchanged for reservation and video checks.
export function durationLabel(value) {
  return String(value ?? '').replace(/ · (40|60)분$/, ' · 최대 $1분');
}
