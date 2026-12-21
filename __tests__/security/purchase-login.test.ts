// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loginAction } from '@/app/login/actions'

vi.mock('server-only', () => ({}))
const signIn = vi.hoisted(() => vi.fn())
const redirect = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signInWithPassword: signIn } }) }))
vi.mock('@/lib/security/serverRateLimit', () => ({ checkServerActionRateLimit: async () => ({ allowed: true }) }))
vi.mock('next/navigation', () => ({ redirect }))

const form = new FormData()
form.set('email', 'test@example.invalid')
form.set('password', 'test-password')

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it.each([
  [{ code: 'email_not_confirmed', status: 400 }, '【TCG ROYAL 郵送買取】会員登録の確認'],
  [{ code: 'invalid_credentials', status: 400 }, 'メールアドレスまたはパスワードが正しくありません'],
  [{ status: 429 }, 'ログイン試行が多すぎます'],
  [{ status: 503 }, '現在ログインできません'],
] as const)('explains a sign-in failure without returning raw provider messages (%o)', async (error, expected) => {
  signIn.mockResolvedValue({ error: { ...error, message: 'upstream error' } })
  const result = await loginAction(undefined, form)
  expect(result.error).toContain(expected)
  expect(result.error).not.toContain('upstream error')
  expect(redirect).not.toHaveBeenCalled()
})

it('does not report a network outage as an incorrect password', async () => {
  signIn.mockRejectedValue(new Error('connection error'))
  expect((await loginAction(undefined, form)).error).toContain('接続できません')
})

it('lets Next.js perform its redirect after success', async () => {
  signIn.mockResolvedValue({ error: null })
  redirect.mockImplementation(() => { throw new Error('NEXT_REDIRECT') })
  await expect(loginAction(undefined, form)).rejects.toThrow('NEXT_REDIRECT')
  expect(redirect).toHaveBeenCalledWith('/mypage')
})
