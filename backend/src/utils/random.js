function randomColor() {
  const palette = [
    "#2a9d8f",
    "#e76f51",
    "#ff9f1c",
    "#8ecae6",
    "#c77dff",
    "#90be6d",
    "#f28482",
    "#00b4d8"
  ];

  return palette[Math.floor(Math.random() * palette.length)];
}

function randomName() {
  const prefixes = ["Star", "Nova", "Nebula", "Orbit", "Comet", "Lunar", "Solar"];
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${prefixes[Math.floor(Math.random() * prefixes.length)]}-${suffix}`;
}

module.exports = { randomColor, randomName };
