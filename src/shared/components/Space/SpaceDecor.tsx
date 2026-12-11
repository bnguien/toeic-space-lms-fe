import styles from "./Space.module.css";

/** Background like the StudyChill course space: ink circle, square, triangle + blue / pink fills and corner arcs. */
export function SpaceDecor() {
  return (
    <div className={styles.decor} aria-hidden="true">
      <i className={styles.corner} />
      <i className={`${styles.arc} ${styles.arcTop}`} />
      <i className={`${styles.arc} ${styles.arcBottom}`} />
      <i className={`${styles.shape} ${styles.circle} ${styles.s1}`} />
      <i className={`${styles.shape} ${styles.square} ${styles.s2}`} />
      <i className={`${styles.shape} ${styles.triangle} ${styles.s3}`} />
      <i className={`${styles.shape} ${styles.circle} ${styles.s4}`} />
      <i className={`${styles.shape} ${styles.square} ${styles.s5}`} />
      <i className={`${styles.shape} ${styles.triangle} ${styles.fill} ${styles.s6}`} />
    </div>
  );
}
