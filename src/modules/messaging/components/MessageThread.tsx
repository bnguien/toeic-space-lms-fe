import { useLayoutEffect, useMemo, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import waveImage from "@/assets/mascot/oy2-warm.png";
import { Button, EmptyState, IconButton } from "@/shared/components/ui";
import { timeText } from "@/shared/utils/datetime";
import type { ConversationDto } from "../api/messaging.api";
import { messagingActions, useMessaging } from "../hooks/useMessaging";
import {
  displayName,
  emptyRoom,
  latest,
  roleLabel,
  seenMessageId,
  threadItems,
} from "../model/messagingModel";
import { Composer } from "./Composer";
import { UserAvatar } from "./UserAvatar";
import styles from "./Messaging.module.css";

const NEAR_BOTTOM = 120;
const NEAR_TOP = 80;

/** Bubbles grouped by sender with day separators, newest last; older pages load when scrolled to the top. */
export function MessageThread({
  conversationId,
  conversation,
  meId,
  onBack,
}: {
  conversationId: string;
  conversation: ConversationDto | null;
  meId: string | null;
  onBack: () => void;
}) {
  const room = useMessaging((s) => s.rooms[conversationId]) ?? emptyRoom();
  const items = useMemo(() => threadItems(room.messages), [room.messages]);
  const seen = seenMessageId(
    room.messages,
    latest(room.counterpartLastReadAt, conversation?.counterpartLastReadAt ?? null),
  );
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const older = useRef<{ height: number; firstId: string | undefined } | null>(null);
  const name = conversation ? displayName(conversation.counterpart) : "";
  const last = room.messages[room.messages.length - 1];

  // Keep the reading position when older messages are prepended; otherwise follow new messages while the user is at
  // the bottom, and always after sending.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const pending = older.current;
    if (pending && pending.firstId !== room.messages[0]?.id) {
      el.scrollTop += el.scrollHeight - pending.height;
      older.current = null;
      return;
    }
    if (stick.current || (last?.mine && last.status === "sending")) el.scrollTop = el.scrollHeight;
  }, [room.messages, last]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
    if (el.scrollTop < NEAR_TOP && room.hasMore && !room.loadingOlder) {
      older.current = { height: el.scrollHeight, firstId: room.messages[0]?.id };
      void messagingActions().loadOlder(conversationId);
    }
  };

  return (
    <div className={styles.threadInner}>
      <header className={styles.threadHead}>
        <IconButton className={styles.back} label="Quay lại danh sách" onClick={onBack}>
          <ArrowLeft size={18} />
        </IconButton>
        {conversation ? (
          <>
            <UserAvatar name={name} url={conversation.counterpart.avatarUrl} />
            <div className={styles.threadTitle}>
              <strong>{name}</strong>
              <span>{roleLabel(conversation.counterpart.role)}</span>
            </div>
          </>
        ) : (
          <div className={styles.threadTitle}>
            <strong>
              {room.error && room.loaded ? "Không mở được cuộc trò chuyện" : "Đang tải…"}
            </strong>
          </div>
        )}
      </header>

      <div
        className={styles.messages}
        ref={scroller}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
      >
        {room.loadingOlder && <p className={styles.loadingOlder}>Đang tải tin nhắn cũ hơn…</p>}
        {room.hasMore && !room.loadingOlder && (
          <Button
            size="sm"
            className={styles.olderButton}
            onClick={() => {
              const el = scroller.current;
              older.current = { height: el?.scrollHeight ?? 0, firstId: room.messages[0]?.id };
              void messagingActions().loadOlder(conversationId);
            }}
          >
            Xem tin nhắn cũ hơn
          </Button>
        )}
        {!room.loaded ? (
          <ul className={styles.skeletonBubbles} aria-label="Đang tải">
            {[0, 1, 2].map((i) => (
              <li key={i} data-mine={i === 1 || undefined} />
            ))}
          </ul>
        ) : room.messages.length === 0 && !room.error ? (
          <EmptyState
            className={styles.threadEmpty}
            size="sm"
            image={waveImage}
            title={name ? `Hãy gửi lời chào đầu tiên tới ${name}.` : "Chưa có tin nhắn nào."}
          />
        ) : (
          items.map((item) =>
            item.kind === "day" ? (
              <div key={item.key} className={styles.day} role="separator">
                <span>{item.label}</span>
              </div>
            ) : (
              <div key={item.key} className={styles.group} data-mine={item.mine || undefined}>
                {!item.mine && conversation && (
                  <UserAvatar name={name} url={conversation.counterpart.avatarUrl} size="sm" />
                )}
                <div className={styles.bubbles}>
                  {item.messages.map((message, index) => (
                    <div key={message.id} className={styles.bubbleRow}>
                      <p
                        className={styles.bubble}
                        data-status={message.status}
                        title={timeText(message.createdAt)}
                      >
                        {message.content}
                      </p>
                      {message.status === "sending" && (
                        <small className={styles.meta}>Đang gửi…</small>
                      )}
                      {message.status === "failed" && (
                        <small className={styles.meta} data-failed>
                          Chưa gửi được ·{" "}
                          <button
                            type="button"
                            onClick={() =>
                              void messagingActions().retry(conversationId, message.id)
                            }
                          >
                            Gửi lại
                          </button>{" "}
                          ·{" "}
                          <button
                            type="button"
                            onClick={() => messagingActions().discard(conversationId, message.id)}
                          >
                            Xoá
                          </button>
                        </small>
                      )}
                      {message.status === "sent" && index === item.messages.length - 1 && (
                        <small className={styles.meta}>
                          {timeText(message.createdAt)}
                          {message.id === seen ? " · Đã xem" : ""}
                        </small>
                      )}
                      {message.status === "sent" &&
                        index !== item.messages.length - 1 &&
                        message.id === seen && <small className={styles.meta}>Đã xem</small>}
                    </div>
                  ))}
                </div>
              </div>
            ),
          )
        )}
        {room.error && (
          <p className={styles.threadError} role="alert">
            {room.error}
          </p>
        )}
      </div>

      {conversation && !conversation.canSend ? (
        <p className={styles.readOnly}>
          Bạn và {name} không còn chung lớp học nên không thể gửi tin nhắn mới. Lịch sử trò chuyện
          vẫn được giữ lại.
        </p>
      ) : (
        conversation &&
        meId && (
          <Composer
            placeholder={`Nhắn tin cho ${name}…`}
            onSend={(text) => {
              stick.current = true;
              void messagingActions().send(conversationId, text);
            }}
          />
        )
      )}
    </div>
  );
}
