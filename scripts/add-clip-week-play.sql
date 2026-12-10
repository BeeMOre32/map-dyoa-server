-- 예전 주간 조회수 테이블. 앱은 더 이상 쓰지 않는다. 추천은 add-clip-recommend.sql

CREATE TABLE IF NOT EXISTS "ClipWeekPlay" (
  "id"        TEXT NOT NULL,
  "clipId"    TEXT NOT NULL,
  "weekKey"   TEXT NOT NULL,
  "plays"     INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClipWeekPlay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClipWeekPlay_clipId_weekKey_key"
  ON "ClipWeekPlay" ("clipId", "weekKey");

CREATE INDEX IF NOT EXISTS "ClipWeekPlay_weekKey_plays_idx"
  ON "ClipWeekPlay" ("weekKey", "plays" DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ClipWeekPlay_clipId_Clip_id_fk'
  ) THEN
    ALTER TABLE "ClipWeekPlay"
      ADD CONSTRAINT "ClipWeekPlay_clipId_Clip_id_fk"
      FOREIGN KEY ("clipId") REFERENCES "Clip"("id") ON DELETE CASCADE;
  END IF;
END
$$;
