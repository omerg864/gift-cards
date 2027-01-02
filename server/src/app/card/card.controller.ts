import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROUTES } from '../../../../shared/constants/routes';
import { Card } from '../../../../shared/types/card.types';
import { CheckOwnership } from '../../lib/common/decorators/check-ownership.decorator';
import { User } from '../../lib/common/decorators/user.decorator';
import { OwnershipGuard } from '../../lib/common/guards/ownership.guard';
import { LoggedIn, type LoggedInUser } from '../auth/vidar';
import { EventsService } from '../events/events.service';
import { SupplierService } from '../supplier/supplier.service';
import { CardService } from './card.service';
import { CreateCardDto, UpdateCardDto } from './dto/card.dto';

@ApiTags('Card')
@Controller(ROUTES.CARD.BASE)
@UseGuards(LoggedIn, OwnershipGuard)
@ApiBearerAuth()
export class CardController {
  constructor(
    private readonly cardService: CardService,
    private readonly supplierService: SupplierService,
    private readonly events: EventsService,
  ) {}

  @Post(ROUTES.CARD.CREATE)
  @ApiOperation({ summary: 'Create card' })
  @ApiBody({ type: CreateCardDto })
  @UseInterceptors(FileInterceptor('supplier'))
  async create(
    @Body() createCardDto: CreateCardDto,
    @User() user: LoggedInUser,
    @UploadedFile() supplierFile?: Express.Multer.File,
  ) {
    const { supplier, card } = createCardDto;
    const newCard = { ...card, user: user.id };
    if (supplier) {
      const newSupplier = await this.supplierService.create(
        supplier,
        supplierFile ? { supplier: [supplierFile] } : undefined,
        user.id,
      );
      await this.events.supplierCreated(user, newSupplier._id.toString());
      newCard.supplier = newSupplier._id.toString();
    } else if (card.supplier) {
      await this.checkSupplier(card.supplier, user.id);
    }
    const saved = await this.cardService.create(newCard as Card);
    await this.events.cardCreated(user, saved._id.toString());
    return saved;
  }

  @Get(ROUTES.CARD.GET_ALL)
  @ApiOperation({ summary: 'Get all cards' })
  findAll(@User() user: LoggedInUser) {
    return this.cardService.findAll(user.id);
  }

  @Get(ROUTES.CARD.GET_ONE)
  @ApiOperation({ summary: 'Get card by id' })
  @CheckOwnership({ service: CardService, resourceName: 'card' })
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.cardService.findOne(id);
  }

  @Patch(ROUTES.CARD.UPDATE)
  @ApiOperation({ summary: 'Update card' })
  @ApiBody({ type: UpdateCardDto })
  @CheckOwnership({ service: CardService, resourceName: 'card' })
  @UseInterceptors(FileInterceptor('supplier'))
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @User() user: LoggedInUser,
    @Body() updateCardDto: UpdateCardDto,
    @UploadedFile() supplierFile?: Express.Multer.File,
  ) {
    const { supplier, card } = updateCardDto;
    const updatedCard = { ...card };
    if (supplier) {
      const newSupplier = await this.supplierService.create(
        supplier,
        supplierFile ? { supplier: [supplierFile] } : undefined,
        user.id,
      );
      await this.events.supplierCreated(user, newSupplier._id.toString());
      updatedCard.supplier = newSupplier._id.toString();
    } else if (card.supplier) {
      // The one from before may stay, also when it was deleted since.
      const before = await this.cardService.findOne(id);
      if (String(before?.supplier) !== card.supplier) {
        await this.checkSupplier(card.supplier, user.id);
      }
    }
    const saved = await this.cardService.update(id, updatedCard as Card);
    if (saved) await this.events.cardUpdated(user, saved._id.toString());
    return saved;
  }

  @Delete(ROUTES.CARD.DELETE)
  @ApiOperation({ summary: 'Delete card' })
  @CheckOwnership({ service: CardService, resourceName: 'card' })
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @User() user: LoggedInUser,
  ) {
    const removed = await this.cardService.remove(id);
    if (removed) await this.events.cardDeleted(user, removed._id.toString());
    return removed;
  }

  private async checkSupplier(id: string, userId: string): Promise<void> {
    if (!(await this.supplierService.canUse(id, userId))) {
      throw new BadRequestException('This supplier does not exist');
    }
  }
}
