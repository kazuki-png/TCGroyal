import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { allowed, feedback, hashFormat, reviewStore } from '@/lib/lending/ui-review/store.mjs'
import findings from '@/lib/lending/ui-review/findings.json'

export const dynamic = 'force-dynamic'
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
}
const failure = (status: number) => new Response(null, { status, headers })

export async function GET(request: Request) {
  if (!allowed(request, process.env)) return failure(404)
  const search = new URL(request.url).searchParams
  const image = search.get('image')
  const view = search.get('view')
  try {
    if (image !== null) {
      if (!hashFormat.test(image)) return failure(404)
      const content = await reviewStore(process.env).image(image)
      return new Response(content, { headers: { ...headers, 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600, immutable' } })
    }
    if (view === 'data') {
      const store = reviewStore(process.env)
      const [manifest, requests] = await Promise.all([store.read('manifest.json'), store.requests()])
      return Response.json({ ...manifest, requests, findings }, { headers })
    }
    const script = view === 'client'
    const content = script
      ? readFileSync(join(process.cwd(), 'app/lending/ui-review/client.js'), 'utf8')
      : readFileSync(join(process.cwd(), 'app/lending/ui-review/review.html'), 'utf8')
    return new Response(content, { headers: { ...headers, 'Content-Type': (script ? 'text/javascript' : 'text/html') + '; charset=utf-8' } })
  } catch { return failure(503) }
}

export async function POST(request: Request) {
  if (!allowed(request, process.env)) return failure(404)
  if (Number(request.headers.get('content-length')) > 6000) return failure(413)
  const text = await request.text()
  if (text.length > 6000) return failure(413)
  let body: unknown
  try { body = JSON.parse(text) } catch { return failure(400) }
  try {
    const store = reviewStore(process.env)
    const item = feedback(body, await store.read('manifest.json'))
    if (!item) return failure(400)
    await store.write('feedback/' + item.id + '.json', item)
    return Response.json(item, { status: 201, headers })
  } catch { return failure(503) }
}
