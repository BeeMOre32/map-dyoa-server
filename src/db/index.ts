import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"

const url = process.env.DATABASE_URL
if (!url) {
  throw new Error("DATABASE_URL 환경 변수가 필요함")
}

function isSupabaseUrl(connectionUrl: string): boolean {
  /** 풀러(*.pooler.supabase.com)와 직결(db.*.supabase.co) 둘 다 인식해 SSL을 적용 */
  try {
    const u = new URL(connectionUrl.replace(/^postgres:/, "postgresql:"))
    return u.hostname.includes("supabase.com") || u.hostname.includes("supabase.co")
  } catch {
    return connectionUrl.includes("supabase.com") || connectionUrl.includes("supabase.co")
  }
}

function useTransactionPooler(connectionUrl: string): boolean {
  try {
    const u = new URL(connectionUrl.replace(/^postgres:/, "postgresql:"))
    return (
      u.port === "6543" ||
      u.searchParams.get("pgbouncer") === "true"
    )
  } catch {
    return connectionUrl.includes(":6543") || connectionUrl.includes("pgbouncer=true")
  }
}

const max = Number(process.env.DB_POOL_MAX ?? 10)
const connectTimeout = Number(process.env.DB_CONNECT_TIMEOUT ?? 15)
/**
 * 0이면 유휴 연결을 닫지 않고 재사용한다.
 * Supavisor 공유 풀러로의 재연결 핸드셰이크 폭주(간헐적 CONNECT_TIMEOUT)를 줄이기 위해 기본값을 0으로 둔다.
 */
const idleTimeout = Number(process.env.DB_IDLE_TIMEOUT ?? 0)
/** 좀비 연결 방지용 최대 수명(초). 기본 30분. */
const maxLifetime = Number(process.env.DB_MAX_LIFETIME ?? 60 * 30)
const supabase = isSupabaseUrl(url)
const transactionPooler = useTransactionPooler(url)

const client = postgres(url, {
  max,
  connect_timeout: connectTimeout,
  idle_timeout: idleTimeout,
  max_lifetime: maxLifetime,
  ...(supabase ? { ssl: "require" as const } : {}),
  /** Supavisor transaction mode(:6543)에서는 prepared statement 비활성화 */
  ...(transactionPooler ? { prepare: false } : {}),
})

export const db = drizzle(client, { schema })

export { isTransientDbError, withDbRetry } from "./retry"
export { client, schema }
