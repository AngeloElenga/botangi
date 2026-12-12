import { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = {
  params: Promise<{ path: string[] }>
}

async function proxyToLaravel(request: NextRequest, context: RouteContext): Promise<Response> {
  const { path } = await context.params
  const browserUrl = new URL(request.url)
  const apiBase = new URL(process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000')
  const apiUrl = new URL(`/${path.map((part) => encodeURIComponent(part)).join('/')}${browserUrl.search}`, apiBase)
  const requestHeaders = new Headers(request.headers)

  requestHeaders.delete('connection')
  requestHeaders.delete('content-length')
  requestHeaders.delete('host')
  requestHeaders.set('x-forwarded-host', browserUrl.host)
  requestHeaders.set('x-forwarded-proto', browserUrl.protocol.slice(0, -1))

  const body = request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : await request.arrayBuffer()
  const upstream = await fetch(apiUrl, {
    method: request.method,
    headers: requestHeaders,
    body,
    cache: 'no-store',
    redirect: 'manual',
  })
  const responseHeaders = new Headers(upstream.headers)

  responseHeaders.delete('content-encoding')
  responseHeaders.delete('content-length')
  responseHeaders.delete('transfer-encoding')

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  })
}

export const GET = proxyToLaravel
export const HEAD = proxyToLaravel
export const POST = proxyToLaravel
export const PUT = proxyToLaravel
export const PATCH = proxyToLaravel
export const DELETE = proxyToLaravel
export const OPTIONS = proxyToLaravel
