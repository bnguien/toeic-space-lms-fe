const SAFE_PARAMS = new Set(["assignmentId", "tab", "session", "view", "meetingId"]);

/** An in-app learner path from the Backend, restricted to the class workspace and safe query keys. */
function learnerPath(path: string | null): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\%\s]/.test(path)) return null;
  let url: URL;
  try {
    url = new URL(path, "https://lms.invalid");
  } catch {
    return null;
  }
  if (!/^\/my-classes(?:\/[\w-]+(?:\/assignments\/[\w-]+)?)?$/.test(url.pathname)) return null;
  const params = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (!SAFE_PARAMS.has(key) || !/^[\w-]+$/.test(value)) return null;
    params.set(key, value);
  }
  if (params.has("assignmentId") && !params.has("tab")) params.set("tab", "assignments");
  if (/^\/my-classes\/[\w-]+$/.test(url.pathname) && params.has("assignmentId"))
    return `${url.pathname}/assignments/${params.get("assignmentId")}`;
  const query = params.toString();
  return `${url.pathname}${query ? `?${query}` : ""}`;
}

/** An assignment notice always lands on the class assignment tab, even if the Backend sent another tab. */
function assignmentTab(path: string): string {
  const url = new URL(path, "https://lms.invalid");
  url.searchParams.set("tab", "assignments");
  return `${url.pathname}?${url.searchParams.toString()}`;
}

export function meetingClass(type: string, path: string | null) {
  if (type !== "InstantMeetingStarted" && type !== "InstantMeetingEnded") return null;
  return learnerPath(path)?.match(/^\/my-classes\/([\w-]+)(?:\?|$)/)?.[1] ?? null;
}

// Only authenticated LMS screens appropriate for this recipient can be opened from a notice.
export function destination(
  type: string,
  path: string | null,
  role: string,
  relatedId?: string | null,
) {
  const id = relatedId && /^[\w-]+$/.test(relatedId) ? relatedId : null;
  const student = role === "User";
  const teacher = role === "Teacher";
  const classes = student ? "/my-classes" : teacher ? "/teacher/classes" : null;
  const classId = meetingClass(type, path);
  if (classId && student && id) return `/my-classes/${classId}?tab=learn&meetingId=${id}`;
  switch (type) {
    case "StudentWithdrawn":
    case "TeacherUnassigned":
      return classes;
    case "StudentEnrolled":
    case "TeacherAssigned":
    case "StudentsJoined":
    case "ClassTeacherChanged":
    case "ClassStarted":
    case "ClassCompleted":
    case "ClassUpdated":
      if (!classes || !id) return classes;
      return student ? `${classes}/${id}` : `${classes}?class=${id}`;
    case "SessionAdded":
    case "SessionUpdated":
    case "SessionCancelled":
    case "MeetChanged":
      if (student && id) return `/my-classes/sessions/${id}`;
      if (teacher && id) return `/teacher/schedule?session=${id}`;
      return student ? "/my-classes?tab=calendar" : teacher ? "/teacher/schedule" : null;
    case "AssignmentPublished":
      if (student) {
        const linked = learnerPath(path);
        if (linked) return assignmentTab(linked);
        return id ? `/my-classes/${id}?tab=assignments` : classes;
      }
      if (teacher && id) return `${classes}?class=${id}&view=assignments`;
      if (role === "Admin" && id) return `/admin/classes/list/${id}`;
      return classes;
    case "AssignmentFilesSubmitted":
      if (teacher && id) return `${classes}?class=${id}&view=assignments`;
      return teacher ? classes : null;
    case "ScheduleCreated":
      return student ? "/my-classes?tab=calendar" : teacher ? "/teacher/schedule" : null;
    case "AttendanceAbsent":
    case "AttendanceAdjusted":
      return student ? "/my-classes?tab=attendance" : null;
    case "GradePublished":
    case "GradeUnpublished":
    case "AssignmentFeedbackPublished":
      if (!student) return null;
      {
        const linked = learnerPath(path);
        if (linked) return linked;
        return id ? `/my-classes/${id}?tab=results` : "/my-classes";
      }
    case "AssignmentOverdue":
      if (!student) return null;
      return id ? `/my-classes/${id}?tab=results` : "/my-classes";
    case "ActiveAccountCreated":
    case "AccountActivated":
    case "AccountSuspended":
    case "AccountUnlocked":
    case "PasswordChanged":
    case "RoleChanged":
      return teacher ? "/teacher/settings" : "/profile";
  }
  if (
    type !== "ExamAttemptScored" ||
    !path ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[\\%\s]/.test(path)
  )
    return null;
  const allowed: Record<string, RegExp> = {
    User: /^\/my-classes(?:\/[\w-]+)?$/,
    Teacher: /^\/teacher(?:\/classes|\/schedule)?$/,
    Admin: /^\/admin(?:\/exams|\/exams\/list)?$/,
  };
  return allowed[role]?.test(path) ? path : null;
}
