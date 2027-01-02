import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CloudinaryModule } from '../../lib/cloudinary/cloudinary.module';
import { CardModule } from '../card/card.module';
import { SettingsModule } from '../settings/settings.module';
import { SupplierModule } from '../supplier/supplier.module';
import { AccountService } from './account.service';
import { UserModel, UserSchema } from './schemas/user.schema';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: UserModel.name, schema: UserSchema }]),
    CardModule,
    CloudinaryModule,
    SettingsModule,
    SupplierModule,
  ],
  controllers: [UserController],
  providers: [UserService, AccountService],
  exports: [UserService, AccountService],
})
export class UserModule {}
