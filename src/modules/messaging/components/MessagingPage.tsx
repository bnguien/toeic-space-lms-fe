import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MessageCirclePlus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import helloImage from "@/assets/mascot/oy2-hello.png";
import searchImage from "@/assets/mascot/oy2-search.png";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import { messagingActions, useMessaging } from "../hooks/useMessaging";
import {
  displayName,
  filterConversations,
  listTimeLabel,
  messagingError,
  preview,
} from "../model/messagingModel";
import type { MessagingContact } from "../api/messaging.api";
import { MessageThread } from "./MessageThread";
import { NewConversationDialog } from "./NewConversationDialog";
import { UserAvatar } from "./UserAvatar";
import styles from "./Messaging.module.css";

/**
 * "Tin nhắn": inbox on the left (search, avatar, name, last message, time, unread badge) and the open thread on the
 * right. On narrow screens only one pane shows: the list, then the thread with a back button. The open conversation
 * lives in the URL (?c=<id>); ?with=<userId> opens (or creates) the conversation with that person.
 */
export function MessagingPage({ portal }: { portal: "teacher" | "student" }) {
  const [params, setParams] = useSearchParams();
  const activeId = params.get("c");
  const withUser = params.get("with");
  const meId = useMessaging((s) => s.meId);
  const conversations = useMessaging((s) => s.conversations);
  const listStatus = useMessaging((s) => s.listStatus);
  const listError = useMessaging((s) => s.listError);
  const hubStatus = useMessaging((s) => s.hubStatus);
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const shown = useMemo(() => filterConversations(conversations, query), [conversations, query]);
  const active = conversations.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    if (meId) void messagingActions().loadConversations();
  }, [meId]);

  useEffect(() => {
    if (meId) void messagingActions().open(activeId);
  }, [meId, activeId]);

  // Leaving the page must stop marking incoming messages as read.
  useEffect(() => () => void messagingActions().open(null), []);

  useEffect(() => {
    if (!meId || !withUser) return;
    let cancelled = false;
    messagingActions()
      .startWith(withUser)
      .then(
        (conversation) => {
          if (!cancelled) setParams({ c: conversation.id }, { replace: true });
        },
        (cause) => {
          if (cancelled) return;
          toast.error(messagingError(cause));
          setParams({}, { replace: true });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [meId, withUser, setParams]);

  const select = (id: string) => setParams({ c: id });
  const pick = async (contact: MessagingContact) => {
    setPicking(false);
    if (contact.conversationId) {
      select(contact.conversationId);
      return;
    }
    try {
      select((await messagingActions().startWith(contact.id)).id);
    } catch (cause) {
      toast.error(messagingError(cause));
    }
  };

  const newLabel = portal === "teacher" ? "Nhắn tin cho học viên" : "Nhắn tin cho giáo viên";

  // Below 900px the navbar wraps to two rows, so its height is no longer --nav-h: measure where the page starts
  // and fill exactly the rest of the screen (otherwise the composer falls below the fold).
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const narrow = window.matchMedia("(max-width: 900px)");
    const measure = () => {
      if (narrow.matches)
        page.style.setProperty(
          "--msg-offset",
          `${Math.round(page.getBoundingClientRect().top + window.scrollY)}px`,
        );
      else page.style.removeProperty("--msg-offset");
    };
    measure();
    void document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <div ref={pageRef} className={styles.page} data-view={activeId ? "thread" : "list"}>
      <aside className={styles.inbox} aria-label="Danh sách cuộc trò chuyện">
        <header className={styles.inboxHead}>
          <h1>Tin nhắn</h1>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setPicking(true)}
            aria-label={newLabel}
            title={newLabel}
          >
            <MessageCirclePlus size={19} aria-hidden />
          </button>
        </header>
        <label className={styles.search}>
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc nội dung"
            aria-label="Tìm cuộc trò chuyện"
          />
        </label>
        {hubStatus !== "connected" && listStatus === "ready" && (
          <p className={styles.connection} role="status">
            {hubStatus === "disconnected"
              ? "Mất kết nối thời gian thực, đang thử lại…"
              : "Đang kết nối…"}
          </p>
        )}
        <div className={styles.inboxBody}>
          {listStatus === "loading" || listStatus === "idle" ? (
            <ul className={styles.skeleton} aria-label="Đang tải">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} />
              ))}
            </ul>
          ) : listStatus === "error" ? (
            <div className={styles.empty} role="alert">
              <p>{listError}</p>
              <button
                type="button"
                className={styles.textButton}
                onClick={() => void messagingActions().loadConversations()}
              >
                Thử lại
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className={styles.empty}>
              <img src={emptyImage} alt="" />
              <p>Chưa có cuộc trò chuyện nào.</p>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => setPicking(true)}
              >
                {newLabel}
              </button>
            </div>
          ) : shown.length === 0 ? (
            <div className={styles.empty}>
              <img src={searchImage} alt="" />
              <p>Không tìm thấy cuộc trò chuyện phù hợp.</p>
            </div>
          ) : (
            <ul className={styles.list}>
              {shown.map((conversation) => {
                const unread = conversation.unreadCount;
                const name = displayName(conversation.counterpart);
                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      className={styles.item}
                      aria-current={conversation.id === activeId ? "true" : undefined}
                      data-unread={unread > 0 || undefined}
                      onClick={() => select(conversation.id)}
                    >
                      <UserAvatar name={name} url={conversation.counterpart.avatarUrl} />
                      <span className={styles.itemBody}>
                        <span className={styles.itemTop}>
                          <strong>{name}</strong>
                          <time dateTime={conversation.updatedAt}>
                            {listTimeLabel(conversation.updatedAt)}
                          </time>
                        </span>
                        <span className={styles.itemBottom}>
                          <span className={styles.preview}>{preview(conversation, meId)}</span>
                          {unread > 0 && (
                            <span className={styles.badge} aria-label={`${unread} tin chưa đọc`}>
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      <section className={styles.thread} aria-label="Cuộc trò chuyện">
        {activeId ? (
          <MessageThread
            key={activeId}
            conversationId={activeId}
            conversation={active}
            meId={meId}
            onBack={() => setParams({})}
          />
        ) : (
          <div className={styles.placeholder}>
            <img src={helloImage} alt="" />
            <h2>Chọn một cuộc trò chuyện</h2>
            <p>
              {portal === "teacher"
                ? "Trao đổi riêng với học viên trong các lớp bạn đang dạy."
                : "Trao đổi riêng với giáo viên của các lớp bạn đang học."}
            </p>
            <button type="button" className={styles.primaryButton} onClick={() => setPicking(true)}>
              {newLabel}
            </button>
          </div>
        )}
      </section>

      <NewConversationDialog
        open={picking}
        portal={portal}
        onClose={() => setPicking(false)}
        onPick={(contact) => void pick(contact)}
      />
    </div>
  );
}
