/** 풀러로의 연결이 간헐적으로 끊길 때 나타나는 일시적 오류 코드 */
const TRANSIENT_DB_ERROR_CODES = new Set([
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
])

const TRANSIENT_DB_MESSAGE =
  /CONNECT_TIMEOUT|ETIMEDOUT|connection.*(closed|terminated|reset|timed out)/i

function readErrorField(err: object, key: "code" | "message" | "cause"): unknown {
  return (err as Record<string, unknown>)[key]
}

/** Drizzle는 실제 연결 오류를 cause에 넣으므로, 바깥 오류와 원인을 같이 본다. */
export function isTransientDbError(err: unknown, depth = 0): boolean {
  if (!err || typeof err !== "object" || depth > 5) return false
  const code = readErrorField(err, "code")
  if (typeof code === "string" && TRANSIENT_DB_ERROR_CODES.has(code)) return true
  const message = readErrorField(err, "message")
  if (typeof message === "string" && TRANSIENT_DB_MESSAGE.test(message)) return true
  const cause = readErrorField(err, "cause")
  if (cause && cause !== err) return isTransientDbError(cause, depth + 1)
  return false
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 일시적 연결 오류(주로 Supavisor 풀러의 간헐적 CONNECT_TIMEOUT)에 한해 재시도한다.
 * 쿼리 자체 오류(문법·제약 위반 등)는 재시도하지 않고 즉시 던진다.
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  opts?: { retries?: number; baseDelayMs?: number },
): Promise<T> {
  const retries = opts?.retries ?? 2
  const baseDelayMs = opts?.baseDelayMs ?? 150
  let lastErr: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (attempt === retries || !isTransientDbError(err)) throw err
      await sleep(baseDelayMs * 2 ** attempt)
    }
  }
  throw lastErr
}
