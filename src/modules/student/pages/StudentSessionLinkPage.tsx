import { Navigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { sessionsApi, classErrorMessage } from "@/modules/admin";
import { ButtonLink, EmptyState } from "@/shared/components/ui";

/** Notification links to a session: resolve its class, then open that class's learning room. */
export function StudentSessionLinkPage() {
  const { sessionId } = useParams();
  const detail = useQuery({
    queryKey: ["student", "class-session", sessionId],
    queryFn: ({ signal }) => sessionsApi.get(sessionId!, signal),
    retry: false,
  });
  if (detail.data)
    return <Navigate replace to={`/my-classes/${detail.data.classId}?session=${detail.data.id}`} />;
  return (
    <main style={{ padding: "48px 16px" }}>
      <EmptyState
        title={detail.isError ? "Không mở được buổi học" : "Đang mở buổi học…"}
        description={detail.isError ? classErrorMessage(detail.error) : undefined}
        action={<ButtonLink to="/my-classes">Lớp học của tôi</ButtonLink>}
      />
    </main>
  );
}
