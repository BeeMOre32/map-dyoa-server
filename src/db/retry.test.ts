import { expect, test } from "bun:test"
import { isTransientDbError, withDbRetry } from "./retry"

function drizzleWrapped(cause: Error) {
  const err = new Error("Failed query: select 1\nparams: ")
  err.cause = cause
  return err
}

test("Drizzle가 감싼 타임아웃은 일시 오류로 본다", () => {
  const cause = Object.assign(new Error("ETIMEDOUT: connection timed out, read"), {
    code: "ETIMEDOUT",
  })
  expect(isTransientDbError(drizzleWrapped(cause))).toBe(true)
})

test("쿼리 문법 오류는 재시도하지 않는다", () => {
  const cause = Object.assign(new Error("syntax error"), { code: "42601" })
  expect(isTransientDbError(drizzleWrapped(cause))).toBe(false)
})

test("감싼 타임아웃이면 한 번 더 시도한다", async () => {
  let calls = 0
  const cause = Object.assign(new Error("ETIMEDOUT: connection timed out, read"), {
    code: "ETIMEDOUT",
  })
  const result = await withDbRetry(
    async () => {
      calls += 1
      if (calls === 1) throw drizzleWrapped(cause)
      return "ok"
    },
    { retries: 2, baseDelayMs: 1 },
  )
  expect(result).toBe("ok")
  expect(calls).toBe(2)
})
