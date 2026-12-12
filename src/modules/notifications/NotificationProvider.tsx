import { useQueryClient } from "@tanstack/react-query";
import { meetingKey } from "@/modules/classroom";
import { destination, isPostNotice, meetingClass } from "./destination";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { HubConnectionBuilder } from "@microsoft/signalr";
import { useAuthStore } from "@/modules/auth";
import { env } from "@/config/env";
import { notificationApi } from "./api";
import { toast, useToastStore } from "@/shared/components/ui/Toast/toast-store";
import { Inbox, noticeDetail, type Notice } from "./inbox";
import { InboxContext } from "./context";
import { isMaterialNotice, materialDestination } from "./materialDestination";

export function NotificationProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);
  const userId = useAuthStore((s) => (s.status === "authenticated" ? s.user?.id : null));
  const [session, setSession] = useState<{ id: string; inbox: Inbox } | null>(null);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const inbox = new Inbox(notificationApi(controller.signal));

    const hub = new HubConnectionBuilder()
      .withUrl(env.apiBaseUrl + "/notification/hubs/notifications", {
        withCredentials: true,
        accessTokenFactory: () => {
          const auth = useAuthStore.getState();
          return auth.user?.id === userId ? (auth.accessToken ?? "") : "";
        },
      })
      .withAutomaticReconnect()
      .build();
    let timer: ReturnType<typeof setTimeout>;
    const retry = () => {
      if (!controller.signal.aborted) {
        clearTimeout(timer);
        timer = setTimeout(start, 5000);
      }
    };
    function start() {
      if (!controller.signal.aborted) void hub.start().then(inbox.refresh, retry);
    }
    const notified = new Set<string>();
    const onCreated = (item: Notice) => {
      if (controller.signal.aborted || useAuthStore.getState().user?.id !== userId) return;
      inbox.created(item);
      if (notified.has(item.id)) return;
      notified.add(item.id);
      const message = [item.title, noticeDetail(item)].filter(Boolean).join(" — ");
      const role = useAuthStore.getState().user?.role;
      const classId = meetingClass(item.type, item.navigationPath);
      if (
        item.type === "StudentWithdrawn" ||
        item.type === "TeacherUnassigned" ||
        item.type === "RoleChanged"
      ) {
        void client.resetQueries({ queryKey: ["instant-meeting", userId] });
      }
      if (classId) {
        const queryKey = meetingKey(userId, classId);
        void client.cancelQueries({ queryKey }).then(() => client.invalidateQueries({ queryKey }));
        const path = destination(item.type, item.navigationPath, role ?? "", item.relatedEntityId);
        if (path) {
          useToastStore.getState().show(message, "blue", 10000, () => {
            if (controller.signal.aborted) return;
            void inbox.mark(item.id);
            navigateRef.current(path);
          });
          return;
        }
      }
      // Classroom post notices arrive only here (ClassroomHub never shows toasts).
      const postPath = isPostNotice(item.type)
        ? destination(item.type, item.navigationPath, role ?? "", item.relatedEntityId)
        : null;
      if (postPath) {
        useToastStore.getState().show(message, "blue", 10_000, () => {
          if (controller.signal.aborted) return;
          void inbox.mark(item.id);
          navigateRef.current(postPath);
        });
        return;
      }
      if (isMaterialNotice(item.type) && (role === "Teacher" || role === "User")) {
        useToastStore.getState().show(message, "blue", 10_000, () => {
          if (controller.signal.aborted) return;
          void inbox.mark(item.id);
          void materialDestination(item, role, controller.signal).then(
            (path) => {
              if (path && !controller.signal.aborted) void navigateRef.current(path);
            },
            () => {
              if (!controller.signal.aborted) toast.error("Không thể mở tài liệu từ thông báo.");
            },
          );
        });
      } else toast.info(message, 10_000);
    };
    hub.on("NotificationCreated", onCreated);
    hub.on("UnreadCountChanged", inbox.countChanged);
    hub.onreconnected(inbox.refresh);
    hub.onclose(retry);
    // StrictMode may release this session before its first negotiate request.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setSession({ id: userId, inbox });
      inbox.refresh();
      start();
    });
    return () => {
      controller.abort();
      inbox.dispose();
      setSession(null);
      clearTimeout(timer);
      hub.off("NotificationCreated", onCreated);
      hub.off("UnreadCountChanged", inbox.countChanged);
      void hub.stop();
    };
  }, [userId, client]);
  return (
    <InboxContext.Provider value={session && session.id === userId ? session.inbox : null}>
      {children}
    </InboxContext.Provider>
  );
}
