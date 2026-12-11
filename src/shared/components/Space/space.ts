import styles from "./Space.module.css";

/** Class names of the workspace style, for pages composing their own panels. */
export const spaceStyles = styles;

/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
