import classOcean from "@/assets/cards/class-card-ocean.webp";
import classRose from "@/assets/cards/class-card-rose.webp";
import examOcean from "@/assets/cards/exam-card-ocean.webp";
import examRose from "@/assets/cards/exam-card-rose.webp";

/** Built-in pastel artwork: exams / practice sets use the clay study art, classes the mascot by the sea. */
export const CARD_ART = {
  examOcean,
  examRose,
  classOcean,
  classRose,
} as const;
export type CardArt = keyof typeof CARD_ART;

/** Alternates the two tones of an art family across a grid. */
export const cardArt = (family: "exam" | "class", index: number): CardArt =>
  `${family}${index % 2 ? "Rose" : "Ocean"}` as CardArt;
