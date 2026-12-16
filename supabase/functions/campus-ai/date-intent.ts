import type { When } from "../_shared/dhaka-time.ts";

/**
 * Server-side date intent from the user's own words — the model never computes dates.
 *
 * Matching is deliberately narrow. Bare substring tests fired on unrelated words:
 * `kalo` (dark) and `kalam` (pen) matched /kal/ and were read as "tomorrow", and
 * `আজান` (the call to prayer) matched /আজ/ and was read as "today".
 *
 * Latin cues are therefore \b-bounded. Bangla has no word boundaries, so a cue is
 * rejected when it is glued to a following Bengali letter (U+0980–U+09FF) — which is
 * what separates `আজ` (today) from `আজান`/`আজিম`/`আজগর`/`আজব`. Forms that legitimately
 * carry a suffix, like `আজকের` (today's), get their own rule ahead of the bare one.
 */
const BN = "\\u0980-\\u09FF";

export function inferWhenFromText(text: string): When | undefined {
  const t = text.toLowerCase();

  // Day after tomorrow — most specific, so it is tested first.
  if (/পরশু|\bporshu\b|\bday after tomorrow\b/.test(t)) return { kind: "relative", offset: 2 };

  // Yesterday.
  if (/গতকাল|\bgotokal\b|\byesterday\b/.test(t)) return { kind: "relative", offset: -1 };

  // "today's" — must precede the bare-আজ rule, which the suffix would otherwise block.
  if (/আজকের|\bajker\b|\btoday\b|\bajer\b/.test(t)) return { kind: "relative", offset: 0 };

  // Tomorrow, in its suffixed and Latin spellings.
  if (/কালকে|\bkalke\b|\bkalker\b|\btomorrow\b/.test(t)) return { kind: "relative", offset: 1 };

  // Bare আজ / কাল — only when not glued to a following Bengali letter.
  if (new RegExp(`আজ(?![${BN}])`).test(t)) return { kind: "relative", offset: 0 };
  if (new RegExp(`কাল(?![${BN}])`).test(t)) return { kind: "relative", offset: 1 };

  // Standalone Banglish "kal" is a legitimate spelling of tomorrow; "kalo" is not.
  if (/\bkal\b/.test(t)) return { kind: "relative", offset: 1 };

  const weekdays = [
    ["রবিবার", "sunday", "robibar"],
    ["সোমবার", "monday", "sombar"],
    ["মঙ্গলবার", "tuesday", "mongolbar"],
    ["বুধবার", "wednesday", "budhbar"],
    ["বৃহস্পতিবার", "thursday", "brihospotibar"],
    ["শুক্রবার", "friday", "shukrobar"],
    ["শনিবার", "saturday", "shonibar"],
  ];
  for (const [i, words] of weekdays.entries()) {
    const [bangla, english, banglish] = words;
    if (t.includes(bangla!) || new RegExp(`\\b(?:${english}|${banglish})\\b`).test(t))
      return { kind: "weekday", weekday: i, which: "this" };
  }
  return undefined;
}
