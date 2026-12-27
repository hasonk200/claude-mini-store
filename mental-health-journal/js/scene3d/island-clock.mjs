// Toronto civil time, including the DST transition. No weather or location API.
const toronto = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  hourCycle: 'h23',
  month: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});
function localSky(date = new Date()) {
  const parts = Object.fromEntries(toronto.formatToParts(date).map((p) => [p.type, +p.value]));
  return { hour: parts.hour + parts.minute / 60, winter: parts.month <= 3 || parts.month === 12 };
}
const presets = { day: 13, dusk: 18, night: 22 };
const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
function shade(hour) {
  if (hour < 12) return 2 - 2 * smooth((hour - 5) / 2.5);
  return 2 * smooth((hour - 16.5) / 3);
}
function phase(hour) {
  if (hour < 6 || hour >= 19) return 'night';
  return hour >= 17 || hour < 7 ? 'dusk' : 'day';
}
function skyHour(mode, actual, elapsed) {
  if (mode === 'cycle') return (13 + elapsed / 4) % 24;
  return presets[mode] ?? actual;
}
export { localSky, phase, shade, skyHour };
