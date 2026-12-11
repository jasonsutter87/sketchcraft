// The room's chat (group/chat.ts), opened from the bar: the lines so far, each with who said it in their colour, and a
// box to say one. Every line is React text, never markup.
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useLocale } from "./locale";
import { MAX_CHAT_CHARS, type ChatLine } from "./group/chat";
import type { GroupSession } from "./group/session";

/** The chat's lines, kept current while the room lives. */
export function useChat(room: GroupSession): ChatLine[] {
  const [lines, setLines] = useState(room.chatLines());
  useEffect(() => (setLines(room.chatLines()), room.onChat(setLines)), [room]);
  return lines;
}

export function GroupChat({ room, lines }: { room: GroupSession; lines: ChatLine[] }) {
  const { t } = useLocale();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines.length]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (room.say(text)) setText("");
  };
  return (
    <div className="group-chat" data-testid="group-chat">
      <div className="group-chat-lines" role="log" aria-live="polite">
        {lines.length === 0 && <p className="group-chat-empty">{t("group.chat.empty")}</p>}
        {lines.map((l) => (
          <p key={l.id} className="group-chat-line" style={{ "--peer": l.color } as CSSProperties} data-testid="group-chat-line">
            <span className="group-chat-who">{l.name}</span> <span className="group-chat-text">{l.text}</span>
          </p>
        ))}
        <div ref={end} />
      </div>
      <form className="group-chat-form" onSubmit={send}>
        <input value={text} maxLength={MAX_CHAT_CHARS} onChange={(e) => setText(e.target.value)} placeholder={t("group.chat.placeholder")} aria-label={t("group.chat.placeholder")} data-testid="group-chat-input" autoComplete="off" />
        <button className="btn small" type="submit" disabled={!text.trim()} data-testid="group-chat-send">
          {t("group.chat.send")}
        </button>
      </form>
    </div>
  );
}
