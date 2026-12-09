// Play mode (#413): what is drawn over the view while it plays: a dot to aim with, how to get around, a trigger's
// message, the game (the time, what's been picked up, a checkpoint, the finish) and a way out for the mouse (the
// keyboard's is Esc).
import { useLocale } from "../locale";
import type { PlayNotice } from "./goals";
import type { PlayHud } from "./session";

/** the download that offers Play (its id is its name, `Play mode`, as the engine makes it) */
export const PLAY_PLUGIN = "play-mode";

/** tenths of a second as m:ss.t */
export const playTime = (tenths: number) => {
  const s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${tenths % 10}`;
};

function noticeText(n: PlayNotice, t: (k: string) => string) {
  const fill = (k: string, v: Record<string, string | number>) => t(k).replace(/\{(\w+)\}/g, (m, name: string) => String(v[name] ?? m));
  if (n.kind === "got") return fill("play.got", n);
  if (n.kind === "checkpoint") return t("play.checkpoint");
  const time = playTime(n.tenths);
  return n.total ? fill("play.finishedGot", { time, got: n.got, total: n.total }) : fill("play.finished", { time });
}

/** the pad a finger walks with (shown on touch screens only, by the styles): the key each button holds down for Play */
const PAD: { key: string; code: string; label: string }[] = [
  { key: "up", code: "KeyW", label: "▲" },
  { key: "left", code: "KeyA", label: "◀" },
  { key: "right", code: "KeyD", label: "▶" },
  { key: "down", code: "KeyS", label: "▼" },
];
const BUTTONS: { key: string; code: string; label: string; text: string }[] = [
  { key: "jump", code: "Space", label: "⤒", text: "play.jump" },
  { key: "run", code: "ShiftLeft", label: "»", text: "play.run" },
];

/** a button held for as long as a finger is on it */
function HoldButton({ code, onKey, className, label, name }: { code: string; onKey: (code: string, down: boolean) => void; className: string; label: string; name: string }) {
  const up = () => onKey(code, false);
  return (
    <button className={`play-hud ${className}`} aria-label={name} title={name} onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), onKey(code, true))} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
      {label}
    </button>
  );
}

export function PlayOverlay({ hud, onLeave, onKey }: { hud: PlayHud; onLeave: () => void; onKey: (code: string, down: boolean) => void }) {
  const { t } = useLocale();
  const g = hud.game;
  return (
    <div className="play-overlay" data-play-mode={hud.mode} data-play-locked={hud.locked ? "1" : "0"}>
      <div className="play-dot" />
      {g && (
        <div className="play-game" data-done={g.done ? "1" : "0"} aria-label={t("play.time")}>
          <div className="play-time">{playTime(g.tenths)}</div>
          {g.total > 0 && <div className="play-count">{t("play.count").replace("{got}", () => String(g.got)).replace("{total}", () => String(g.total))}</div>}
          <div className="play-back">{t(g.checkpoint ? "play.backCheckpoint" : "play.backStart")}</div>
        </div>
      )}
      {hud.notice && (
        <div className="play-notice" data-kind={hud.notice.kind} role="status">
          {noticeText(hud.notice, t)}
        </div>
      )}
      {hud.message && (
        <div className="play-message" role="status">
          {hud.message}
        </div>
      )}
      <div className="play-hint">
        {t(hud.mode === "fly" ? "play.hintFly" : "play.hint")}
        {!hud.locked ? ` ${t("play.drag")}` : ""}
      </div>
      <button className="play-hud play-leave" onClick={onLeave}>
        {t("play.leave")}
      </button>
      <div className="play-touch">
        <div className="play-pad">
          {PAD.map((b) => (
            <HoldButton key={b.key} code={b.code} onKey={onKey} className={`play-pad-${b.key}`} label={b.label} name={t(`play.pad.${b.key}`)} />
          ))}
        </div>
        <div className="play-actions">
          {BUTTONS.map((b) => (
            <HoldButton key={b.key} code={b.code} onKey={onKey} className={`play-act-${b.key}`} label={b.label} name={t(b.text)} />
          ))}
          <button className="play-hud play-act-fly" aria-pressed={hud.mode === "fly"} aria-label={t("play.fly")} title={t("play.fly")} onClick={() => (onKey("KeyF", true), onKey("KeyF", false))}>
            ✈
          </button>
        </div>
      </div>
    </div>
  );
}
