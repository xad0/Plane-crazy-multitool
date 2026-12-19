import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { useShell } from "../lib/layout";
import { copy, pinLast } from "../lib/store";

/** Colour for a tool or accent, taken from the shared hue variables. */
export const tint = (hue: number): CSSProperties => ({ "--tint": `var(--hue-${hue})` } as CSSProperties);

type ButtonProps = {
  children: ReactNode; onClick?: () => void; hue?: number; solid?: boolean; selected?: boolean;
  disabled?: boolean; title?: string; className?: string; pressed?: boolean; label?: string;
};
/** Flat, square, keyboard accessible. Selection is shown by colour, like the desktop app. */
export function Button({ children, onClick, hue, solid, selected, disabled, title, className = "", label }: ButtonProps) {
  return (
    <button
      type="button" title={title} aria-label={label} disabled={disabled} onClick={onClick}
      aria-pressed={selected === undefined ? undefined : selected}
      className={`btn${solid ? " solid" : ""}${selected ? " selected" : ""} ${className}`.trim()}
      style={hue === undefined ? undefined : tint(hue)}
    >{children}</button>
  );
}

/** An on/off switch with its name: the knob slides and the track fills. */
export function Toggle({ on, onChange, name, hue }: { on: boolean; onChange: (on: boolean) => void; name: string; hue?: number }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`toggle${on ? " on" : ""}`} style={hue === undefined ? undefined : tint(hue)} onClick={() => onChange(!on)}>
      <span className="track"><span className="knob" /></span>
      <span className="toggle-name">{name}</span>
    </button>
  );
}

type FieldProps = {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; disabled?: boolean;
  step?: number; min?: number; plain?: boolean; onPaste?: (text: string, event: React.ClipboardEvent<HTMLInputElement>) => void; name?: string;
};
/** A text input drawn as a flat field. Up and Down arrows step a whole number. */
export function Field({ label, value, onChange, placeholder, disabled, step, min = 0, plain, onPaste, name }: FieldProps) {
  const id = useId();
  const { phone } = useShell();
  const move = (direction: 1 | -1) => {
    if (!step) return;
    const current = Number(value.replace(",", "."));
    const base = Number.isFinite(current) && value.trim() !== "" ? current : min;
    onChange(String(Math.max(min, Math.round((base + direction * step) * 1000) / 1000)));
  };
  // Holding a + or - button keeps stepping, so going from 4 to 40 teeth is one long press, not 36 taps.
  const latest = useRef(move);
  latest.current = move;
  const hold = useRef<{ delay?: number; tick?: number; fired: boolean }>({ fired: false });
  const stop = () => { window.clearTimeout(hold.current.delay); window.clearInterval(hold.current.tick); };
  useEffect(() => stop, []);
  const press = (direction: 1 | -1) => ({
    onPointerDown: () => {
      stop();
      hold.current.fired = false;
      hold.current.delay = window.setTimeout(() => {
        hold.current.fired = true;
        latest.current(direction);
        hold.current.tick = window.setInterval(() => latest.current(direction), 80);
      }, 420);
    },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (hold.current.fired) { hold.current.fired = false; return; } move(direction); },
  });
  const nudge = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.currentTarget.blur(); return; }  // Done on the phone keyboard closes it
    if (!step || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    move(e.key === "ArrowUp" ? 1 : -1);
  };
  // On a touch screen, tapping a number selects it, so typing replaces it, and the field is scrolled clear of the keyboard.
  const focus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const el = e.currentTarget;
    el.select();
    setTimeout(() => { if (el.isConnected && document.activeElement === el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 300);
  };
  const input = (
    <input
      id={id} name={name} value={value} disabled={disabled} placeholder={placeholder} inputMode="decimal" enterKeyHint="done" autoComplete="off" spellCheck={false}
      onChange={e => onChange(e.target.value)} onKeyDown={nudge} onFocus={focus}
      onPaste={onPaste ? e => onPaste(e.clipboardData.getData("text"), e) : undefined}
    />
  );
  // On a phone, a whole-number field gets big minus and plus buttons so most edits need no keyboard.
  // `plain` keeps a numbered field a plain text box on a phone (the arrow keys still step it).
  const stepper = phone && step && !disabled && !plain;
  return (
    <div className={`field${stepper ? " stepped" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {stepper
        ? <div className="field-box">
            <button type="button" className="step" aria-label={`Decrease ${label}`} {...press(-1)}>&minus;</button>
            {input}
            <button type="button" className="step" aria-label={`Increase ${label}`} {...press(1)}>+</button>
          </div>
        : input}
    </div>
  );
}

/** Wraps a displayed value. Click or press Enter to copy `raw`; the status bar confirms. */
export function CopyValue({ raw, label, children, className = "" }: { raw: string; label: string; children: ReactNode; className?: string }) {
  const timer = useRef(0), held = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  // On a touch screen, holding a value copies it and pins it in one go.
  const start = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") return;
    held.current = false; stop();
    timer.current = window.setTimeout(() => { held.current = true; void copy(raw, label).then(pinLast); }, 550);
  };
  return (
    <span
      className={`copyable ${className}`.trim()} role="button" tabIndex={0} title={`Click to copy ${raw}`}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={e => e.preventDefault()}
      onClick={() => { if (held.current) { held.current = false; return; } void copy(raw, label); }}
      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copy(raw, label); } }}
    >{children}</span>
  );
}

/** A label and its value on one line. `raw` null makes the value non-copyable. */
export function Row({ label, value, raw, accent, big }: { label: string; value: string; raw?: string | null; accent?: boolean; big?: boolean }) {
  const copyRaw = raw === undefined ? value : raw;
  return (
    <div className={`row${big ? " big" : ""}${accent ? " hero" : ""}`}>
      <span className="row-label">{label}</span>
      <strong className={accent ? "accented" : ""}>
        {copyRaw === null ? value : <CopyValue raw={copyRaw} label={label}>{value}</CopyValue>}
      </strong>
    </div>
  );
}

export function Message({ tone = "error", children }: { tone?: "error" | "warn"; children: ReactNode }) {
  return <p className={`message ${tone}`} role={tone === "error" ? "alert" : undefined}>{children}</p>;
}

export function SectionTitle({ children, hue, right }: { children: ReactNode; hue?: number; right?: ReactNode }) {
  return <div className="section-title" style={hue === undefined ? undefined : tint(hue)}><span>{children}</span>{right}</div>;
}

export const fmt = (value: number, suffix = "") => `${value.toFixed(3)}${suffix}`;
