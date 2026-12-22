import { Elysia, ValidationError } from "elysia"
import { clientIp, truncateJson } from "../lib/http-request-log"
import { pgErrorFields } from "../lib/pg-error"
import { setRequestContext } from "../lib/request-context"
import { noteMissingPath, reportSecurityRejection } from "../lib/security-alert"
import { logException, logWarn } from "../lib/server-log"

const REQUEST_ID_HEADER = "x-request-id"
/** 클라이언트가 넘긴 ID는 짧은 ASCII만 허용 (헤더 주입 완화) */
const SAFE_REQUEST_ID = /^[a-zA-Z0-9-]{1,128}$/

export function readOrCreateRequestId(request: Request): string {
  const raw = request.headers.get(REQUEST_ID_HEADER)?.trim()
  if (raw && SAFE_REQUEST_ID.test(raw)) return raw
  return crypto.randomUUID()
}

/**
 * 요청 단위 추적: x-request-id 보장, 오류 응답에 requestId·path 포함
 */
export const requestTracePlugin = new Elysia({ name: "request-trace" })
  .derive(({ request }) => {
    const requestId = readOrCreateRequestId(request)
    const requestStartedAt = Date.now()
    setRequestContext(requestId, request, requestStartedAt)
    return { requestId, requestStartedAt }
  })
  .onAfterHandle(({ requestId, set }) => {
    set.headers[REQUEST_ID_HEADER] = requestId
  })
  .onError(({ request, error, code, set, requestId, requestStartedAt }) => {
    const rid = typeof requestId === "string" ? requestId : readOrCreateRequestId(request)
    set.headers[REQUEST_ID_HEADER] = rid

    const url = new URL(request.url)
    const path = `${url.pathname}${url.search}`

    let errorStatus: number
    if (code === "VALIDATION" && error instanceof ValidationError) {
      errorStatus = error.status ?? 400
    } else if (code === "NOT_FOUND") {
      errorStatus = 404
    } else if (code === "PARSE") {
      errorStatus = 400
    } else {
      errorStatus = typeof set.status === "number" && set.status > 0 ? set.status : 500
    }

    if (code === "VALIDATION" && error instanceof ValidationError) {
      const all = error.all
      logWarn("validation_failed", {
        method: request.method,
        path,
        elysiaCode: String(code),
        issueCount: Array.isArray(all) ? all.length : 0,
        validationJson: truncateJson(all),
        durationMs:
          typeof requestStartedAt === "number" ? Date.now() - requestStartedAt : undefined,
      })
      set.status = error.status ?? 400
      return {
        ok: false as const,
        error: {
          code: "VALIDATION" as const,
          message: error.message,
          issues: error.all,
          requestId: rid,
          path,
        },
      }
    }

    if (errorStatus >= 500) {
      logException("unhandled_request_error", error, {
        elysiaCode: String(code),
        method: request.method,
        path,
        handled: false,
        durationMs:
          typeof requestStartedAt === "number" ? Date.now() - requestStartedAt : undefined,
        ...pgErrorFields(error),
      })
    }

    if (code === "NOT_FOUND") {
      const ip = clientIp(request) ?? "unknown"
      const userAgent = request.headers.get("user-agent")?.trim().slice(0, 180) || undefined
      const hit = noteMissingPath(ip, url.pathname)
      if (hit) {
        logWarn("security_rejected", {
          type: "security",
          reason: hit,
          method: request.method,
          path: url.pathname,
          clientIp: ip,
          ...(userAgent ? { userAgent } : {}),
        })
        reportSecurityRejection({
          reason: hit,
          method: request.method,
          path: url.pathname,
          clientIp: ip,
          ...(userAgent ? { userAgent } : {}),
        })
      }
      set.status = 404
      return {
        ok: false as const,
        error: {
          code: "NOT_FOUND" as const,
          message: "경로를 찾을 수 없습니다.",
          requestId: rid,
          path,
        },
      }
    }

    if (code === "PARSE") {
      logWarn("parse_failed", {
        method: request.method,
        path,
        clientIp: clientIp(request) ?? "unknown",
      })
      set.status = 400
      return {
        ok: false as const,
        error: {
          code: "PARSE" as const,
          message: "요청 본문을 해석할 수 없습니다.",
          requestId: rid,
          path,
        },
      }
    }

    const message = error instanceof Error ? error.message : String(error)
    set.status = 500
    return {
      ok: false as const,
      error: {
        code: String(code),
        message:
          process.env.NODE_ENV === "production"
            ? "요청 처리 중 오류가 발생했습니다."
            : message,
        requestId: rid,
        path,
      },
    }
  })
