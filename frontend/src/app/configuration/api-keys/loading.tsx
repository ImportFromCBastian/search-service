import { ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import ApiKeyHeader from './api-key-header'

export default function ApiKeysLoading() {
  return (
    <div className="container py-8 max-w-4xl mx-auto space-y-6">
      <ApiKeyHeader/>
      <Card>
        <CardHeader>
          <CardTitle>Site API Keys</CardTitle>
          <CardDescription>
            These keys are required to interact with the search service API for
            each specific site.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    </div>
  )
}
