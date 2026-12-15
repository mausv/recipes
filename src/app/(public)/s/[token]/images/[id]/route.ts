import fs from 'node:fs'
import type { NextRequest } from 'next/server'
import { imagePath } from '@/lib/images'
import { isPublicImage } from '@/lib/public-links'

export async function GET(_request: NextRequest, ctx: RouteContext<'/s/[token]/images/[id]'>) {
  const { token, id } = await ctx.params
  if (!isPublicImage(token, id) || !fs.existsSync(imagePath(id))) {
    return new Response('Not found', { status: 404 })
  }
  return new Response(await fs.openAsBlob(imagePath(id)), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=300',
    },
  })
}
