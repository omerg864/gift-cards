import { ApiProperty } from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import {
  ResetEncryptionKeySchema,
  SetEncryptionKeySchema,
  UpdateEncryptionKeySchema,
} from '../../../../../shared/schemas/user.schema';
import { ReencryptedCard } from '../../../../../shared/types/user.types';

export class SetEncryptionKeyDto extends createZodDto(SetEncryptionKeySchema) {
  @ApiProperty({ description: 'The salt used for encryption' })
  salt: string;

  @ApiProperty({ description: 'The verification token' })
  verifyToken: string;
}

export class UpdateEncryptionKeyDto extends createZodDto(
  UpdateEncryptionKeySchema,
) {
  @ApiProperty({ description: 'The salt used for encryption' })
  salt: string;

  @ApiProperty({ description: 'The verification token' })
  verifyToken: string;

  @ApiProperty({ description: 'List of cards to update with new encryption' })
  cards: ReencryptedCard[];
}

export class ResetEncryptionKeyDto extends createZodDto(
  ResetEncryptionKeySchema,
) {
  @ApiProperty({ description: 'The salt used for encryption' })
  salt: string;

  @ApiProperty({ description: 'The verification token' })
  verifyToken: string;
}
