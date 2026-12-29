import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type Option = { value: string; label: string };

interface Props {
  label: string;
  options: Option[];
  name?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  onSelect?: (value: string) => void;
}

export default function DashboardSelect({
  label, options, name, value, defaultValue = "", placeholder = "Choose an option",
  disabled, required, onSelect,
}: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const control = useRef<HTMLSelectElement>(null);
  const [localValue, setLocalValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [missing, setMissing] = useState(false);
  const selected = value ?? localValue;
  const index = options.findIndex((option) => option.value === selected);
  const available = !disabled && options.length > 0;
  const expanded = open && available;
  const activeIndex = Math.min(active, options.length - 1);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  useEffect(() => {
    if (expanded) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, expanded, id]);

  function select(next: string) {
    // Update the form control before the caller snapshots FormData.
    if (control.current) control.current.value = next;
    setLocalValue(next);
    setMissing(false);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
    if (next !== selected) onSelect?.(next);
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!available) return;
    const last = options.length - 1;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        setActive(expanded
          ? Math.max(0, Math.min(last, activeIndex + (event.key === "ArrowDown" ? 1 : -1)))
          : index >= 0 ? index : event.key === "ArrowDown" ? 0 : last);
        setOpen(true);
        break;
      case "Home":
      case "End":
        if (!expanded) return;
        event.preventDefault();
        setActive(event.key === "Home" ? 0 : last);
        break;
      case "Enter":
      case " ":
        if (!expanded) return;
        event.preventDefault();
        if (options[activeIndex]) select(options[activeIndex].value);
        break;
      case "Escape":
        if (!expanded) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  return <div className="dashboard-select" ref={root} tabIndex={-1} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label id={`${id}-label`} htmlFor={id}>{label}</label>
    <button ref={trigger} id={id} type="button" role="combobox" className="dashboard-select__trigger"
      aria-labelledby={`${id}-label`} aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined}
      aria-activedescendant={expanded ? `${id}-option-${activeIndex}` : undefined}
      aria-required={required} aria-invalid={missing || undefined}
      aria-describedby={missing ? `${id}-error` : undefined} disabled={!available} onKeyDown={keyDown}
      onClick={() => { setActive(Math.max(0, index)); setOpen(!expanded); }}>
      <span className={index < 0 ? "dashboard-select__placeholder" : undefined}>{options[index]?.label ?? placeholder}</span>
      <ChevronDown aria-hidden="true" className="dashboard-select__chevron" />
    </button>
    <select hidden ref={control} name={name} value={selected}
      disabled={disabled} required={required}
      onChange={(event) => { event.stopPropagation(); select(event.currentTarget.value); }} onInvalid={(event) => {
        event.preventDefault();
        setMissing(true);
        const firstInvalid = event.currentTarget.form?.querySelector("input:invalid, select:invalid, textarea:invalid");
        if (firstInvalid === event.currentTarget) (trigger.current?.disabled ? root.current : trigger.current)?.focus();
      }}>
      <option value="" disabled>{placeholder}</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    {expanded && <div className="dashboard-select__list" id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`}>
      {options.map((option, position) => <button key={option.value} id={`${id}-option-${position}`}
        type="button" role="option" aria-selected={option.value === selected} tabIndex={-1}
        data-active={position === activeIndex} className="dashboard-select__option" onMouseDown={(event) => event.preventDefault()} onClick={() => select(option.value)}>
        <span>{option.label}</span>
        {option.value === selected && <Check aria-hidden="true" />}
      </button>)}
    </div>}
    {missing && <p className="dashboard-select__error" id={`${id}-error`}>Choose an option.</p>}
  </div>;
}
