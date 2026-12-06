"use client";

import { useState } from "react";
import Link from "next/link";
import { MarketingBrand } from "@/components/marketing-brand";

const NAV = [
  { href: "/plataforma", label: "Plataforma" },
  { href: "/pricing", label: "Precios" },
  { href: "/preguntas", label: "Recursos" },
] as const;

export function MarketingNav() {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex h-[4.5rem] items-center justify-between gap-3">
      <MarketingBrand />
      <nav aria-label="Navegación principal" className="hidden items-center gap-7 text-[13px] font-semibold text-[#c6c7ca] md:flex">
        {NAV.map((item) => <Link key={item.href} href={item.href} className="hover:text-white">{item.label}</Link>)}
        <Link href="/login" className="hover:text-white">Entrar</Link>
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        <Link href="/register" className="btn-primary hidden px-4 py-2.5 text-[13px] sm:inline-flex">Comenzar gratis →</Link>
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-xl border border-white/20 text-white hover:bg-white/10 md:hidden"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
          aria-controls="marketing-mobile-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" /></svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          )}
        </button>
      </div>
      {open ? (
        <nav id="marketing-mobile-nav" aria-label="Navegación móvil" className="absolute left-0 right-0 top-full z-50 rounded-b-2xl border border-white/10 bg-[#101114] p-3 shadow-2xl md:hidden">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center rounded-xl px-3 text-sm font-semibold text-white hover:bg-white/10">{item.label}</Link>
          ))}
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
            <Link href="/login" onClick={() => setOpen(false)} className="flex min-h-11 items-center justify-center rounded-full border border-white/20 px-3 text-sm font-semibold text-white">Entrar</Link>
            <Link href="/register" onClick={() => setOpen(false)} className="btn-primary min-h-11 px-3 text-center text-sm">Comenzar gratis</Link>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
