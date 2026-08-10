/**
 * First-pass content check.
 *
 * This is the cheap deterministic half — a blocklist and some structural rules.
 * The LLM moderation call lives server-side and runs after this. Players cannot
 * name items in v1, so the only untrusted text here is the model's own output.
 */

/** Deliberately narrow: slurs and sexual content aimed at a family-friendly crafting game. */
const BLOCKED_PATTERNS: RegExp[] = [
  /\b(n[i1]gg|f[a4]gg|k[i1]ke|sp[i1]c|ch[i1]nk|tr[a4]nny)/i,
  /\b(rape|molest|incest|pedo|paedo)/i,
  /\b(cum|dildo|blowjob|handjob|anal|penis|vagina|cock|tits)\b/i,
  /\b(heroin|cocaine|meth(amphetamine)?|fentanyl)\b/i,
  /\b(suicide|self[- ]harm)\b/i,
];

/** Real-world brands and IP the style guide forbids, so generated names stay original. */
const IP_PATTERNS: RegExp[] = [
  /\b(minecraft|zelda|pokemon|pokémon|mario|stardew|terraria|runescape|nintendo|disney|marvel)\b/i,
  /\b(excalibur|mjolnir|sting|andúril|anduril)\b/i,
];

export interface ModerationVerdict {
  ok: boolean;
  reason?: string;
}

export function screenText(...parts: (string | undefined)[]): ModerationVerdict {
  const text = parts.filter(Boolean).join(' ');
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) return { ok: false, reason: 'blocklist match' };
  }
  for (const pattern of IP_PATTERNS) {
    if (pattern.test(text)) return { ok: false, reason: 'real-world brand or IP reference' };
  }
  // A name that is mostly punctuation or one long token reads as an injection attempt.
  if (/[<>{}[\]|\\]/.test(text)) return { ok: false, reason: 'contains markup characters' };
  return { ok: true };
}
