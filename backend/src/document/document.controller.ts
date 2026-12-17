import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentSite } from '../shared/decorators/current-site.decorator';
import { CurrentUser } from '../shared/decorators/current-user.decorator';
import { ApiKeyGuard } from '../shared/guards/api-key.guard';
import { ParseObjectIdPipe } from '../shared/pipes/parse-object-id.pipe';
import type { SiteDocument } from '../site/entities/site.entity';
import { DocumentService } from './document.service';
import { DocumentResponseDto } from './dto/document-response.dto';
import { QueryDocumentDto } from './dto/query-document.dto';
import { SearchDocumentDto } from './dto/search-document.dto';

@ApiTags('documents')
@Controller('documents')
export class DocumentController {
  constructor(private readonly documentService: DocumentService) {}

  @Get()
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: 'Consultar y buscar documentos indexados del usuario con filtros y paginación',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista paginada de documentos',
    type: [DocumentResponseDto],
  })
  async findAll(@CurrentUser() userId: string, @Query() query: QueryDocumentDto) {
    return this.documentService.findAll(userId, query);
  }

  @Get('search')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary:
      'Buscar una keyphrase entre los documentos del snapshot publicado de cada sitio del usuario',
  })
  @ApiResponse({ status: 200, description: 'Resultados de búsqueda con snippet resaltado' })
  async search(@CurrentUser() userId: string, @Query() query: SearchDocumentDto) {
    return this.documentService.search(userId, query);
  }

  @Get(':id')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Obtener detalle completo de un documento indexado' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'ID del documento  ',
    example: '66f000000000000000000003',
  })
  @ApiResponse({ status: 200, description: 'Detalle del documento', type: DocumentResponseDto })
  @ApiResponse({ status: 400, description: 'ID con formato inválido' })
  async findOne(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.documentService.findOne(userId, id);
  }
}
