import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { CardModule } from './app/card/card.module';
import { EventsModule } from './app/events/events.module';
import { HealthModule } from './app/health/health.module';
import { JobsModule } from './app/jobs/jobs.module';
import { MessagesModule } from './app/messages/messages.module';
import { ScrapingModule } from './app/scraping/scraping.module';
import { SettingsModule } from './app/settings/settings.module';
import { SupplierModule } from './app/supplier/supplier.module';
import { UserModule } from './app/user/user.module';
import configuration from './config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI'),
      }),
      inject: [ConfigService],
    }),
    EventsModule,
    MessagesModule,
    UserModule,
    CardModule,
    SupplierModule,
    SettingsModule,
    ScrapingModule,
    JobsModule,
    HealthModule,
  ],
})
export class AppModule {}
