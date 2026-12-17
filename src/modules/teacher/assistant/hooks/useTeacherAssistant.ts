import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { httpClient } from "@/services/http";
import { emitTeacherDataChanged } from "@/shared/utils/teacherDataChanged";

import {
  createTeacherAssistantApi,
  isAlreadyDecided,
  teacherAssistantError,
} from "../api/teacherAssistant.api";
import {
  AssistantSession,
  type SessionTiming,
  type TeacherAssistantPort,
} from "../utils/assistantSession";
import { applyTeacherChanges } from "../utils/teacherChanges";

/** One conversation for the teacher shell; the widget keeps it while the teacher moves between pages. */
export function useTeacherAssistant(api?: TeacherAssistantPort, timing?: Partial<SessionTiming>) {
  // The app has a single QueryClient for its lifetime, so the session can keep the one it was created with.
  const client = useQueryClient();

  const [session] = useState(
    () =>
      new AssistantSession({
        api: api ?? createTeacherAssistantApi(httpClient),
        describeError: teacherAssistantError,
        isDecidedError: isAlreadyDecided,
        timing,
        // What the assistant just did shows up at once in the open views (no reload).
        onChanges: (changes) => void applyTeacherChanges(client, changes, emitTeacherDataChanged),
      }),
  );

  useEffect(() => {
    session.attach();
    return () => session.dispose();
  }, [session]);

  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  return { session, ...state };
}
