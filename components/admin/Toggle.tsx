"use client";

import { motion } from "motion/react";

/** A two-state pill. Sits at 24px so it is clickable without being loud. */
export function Toggle({
  pressed,
  label,
  onClick,
  disabled,
  activeIcon,
  tone = "neutral",
}: {
  pressed: boolean;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  activeIcon?: React.ReactNode;
  tone?: "accent" | "neutral";
}) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      whileTap={{ scale: 0.9 }}
      transition={{ type: "spring", duration: 0.25, bounce: 0 }}
      className={`relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 ease-out disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        pressed
          ? tone === "accent"
            ? "bg-accent"
            : "bg-primary"
          : "bg-border"
      }`}
    >
      <motion.span
        /* A spring with no overshoot: a knob that wobbles reads as a loose control.
           `layout` rather than animating `left`, so it is transform-only. */
        layout
        transition={{ type: "spring", duration: 0.28, bounce: 0 }}
        className={`absolute flex size-5 items-center justify-center rounded-full bg-card shadow-sm ${
          pressed ? "right-0.5 text-accent" : "left-0.5 text-muted"
        }`}
      >
        {pressed && activeIcon ? activeIcon : null}
      </motion.span>
    </motion.button>
  );
}
