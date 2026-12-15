import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CheckCheck, MessageCirclePlus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import helloImage from "@/assets/mascot/oy2-hello.png";
import searchImage from "@/assets/mascot/oy2-search.png";
import { Select } from "@/shared/components/Select";
import { spaceStyles as space } from "@/shared/components/Space";
import { Button, EmptyState, ErrorState, Skeleton, TextInput } from "@/shared/components/ui";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import { messagingActions, useMessaging } from "../hooks/useMessaging";
import {
  classNamesOf,
  filterRows,
  inboxRows,
  listTimeLabel,
  messagingError,
  preview,
  type InboxRow,
} from "../model/messagingModel";
import { MessageThread } from "./MessageThread";
import { UserAvatar } from "./UserAvatar";
import styles from "./Messaging.module.css";

const ALL = "__all__";

/**
 * "Tin nhắn", in the workspace layout of the other portal pages: the dark bar (title, new message, mark all read),
 * a left column listing every student (teacher) or teacher (student) of the user's classes, with class filter and
 * search, and the open conversation filling the rest. People without a conversation are listed too; picking one
 * starts it. On narrow screens only one pane shows: the list, then the conversation with a back button.
 * The open conversation lives in the URL (?c=<id>); ?with=<userId> opens (or creates) the one with that person.
 */
export function MessagingPage({ portal }: { portal: "teacher" | "student" }) {
  const [params, setParams] = useSearchParams();
  const activeId = params.get("c");
  const withUser = params.get("with");
  const meId = useMessaging((s) => s.meId);
  const conversations = useMessaging((s) => s.conversations);
  const listStatus = useMessaging((s) => s.listStatus);
  const listError = useMessaging((s) => s.listError);
  const contacts = useMessaging((s) => s.contacts);
  const contactsStatus = useMessaging((s) => s.contactsStatus);
  const hubStatus = useMessaging((s) => s.hubStatus);
  const unreadCount = useMessaging((s) => s.unread.conversations);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState(ALL);
  const [starting, setStarting] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => inboxRows(conversations, contacts), [conversations, contacts]);
  const classes = useMemo(() => classNamesOf(contacts), [contacts]);
  const shown = useMemo(
    () => filterRows(rows, classFilter === ALL ? "" : classFilter, query),
    [rows, classFilter, query],
  );
  const active = conversations.find((c) => c.id === activeId) ?? null;
  const people = portal === "teacher" ? "học sinh" : "giáo viên";

  useEffect(() => {
    if (!meId) return;
    void messagingActions().loadConversations();
    void messagingActions().loadContacts();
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
  const pick = async (row: InboxRow) => {
    if (row.conversation) {
      select(row.conversation.id);
      return;
    }
    setStarting(row.userId);
    try {
      select((await messagingActions().startWith(row.userId)).id);
    } catch (cause) {
      toast.error(messagingError(cause));
    } finally {
      setStarting(null);
    }
  };
  // "Tin nhắn mới": everyone is already listed, so it goes to the list and its search box.
  const startNew = () => {
    if (activeId) setParams({});
    setClassFilter(ALL);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  // Below 900px the navbar wraps to two rows, so its height is no longer --nav-h: measure where the page starts
  // and fill exactly the rest of the screen (otherwise the composer falls below the fold).
  const pageRef = useRef<HTMLElement>(null);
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

  const loading =
    listStatus === "loading" ||
    listStatus === "idle" ||
    (contactsStatus === "loading" && rows.length === 0);

  let list;
  if (loading) {
    list = (
      <div className={styles.skeleton} aria-label="Đang tải">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={styles.skeletonRow}>
            <Skeleton shape="circle" width={40} height={40} />
            <span>
              <Skeleton width="60%" />
              <Skeleton width="85%" />
            </span>
          </div>
        ))}
      </div>
    );
  } else if (listStatus === "error") {
    list = (
      <ErrorState
        title={listError ?? "Không tải được tin nhắn."}
        onRetry={() => void messagingActions().loadConversations()}
      />
    );
  } else if (rows.length === 0) {
    list = (
      <EmptyState
        image={emptyImage}
        title={
          portal === "teacher"
            ? "Chưa có học sinh nào trong các lớp bạn đang dạy."
            : "Bạn chưa có giáo viên nào để nhắn tin."
        }
      />
    );
  } else if (shown.length === 0) {
    list = <EmptyState image={searchImage} title={`Không tìm thấy ${people} phù hợp.`} />;
  } else {
    list = (
      <ul className={styles.list}>
        {shown.map((row) => {
          const conversation = row.conversation;
          const current = conversation !== null && conversation.id === activeId;
          return (
            <li key={row.userId}>
              <button
                type="button"
                className={styles.item}
                aria-current={current ? "true" : undefined}
                data-unread={row.unread > 0 || undefined}
                disabled={starting === row.userId}
                onClick={() => void pick(row)}
              >
                <UserAvatar name={row.name} url={row.avatarUrl} />
                <span className={styles.itemBody}>
                  <span className={styles.itemTop}>
                    <strong>{row.name}</strong>
                    {conversation?.lastMessage && (
                      <time dateTime={conversation.updatedAt}>
                        {listTimeLabel(conversation.updatedAt)}
                      </time>
                    )}
                  </span>
                  {row.classes.length > 0 && (
                    <span className={styles.itemClass}>{row.classes.join(" · ")}</span>
                  )}
                  <span className={styles.itemBottom}>
                    <span
                      className={styles.preview}
                      data-empty={!conversation?.lastMessage || undefined}
                    >
                      {conversation?.lastMessage
                        ? preview(conversation, meId)
                        : starting === row.userId
                          ? "Đang mở…"
                          : "Bắt đầu trò chuyện"}
                    </span>
                    {row.unread > 0 && (
                      <span className={styles.badge} aria-label={`${row.unread} tin chưa đọc`}>
                        {row.unread > 99 ? "99+" : row.unread}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <main ref={pageRef} className={styles.page} data-view={activeId ? "thread" : "list"}>
      <header className={`${space.head} ${styles.head}`}>
        <h1>
          Tin nhắn
          <span>{unreadCount > 0 ? `${unreadCount} chưa đọc` : `${rows.length} ${people}`}</span>
        </h1>
        <div className={`${space.headEnd} ${styles.headEnd}`}>
          <button
            type="button"
            className={styles.headGhost}
            onClick={() => void messagingActions().markAllRead()}
            disabled={unreadCount === 0}
          >
            <CheckCheck size={16} aria-hidden /> <span>Đã đọc hết</span>
          </button>
          <button type="button" className={space.headButton} onClick={startNew}>
            <MessageCirclePlus size={16} aria-hidden /> <span>Tin nhắn mới</span>
          </button>
        </div>
      </header>

      <aside className={styles.inbox} aria-label={`Danh sách ${people}`}>
        <div className={styles.filters}>
          {portal === "teacher" && classes.length > 1 && (
            <Select
              aria-label="Lọc theo lớp"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: ALL, label: "Tất cả lớp" },
                ...classes.map((name) => ({ value: name, label: name })),
              ]}
            />
          )}
          <TextInput
            ref={searchRef}
            type="search"
            icon={<Search size={16} />}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              portal === "teacher" ? "Tìm học sinh, lớp, tin nhắn" : "Tìm giáo viên, lớp"
            }
            aria-label={`Tìm ${people}`}
          />
        </div>
        {hubStatus !== "connected" && listStatus === "ready" && (
          <p className={styles.connection} role="status">
            {hubStatus === "disconnected"
              ? "Mất kết nối thời gian thực, đang thử lại…"
              : "Đang kết nối…"}
          </p>
        )}
        <div className={styles.inboxBody}>{list}</div>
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
            <h2>Chọn một {people} để nhắn tin</h2>
            <p>
              {portal === "teacher"
                ? "Mọi học sinh trong các lớp bạn dạy đều có trong danh sách bên trái."
                : "Giáo viên của các lớp bạn đang học đều có trong danh sách bên trái."}
            </p>
            <Button variant="primary" icon={<MessageCirclePlus size={16} />} onClick={startNew}>
              Tin nhắn mới
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
