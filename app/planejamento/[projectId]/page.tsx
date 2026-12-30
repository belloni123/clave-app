'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import FinancialPlanningWorkspace, { defaultPlanningData, PlanningData } from '@/components/modules/FinancialPlanningWorkspace'

type Plan = { projectName: string; planning: PlanningData | null; canEdit: boolean }

export default function PlanningPage() {
  const { projectId } = useParams<{ projectId: string }>()
  return <ProjectPlan key={projectId} projectId={projectId} />
}

function ProjectPlan({ projectId }: { projectId: string }) {
  const endpoint = '/api/public-planning/' + encodeURIComponent(projectId)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [loginRequired, setLoginRequired] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' })
      const payload = await response.json()
      if (response.ok) setPlan(payload)
      else {
        setLoginRequired(response.status === 401)
        setError(payload.error || 'Não foi possível abrir o planejamento.')
      }
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível abrir o planejamento.')
    })
    return () => controller.abort()
  }, [endpoint])

  async function save(data: PlanningData) {
    const response = await fetch(endpoint, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    })
    if (!response.ok) throw new Error('Não foi possível salvar o planejamento.')
  }

  if (!plan) return (
    <main className="min-h-screen grid place-items-center bg-bg text-sm text-text2">
      <div>
        <p>{error || 'Carregando planejamento...'}</p>
        {loginRequired && <Link className="underline" href="/login">Entrar no Clave</Link>}
      </div>
    </main>
  )
  return (
    <main className="min-h-screen bg-bg p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <FinancialPlanningWorkspace projectId={projectId} projectName={plan.projectName}
          initialData={plan.planning ?? defaultPlanningData()} canEdit={plan.canEdit} onSave={save} />
      </div>
    </main>
  )
}
