import { afterEach, describe, expect, test } from "bun:test"
import {
  noteMissingPath,
  reportSecurityRejection,
  resetSecurityAlertsForTests,
  type SecurityRejection,
} from "./security-alert"

function event(over: Partial<SecurityRejection> = {}): SecurityRejection {
  return {
    reason: "bad_token",
    method: "POST",
    path: "/schedules",
    clientIp: "203.0.113.10",
    ...over,
  }
}

afterEach(() => {
  resetSecurityAlertsForTests()
})

describe("보안 경고", () => {
  test("같은 접근은 10분에 한 번만 보낸다", () => {
    const sent: SecurityRejection[] = []
    const now = 1_000_000
    expect(reportSecurityRejection(event(), (item) => sent.push(item), now)).toBe(true)
    expect(reportSecurityRejection(event(), (item) => sent.push(item), now + 1_000)).toBe(
      false,
    )
    expect(reportSecurityRejection(event(), (item) => sent.push(item), now + 10 * 60 * 1000)).toBe(
      true,
    )
    expect(sent).toHaveLength(2)
  })

  test("10분 동안 30건을 넘기면 더 보내지 않는다", () => {
    const sent: SecurityRejection[] = []
    const now = 2_000_000
    for (let i = 0; i < 35; i++) {
      reportSecurityRejection(
        event({ clientIp: `203.0.113.${i}` }),
        (item) => sent.push(item),
        now,
      )
    }
    expect(sent).toHaveLength(30)
  })

  test("설정 파일 경로는 바로 탐색으로 본다", () => {
    expect(noteMissingPath("203.0.113.10", "/.env")).toBe("probe")
  })

  test("같은 주소가 여러 없는 경로를 두드리면 한 번 알린다", () => {
    const now = 3_000_000
    let alert: string | null = null
    for (let i = 0; i < 12; i++) {
      alert = noteMissingPath("203.0.113.20", `/missing-${i}`, now + i)
    }
    expect(alert).toBe("scan")
    expect(noteMissingPath("203.0.113.20", "/missing-more", now + 20)).toBe(null)
  })
})
