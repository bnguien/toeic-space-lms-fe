import { useEffect } from "react";

import { env } from "@/config/env";
import { Badge, Button } from "@/shared/components/ui";

import { useAssistantDock } from "../hooks/assistantDock";
import { AssistantAvatar } from "./AssistantAvatar";

/**
 * "Trợ lý" in a page's dark bar, replacing the floating button on that page (Tin nhắn: the floating button would sit
 * on the last message and the composer). Same badge as the floating button.
 */
export function AssistantBarButton() {
  const open = useAssistantDock((state) => state.open);
  const pending = useAssistantDock((state) => state.pending);
  const setOpen = useAssistantDock((state) => state.setOpen);
  const dock = useAssistantDock((state) => state.dock);

  useEffect(() => (env.teacherAssistant ? dock() : undefined), [dock]);

  if (!env.teacherAssistant) return null;
  return (
    <Button
      icon={<AssistantAvatar size="xs" />}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={
        pending ? `Trợ lý giáo viên, ${pending} thao tác chờ xác nhận` : "Trợ lý giáo viên"
      }
      title="Trợ lý giáo viên"
      onClick={() => setOpen(!open)}
      trailing={pending > 0 ? <Badge tone="amber">{pending}</Badge> : undefined}
    >
      Trợ lý
    </Button>
  );
}
