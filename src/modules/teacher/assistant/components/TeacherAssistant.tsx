import { env } from "@/config/env";

import { TeacherAssistantWidget } from "./TeacherAssistantWidget";

/** The teacher AI assistant, shown only when VITE_TEACHER_ASSISTANT=true. */
export function TeacherAssistant() {
  return env.teacherAssistant ? <TeacherAssistantWidget /> : null;
}
