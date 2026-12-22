import { BadRequestException } from "@nestjs/common";
import type { WordRuleDto } from "./post-moderation.dto";

const WORD_CHARACTER = "[\\p{L}\\p{M}\\p{N}_]";

function cleanText(text: string): string {
  return text.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function normalizeWordRules(rules: WordRuleDto[]): WordRuleDto[] {
  const seen = new Set<string>();
  return rules.map((rule) => {
    const text = cleanText(rule.text);
    if (!text) throw new BadRequestException("Укажите слово или фразу для каждого правила.");
    const key = text.toLowerCase();
    if (seen.has(key)) throw new BadRequestException("Уберите повторяющиеся слова и фразы из списка.");
    seen.add(key);
    return { text, match: rule.match, caseSensitive: rule.caseSensitive };
  });
}

export function wordViolation(
  filter: { enabled: boolean; rules: WordRuleDto[] },
  { title, description }: { title: string; description: string },
): string | null {
  if (!filter.enabled) return null;
  const texts = [cleanText(title), cleanText(description)];
  let descriptionMatches = false;
  for (const { text, match, caseSensitive } of filter.rules) {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const start = match === "whole" || match === "prefix" ? "(?<!" + WORD_CHARACTER + ")" : "";
    const end = match === "whole" || match === "suffix" ? "(?!" + WORD_CHARACTER + ")" : "";
    const pattern = new RegExp(start + escaped + end, caseSensitive ? "u" : "iu");
    if (pattern.test(texts[0])) {
      return "В заголовке найдено запрещённое слово или фраза. Измените заголовок и попробуйте снова.";
    }
    descriptionMatches ||= pattern.test(texts[1]);
  }
  return descriptionMatches
    ? "В описании найдено запрещённое слово или фраза. Измените описание и попробуйте снова."
    : null;
}

export function duplicateTextKey(text: string): string {
  return cleanText(text).toLowerCase();
}
