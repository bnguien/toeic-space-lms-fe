import { createContext, useContext } from "react";

import type { QuestionSource } from "../../components/questions/AssignmentQuestionsDrawer";

export type { QuestionSource };

export interface AssistantLinks {
  showQuestions: (source: QuestionSource) => void;
  /** Leaves the panel for an in-app page (the widget closes on phones). */
  navigate: () => void;
}

export const AssistantLinksContext = createContext<AssistantLinks | null>(null);

/** Quick links of the widget; null outside it (cards then render without them). */
export const useAssistantLinks = () => useContext(AssistantLinksContext);
