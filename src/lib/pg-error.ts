import { errorChain, rootErrorCode, rootErrorMessage } from "./error-cause"
import type { LogFields } from "./server-log"

/** postgres / postgres.js 오류 코드. Drizzle가 감싼 cause도 본다. */
export function pgCode(e: unknown): string | undefined {
  return rootErrorCode(e)
}

/** Fly/Loki에서 FK·unique 위반 원인 추적용 */
export function pgErrorFields(e: unknown): LogFields {
  const out: LogFields = {}
  const code = rootErrorCode(e)
  if (code) out.pgCode = code
  const causeMessage = rootErrorMessage(e)
  if (causeMessage) out.causeMessage = causeMessage

  for (const item of errorChain(e)) {
    const o = item as Record<string, unknown>
    if (typeof o.constraint === "string") out.pgConstraint = o.constraint
    if (typeof o.detail === "string") out.pgDetail = o.detail
    if (typeof o.table === "string") out.pgTable = o.table
  }
  return out
}
