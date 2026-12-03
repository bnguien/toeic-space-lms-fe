/**
 * LMS: the practice space (`/practice/exam`, `/practice/listening`, `/practice/reading`,
 * `/practice/history`) is not routed, so every "Về Luyện đề / nghe / đọc" exit of the player goes
 * to the student home instead (unless the opener passed its own `state.from`).
 */
export const PRACTICE_HOME = "/my-classes";
export const PRACTICE_HOME_LABEL = "Về lớp học";
