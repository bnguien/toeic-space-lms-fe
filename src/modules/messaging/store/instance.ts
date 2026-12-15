import { useAuthStore } from "@/modules/auth";
import { onTeacherDataChanged } from "@/shared/utils/teacherDataChanged";
import { messagingApi } from "../api/messaging.api";
import { MessagingHubClient, createMessagingHub } from "../api/messagingHub";
import { createMessagingStore } from "./messagingStore";

const signedInUser = () => {
  const auth = useAuthStore.getState();
  return auth.status === "authenticated" ? (auth.user?.id ?? null) : null;
};

/** The application-wide MessagingHub connection; the token comes from the existing auth session. */
export const messagingHub = new MessagingHubClient(createMessagingHub, () => ({
  userId: signedInUser(),
  accessToken: useAuthStore.getState().accessToken,
}));

export const messagingStore = createMessagingStore({
  api: messagingApi,
  hub: messagingHub,
  isVisible: () => typeof document === "undefined" || document.visibilityState === "visible",
});

// Sign-out or another account in this tab: drop the session before anything else can arrive.
let lastUser = signedInUser();
useAuthStore.subscribe(() => {
  const user = signedInUser();
  if (user === lastUser) return;
  lastUser = user;
  messagingStore.getState().stop();
});

// The teacher assistant sent messages on the teacher's behalf: refresh the list and the navbar badge.
onTeacherDataChanged(({ entities }) => {
  if (!entities.includes("message") || signedInUser() === null) return;
  void messagingStore.getState().loadConversations();
  void messagingStore.getState().refreshUnread();
});
