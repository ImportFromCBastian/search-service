import { AlertCircle } from 'lucide-react'
import type { SiteDTO } from '@/app/sites/dto/site.dto'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { fetchJson } from '@/lib/fetchJson'
import { RegenerateKeyDialog } from './regenerate-key-dialog'
import ApiKeyHeader from './api-key-header'

export default async function ApiKeysPage() {
  const { success, data, error } = await fetchJson<SiteDTO>('/sites', {
    params: { page: 1, limit: 100 },
    cache: 'no-store',
  })

  return (
    <div className="container py-8 max-w-4xl mx-auto space-y-6">
      <ApiKeyHeader/>

      <Card>
        <CardHeader>
          <CardTitle>Site API Keys</CardTitle>
          <CardDescription>
            Estas claves son necesarias para interactuar con la API del servicio de búsqueda para cada sitio específico.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!success && (
            <div className="rounded-md bg-destructive/10 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-destructive">
                  Error cargando sites
                </h4>
                <p className="text-sm text-destructive/80">{error?.message}</p>
              </div>
            </div>
          )}

          {success && data && data.items.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <p>No has creado ningún sitio aún.</p>
            </div>
          )}

          {success && data && data.items.length > 0 && (
            <div className="rounded-md border">
              <div className="divide-y">
                {data.items.map((site) => (
                  <div
                    key={site._id}
                    className="flex items-center justify-between p-4"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium leading-none">
                        {site.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Prefix:{' '}
                        <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold">
                          {site.apiKeyPrefix}••••••••
                        </code>
                      </p>
                    </div>
                    <RegenerateKeyDialog
                      siteId={site._id}
                      siteName={site.name}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
