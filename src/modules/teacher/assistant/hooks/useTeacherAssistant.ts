import { useEffect, useState, useSyncExternalStore } from "react";

import { httpClient } from "@/services/http";

import { createTeacherAssistantApi, teacherAssistantError } from "../api/teacherAssistant.api";
import {
  AssistantSession,
  type SessionTiming,
  type TeacherAssistantPort,
} from "../utils/assistantSession";

/** One conversation for the teacher shell; the widget keeps it while the teacher moves between pages. */
export function useTeacherAssistant(api?: TeacherAssistantPort, timing?: Partial<SessionTiming>) {
  const [session] = useState(
    () =>
      new AssistantSession({
        api: api ?? createTeacherAssistantApi(httpClient),
        describeError: teacherAssistantError,
        timing,
      }),
  );

  useEffect(() => {
    session.attach();
    return () => session.dispose();
  }, [session]);

  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  return { session, ...state };
}
