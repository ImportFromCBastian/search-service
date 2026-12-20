'use client'

import { ArrowLeft, Database, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  applyAccessibilityToDOM,
  useSettingsStore,
} from '@/store/settings-store'
import { revalidateSettingsAction } from '../actions'

export default function DataUsagePage() {
  const router = useRouter()
  const resetAll = useSettingsStore((state) => state.resetAll)
  const [dataSize, setDataSize] = useState<number>(0)

  useEffect(() => {
    // Calcular tamaño en localStorage
    let size = 0
    if (typeof window !== 'undefined') {
      const settings = localStorage.getItem('search-service-settings')
      if (settings) {
        size = new Blob([settings]).size
      }
    }
    setDataSize(size)
  }, [])

  const handleReset = async () => {
    resetAll()
    // Limpiar las cookies
    if (typeof document !== 'undefined') {
      document.cookie = 'ss_page_size=; path=/; max-age=0'
      document.cookie = 'ss_density=; path=/; max-age=0'
    }
    applyAccessibilityToDOM({
      fontScale: 1,
      highContrast: false,
      reduceMotion: false,
      underlineLinks: false,
    })
    setDataSize(0)
    router.refresh()
    await revalidateSettingsAction()
  }

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / k ** i).toFixed(2)) + ' ' + sizes[i]
  }

  return (
    <div className="container py-8 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link
          href="/configuration"
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="sr-only">Volver a Configuracion</span>
        </Link>
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-md text-primary">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Almacenamiento & Uso de Datos</h1>
            <p className="text-muted-foreground">
              Gestiona los datos almacenados en este dispositivo.
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Local Storage</CardTitle>
          <CardDescription>
            Esta aplicación almacena algunos datos localmente en tu navegador para
            recordar tus preferencias.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-between items-center py-2 border-b">
            <span className="font-medium">Ajustes de Datos</span>
            <span className="text-muted-foreground">
              {formatBytes(dataSize)}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Estos datos incluyen tus ajustes de accesibilidad, preferencias de tablas,
            y otro estado de la interfaz de usuario. Se almacena localmente y nunca se envía a nuestros
            servidores, excepto por las cookies funcionales necesarias.
          </p>
        </CardContent>
        <CardFooter className="bg-muted/50 flex justify-between items-center py-4">
          <span className="text-sm font-medium">
            Resetear todos los ajustes locales
          </span>
          <Button variant="destructive" onClick={handleReset} className="gap-2">
            <Trash2 className="w-4 h-4" />
            Limpiar Datos
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
