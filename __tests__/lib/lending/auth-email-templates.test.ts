import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it.each([
  ['confirmation', 'signup', 'メールアドレスを確認する'],
  ['recovery', 'recovery', 'パスワードを再設定する'],
])('%s keeps a copyable URL even if the inbox strips HTML links', (file, type, label) => {
  const template = readFileSync(`mobile/supabase/templates/${file}.html`, 'utf8')
  const url = new URL('https://example.invalid/auth/v1/verify')
  url.searchParams.set('token', 'fixture'.repeat(12))
  url.searchParams.set('type', type)
  url.searchParams.set('redirect_to', 'https://example.invalid/lending-web/index.html')
  const html = template.replaceAll('{{ .ConfirmationURL }}', url.href.replaceAll('&', '&amp;'))
  const { body } = new DOMParser().parseFromString(html, 'text/html')
  const link = body.querySelector('a')
  expect(link?.textContent).toBe(label)
  expect(link?.href).toBe(url.href)

  // Simulate an inbox that drops links and collapses the message to a single line.
  link?.remove()
  const plainText = body.textContent!.replace(/\s+/g, ' ').trim()
  expect(plainText).toContain('コピー')
  expect(plainText.split(' ').filter(word => word.startsWith('https://'))).toEqual([url.href])
})
