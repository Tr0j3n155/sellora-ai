import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson } from '@/server/guard'
import { mapTask } from '@/server/serialize'

/** POST /api/ai/tasks/[id] {action:'advance'|'complete', result?} — AI task progress. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const task = await db.aiTask.findUnique({ where: { id } })
  if (!task) return fail(404, 'not_found')
  const g = await guard(req, 'ai.execute', task.workspaceId)
  if ('response' in g) return g.response
  const b = await readJson(req)
  const action = String(b.action ?? 'advance')

  if (action === 'complete') {
    const done = await db.aiTask.update({ where: { id }, data: {
      status: 'completed', progress: 100, result: b.result != null ? String(b.result) : task.result,
      steps: (task.steps as { step: string; status?: string }[]).map(s => ({ ...s, status: 'done' })),
    } })
    return ok({ task: mapTask(done) })
  }

  // advance: complete the first non-done step
  const steps = (task.steps as { step: string; status?: string; detail?: string }[])
  const idx = steps.findIndex(s => s.status !== 'done')
  if (idx === -1) return ok({ task: mapTask(task) })
  const nextSteps = steps.map((s, i) => (i <= idx ? { ...s, status: 'done' } : s))
  const progress = Math.round(((idx + 1) / steps.length) * 100)
  const done = await db.aiTask.update({ where: { id }, data: {
    steps: nextSteps, progress,
    status: progress >= 100 ? 'completed' : task.status === 'awaiting_approval' ? 'awaiting_approval' : 'running',
  } })
  return ok({ task: mapTask(done) })
}
