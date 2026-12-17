import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { SendHorizontal } from "lucide-react";
import { IconButton, TextArea } from "@/shared/components/ui";
import { MESSAGE_MAX_LENGTH, draftProblem } from "../model/messagingModel";
import styles from "./Messaging.module.css";

const COUNTER_FROM = MESSAGE_MAX_LENGTH - 200;

/** Enter sends, Shift+Enter breaks the line (IME composition is never interrupted). */
export function Composer({
  placeholder,
  onSend,
}: {
  placeholder: string;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const problem = draftProblem(text);
  const length = text.trim().length;

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (problem) return;
    onSend(text);
    setText("");
    area.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form className={styles.composer} onSubmit={submit}>
      <TextArea
        ref={area}
        rows={1}
        className={styles.input}
        value={text}
        placeholder={placeholder}
        aria-label="Nội dung tin nhắn"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        invalid={problem === "too_long"}
      />
      {length > COUNTER_FROM && (
        <span
          className={styles.counter}
          data-over={problem === "too_long" || undefined}
          aria-live="polite"
        >
          {length}/{MESSAGE_MAX_LENGTH}
        </span>
      )}
      <IconButton type="submit" variant="primary" label="Gửi tin nhắn" disabled={problem !== null}>
        <SendHorizontal size={18} />
      </IconButton>
    </form>
  );
}
