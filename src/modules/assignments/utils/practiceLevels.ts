/** Levels of the practice bank (the Level practice sets), 1 = Căn bản 450+ … 5 = Chuyên sâu 850+. */
export const LEVEL_NAMES = ["Căn bản", "Sơ cấp", "Trung cấp", "Nâng cao", "Chuyên sâu"];

export const levelsLabel = (levels: number[]) =>
  levels.length === 0
    ? "Mọi mức độ"
    : [...levels]
        .sort((a, b) => a - b)
        .map((level) => LEVEL_NAMES[level - 1])
        .join(", ");
