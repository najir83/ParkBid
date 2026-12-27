function check(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function stay(start, end, now = Date.now()) {
  const from = Date.parse(start);
  const to = Date.parse(end);
  const halfHour = 1800000;
  check(
    from >= now &&
      to > from &&
      to - from <= 86400000 &&
      from % halfHour === 0 &&
      to % halfHour === 0,
    400,
    "Use future times on half-hour boundaries, maximum 24 hours",
  );
  return {
    from: new Date(from),
    to: new Date(to),
    minutes: (to - from) / 60000,
  };
}
function price(zone, minutes) {
  return zone.pricing === "FLAT"
    ? zone.ratePaise
    : Math.ceil((zone.ratePaise * minutes) / 60);
}
function candidates(slots, blocked) {
  return slots
    .filter((s) => s.status === "ACTIVE" && !blocked.has(String(s._id)))
    .sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
}
module.exports = { check, stay, price, candidates };
