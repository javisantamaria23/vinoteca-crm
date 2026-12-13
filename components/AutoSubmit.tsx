"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";

// Vuelve a calcular el segmento en cuanto cambia un criterio (sin recargar la página)
export function AutoSubmitForm({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const form = box?.querySelector("form");
    if (!box || !form) return;
    let t: ReturnType<typeof setTimeout>;
    const onChange = () => {
      clearTimeout(t);
      t = setTimeout(() => form.requestSubmit(), 400);
    };
    box.addEventListener("input", onChange);
    box.addEventListener("change", onChange);
    return () => {
      box.removeEventListener("input", onChange);
      box.removeEventListener("change", onChange);
      clearTimeout(t);
    };
  }, []);
  return (
    <div ref={ref}>
      <Form action="/segmentos/nuevo" className={className} replace scroll={false}>
        {children}
      </Form>
    </div>
  );
}
