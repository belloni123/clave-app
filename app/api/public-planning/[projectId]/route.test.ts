import { beforeEach, expect, it, vi } from 'vitest'
import { GET, PUT } from './route'

const mock = vi.hoisted(() => ({
  user: vi.fn(), rpc: vi.fn(), read: vi.fn(), upsert: vi.fn(),
}))
vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mock.user }, rpc: mock.rpc,
    from: (table: string) => ({
      select() { return this },
      eq() { return this },
      is() { return this },
      maybeSingle: table === 'projects' ? async () => ({ data: { name: 'Projeto A' } }) : mock.read,
      upsert: mock.upsert,
    }),
  }),
}))

const context = { params: Promise.resolve({ projectId: 'a' }) }
const request = () => new Request('https://example.test/', {
  method: 'PUT', headers: { 'x-planning-password': 'obsolete' },
  body: JSON.stringify({ mode: 'info', info: {}, commerce: {}, actuals: [] }),
})

beforeEach(() => {
  vi.resetAllMocks()
  mock.user.mockResolvedValue({ data: { user: { id: 'member' } } })
  mock.read.mockResolvedValue({ data: null })
  mock.upsert.mockResolvedValue({ error: null })
  mock.rpc.mockImplementation(async (name, args) => ({
    data: name === 'user_has_project_module_access' && args.module_key === 'financeiro'
      && args.proj_id === 'a' && args.usr_id === 'member',
  }))
})

it('rejects a shared password without a session for both operations', async () => {
  mock.user.mockResolvedValue({ data: { user: null } })
  expect((await GET(request(), context)).status).toBe(401)
  expect((await PUT(request(), context)).status).toBe(401)
  expect(mock.rpc).not.toHaveBeenCalled()
})

it('does not allow access to a different project', async () => {
  const other = { params: Promise.resolve({ projectId: 'b' }) }
  expect((await GET(request(), other)).status).toBe(403)
  expect((await PUT(request(), other)).status).toBe(403)
  expect(mock.read).not.toHaveBeenCalled()
  expect(mock.upsert).not.toHaveBeenCalled()
})

it('grants viewers read-only access', async () => {
  expect(await (await GET(request(), context)).json()).toMatchObject({ canEdit: false })
  expect((await PUT(request(), context)).status).toBe(403)
  expect(mock.upsert).not.toHaveBeenCalled()
})

it('allows finance editors to save in the selected project', async () => {
  mock.rpc.mockResolvedValue({ data: true })
  expect((await PUT(request(), context)).status).toBe(200)
  expect(mock.upsert).toHaveBeenCalledWith(
    expect.objectContaining({ project_id: 'a', key: 'native-financial-planning' }),
    { onConflict: 'project_id,key' },
  )
})
