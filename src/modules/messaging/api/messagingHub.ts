import { HubConnectionBuilder, HubConnectionState, type HubConnection } from "@microsoft/signalr";
import { env } from "@/config/env";
import type { MessagingChange } from "./messaging.api";

export const MESSAGING_EVENTS = ["MessageCreated", "ConversationRead"] as const;
export type MessagingEvent = (typeof MESSAGING_EVENTS)[number];
export type MessagingHubStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

export type MessagingListener = {
  onEvent: (name: MessagingEvent, change: MessagingChange) => void;
  onStatus: (status: MessagingHubStatus) => void;
  /** The connection came back after a gap: events sent meanwhile were lost, so REST must be read again. */
  onResync: () => void;
};

/** The subset of HubConnection used here, so tests can provide a fake. */
export type MessagingHubLike = Pick<
  HubConnection,
  "start" | "stop" | "on" | "onreconnecting" | "onreconnected" | "onclose" | "state"
>;
export type MessagingHubFactory = (accessToken: () => string) => MessagingHubLike;

// The Gateway forwards /classroom/** to Classroom with the prefix removed (/hubs/messages there). Unlike
// /classroom/hubs/classroom this hub is not behind the Posts preview gate, so it works in Production too.
export const MESSAGING_HUB_PATH = "/classroom/hubs/messages";

export const createMessagingHub: MessagingHubFactory = (accessToken) =>
  new HubConnectionBuilder()
    .withUrl(env.apiBaseUrl + MESSAGING_HUB_PATH, {
      withCredentials: true,
      accessTokenFactory: accessToken,
    })
    .withAutomaticReconnect()
    .build();

const SEEN_LIMIT = 500;
const RETRY_DELAY = 5000;

/**
 * One MessagingHub connection per signed-in user. The server pushes only the user's own conversations, so there is
 * nothing to join: the connection is opened with {@link connect} and closed with {@link dispose} (sign-out, user
 * change). A different user always gets a new connection.
 */
export class MessagingHubClient {
  private hub: MessagingHubLike | null = null;
  private userId: string | null = null;
  private listener: MessagingListener | null = null;
  private seen = new Set<string>();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private hadConnection = false;
  status: MessagingHubStatus = "disconnected";
  private readonly factory: MessagingHubFactory;
  private readonly token: () => { userId: string | null; accessToken: string | null };

  constructor(
    factory: MessagingHubFactory,
    token: () => { userId: string | null; accessToken: string | null },
  ) {
    this.factory = factory;
    this.token = token;
  }

  connect(userId: string, listener: MessagingListener) {
    if (this.userId !== userId) this.dispose();
    this.listener = listener;
    listener.onStatus(this.status);
    if (this.hub) return;
    this.userId = userId;
    const hub = this.factory(() => {
      // Never hand a token of another account to this connection.
      const current = this.token();
      return current.userId === userId ? (current.accessToken ?? "") : "";
    });
    this.hub = hub;
    for (const name of MESSAGING_EVENTS)
      hub.on(name, (change: MessagingChange) => {
        if (this.hub === hub) this.receive(name, change);
      });
    hub.onreconnecting(() => {
      if (this.hub === hub) this.setStatus("reconnecting");
    });
    hub.onreconnected(() => {
      if (this.hub !== hub) return;
      this.setStatus("connected");
      this.listener?.onResync();
    });
    hub.onclose(() => {
      if (this.hub !== hub) return;
      this.setStatus("disconnected");
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        if (this.hub === hub) void this.start(hub);
      }, RETRY_DELAY);
    });
    void this.start(hub);
  }

  /** Stops the connection and forgets the listener and seen events. */
  dispose() {
    clearTimeout(this.retryTimer);
    const hub = this.hub;
    this.hub = null;
    this.userId = null;
    this.listener = null;
    this.hadConnection = false;
    this.seen.clear();
    this.status = "disconnected";
    if (hub) void hub.stop().catch(() => undefined);
  }

  private setStatus(status: MessagingHubStatus) {
    this.status = status;
    this.listener?.onStatus(status);
  }

  private async start(hub: MessagingHubLike) {
    if (hub.state === HubConnectionState.Connected) return;
    this.setStatus("connecting");
    try {
      await hub.start();
    } catch {
      if (this.hub !== hub) return;
      this.setStatus("disconnected");
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        if (this.hub === hub) void this.start(hub);
      }, RETRY_DELAY);
      return;
    }
    if (this.hub !== hub) return;
    this.setStatus("connected");
    // A later start (after onclose) may have missed events.
    if (this.hadConnection) this.listener?.onResync();
    this.hadConnection = true;
  }

  private receive(name: MessagingEvent, change: MessagingChange) {
    if (!change?.eventId || !change.conversationId) return;
    const key = `${name}:${change.eventId}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.seen.size > SEEN_LIMIT) this.seen.delete(this.seen.values().next().value as string);
    this.listener?.onEvent(name, change);
  }
}
