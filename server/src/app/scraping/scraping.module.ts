import { Module } from '@nestjs/common';
import { SupplierModule } from '../supplier/supplier.module';
import { ScrapingService } from './scraping.service';

@Module({
  imports: [SupplierModule],
  controllers: [],
  providers: [ScrapingService],
  exports: [ScrapingService],
})
export class ScrapingModule {}
