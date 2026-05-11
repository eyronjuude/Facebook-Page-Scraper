/**
 * AdSpy language list. Uses ISO 639-2/B (bibliographic) 3-letter codes,
 * matching AdSpy's own examples (`fre` not `fra`, `ger` not `deu`).
 *
 * Submitted to AdSpy verbatim as the `languages` array. UI shows
 * `Label (code)` with the code in monospace.
 */
import type { CodeOption } from "./options";

export const LANGUAGE_OPTIONS = [
  { value: "eng", label: "English" },
  { value: "spa", label: "Spanish" },
  { value: "fre", label: "French" },
  { value: "ger", label: "German" },
  { value: "ita", label: "Italian" },
  { value: "por", label: "Portuguese" },
  { value: "dut", label: "Dutch" },
  { value: "rus", label: "Russian" },
  { value: "jpn", label: "Japanese" },
  { value: "chi", label: "Chinese" },
  { value: "kor", label: "Korean" },
  { value: "ara", label: "Arabic" },
  { value: "hin", label: "Hindi" },
  { value: "tur", label: "Turkish" },
  { value: "pol", label: "Polish" },
  { value: "swe", label: "Swedish" },
  { value: "dan", label: "Danish" },
  { value: "fin", label: "Finnish" },
  { value: "nor", label: "Norwegian" },
  { value: "gre", label: "Greek" },
  { value: "cze", label: "Czech" },
  { value: "hun", label: "Hungarian" },
  { value: "ind", label: "Indonesian" },
  { value: "vie", label: "Vietnamese" },
  { value: "tha", label: "Thai" },
  { value: "heb", label: "Hebrew" },
  { value: "ukr", label: "Ukrainian" },
  { value: "rum", label: "Romanian" },
  { value: "bul", label: "Bulgarian" },
  { value: "hrv", label: "Croatian" },
  { value: "tgl", label: "Tagalog" },
  { value: "may", label: "Malay" },
] as const satisfies readonly CodeOption[];

export type LanguageCode = (typeof LANGUAGE_OPTIONS)[number]["value"];

const LANGUAGE_LABEL_BY_CODE: Record<string, string> = Object.fromEntries(
  LANGUAGE_OPTIONS.map((o) => [o.value, o.label]),
);

export function getLanguageLabel(code: string | null | undefined): string {
  if (!code) return "—";
  return LANGUAGE_LABEL_BY_CODE[code] ?? code;
}
