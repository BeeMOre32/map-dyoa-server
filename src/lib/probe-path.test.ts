import { expect, test } from "bun:test"
import { isProbePath } from "./probe-path"

test("설정 파일과 관리 도구 경로는 탐색으로 본다", () => {
  expect(isProbePath("/.env")).toBe(true)
  expect(isProbePath("/.git/config")).toBe(true)
  expect(isProbePath("/wp-login.php")).toBe(true)
  expect(isProbePath("/../etc/passwd")).toBe(true)
})

test("일반 API 경로는 탐색으로 보지 않는다", () => {
  expect(isProbePath("/streamers")).toBe(false)
  expect(isProbePath("/schedules/abc")).toBe(false)
  expect(isProbePath("/health")).toBe(false)
})
