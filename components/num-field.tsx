"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatKg } from "@/lib/format";

export function NumField({
  value,
  onChange,
  label,
  decimal,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  decimal?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(() => (decimal ? formatKg(value) : String(Math.round(value))));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(decimal ? formatKg(value) : String(Math.round(value)));
  }, [decimal, value]);

  return (
    <Input
      aria-label={label}
      inputMode={decimal ? "decimal" : "numeric"}
      value={text}
      onFocus={(event) => {
        focused.current = true;
        event.currentTarget.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(decimal ? formatKg(value) : String(Math.round(value)));
      }}
      onChange={(event) => {
        const raw = event.target.value.replace(",", ".");
        const ok = decimal ? raw === "" || /^\d{0,4}(\.\d{0,2})?$/.test(raw) : /^\d{0,4}$/.test(raw);
        if (!ok) return;
        setText(raw);
        if (raw === "" || raw === ".") {
          onChange(0);
          return;
        }
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(n);
      }}
      className={className ?? "tabular h-11 rounded-lg border-0 bg-input px-1 text-center text-base font-semibold"}
    />
  );
}
