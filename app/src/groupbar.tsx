// The bar over the model while in a room (File > Build with friends…): who is here, the room's code, how the connection is,
// and the way out. When the host leaves, it says so and offers Save as…, so the copy is kept.
import { useEffect, useState, type CSSProperties } from "react";
import { useLocale } from "./locale";
import type { GroupSession, RoomView } from "./group/session";
import { GroupChat, useChat } from "./groupchat";

const PHASE_KEY: Record<RoomView["phase"], string> = {
  connecting: "group.bar.connecting",
  loading: "group.bar.loading",
  live: "group.bar.live",
  reconnecting: "group.bar.reconnecting",
  "host-left": "group.bar.hostLeft",
  closed: "group.bar.closed",
};

const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? "?";

export function GroupBar({ room, onLeave, onSaveAs }: { room: GroupSession; onLeave: () => void; onSaveAs: () => void }) {
  const { t } = useLocale();
  const [view, setView] = useState(room.view());
  useEffect(() => (setView(room.view()), room.onView(setView)), [room]);
  const lines = useChat(room);
  const [chatOpen, setChatOpen] = useState(false);
  // lines that came while the chat was shut, for the badge
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    if (chatOpen) setSeen(lines.length);
  }, [chatOpen, lines.length]);
  const unread = chatOpen ? 0 : Math.max(0, lines.length - seen);
  const ended = view.phase === "host-left" || view.phase === "closed";
  return (
    <div className="group-bar" role="status" data-testid="group-bar" data-phase={view.phase}>
      <span className="group-state" data-state={view.phase} title={t(PHASE_KEY[view.phase])} />
      <span className="group-bar-name">{view.roomName || t("group.title")}</span>
      <span className="group-bar-code" title={t("group.code")} data-testid="group-bar-code">
        {view.code}
      </span>
      {view.fingerprint && (
        <span className="group-bar-key" title={`${t("group.bar.key")}: ${t("group.bar.keyHelp")}`} aria-label={`${t("group.bar.key")}: ${view.fingerprint}`} data-testid="group-bar-key">
          {view.fingerprint}
        </span>
      )}
      <span className="group-people">
        {view.people.map((p) => (
          <span key={p.userId} className="group-avatar" style={{ "--peer": p.color } as CSSProperties} title={`${p.name}${p.host ? ` (${t("group.host")})` : ""}${p.you ? ` (${t("group.you")})` : ""}`} data-testid="group-person">
            {initial(p.name)}
          </span>
        ))}
      </span>
      <span className="group-bar-note" data-testid="group-bar-note">{view.behind ? t("group.bar.behind") : t(PHASE_KEY[view.phase])}</span>
      <button className="btn small" onClick={() => setChatOpen((o) => !o)} aria-pressed={chatOpen} data-testid="group-chat-toggle">
        {t("group.chat")}
        {unread > 0 && <span className="group-chat-badge" data-testid="group-chat-badge">{unread}</span>}
      </button>
      {ended && (
        <button className="btn small" onClick={onSaveAs}>
          {t("menu.saveAs")}
        </button>
      )}
      <button className="btn small" onClick={onLeave} data-testid="group-leave">
        {t("group.leave")}
      </button>
      {chatOpen && <GroupChat room={room} lines={lines} />}
    </div>
  );
}
