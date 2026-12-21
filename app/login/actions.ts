'use server'

import { safeLocalPath } from '@/lib/security/redirect'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { checkServerActionRateLimit } from '@/lib/security/serverRateLimit'
import { logSafeError } from '@/lib/security/logging'
import { BRAND_PURCHASE_SERVICE } from '@/lib/brand'

const safeLoginDestination = (value: unknown) => safeLocalPath(value, "/mypage")

export async function loginAction(
  _prev: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const rateLimit = await checkServerActionRateLimit('action:login', {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return { error: 'ログイン試行が多すぎます。しばらく待ってから再度お試しください' }
  }

  const email = (formData.get('email') as string).trim()
  const password = formData.get('password') as string

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.code === 'email_not_confirmed') {
        return { error: `メールアドレスの確認が必要です。「【${BRAND_PURCHASE_SERVICE}】会員登録の確認」のメールを開き、登録を完了してください。` }
      }
      if (error.status === 429) {
        return { error: 'ログイン試行が多すぎます。しばらく待ってから再度お試しください' }
      }
      if (error.code === 'invalid_credentials') {
        return { error: 'メールアドレスまたはパスワードが正しくありません' }
      }
      logSafeError('[purchase-login] authentication unavailable')
      return { error: '現在ログインできません。時間をおいてもう一度お試しください。' }
    }
  } catch {
    logSafeError('[purchase-login] authentication request failed')
    return { error: 'ログインサービスに接続できません。時間をおいてもう一度お試しください。' }
  }

  const next = (formData.get('next') as string | null)?.trim() ?? ''
  redirect(safeLoginDestination(next))
}
