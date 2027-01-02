import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApiKeyGuard } from '../../lib/common/guards/api-key.guard';
import { CardModel, CardSchema } from '../card/schemas/card.schema';
import { ScrapingModule } from '../scraping/scraping.module';
import { SettingsModule } from '../settings/settings.module';
import { UserModel, UserSchema } from '../user/schemas/user.schema';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { RemindersService } from './reminders.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CardModel.name, schema: CardSchema },
      { name: UserModel.name, schema: UserSchema },
    ]),
    SettingsModule,
    ScrapingModule,
  ],
  controllers: [JobsController],
  providers: [JobsService, RemindersService, ApiKeyGuard],
})
export class JobsModule {}
