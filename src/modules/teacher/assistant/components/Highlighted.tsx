import { Fragment, useMemo } from "react";

import { highlightPieces } from "../utils/teacherText";
import styles from "./TeacherAssistant.module.css";

/** Plain text with dates / times in the accent colour and counts in semibold. Text only: React escapes it. */
export function Highlighted({ text }: { text: string }) {
  const pieces = useMemo(() => highlightPieces(text), [text]);
  return (
    <>
      {pieces.map((piece, index) =>
        piece.kind === "date" ? (
          <span key={index} className={styles.hlDate}>
            {piece.text}
          </span>
        ) : piece.kind === "count" ? (
          <span key={index} className={styles.hlCount}>
            {piece.text}
          </span>
        ) : (
          <Fragment key={index}>{piece.text}</Fragment>
        ),
      )}
    </>
  );
}
