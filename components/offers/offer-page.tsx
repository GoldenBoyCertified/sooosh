"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeftIcon, BookmarkIcon, LinkIcon } from "@/components/icons"
import { AccountMenu } from "@/components/auth/account-menu"
import { Logo } from "@/components/brand/logo"
import { PAGE_WIDTH } from "@/components/common/page-shell"
import { StickyHeader } from "@/components/common/sticky-header"
import { CvRepository } from "@/components/history/cv-repository"
import { NotificationsBell } from "@/components/notifications/notifications-bell"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Cabecera de una oferta: marca a la izquierda (con flecha de volver solo si `backHref`) y, a la derecha, guardar, compartir, repositorio de CV, campana y cuenta (1-dic-2026). Es la
 * MISMA en el detalle del buscador y en la pantalla de la oferta que llega del navegador; cada una activa solo las acciones que tiene (`onSave`, `onShare`).
 */
export function OfferHeader({ backHref, saved, onSave, saveLabel, saveDisabled, onShare }: { backHref?: string; saved?: boolean; onSave?: () => void; saveLabel?: string; saveDisabled?: boolean; onShare?: () => void }) {
  return (
    <StickyHeader>
      <div className="px-4 py-3 sm:px-6">
        <div className={cn("mx-auto flex w-full items-center justify-between", PAGE_WIDTH.wide)}>
          <div className="flex items-center gap-1">
            {backHref && (
              <Link href={backHref} aria-label="Volver a los resultados" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "-ml-2.5")}>
                <ArrowLeftIcon aria-hidden />
              </Link>
            )}
            <Link href="/" className={cn("relative flex items-center gap-2 text-sm font-medium pointer-coarse:after:absolute pointer-coarse:after:-inset-3", backHref ? "px-1" : "-ml-1 px-1")}>
              <Logo className="size-5" />
              Sooosh
            </Link>
          </div>
          <div className="flex items-center">
            {onSave && (
              <Button variant="ghost" size="icon" aria-label={saveLabel ?? (saved ? "Quitar de guardadas" : "Guardar oferta")} aria-pressed={saved} disabled={saveDisabled} onClick={onSave}>
                <BookmarkIcon key={String(!!saved)} className={saved ? "fill-current motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-200" : undefined} aria-hidden />
              </Button>
            )}
            {onShare && (
              <Button variant="ghost" size="icon" aria-label="Compartir esta oferta" onClick={onShare}>
                <LinkIcon aria-hidden />
              </Button>
            )}
            {/* Móvil: solo volver, guardar y compartir (Juan, 28-dic-2026: menos carga). Los CV por oferta, los avisos y la cuenta se alcanzan desde la barra inferior de las vistas principales. */}
            <div className="hidden items-center md:flex">
              <CvRepository />
              <NotificationsBell />
              <AccountMenu />
            </div>
          </div>
        </div>
      </div>
    </StickyHeader>
  )
}

/**
 * Las dos columnas de una oferta, como en Indeed: a la DERECHA la oferta (`right`: cabecera, datos, habilidades y listas); a la IZQUIERDA lo que se hace con ella (`left`: acciones y la tarjeta
 * «CV ATS para esta oferta»), fija al hacer scroll en pantallas anchas. Cabecera y contenido comparten el ancho `wide` POR CONSTRUCCIÓN. En el móvil es una sola columna: primero la oferta y,
 * debajo, lo que se hace con ella; `bar` (las acciones principales) queda fija abajo. `single`: solo la columna de la oferta (estado vacío, cargando o con error).
 */
export function OfferPage({ header, left, right, bar, single = false, embedded = false }: { header: ReactNode; left?: ReactNode; right: ReactNode; bar?: ReactNode; single?: boolean; /** dentro del panel derecho del buscador (escritorio): sin cabecera de página ni ancho propio */ embedded?: boolean }) {
  if (embedded)
    // Dentro del panel derecho (escritorio, `xl`) o del drawer del detalle (móvil y tableta): en el drawer, `bar` queda fija abajo y la cabecera de guardar/compartir se oculta (esas acciones van en la barra).
    return (
      <div className="flex w-full flex-col">
        <div className={bar ? "hidden xl:block" : undefined}>{header}</div>
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 p-4 pt-2 xl:grid-cols-5">
          <div className="flex min-w-0 flex-col gap-6 xl:col-span-3 xl:col-start-3">{right}</div>
          {left && <div className="flex min-w-0 flex-col gap-6 xl:order-first xl:col-span-2 xl:col-start-1 xl:self-start">{left}</div>}
        </div>
        {bar && <div className="sticky bottom-0 z-10 mt-auto flex w-full items-center gap-2 border-t border-border/40 bg-background p-4 xl:hidden">{bar}</div>}
      </div>
    )
  return (
    <div className="flex min-h-dvh w-full flex-col">
      {header}
      <div className="flex flex-1 flex-col px-4 sm:px-6">
        <main className={cn("mx-auto grid w-full flex-1 grid-cols-1 gap-x-8 gap-y-6 pt-4 pb-6 md:grid-cols-5", PAGE_WIDTH.wide)}>
          <div className={cn("flex min-w-0 flex-col gap-6 md:col-span-3 md:col-start-3", single && "md:col-start-1")}>{right}</div>
          {!single && left && <div className="flex min-w-0 flex-col gap-6 md:order-first md:col-span-2 md:col-start-1 md:self-start">{left}</div>}
        </main>
        {bar && (
          <div className={cn("sticky bottom-0 mx-auto flex w-full gap-2 border-t border-border/40 bg-background py-3 md:hidden", PAGE_WIDTH.wide)}>{bar}</div>
        )}
      </div>
    </div>
  )
}

/** Barra de acciones del detalle dentro del panel del buscador: guardar y compartir. */
export function OfferToolbar({ saved, onSave, saveLabel, saveDisabled, onShare }: { saved?: boolean; onSave?: () => void; saveLabel?: string; saveDisabled?: boolean; onShare?: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex items-center justify-end gap-1 bg-card px-4 py-2">
      {onSave && (
        <Button variant="ghost" size="icon" aria-label={saveLabel ?? (saved ? "Quitar de guardadas" : "Guardar oferta")} aria-pressed={saved} disabled={saveDisabled} onClick={onSave}>
          <BookmarkIcon className={saved ? "fill-current" : undefined} aria-hidden />
        </Button>
      )}
      {onShare && (
        <Button variant="ghost" size="icon" aria-label="Compartir esta oferta" onClick={onShare}>
          <LinkIcon aria-hidden />
        </Button>
      )}
    </div>
  )
}

/** La descripción de la oferta, en la caja con borde de la columna izquierda (la misma de «CV ATS para esta oferta»). */
export function OfferDescription({ paragraphs }: { paragraphs: string[] }) {
  if (paragraphs.length === 0) return null
  return (
    <section aria-labelledby="offer-description-title" className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
      <h2 id="offer-description-title" className="text-sm font-medium">
        Descripción de la oferta
      </h2>
      <div className="flex flex-col gap-2">
        {paragraphs.map((p) => (
          <p key={p} className="text-sm text-muted-foreground">
            {p}
          </p>
        ))}
      </div>
    </section>
  )
}

