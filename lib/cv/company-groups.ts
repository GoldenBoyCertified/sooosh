import { sortKey } from "@/lib/ats/dates"
import { fold } from "@/lib/keywords/normalize"
import type { CV } from "@/lib/schemas/cv"

/**
 * Empresas con sus cargos en «Your resume» (Juan, 4-dic-2026). Los datos siguen siendo una lista de puestos (cada uno con su empresa, como la leen el PDF, el Word, el ATS y el JSON); lo único nuevo es un
 * `groupId` que dice qué puestos son de la misma empresa. Aquí viven las piezas puras: asignar ids, agrupar, ordenar los cargos por fecha y calcular los movimientos que reordenan la lista sin perder datos.
 */
type Role = { company: string; groupId?: string; startDate?: string }

const nameKey = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()
export const newGroupId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `g-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`)

/** Les pone `groupId` a los puestos que no lo traen: los SEGUIDOS con el mismo nombre de empresa comparten uno. No cambia ningún otro dato. */
export function withGroupIds(cv: CV): CV {
  if (!cv.experience.length || cv.experience.every((e) => e.groupId)) return cv
  const out: CV["experience"] = []
  let prevKey = ""
  let prevId = ""
  for (const e of cv.experience) {
    const key = nameKey(e.company)
    if (e.groupId) {
      out.push(e)
      prevKey = key
      prevId = e.groupId
      continue
    }
    const id = key && key === prevKey ? prevId : newGroupId()
    out.push({ ...e, groupId: id })
    prevKey = key
    prevId = id
  }
  return { ...cv, experience: out }
}

/** Las empresas en el orden de la lista: cada una con los índices de sus puestos (seguidos). */
export function groupsOf(roles: Pick<Role, "groupId">[]): { id: string; indexes: number[] }[] {
  const out: { id: string; indexes: number[] }[] = []
  roles.forEach((r, i) => {
    const id = r.groupId ?? `sin-${i}`
    const last = out[out.length - 1]
    if (last && last.id === id) last.indexes.push(i)
    else out.push({ id, indexes: [i] })
  })
  return out
}

/** Los puestos de una empresa, del más reciente al más antiguo por su inicio (los que no tienen fecha entendible, al final y sin cambiar su orden). Devuelve los índices en el orden nuevo. */
export function orderByStart(roles: Pick<Role, "startDate">[], indexes: number[]): number[] {
  const key = (i: number) => sortKey(roles[i].startDate, "start")
  return [...indexes].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    if (ka === null && kb === null) return a - b
    if (ka === null) return 1
    if (kb === null) return -1
    return kb - ka || a - b
  })
}

/** Los movimientos (`move(from, to)`, uno tras otro) que llevan la lista de ids `current` al orden `desired`. Cada uno conserva el elemento y sus datos. */
export function planMoves(current: string[], desired: string[]): { from: number; to: number }[] {
  const cur = [...current]
  const moves: { from: number; to: number }[] = []
  desired.forEach((id, to) => {
    const from = cur.indexOf(id)
    if (from < 0 || from === to) return
    cur.splice(to, 0, ...cur.splice(from, 1))
    moves.push({ from, to })
  })
  return moves
}

/** La lista de ids (de los campos) en el orden que deja cada empresa seguida, en el orden de las empresas dado y con sus puestos en `roleOrder`. */
export function desiredOrder(fieldIds: string[], groups: { id: string; indexes: number[] }[], groupOrder: string[], roleOrder?: Record<string, number[]>): string[] {
  const byId = new Map(groups.map((g) => [g.id, g]))
  return groupOrder.flatMap((id) => (roleOrder?.[id] ?? byId.get(id)?.indexes ?? []).map((i) => fieldIds[i]))
}
