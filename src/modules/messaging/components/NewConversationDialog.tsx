import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Modal } from "@/shared/components/ui";
import { messagingActions, useMessaging } from "../hooks/useMessaging";
import { displayName, filterContacts } from "../model/messagingModel";
import type { MessagingContact } from "../api/messaging.api";
import { UserAvatar } from "./UserAvatar";
import styles from "./Messaging.module.css";

/** People the Backend allows: students of the teacher's classes, or the teachers of the student's classes. */
export function NewConversationDialog({
  open,
  portal,
  onClose,
  onPick,
}: {
  open: boolean;
  portal: "teacher" | "student";
  onClose: () => void;
  onPick: (contact: MessagingContact) => void;
}) {
  const contacts = useMessaging((s) => s.contacts);
  const status = useMessaging((s) => s.contactsStatus);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterContacts(contacts, query), [contacts, query]);

  useEffect(() => {
    if (open) void messagingActions().loadContacts();
  }, [open]);

  return (
    <Modal
      open={open}
      title={portal === "teacher" ? "Nhắn tin cho học viên" : "Nhắn tin cho giáo viên"}
      description={
        portal === "teacher"
          ? "Học viên đang học trong các lớp bạn phụ trách."
          : "Giáo viên của các lớp bạn đang học."
      }
      onClose={onClose}
    >
      <div className={styles.picker}>
        <label className={styles.search}>
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={portal === "teacher" ? "Tìm học viên hoặc lớp" : "Tìm giáo viên hoặc lớp"}
            aria-label="Tìm người nhận"
          />
        </label>
        {status === "loading" && contacts.length === 0 ? (
          <p className={styles.pickerNote}>Đang tải…</p>
        ) : status === "error" ? (
          <p className={styles.pickerNote} role="alert">
            Không tải được danh sách.{" "}
            <button
              type="button"
              className={styles.textButton}
              onClick={() => void messagingActions().loadContacts()}
            >
              Thử lại
            </button>
          </p>
        ) : contacts.length === 0 ? (
          <p className={styles.pickerNote}>
            {portal === "teacher"
              ? "Chưa có học viên nào trong các lớp bạn đang dạy."
              : "Bạn chưa có giáo viên nào để nhắn tin."}
          </p>
        ) : shown.length === 0 ? (
          <p className={styles.pickerNote}>Không tìm thấy người phù hợp.</p>
        ) : (
          <ul className={styles.contacts}>
            {shown.map((contact) => {
              const name = displayName(contact);
              return (
                <li key={contact.id}>
                  <button type="button" className={styles.contact} onClick={() => onPick(contact)}>
                    <UserAvatar name={name} url={contact.avatarUrl} size="sm" />
                    <span>
                      <strong>{name}</strong>
                      <small>{contact.classes.join(" · ")}</small>
                    </span>
                    {contact.conversationId && <em>Đã có tin nhắn</em>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
