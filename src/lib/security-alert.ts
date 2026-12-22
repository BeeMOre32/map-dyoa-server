import * as Sentry from "@sentry/elysia"
import { isProbePath } from "./probe-path"

export type SecurityRejectReason =
  | "missing_token"
  | "bad_token"
  | "rate_limited"
  | "probe"
  | "scan"

export type SecurityRejection = {
  reason: SecurityRejectReason
  method: string
  path: string
  clientIp: string
  userAgent?: string
}

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 30
const KEY_CAP = 2000

const TITLE: Record<SecurityRejectReason, string> = {
  missing_token: "토큰 없는 수정 시도",
  bad_token: "틀린 쓰기 토큰",
  rate_limited: "요청 횟수 초과",
  probe: "민감 경로 탐색",
  scan: "짧은 시간의 경로 탐색",
}

const recent = new Map<string, number>()
let windowStart = 0
let windowCount = 0

function alertsEnabled(): boolean {
  if (process.env.SECURITY_ALERTS === "0") return false
  return Boolean(process.env.SENTRY_DSN?.trim())
}

function sendToSentry(event: SecurityRejection): void {
  if (!alertsEnabled()) return
  Sentry.captureMessage(TITLE[event.reason], {
    level: "warning",
    tags: {
      type: "security",
      security_reason: event.reason,
    },
    extra: {
      method: event.method,
      path: event.path,
      clientIp: event.clientIp,
      ...(event.userAgent ? { userAgent: event.userAgent } : {}),
    },
    fingerprint: ["security_rejected", event.reason],
  })
}

/** 같은 주소·경로·이유는 10분에 한 번, 전체는 10분에 30건까지 Sentry로 보낸다. */
export function reportSecurityRejection(
  event: SecurityRejection,
  send: (event: SecurityRejection) => void = sendToSentry,
  now = Date.now(),
): boolean {
  const key = `${event.reason}\0${event.clientIp}\0${event.method}\0${event.path}`
  const prev = recent.get(key)
  if (prev !== undefined && now - prev < WINDOW_MS) return false

  if (windowStart === 0 || now - windowStart >= WINDOW_MS) {
    windowStart = now
    windowCount = 0
  }
  if (windowCount >= MAX_PER_WINDOW) return false

  windowCount += 1
  recent.set(key, now)
  if (recent.size > KEY_CAP) {
    const oldest = recent.keys().next().value
    if (oldest) recent.delete(oldest)
  }
  send(event)
  return true
}

const SCAN_WINDOW_MS = 10 * 60 * 1000
const SCAN_PATH_LIMIT = 12
const SCAN_BUCKET_CAP = 2000

const scans = new Map<string, { start: number; paths: Set<string> }>()

/**
 * 없는 경로 요청을 본다.
 * 설정 파일 탐색은 바로 알리고, 같은 주소가 짧은 시간에 여러 경로를 두드리면 한 번 알린다.
 */
export function noteMissingPath(
  clientIp: string,
  path: string,
  now = Date.now(),
): "probe" | "scan" | null {
  if (isProbePath(path)) return "probe"

  const bucket = scans.get(clientIp)
  if (!bucket || now - bucket.start >= SCAN_WINDOW_MS) {
    scans.set(clientIp, { start: now, paths: new Set([path]) })
    trimScans()
    return null
  }
  bucket.paths.add(path)
  if (bucket.paths.size === SCAN_PATH_LIMIT) return "scan"
  return null
}

function trimScans(): void {
  if (scans.size <= SCAN_BUCKET_CAP) return
  const oldest = scans.keys().next().value
  if (oldest) scans.delete(oldest)
}

export function resetSecurityAlertsForTests(): void {
  recent.clear()
  windowStart = 0
  windowCount = 0
  scans.clear()
}
