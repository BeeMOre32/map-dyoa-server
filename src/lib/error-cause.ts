const MAX_DEPTH = 6

export function errorChain(err: unknown): object[] {
  const chain: object[] = []
  const seen = new Set<object>()
  let current: unknown = err
  while (current && typeof current === "object" && chain.length < MAX_DEPTH) {
    if (seen.has(current)) break
    seen.add(current)
    chain.push(current)
    current = (current as { cause?: unknown }).cause
  }
  return chain
}

/** Drizzle가 감싼 오류까지 따라가 실제 코드(ETIMEDOUT, 23505 등)를 찾는다. */
export function rootErrorCode(err: unknown): string | undefined {
  const chain = errorChain(err)
  for (let i = chain.length - 1; i >= 0; i--) {
    const code = (chain[i] as { code?: unknown }).code
    if (typeof code === "string" && code.trim()) return code
  }
  return undefined
}

export function rootErrorMessage(err: unknown): string | undefined {
  const chain = errorChain(err)
  const last = chain[chain.length - 1]
  if (!last) return undefined
  const message = (last as { message?: unknown }).message
  if (typeof message !== "string" || !message.trim()) return undefined
  return message.length > 300 ? `${message.slice(0, 300)}…` : message
}

/** 로그에 남길 오류 사슬. 바깥 오류부터 원인 순서로 적는다. */
export function errorChainSummary(err: unknown): string | undefined {
  const parts = errorChain(err).map((item) => {
    const name = item instanceof Error ? item.name : "Error"
    const code = (item as { code?: unknown }).code
    const message = (item as { message?: unknown }).message
    const text = typeof message === "string" ? message.replace(/\s+/g, " ").trim() : ""
    const short = text.length > 180 ? `${text.slice(0, 180)}…` : text
    const label = typeof code === "string" && code ? `${name}[${code}]` : name
    return short ? `${label}: ${short}` : label
  })
  if (parts.length === 0) return undefined
  const joined = parts.join(" <- ")
  return joined.length > 1500 ? `${joined.slice(0, 1500)}…` : joined
}

export function isDbConnectionCode(code: string | undefined): boolean {
  return (
    code === "ETIMEDOUT" ||
    code === "EACCES" ||
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "CONNECT_TIMEOUT" ||
    code === "CONNECTION_CLOSED" ||
    code === "CONNECTION_ENDED" ||
    code === "CONNECTION_DESTROYED" ||
    code === "EPIPE"
  )
}
