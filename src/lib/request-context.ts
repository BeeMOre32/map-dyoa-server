import { AsyncLocalStorage } from "node:async_hooks"
import type { LogFields } from "./server-log"

type Store = {
  requestId: string
  method?: string
  path?: string
  clientIp?: string
  userAgent?: string
  startedAt?: number
}

const als = new AsyncLocalStorage<Store>()

export function getRequestId(): string | undefined {
  return als.getStore()?.requestId
}

export function getRequestLogFields(): LogFields {
  const store = als.getStore()
  if (!store) return {}
  return {
    requestId: store.requestId,
    ...(store.method ? { method: store.method } : {}),
    ...(store.path ? { path: store.path } : {}),
    ...(store.clientIp ? { clientIp: store.clientIp } : {}),
    ...(store.userAgent ? { userAgent: store.userAgent } : {}),
    ...(store.startedAt ? { durationMs: Date.now() - store.startedAt } : {}),
  }
}

export function setRequestContext(
  requestId: string,
  request?: Request,
  startedAt?: number,
): void {
  if (!request) {
    als.enterWith({ requestId })
    return
  }
  const url = new URL(request.url)
  const userAgent = request.headers.get("user-agent")?.trim()
  als.enterWith({
    requestId,
    method: request.method,
    path: `${url.pathname}${url.search}`,
    clientIp:
      request.headers.get("fly-client-ip")?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      undefined,
    userAgent: userAgent ? userAgent.slice(0, 180) : undefined,
    startedAt,
  })
}
