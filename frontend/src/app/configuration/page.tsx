import {
  Accessibility,
  Database,
  KeyRound,
  TableProperties,
} from 'lucide-react'
import { ConfigCard } from './config-card'
import { redirect } from 'next/navigation'
import { auth0 } from '@/lib/auth0'

export default async function ConfigurationPage() {
  const session = await auth0.getSession()
  if (!session) {
    redirect('/')
  }
  
  return (
    <div className="container py-8 max-w-4xl mx-auto space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Configuracion</h1>
        <p className="text-muted-foreground">
          Administra tus preferencias y ajustes del servicio.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ConfigCard
          title="Accesibilidad"
          description="Mejorar la accesibilidad y la experiencia de usuario para todos."
          icon={<Accessibility className="w-6 h-6" />}
          href="/configuration/accessibility"
        />
        <ConfigCard
          title="Preferencias de Tabla"
          description="Ajustar la densidad de datos y los tamaños de página predeterminados."
          icon={<TableProperties className="w-6 h-6" />}
          href="/configuration/table-preferences"
        />
        <ConfigCard
          title="API Keys"
          description="Administrar y regenerar claves de API para tus sitios."
          icon={<KeyRound className="w-6 h-6" />}
          href="/configuration/api-keys"
        />
        <ConfigCard
          title="Almacenamiento & Uso de Datos"
          description="Administrar los datos locales almacenados en este dispositivo."
          icon={<Database className="w-6 h-6" />}
          href="/configuration/data-usage"
        />
      </div>
    </div>
  )
}
