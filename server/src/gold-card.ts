import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ScrapingService } from './app/scraping/scraping.service';
import {
  SupplierModel,
  SupplierSchema,
} from './app/supplier/schemas/supplier.schema';
import { SupplierService } from './app/supplier/supplier.service';
import { CloudinaryModule } from './lib/cloudinary/cloudinary.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGO_URI'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: SupplierModel.name, schema: SupplierSchema },
    ]),
    CloudinaryModule,
  ],
  // Not their modules, which need the login and events too.
  providers: [ScrapingService, SupplierService],
})
class GoldCardModule {}

/** Updates the shops of the gold card in the database of MONGO_URI. Its site answers only in Israel, so the live server cannot. */
export async function updateGoldCard(): Promise<boolean> {
  const app = await NestFactory.createApplicationContext(GoldCardModule, {
    logger: ['error'],
    abortOnError: false,
  });
  try {
    const failed = await app.get(ScrapingService).scrapeTheGoldCard();
    return failed.length === 0;
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  updateGoldCard().then(
    (isUpdated) => {
      console.log(
        isUpdated
          ? 'The gold card is up to date'
          : 'The gold card was not updated, and its old shops stay. Are you in Israel?',
      );
      process.exit(isUpdated ? 0 : 1);
    },
    (error: Error) => {
      // The message could hold the address of the database.
      console.error(`The gold card was not updated: ${error.name}`);
      // A start that failed can leave a connection open.
      process.exit(1);
    },
  );
}
