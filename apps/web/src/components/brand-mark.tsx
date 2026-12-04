import * as React from "react";

export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="6"
        className="fill-foreground/5 stroke-border"
        strokeWidth="1.25"
      />
      <path
        d="M8.5 17.5L12.5 13.5L15.5 16.5L20 10.5"
        className="stroke-emerald-500"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 10.5H20V14"
        className="stroke-emerald-500"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
