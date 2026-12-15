import { headers } from 'next/headers'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { auth } from '@/lib/auth'
import { getT } from '@/lib/i18n-server'
import { redirectHost } from '@/lib/oauth'
import { toQueryString } from '@/lib/oauth-query'
import { requireUser } from '@/lib/session'
import { ConsentButtons } from './consent-buttons'

export const instant = false

export default async function ConsentPage({ searchParams }: PageProps<'/oauth/consent'>) {
  await requireUser()
  const params = await searchParams
  const client = await auth.api.getOAuthClientPublic({
    query: { client_id: String(params.client_id) },
    headers: await headers(),
  })
  const t = await getT()
  const name = client.client_name ?? t.auth.anApp

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>{t.auth.consentTitle(name)}</CardTitle>
        <CardDescription>{t.auth.consentDescription(name)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-1 rounded-lg border p-3 text-sm">
          <p>
            {t.auth.consentRedirect}{' '}
            <span className="font-mono font-medium break-all">
              {redirectHost(String(params.redirect_uri))}
            </span>
          </p>
          <p className="text-muted-foreground">{t.auth.consentCheckHost}</p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>{t.auth.consentRead}</li>
          <li>{t.auth.consentStay}</li>
        </ul>
        <ConsentButtons oauthQuery={toQueryString(params)} />
      </CardContent>
    </Card>
  )
}
