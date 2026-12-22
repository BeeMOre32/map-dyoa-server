import { expect, test } from "bun:test"
import {
  errorChainSummary,
  isDbConnectionCode,
  rootErrorCode,
  rootErrorMessage,
} from "./error-cause"
import { pgCode } from "./pg-error"

test("Drizzle가 감싼 타임아웃 코드를 찾는다", () => {
  const cause = Object.assign(new Error("ETIMEDOUT: connection timed out, read"), {
    code: "ETIMEDOUT",
  })
  const wrapped = new Error("Failed query: select 1")
  wrapped.cause = cause
  expect(rootErrorCode(wrapped)).toBe("ETIMEDOUT")
  expect(rootErrorMessage(wrapped)).toContain("ETIMEDOUT")
  expect(isDbConnectionCode(rootErrorCode(wrapped))).toBe(true)
  expect(errorChainSummary(wrapped)).toContain("ETIMEDOUT")
  expect(errorChainSummary(wrapped)).toContain("Failed query")
})

test("감싼 고유 제약 위반도 찾는다", () => {
  const cause = Object.assign(new Error("duplicate key"), { code: "23505" })
  const wrapped = new Error("Failed query: insert")
  wrapped.cause = cause
  expect(pgCode(wrapped)).toBe("23505")
})
