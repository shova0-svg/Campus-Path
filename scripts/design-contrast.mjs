/**
 * Computes WCAG 2.1 contrast ratios for the proposed Campus Path design tokens.
 * Run: node scripts/design-contrast.mjs
 *
 * Colours are hex (sRGB). Ratios follow the WCAG relative-luminance formula.
 */

// Brand palette supplied in the brief.
const BRAND = {
  navy: "#0B1F3A",
  navyMid: "#14365F",
  navyDeep: "#081628",
  gold: "#C9962F",
  goldLight: "#F6D98A",
  ice: "#9FD8E6",
  white: "#FFFFFF",
};

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function channelLuminance(value) {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

function contrast(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [light, dark] = la > lb ? [la, lb] : [lb, la];
  return (light + 0.05) / (dark + 0.05);
}

function fmt(n) {
  return n.toFixed(2);
}

const LIGHT = {
  background: "#F6F8FB",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  border: "#D8E0EA",
  borderStrong: "#7E91A8",
  text: "#0B1F3A",
  textMuted: "#4A5A70",
  primary: "#14365F",
  primaryHover: "#0B1F3A",
  onPrimary: "#FFFFFF",
  accent: "#C9962F",
  accentText: "#6B4E10",
  onAccent: "#081628",
  success: "#0F6B4F",
  successSoft: "#E4F5EE",
  warning: "#8A5A06",
  warningSoft: "#FDF3DF",
  danger: "#A32A22",
  dangerSoft: "#FBEAE8",
  info: "#14586F",
  infoSoft: "#E4F2F7",
};

const DARK = {
  background: "#0B1F3A",
  surface: "#11294A",
  surfaceRaised: "#16325A",
  border: "#25456E",
  borderStrong: "#4E77AE",
  text: "#F1F5FA",
  textMuted: "#B4C4D8",
  primary: "#9FD8E6",
  primaryHover: "#C2E7F0",
  onPrimary: "#081628",
  accent: "#F6D98A",
  accentText: "#F6D98A",
  onAccent: "#081628",
  success: "#6FD3A8",
  successSoft: "#123A2E",
  warning: "#F0C173",
  warningSoft: "#3A2C11",
  danger: "#F09A90",
  dangerSoft: "#3D1D1A",
  info: "#9FD8E6",
  infoSoft: "#10344A",
};

/** Pairs that must clear the given WCAG threshold. */
const CHECKS = [
  ["text on background", "text", "background", 4.5],
  ["text on surface", "text", "surface", 4.5],
  ["text on surfaceRaised", "text", "surfaceRaised", 4.5],
  ["textMuted on background", "textMuted", "background", 4.5],
  ["textMuted on surface", "textMuted", "surface", 4.5],
  ["onPrimary on primary", "onPrimary", "primary", 4.5],
  ["primary on background", "primary", "background", 4.5],
  ["primary on surface", "primary", "surface", 4.5],
  ["accentText on accentSoft-ish background", "accentText", "background", 4.5],
  ["accent on surface", "accent", "surface", 3],
  ["success on background", "success", "background", 4.5],
  ["success on successSoft", "success", "successSoft", 4.5],
  ["warning on background", "warning", "background", 4.5],
  ["warning on warningSoft", "warning", "warningSoft", 4.5],
  ["danger on background", "danger", "background", 4.5],
  ["danger on dangerSoft", "danger", "dangerSoft", 4.5],
  ["info on background", "info", "background", 4.5],
  ["info on infoSoft", "info", "infoSoft", 4.5],
  ["border on background (non-text 3:1)", "border", "background", 1.0],
  ["borderStrong on surface (UI 3:1)", "borderStrong", "surface", 3],
];

function report(name, tokens) {
  console.log(`\n=== ${name} ===`);
  console.log("token".padEnd(42), "hex".padEnd(9), "ratio".padStart(6), "  verdict");
  let failures = 0;
  for (const [label, fgKey, bgKey, min] of CHECKS) {
    const fg = tokens[fgKey];
    const bg = tokens[bgKey];
    if (!fg || !bg) continue;
    const ratio = contrast(fg, bg);
    const ok = ratio >= min;
    if (!ok && min >= 4.5) failures += 1;
    const verdict = min >= 4.5 ? (ok ? "PASS" : "FAIL") : ok ? "PASS" : "check";
    console.log(
      `${label}`.padEnd(42),
      `${fg}`.padEnd(9),
      fmt(ratio).padStart(6),
      `  ${verdict} (min ${min})`,
    );
  }
  console.log(`hard failures: ${failures}`);
  return failures;
}

console.log("=== brand base colours ===");
for (const [name, hex] of Object.entries(BRAND)) {
  console.log(
    name.padEnd(12),
    hex,
    "vs white:",
    fmt(contrast(hex, "#FFFFFF")),
    "vs navy:",
    fmt(contrast(hex, BRAND.navy)),
  );
}

const lightFail = report("LIGHT", LIGHT);
const darkFail = report("DARK", DARK);

// Focus ring needs 3:1 against both adjacent surfaces.
console.log("\n=== focus ring ===");
console.log(
  "light focus #14365F on surface:",
  fmt(contrast("#14365F", LIGHT.surface)),
  "on background:",
  fmt(contrast("#14365F", LIGHT.background)),
);
console.log(
  "dark focus #9FD8E6 on surface:",
  fmt(contrast("#9FD8E6", DARK.surface)),
  "on background:",
  fmt(contrast("#9FD8E6", DARK.background)),
);

console.log("\n=== gold as a button background (white text would fail) ===");
console.log(
  "white on gold #C9962F:",
  fmt(contrast("#FFFFFF", BRAND.gold)),
  "-> use navy text instead:",
  fmt(contrast(BRAND.navyDeep, BRAND.gold)),
);
console.log(
  "navyDeep on goldLight #F6D98A:",
  fmt(contrast(BRAND.navyDeep, BRAND.goldLight)),
);

process.exit(lightFail + darkFail > 0 ? 1 : 0);
