import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCheck, MessageCirclePlus } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import helloImage from "@/assets/mascot/oy2-hello.png";
import searchImage from "@/assets/mascot/oy2-search.png";
import { BarActions, BarTitle, SpaceGrid } from "@/shared/components/Space";
import {
  Badge,
  Button,
  DataToolbar,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/shared/components/ui";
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
 * "Tin nhắn", on the same workspace as the class and schedule pages (SpaceGrid): the dark bar (title, mark all read,
 * new message), the left column listing every student (teacher) or teacher (student) of the user's classes, with
 * search and class filter, and the open conversation filling the body. People without a conversation are listed too;
 * picking one starts it. On narrow screens only one pane shows: the list, then the conversation with a back button.
 * The open conversation lives in the URL (?c=<id>); ?with=<userId> opens (or creates) the one with that person.
 */
export function MessagingPage({
  portal,
  barActions,
}: {
  portal: "teacher" | "student";
  /** Extra secondary actions of the portal, before the page's own (the teacher assistant entry). */
  barActions?: ReactNode;
}) {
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
  const inboxRef = useRef<HTMLDivElement>(null);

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
    requestAnimationFrame(() =>
      inboxRef.current?.querySelector<HTMLInputElement>("input[type=search]")?.focus(),
    );
  };

  const loading =
    listStatus === "loading" ||
    listStatus === "idle" ||
    (contactsStatus === "loading" && rows.length === 0);

  let list;
  if (loading) {
    list = (
      <div aria-label="Đang tải">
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
        size="sm"
        title={listError ?? "Không tải được tin nhắn."}
        onRetry={() => void messagingActions().loadConversations()}
      />
    );
  } else if (rows.length === 0) {
    list = (
      <EmptyState
        size="sm"
        image={emptyImage}
        title={
          portal === "teacher"
            ? "Chưa có học sinh nào trong các lớp bạn đang dạy."
            : "Bạn chưa có giáo viên nào để nhắn tin."
        }
      />
    );
  } else if (shown.length === 0) {
    list = <EmptyState size="sm" image={searchImage} title={`Không tìm thấy ${people} phù hợp.`} />;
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
                      <Badge tone="pink">
                        {row.unread > 99 ? "99+" : row.unread}
                        <span className={styles.srOnly}> tin chưa đọc</span>
                      </Badge>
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
    <SpaceGrid
      flush
      pane={activeId ? "body" : "left"}
      label={{ left: `Danh sách ${people}`, body: "Cuộc trò chuyện" }}
      head={
        <>
          <BarTitle
            title="Tin nhắn"
            context={unreadCount > 0 ? `${unreadCount} chưa đọc` : `${rows.length} ${people}`}
          />
          <BarActions>
            {barActions}
            <Button
              icon={<CheckCheck size={16} />}
              onClick={() => void messagingActions().markAllRead()}
              disabled={unreadCount === 0}
            >
              Đã đọc hết
            </Button>
            <Button variant="primary" icon={<MessageCirclePlus size={16} />} onClick={startNew}>
              Tin nhắn mới
            </Button>
          </BarActions>
        </>
      }
      left={
        <div className={styles.inbox} ref={inboxRef}>
          <DataToolbar
            className={styles.filters}
            search={query}
            onSearch={setQuery}
            placeholder={
              portal === "teacher" ? "Tìm học sinh, lớp, tin nhắn" : "Tìm giáo viên, lớp"
            }
            inlineFilters
            filters={
              portal === "teacher" && classes.length > 1
                ? [
                    {
                      key: "class",
                      label: "Lọc theo lớp",
                      value: classFilter === ALL ? "" : classFilter,
                      options: [
                        { value: "", label: "Tất cả lớp" },
                        ...classes.map((name) => ({ value: name, label: name })),
                      ],
                    },
                  ]
                : []
            }
            onFilterChange={(_, value) => setClassFilter(value || ALL)}
          />
          {hubStatus !== "connected" && listStatus === "ready" && (
            <p className={styles.connection} role="status">
              {hubStatus === "disconnected"
                ? "Mất kết nối thời gian thực, đang thử lại…"
                : "Đang kết nối…"}
            </p>
          )}
          {list}
        </div>
      }
      body={
        activeId ? (
          <MessageThread
            key={activeId}
            conversationId={activeId}
            conversation={active}
            meId={meId}
            onBack={() => setParams({})}
          />
        ) : (
          <div className={styles.placeholder}>
            <EmptyState
              image={helloImage}
              title={`Chọn một ${people} để nhắn tin`}
              description={
                portal === "teacher"
                  ? "Mọi học sinh trong các lớp bạn dạy đều có trong danh sách bên trái."
                  : "Giáo viên của các lớp bạn đang học đều có trong danh sách bên trái."
              }
            />
          </div>
        )
      }
    />
  );
}
