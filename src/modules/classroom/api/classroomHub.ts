import { HubConnectionBuilder, HubConnectionState, type HubConnection } from "@microsoft/signalr";
import { env } from "@/config/env";

/** Lightweight change signal from ClassroomHub. REST stays the source of truth. */
export type PostChange = {
  eventId: string;
  classId: string;
  postId: string;
  replyId: string | null;
  occurredAt: string;
};

export const POST_EVENTS = [
  "PostCreated",
  "PostUpdated",
  "PostDeleted",
  "PostVisibilityChanged",
  "PostPinnedChanged",
  "PostReplyPermissionChanged",
  "PostHeartChanged",
  "PostReplyCreated",
  "PostReplyUpdated",
  "PostReplyDeleted",
] as const;
export type PostEvent = (typeof POST_EVENTS)[number];

export type HubStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

export type ClassroomSubscriber = {
  onEvent: (name: PostEvent, change: PostChange) => void;
  /**
   * The class group was joined. `rejoined` is true after a reconnect: membership does not survive a
   * new connection and events sent meanwhile were lost, so REST must be read again.
   */
  onJoined: (rejoined: boolean) => void;
  onStatus: (status: HubStatus) => void;
  /** JoinClassroom was refused: the viewer lost access to the class. */
  onDenied: () => void;
};

/** The subset of HubConnection used here, so tests can provide a fake. */
export type HubLike = Pick<
  HubConnection,
  "start" | "stop" | "invoke" | "on" | "onreconnecting" | "onreconnected" | "onclose" | "state"
>;

export type HubFactory = (accessToken: () => string) => HubLike;

// The Gateway forwards /classroom/** with the prefix removed, which reaches /hubs/classroom on the
// Classroom API. This keeps the hub behind the same /classroom prefix as REST (dev proxy, reverse proxy).
export const CLASSROOM_HUB_PATH = "/classroom/hubs/classroom";

export const createHub: HubFactory = (accessToken) =>
  new HubConnectionBuilder()
    .withUrl(env.apiBaseUrl + CLASSROOM_HUB_PATH, {
      withCredentials: true,
      accessTokenFactory: accessToken,
    })
    .withAutomaticReconnect()
    .build();

const SEEN_LIMIT = 500;
const STOP_DELAY = 1500;
const RETRY_DELAY = 5000;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * One ClassroomHub connection per signed-in user, shared by every mounted feed. It is opened on the
 * first subscription, joins each subscribed class, and stops a moment after the last one leaves
 * (the delay absorbs React Strict Mode's unmount/remount). A different user always gets a new
 * connection, so nothing from the previous session can reach the next one.
 */
export class ClassroomHubClient {
  private hub: HubLike | null = null;
  private userId: string | null = null;
  private starting: Promise<void> | null = null;
  private subscribers = new Map<ClassroomSubscriber, string>();
  private seen = new Set<string>();
  private stopTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private status: HubStatus = "disconnected";
  private readonly factory: HubFactory;
  private readonly token: () => { userId: string | null; accessToken: string | null };

  constructor(
    factory: HubFactory,
    token: () => { userId: string | null; accessToken: string | null },
  ) {
    this.factory = factory;
    this.token = token;
  }

  subscribe(userId: string, classId: string, subscriber: ClassroomSubscriber) {
    clearTimeout(this.stopTimer);
    if (this.userId !== userId) this.dispose();
    this.userId = userId;
    this.subscribers.set(subscriber, classId);
    subscriber.onStatus(this.status);
    const hub = this.connect();
    void this.ready(hub).then(
      () => this.join(hub, classId, subscriber),
      () => undefined,
    );
    return () => {
      if (!this.subscribers.delete(subscriber)) return;
      if (this.hub === hub && hub.state === HubConnectionState.Connected && !this.watching(classId))
        void hub.invoke("LeaveClassroom", classId).catch(() => undefined);
      if (!this.subscribers.size) this.stopTimer = setTimeout(() => this.dispose(), STOP_DELAY);
    };
  }

  /** Stops the connection and forgets every subscriber and event. Used on sign-out and user change. */
  dispose() {
    clearTimeout(this.stopTimer);
    clearTimeout(this.retryTimer);
    const hub = this.hub;
    this.hub = null;
    this.starting = null;
    this.userId = null;
    this.seen.clear();
    this.subscribers.clear();
    this.status = "disconnected";
    if (hub) void hub.stop().catch(() => undefined);
  }

  private watching(classId: string) {
    return [...this.subscribers.values()].some((id) => same(id, classId));
  }

  private setStatus(status: HubStatus) {
    this.status = status;
    for (const subscriber of this.subscribers.keys()) subscriber.onStatus(status);
  }

  private connect() {
    if (this.hub) return this.hub;
    const userId = this.userId;
    const hub = this.factory(() => {
      // Never hand a token of another account to this connection.
      const current = this.token();
      return current.userId === userId ? (current.accessToken ?? "") : "";
    });
    this.hub = hub;
    for (const name of POST_EVENTS)
      hub.on(name, (change: PostChange) => {
        // A stopped connection (previous user) may still flush a message: ignore it.
        if (this.hub === hub) this.receive(name, change);
      });
    hub.onreconnecting(() => {
      if (this.hub === hub) this.setStatus("reconnecting");
    });
    hub.onreconnected(() => {
      if (this.hub !== hub) return;
      this.setStatus("connected");
      for (const [subscriber, classId] of this.subscribers)
        void this.join(hub, classId, subscriber, true);
    });
    hub.onclose(() => {
      if (this.hub !== hub) return;
      this.setStatus("disconnected");
      this.starting = null;
      // Automatic reconnect gave up (or the token expired): try again later while still needed.
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        if (this.hub !== hub || !this.subscribers.size) return;
        void this.ready(hub).then(
          () => {
            for (const [subscriber, classId] of this.subscribers)
              void this.join(hub, classId, subscriber, true);
          },
          () => undefined,
        );
      }, RETRY_DELAY);
    });
    return hub;
  }

  private ready(hub: HubLike) {
    if (hub.state === HubConnectionState.Connected) {
      if (this.status !== "connected") this.setStatus("connected");
      return Promise.resolve();
    }
    if (!this.starting) {
      this.setStatus("connecting");
      this.starting = hub.start().then(
        () => {
          if (this.hub === hub) this.setStatus("connected");
        },
        (cause) => {
          if (this.hub === hub) {
            this.starting = null;
            this.setStatus("disconnected");
          }
          throw cause;
        },
      );
    }
    return this.starting;
  }

  private async join(
    hub: HubLike,
    classId: string,
    subscriber: ClassroomSubscriber,
    rejoined = false,
  ) {
    try {
      await hub.invoke("JoinClassroom", classId);
    } catch (cause) {
      if (this.hub !== hub || !this.subscribers.has(subscriber)) return;
      if (String((cause as Error)?.message ?? "").includes("classroom_access_denied"))
        subscriber.onDenied();
      return;
    }
    if (this.hub !== hub || !this.subscribers.has(subscriber)) {
      // Left while the join was in flight.
      if (this.hub === hub && !this.watching(classId))
        void hub.invoke("LeaveClassroom", classId).catch(() => undefined);
      return;
    }
    subscriber.onJoined(rejoined);
  }

  private receive(name: PostEvent, change: PostChange) {
    if (!change?.eventId || !change.classId || !change.postId) return;
    // eventId is postId for PostCreated and replyId for PostReplyCreated, so key by name too.
    const key = `${name}:${change.eventId}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.seen.size > SEEN_LIMIT) this.seen.delete(this.seen.values().next().value as string);
    for (const [subscriber, classId] of this.subscribers)
      if (same(classId, change.classId)) subscriber.onEvent(name, change);
  }
}
