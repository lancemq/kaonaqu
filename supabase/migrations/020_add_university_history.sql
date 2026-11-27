-- ============================================================
-- 020_add_university_history.sql
-- 高校校史沿革：新增 history jsonb 列，结构化呈现创办/前身/更名/合并等关键节点
-- [{year:INTEGER, event:TEXT, note?:TEXT, source?:TEXT, sourceUrl?:TEXT}]
-- 仅重点高校（985/211/双一流）优先填充；查无留空，禁止推算
-- 幂等可重跑
-- ============================================================
ALTER TABLE public.universities
  ADD COLUMN IF NOT EXISTS history JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_universities_history_gin
  ON public.universities USING GIN(history);

NOTIFY pgrst, 'reload schema';
