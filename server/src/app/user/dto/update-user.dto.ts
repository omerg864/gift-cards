import { ApiPropertyOptional } from '@nestjs/swagger';
import { createZodDto } from 'nestjs-zod';
import { UpdateUserSchema } from '../../../../../shared/schemas/user.schema';

export class UpdateUserDto extends createZodDto(UpdateUserSchema) {
  @ApiPropertyOptional({ example: 'John Doe' })
  name?: string;

  @ApiPropertyOptional({ example: true })
  deleteImage?: boolean;
}
