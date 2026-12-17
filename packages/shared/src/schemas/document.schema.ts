import { z } from 'zod';
import { PaginationSchema, objectIdSchema } from './common.schema';

export const CrawlInfoResponseSchema = z.object({
  statusCode: z.number().optional().describe('Código HTTP de respuesta obtenido'),
  executionTimeMs: z.number().optional().describe('Tiempo de respuesta de la petición en ms'),
  fetchedAt: z.string().describe('Fecha y hora en que se descargó la página'),
});
export type CrawlInfoResponse = z.infer<typeof CrawlInfoResponseSchema>;

export const DocumentResponseSchema = z.object({
  _id: z.string().describe('ID único del documento indexado'),
  userId: z.string().describe('Correo electrónico del usuario propietario'),
  siteId: z.string().describe('ID del sitio origen'),
  snapshotId: z.string().describe('ID del snapshot que generó el documento'),
  name: z.string().describe('Título o nombre del documento extraído'),
  url: z.string().describe('URL original de la página rastreada'),
  description: z.string().describe('Descripción o contenido resumido'),
  extra: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Metadatos libres extraídos por el usuario'),
  depth: z.number().describe('Nivel de profundidad en el que fue descubierto'),
  discoveredLinks: z.array(z.string()).describe('Enlaces salientes descubiertos en esta página'),
  crawl: CrawlInfoResponseSchema.describe('Detalles técnicos de la extracción'),
  createdAt: z.string().describe('Fecha de indexación'),
});
export type DocumentResponse = z.infer<typeof DocumentResponseSchema>;

export const QueryDocumentSchema = PaginationSchema.extend({
  siteId: objectIdSchema.optional().describe('Filtrar documentos por ID del sitio'),
  snapshotId: objectIdSchema
    .optional()
    .describe('Filtrar documentos por ID de snapshot específico'),
  q: z.string().optional().describe('Término de búsqueda de texto'),
});
export type QueryDocumentInput = z.infer<typeof QueryDocumentSchema>;

export const SearchResultSchema = z.object({
  _id: z.string(),
  name: z.string(),
  url: z.string(),
  siteName: z.string(),
  snippet: z.object({ before: z.string(), match: z.string(), after: z.string() }).nullable(),
  createdAt: z.string(),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;

export const SearchResponseSchema = z.object({
  items: z.array(SearchResultSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
  totalPages: z.number(),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;

export const SearchDocumentSchema = PaginationSchema.extend({
  q: z.string().trim().min(1).describe('Keyphrase a buscar'),
});
export type SearchDocumentInput = z.infer<typeof SearchDocumentSchema>;

