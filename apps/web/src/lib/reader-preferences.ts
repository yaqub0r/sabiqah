const preferenceKey = "sabiqah-reader-text-v1";
const defaultPreferences = {
  mode: "bilingual",
  language: "en",
  theme: "paper",
  english: 18,
  arabic: 26,
} as const;
export type ReadingPreferences = {
  mode: "bilingual" | "reading";
  language: "en" | "ar";
  theme: "paper" | "low-glare" | "dark";
  english: number;
  arabic: number;
};

export function readReaderPreferences(): ReadingPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}");
    const size = (
      value: unknown,
      min: number,
      max: number,
      fallback: number,
    ) =>
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max
        ? value
        : fallback;
    return {
      mode: saved.mode === "reading" ? "reading" : "bilingual",
      language: saved.language === "ar" ? "ar" : "en",
      theme:
        saved.theme === "low-glare" || saved.theme === "dark"
          ? saved.theme
          : "paper",
      english: size(saved.english, 16, 32, defaultPreferences.english),
      arabic: size(saved.arabic, 22, 40, defaultPreferences.arabic),
    };
  } catch {
    return { ...defaultPreferences };
  }
}
export function saveReaderPreferences(preferences: ReadingPreferences) {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(preferences));
  } catch {
    // Settings still work for this visit when storage is blocked.
  }
}
