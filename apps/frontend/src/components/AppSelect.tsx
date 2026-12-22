import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
}

interface AppSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function AppSelect({ value, options, onChange, ariaLabel, disabled = false }: AppSelectProps) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 240 });
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = options[selectedIndex];

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxHeight = Math.min(240, window.innerHeight - 16);
    const menuHeight = Math.min(options.length * 38 + 8, maxHeight);
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
    const opensAbove = window.innerHeight - rect.bottom < menuHeight + 8 && rect.top > window.innerHeight - rect.bottom;
    setPosition({
      top: opensAbove ? Math.max(8, rect.top - menuHeight - 6) : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 6),
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      maxHeight,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || !options.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
        setOpen(true);
      } else {
        setActiveIndex((index) => (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(activeIndex);
      else {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
        setOpen(true);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return <>
    <button
      ref={triggerRef}
      className={`app-select-trigger${open ? " open" : ""}`}
      type="button"
      disabled={disabled}
      aria-label={`${ariaLabel}: ${selected?.label ?? options[0]?.label ?? ""}`}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? `${id}-menu` : undefined}
      aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined}
      onClick={() => {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
        setOpen((current) => !current);
      }}
      onKeyDown={handleKeyDown}
    >
      <span>{selected?.label ?? options[0]?.label ?? ""}</span>
      <Icon name="chevron-down" size={16} />
    </button>
    {open && createPortal(
      <div
        id={`${id}-menu`}
        ref={menuRef}
        role="listbox"
        aria-label={ariaLabel}
        className="app-select-menu"
        style={position}
      >
        {options.map((option, index) => <button
          id={`${id}-option-${index}`}
          key={option.value}
          type="button"
          role="option"
          aria-selected={option.value === value}
          className={`app-select-option${index === activeIndex ? " active" : ""}`}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => choose(index)}
        >{option.label}</button>)}
      </div>,
      document.body,
    )}
  </>;
}
