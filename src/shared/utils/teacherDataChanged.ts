/**
 * `teacherDataChanged`: something changed teacher data outside the page's own mutations (today: a write the
 * teacher assistant carried out). React-query views are refreshed by key invalidation; this bus is for views
 * that keep their data elsewhere (a zustand store, ad-hoc fetching) so they can reload without a page refresh.
 *
 * Usage (e.g. the messaging store, at its creation):
 *   onTeacherDataChanged(({ entities }) => {
 *     if (entities.includes("message")) void store.getState().loadConversations();
 *   });
 */

export interface TeacherDataChange {
  /** assignment, session, message, … (see the teacher assistant's [[changes:]] block). */
  entity: string;
  action: string;
  id: string | null;
  classId: string | null;
  link: string | null;
}

export interface TeacherDataChangedEvent {
  changes: readonly TeacherDataChange[];
  /** The distinct entities of `changes`, for quick filtering. */
  entities: readonly string[];
}

type Listener = (event: TeacherDataChangedEvent) => void;

const listeners = new Set<Listener>();

/** Subscribes to teacher data changes; returns the unsubscribe function. */
export function onTeacherDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitTeacherDataChanged(changes: readonly TeacherDataChange[]) {
  if (!changes.length) return;
  const event: TeacherDataChangedEvent = {
    changes,
    entities: [...new Set(changes.map((change) => change.entity))],
  };
  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch {
      // One failing view must not stop the others from refreshing.
    }
  }
}
