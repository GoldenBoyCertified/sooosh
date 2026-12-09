"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { SettingSelect, type SettingOption } from "@/components/setting-select"
import type { SalaryBasis, SalaryExpectation, SalaryPeriod } from "@/extension/core/salary"
import { extensionStatus, sendExtensionSalary } from "@/lib/extension/bridge-client"
import { salaryForExtension, type AccountSalary } from "@/lib/extension/salary"

const CURRENCIES: SettingOption[] = [
  { value: "COP", label: "COP", hint: "Peso colombiano" },
  { value: "USD", label: "USD", hint: "Dólar estadounidense" },
  { value: "EUR", label: "EUR", hint: "Euro" },
  { value: "MXN", label: "MXN", hint: "Peso mexicano" },
  { value: "CLP", label: "CLP", hint: "Peso chileno" },
  { value: "ARS", label: "ARS", hint: "Peso argentino" },
  { value: "BRL", label: "BRL", hint: "Real brasileño" },
  { value: "PEN", label: "PEN", hint: "Sol peruano" },
  { value: "UYU", label: "UYU", hint: "Peso uruguayo" },
  { value: "GBP", label: "GBP", hint: "Libra esterlina" },
  { value: "CAD", label: "CAD", hint: "Dólar canadiense" },
]
const PERIODS: SettingOption[] = [
  { value: "monthly", label: "Mensual", hint: "El monto es por mes." },
  { value: "yearly", label: "Anual", hint: "El monto es por año." },
]
const BASES: SettingOption[] = [
  { value: "gross", label: "Bruto", hint: "Antes de impuestos." },
  { value: "net", label: "Neto", hint: "Después de impuestos." },
]

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 13)
const show = (n: number | undefined) => (n === undefined ? "" : String(n))

/**
 * Expectativa salarial para el widget de la extensión (Fase 4b). La persona escribe un valor preferido y/o un rango, con moneda, periodo y si es bruto o neto, y decide si el widget puede llenarla.
 * Nada se inventa ni se convierte: lo que escribes aquí es lo único que el widget usa (y siempre te pide confirmarlo). Es un dato sensible.
 */
export function SalarySettings({ initial }: { initial: AccountSalary }) {
  const [enabled, setEnabled] = useState(initial.enabled)
  const [amount, setAmount] = useState(show(initial.salary?.amount))
  const [min, setMin] = useState(show(initial.salary?.min))
  const [max, setMax] = useState(show(initial.salary?.max))
  const [currency, setCurrency] = useState(initial.salary?.currency ?? "COP")
  const [period, setPeriod] = useState<SalaryPeriod>(initial.salary?.period ?? "monthly")
  const [basis, setBasis] = useState<SalaryBasis>(initial.salary?.basis ?? "net")
  const [saved, setSaved] = useState(JSON.stringify([initial.enabled, show(initial.salary?.amount), show(initial.salary?.min), show(initial.salary?.max), initial.salary?.currency ?? "COP", initial.salary?.period ?? "monthly", initial.salary?.basis ?? "net"]))
  const [busy, setBusy] = useState(false)

  const current = JSON.stringify([enabled, amount, min, max, currency, period, basis])
  const salary: SalaryExpectation | null = useMemo(() => {
    const s: SalaryExpectation = { currency, period, basis }
    if (amount) s.amount = Number(amount)
    if (min) s.min = Number(min)
    if (max) s.max = Number(max)
    return amount || min || max ? s : null
  }, [amount, min, max, currency, period, basis])
  const rangeError = min && max && Number(min) > Number(max) ? "El mínimo no puede ser mayor que el máximo." : null
  const needsFigure = enabled && !salary ? "Escribe al menos un valor para activarla." : null
  const error = rangeError ?? needsFigure
  const dirty = current !== saved

  async function save() {
    if (error) return
    setBusy(true)
    const res = await fetch("/api/extension/salary", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled, salary }) }).catch(() => null)
    if (!res?.ok) {
      setBusy(false)
      toast.error("No pudimos guardarla. Inténtalo de nuevo.")
      return
    }
    setSaved(current)
    // Si la extensión ya está conectada, se le reenvía solo esto (o se le borra si se desactivó).
    const status = await extensionStatus()
    if (status?.connected) await sendExtensionSalary(salaryForExtension({ enabled, salary }))
    setBusy(false)
    toast.success("Expectativa salarial guardada")
  }

  return (
    <>
      <Field orientation="horizontal" className="items-start justify-between gap-4">
        <FieldContent>
          <FieldLabel htmlFor="salary-enabled">Permitir que el widget la llene</FieldLabel>
          <FieldDescription className="text-xs">Siempre te pide confirmar el valor antes de dejarlo.</FieldDescription>
        </FieldContent>
        <Switch id="salary-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor="salary-amount">Valor preferido</FieldLabel>
          <Input id="salary-amount" inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(digits(e.target.value))} placeholder="8000000" />
        </Field>
        <Field>
          <FieldLabel htmlFor="salary-min">Mínimo</FieldLabel>
          <Input id="salary-min" inputMode="numeric" autoComplete="off" value={min} onChange={(e) => setMin(digits(e.target.value))} placeholder="7000000" aria-invalid={rangeError ? true : undefined} />
        </Field>
        <Field>
          <FieldLabel htmlFor="salary-max">Máximo</FieldLabel>
          <Input id="salary-max" inputMode="numeric" autoComplete="off" value={max} onChange={(e) => setMax(digits(e.target.value))} placeholder="9000000" aria-invalid={rangeError ? true : undefined} />
        </Field>
      </div>
      <div className="flex flex-col gap-2">
        <SettingSelect label="Moneda" options={CURRENCIES} value={currency} onValueChange={setCurrency} />
        <SettingSelect label="Periodo" options={PERIODS} value={period} onValueChange={(v) => setPeriod(v as SalaryPeriod)} />
        <SettingSelect label="Bruto o neto" options={BASES} value={basis} onValueChange={(v) => setBasis(v as SalaryBasis)} />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Button className="w-fit" disabled={!dirty || !!error || busy} onClick={save}>
        {busy && <Spinner />}
        Guardar
      </Button>
    </>
  )
}
