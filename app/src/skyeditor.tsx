import { useEffect, useRef, useState } from "react";
import { exec, type Scene } from "./engine";
import { useLocale } from "./locale";
import type { Run } from "./panelkit";
import { BLUE_HOUR, FEW_CLOUDS, skyRecipe, type Sky } from "./proceduralsky";

interface Props {
  hdri: Scene["hdri"];
  run: Run;
  onToast: (message: string, bad?: boolean) => void;
  setGenerating: (busy: boolean) => void;
}

export function SkyEditor(props: Props) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <details className="render-sky" data-testid="render-sky" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>{t("sky.title")}</summary>
      {open && <SkyForm key={props.hdri?.id ?? "plain"} {...props} />}
    </details>
  );
}

// Remount on HDRI replacement or undo. Closing the editor cancels unfinished work.
function SkyForm({ hdri, run, onToast, setGenerating }: Props) {
  const { t } = useLocale();
  const [settings, setSettings] = useState<Sky>(BLUE_HOUR);
  const [loading, setLoading] = useState(!!hdri);
  const [strength, setStrength] = useState(hdri?.strength ?? 1);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const worker = useRef<Worker | null>(null);
  const applying = useRef(false);
  const failed = t("sky.failed");

  useEffect(() => setStrength(hdri?.strength ?? 1), [hdri?.strength]);
  useEffect(() => {
    if (!hdri?.id) return;
    let current = true;
    void exec({ cmd: "hdri_info" }).then(r => {
      const data = (r.hdri as { data?: string } | null)?.data;
      if (current && data) setSettings(skyRecipe(data) ?? BLUE_HOUR);
    }).catch(e => { if (current) setError(String(e)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [hdri?.id]);

  useEffect(() => {
    try {
      const w = new Worker(new URL("./skyworker.ts", import.meta.url), { type: "module" });
      worker.current = w;
      w.onerror = w.onmessageerror = () => {
        setError(failed);
        setGenerating(false);
        applying.current = false;
      };
      w.onmessage = ({ data }) => {
        if (data.error) setError(data.error);
        const ctx = canvas.current?.getContext("2d");
        if (ctx && data.pixels) ctx.putImageData(new ImageData(data.pixels, 320, 100), 0, 0);
      };
      return () => {
        w.terminate();
        worker.current = null;
        if (applying.current) setGenerating(false);
      };
    } catch (e) {
      setError(String(e));
    }
  }, [setGenerating, failed]);

  useEffect(() => {
    if (loading) return;
    const id = setTimeout(() => {
      if (!applying.current) worker.current?.postMessage({ settings, strength, apply: false });
    }, 65);
    return () => clearTimeout(id);
  }, [settings, strength, loading, failed]);

  const apply = () => {
    const w = worker.current;
    if (!w || applying.current) return;
    applying.current = true;
    setGenerating(true);
    const preview = w.onmessage;
    w.onmessage = async ({ data }) => {
      if (data.pixels) return; // last queued preview
      w.onmessage = preview;
      try {
        if (!data.hdr) throw new Error(data.error || t("sky.failed"));
        const result = await run({ cmd: "hdri", data: data.hdr, rotation: hdri?.rotation ?? 0, strength });
        if (result.ok) onToast(t("render.hdri.set"));
      } catch (e) {
        onToast(String(e), true);
      } finally {
        applying.current = false;
        setGenerating(false);
      }
    };
    w.postMessage({ settings, strength, apply: true });
  };

  if (error) return <div role="alert">{error}</div>;
  return (
    <fieldset disabled={loading}>
      <canvas width="320" height="100" ref={canvas} aria-label={t("sky.title")} />
      <div className="sky-presets">
        <button type="button" className="btn small ghost" onClick={() => setSettings(BLUE_HOUR)}>{t("sky.blue")}</button>
        <button type="button" className="btn small ghost" onClick={() => setSettings(FEW_CLOUDS)}>{t("sky.few")}</button>
      </div>
      {(["clouds", "stars"] as const).map(key => (
        <label className="field" key={key}>
          <span>{t("sky." + key)} {settings[key]}%</span>
          <input type="range" name={key} min={0} max={100} value={settings[key]}
            onChange={e => setSettings({ ...settings, [key]: Number(e.target.value) })} />
        </label>
      ))}
      {(["sky", "horizon"] as const).map(key => (
        <label className="field" key={key}>
          <span>{t("sky." + key)}</span>
          <input type="color" name={key} value={settings[key]} onChange={e => setSettings({ ...settings, [key]: e.target.value })} />
        </label>
      ))}
      <label className="field">
        <span>{t("sky.brightness")} {strength.toFixed(1)}</span>
        <input type="range" name="brightness" min={0} max={Math.max(3, hdri?.strength ?? 1)} step={0.1}
          value={strength} onChange={e => setStrength(Number(e.target.value))} />
      </label>
      <p>{t("sky.hint")}</p>
      <button type="button" className="btn primary small" data-testid="sky-apply" onClick={apply}>{t("sky.apply")}</button>
    </fieldset>
  );
}
