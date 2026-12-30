import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

type Context = { params: Promise<{ projectId: string }> }
const planningKey = 'native-financial-planning'

async function authorize(projectId: string) {
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) {
    return NextResponse.json({ error: 'Entre no Clave para abrir o planejamento.' }, { status: 401 })
  }

  const [project, access, edit] = await Promise.all([
    db.from('projects').select('name').eq('id', projectId).is('deleted_at', null).maybeSingle(),
    db.rpc('user_has_project_module_access', {
      proj_id: projectId, module_key: 'financeiro', usr_id: user.id,
    }),
    db.rpc('user_can_edit_project', { proj_id: projectId }),
  ])
  if (project.error || !project.data || access.error || access.data !== true) {
    return NextResponse.json({ error: 'Sem acesso ao Financeiro deste projeto.' }, { status: 403 })
  }
  return { db, projectName: project.data.name, canEdit: !edit.error && edit.data === true }
}

export async function GET(_request: Request, { params }: Context) {
  const { projectId } = await params
  const context = await authorize(projectId)
  if (context instanceof NextResponse) return context
  const { db, projectName, canEdit } = context
  const { data, error } = await db.from('text_fields').select('value')
    .eq('project_id', projectId).eq('key', planningKey).maybeSingle()
  if (!error) {
    try {
      const planning = data?.value ? JSON.parse(data.value) : null
      return NextResponse.json({ projectName, planning, canEdit }, {
        headers: { 'Cache-Control': 'private, no-store' },
      })
    } catch {
      // An unreadable plan must not be replaced with the default values.
    }
  }
  return NextResponse.json({ error: 'Não foi possível ler o planejamento.' }, { status: 500 })
}

export async function PUT(request: Request, { params }: Context) {
  const { projectId } = await params
  const context = await authorize(projectId)
  if (context instanceof NextResponse) return context
  if (!context.canEdit) {
    return NextResponse.json({ error: 'Sem permissão para editar este projeto.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const value = JSON.stringify(body)
  if (!body || value.length > 100000 || !['info', 'commerce'].includes(body.mode)
    || !body.info || !body.commerce || !Array.isArray(body.actuals)) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  const { error } = await context.db.from('text_fields').upsert(
    { project_id: projectId, key: planningKey, value }, { onConflict: 'project_id,key' },
  )
  return error ? NextResponse.json({ error: 'Não foi possível salvar' }, { status: 500 })
    : NextResponse.json({ ok: true })
}
