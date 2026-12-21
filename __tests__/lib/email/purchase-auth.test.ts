// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendPasswordResetEmail, sendSignupConfirmationEmail } from '@/lib/email/send'
import authTemplates from '@/supabase/purchase-auth-email-templates.json'

vi.mock('server-only', () => ({}))
const send = vi.hoisted(() => vi.fn())
vi.mock('@/lib/email/resend', () => ({ getResend: () => ({ emails: { send } }) }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('VERCEL_ENV', 'production')
  for (const key of ['SITE_ENV_LABEL', 'EMAIL_ENV_LABEL', 'NEXT_PUBLIC_ENV_LABEL', 'NEXT_PUBLIC_VERCEL_ENV']) {
    vi.stubEnv(key, '')
  }
  vi.stubEnv('RESEND_FROM_EMAIL', 'TCG ROYAL <accounts@example.invalid>')
  send.mockResolvedValue({ data: { id: 'message-id' }, error: null })
})
afterEach(() => vi.unstubAllEnvs())

describe('郵送買取の認証メール', () => {
  it.each([
    ['signup', sendSignupConfirmationEmail, '会員登録の確認', 'メールアドレスを確認する', '/mypage/profile'],
    ['recovery', sendPasswordResetEmail, 'パスワード再設定のご案内', 'パスワードを再設定する', '/auth/update-password'],
  ] as const)('preserves the %s link and identifies the service in both formats', async (type, deliver, title, button, next) => {
    const link = 'https://shop.example.invalid/auth/confirm?' + new URLSearchParams({ token_hash: 'test-token', type, next })
    expect(await deliver('member@example.invalid', link)).toBe(true)
    expect(send).toHaveBeenCalledOnce()
    const message = send.mock.calls[0][0]
    expect(message.from).toBe('TCG ROYAL 郵送買取 <accounts@example.invalid>')
    expect(message.to).toBe('member@example.invalid')
    expect(message.subject).toBe('【TCG ROYAL 郵送買取】' + title)
    const template = type === 'signup' ? 'confirmation' : 'recovery'
    expect(authTemplates[`mailer_subjects_${template}`]).toBe(message.subject)
    const nativeHtml = authTemplates[`mailer_templates_${template}_content`]
    expect(nativeHtml).toContain('TCG ROYAL 郵送買取')
    expect(nativeHtml).toContain(`href="{{ .ConfirmationURL }}">${button}</a>`)
    expect(message.html).toContain('href="' + link.replaceAll('&', '&amp;') + '"')
    expect(message.text).toContain(link)
    for (const body of [message.html, message.text]) {
      expect(body).toContain('TCG ROYAL 郵送買取')
      expect(body).toContain(button)
      expect(body).toContain('お心当たりがない場合')
    }
  })

  it('brands the optional change notification without adding sign-in links or enabling delivery', () => {
    expect(authTemplates.mailer_subjects_password_changed_notification).toBe('【TCG ROYAL 郵送買取】パスワード変更のお知らせ')
    expect(authTemplates.mailer_templates_password_changed_notification_content).toContain('TCG ROYAL 郵送買取')
    expect(authTemplates.mailer_templates_password_changed_notification_content).not.toContain('href=')
    expect(Object.keys(authTemplates).every(key => /^mailer_(subjects|templates)_/.test(key))).toBe(true)
  })

  it('preserves the test marker and accepts a bare sender address', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('RESEND_FROM_EMAIL', 'preview@example.invalid')
    await sendPasswordResetEmail('member@example.invalid', 'https://test.example.invalid/auth/confirm')
    const message = send.mock.calls[0][0]
    expect(message.from).toBe('TCG ROYAL 郵送買取 <preview@example.invalid>')
    expect(message.subject).toBe('【テスト環境】【TCG ROYAL 郵送買取】パスワード再設定のご案内')
    expect(message.text).toContain('テスト環境')
    expect(message.html).toContain('テスト環境')
  })
})
