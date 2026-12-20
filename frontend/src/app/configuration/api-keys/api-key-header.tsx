import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function ApiKeyHeader(){
  return (
  <div className="flex items-center gap-4">
        <Link
          href="/configuration"
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="sr-only">Volver a Configuracion</span>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">API Keys</h1>
          <p className="text-muted-foreground">
            Manage authentication keys for your sites.
          </p>
        </div>
      </div>
      )
}