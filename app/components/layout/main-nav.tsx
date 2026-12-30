// main-nav.tsx — the primary nav (Ghost partials/main-nav.hbs). Rendered twice,
// as the desktop bar and inside the mobile drawer, each with its own state.
// Plain items are NavLinks (aria-current when active). Dropdowns open on click
// (touch, keyboard, mouse) via aria-expanded, and on hover where the device
// has one (theme CSS). One open at a time; a click outside or Escape closes it.

import { useEffect, useRef, useState } from "react";
import type * as React from "react";
import { NavLink, useLocation } from "react-router";
import { PRIMARY_NAV } from "../../lib/nav";
import { SmartLink } from "../smart-link";

function Chevron(): React.ReactNode {
  return (
    <svg className="nav__chevron" width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
      <path
        d="M1.5 1.5l4.5 4.5 4.5-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ALL_MENUS: readonly string[] = PRIMARY_NAV.filter((item) => item.menu !== undefined).map(
  (item) => item.label,
);

export function MainNav({ onNavigate }: { onNavigate?: () => void }): React.ReactNode {
  const [open, setOpen] = useState<string | null>(null);
  // After navigation, suppress CSS hover/focus opening until the pointer leaves
  // or the user deliberately focuses or clicks the menu again.
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const ref = useRef<HTMLUListElement>(null);
  const location = useLocation();
  const [previousLocation, setPreviousLocation] = useState(location.key);
  const focusedLocation = useRef(location.key);

  if (previousLocation !== location.key) {
    setPreviousLocation(location.key);
    setOpen(null);
    setDismissed(ALL_MENUS);
  }

  useEffect(() => {
    if (focusedLocation.current === location.key) return;
    focusedLocation.current = location.key;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      ref.current?.contains(active) === true &&
      active.closest(".nav__item--has-menu") !== null
    ) {
      active.blur();
    }
  }, [location.key]);

  function clearDismissed(label: string): void {
    setDismissed((current) =>
      current.includes(label) ? current.filter((item) => item !== label) : current,
    );
  }

  useEffect(() => {
    if (open === null) return;
    function onClick(e: MouseEvent): void {
      if (e.target instanceof Node && ref.current?.contains(e.target) !== true) setOpen(null);
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") setOpen(null);
    }
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function followed(): void {
    setOpen(null);
    setDismissed(ALL_MENUS);
    onNavigate?.();
  }

  return (
    <ul className="nav" ref={ref}>
      {PRIMARY_NAV.map((item) =>
        item.menu === undefined ? (
          <li className="nav__item" key={item.label}>
            <NavLink
              to={item.href ?? "/"}
              className="nav__link"
              onClick={followed}
            >
              {item.label}
            </NavLink>
          </li>
        ) : (
          <li
            className="nav__item nav__item--has-menu"
            key={item.label}
            data-dismissed={dismissed.includes(item.label) ? "" : undefined}
            onMouseLeave={() => {
              clearDismissed(item.label);
            }}
            onMouseEnter={() => {
              clearDismissed(item.label);
            }}
            onFocus={() => {
              clearDismissed(item.label);
            }}
          >
            <button
              className="nav__link nav__trigger"
              type="button"
              aria-expanded={open === item.label}
              onClick={() => {
                const wasDismissed = dismissed.includes(item.label);
                clearDismissed(item.label);
                setOpen(!wasDismissed && open === item.label ? null : item.label);
              }}
            >
              {item.label} <Chevron />
            </button>
            <ul className="nav__menu">
              {item.menu.map((link) => (
                <li key={link.label}>
                  <SmartLink href={link.href} onClick={followed}>
                    <span className="nav__menu-label">{link.label}</span>
                    {link.meta !== undefined && <span className="nav__menu-meta">{link.meta}</span>}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </li>
        ),
      )}
    </ul>
  );
}
