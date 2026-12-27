import {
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
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROUTES } from '../../../../shared/constants/routes';
import { User as UserType } from '../../../../shared/types/user.types';
import { User } from '../../lib/common/decorators/user.decorator';
import { JwtAuthGuard } from '../../lib/common/guards/jwt-auth.guard';
import { SelfGuard } from '../../lib/common/guards/self.guard';
import {
  ResetEncryptionKeyDto,
  UpdateEncryptionKeyDto,
} from './dto/encryption.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserService } from './user.service';

@ApiTags('User')
@Controller(ROUTES.USER.BASE)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get(ROUTES.USER.PROFILE)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@User() user: UserType) {
    return this.userService.findById(user.id);
  }

  // Keep the named routes above the ':id' routes, which would catch them.
  @Post(ROUTES.USER.CREATE_ENCRYPTION_KEY)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set encryption key' })
  setEncryptionKey(
    @User() user: UserType,
    @Body() body: { salt: string; verifyToken: string },
  ) {
    return this.userService.setEncryptionKey(
      user.id,
      body.salt,
      body.verifyToken,
    );
  }

  @Patch(ROUTES.USER.CHANGE_ENCRYPTION_KEY)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update encryption key' })
  updateEncryptionKey(
    @User() user: UserType,
    @Body() body: UpdateEncryptionKeyDto,
  ) {
    return this.userService.updateEncryptionKey(
      user.id,
      body.salt,
      body.verifyToken,
      body.cards,
    );
  }

  @Patch(ROUTES.USER.RESET_ENCRYPTION_KEY)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reset encryption key' })
  resetEncryptionKey(
    @User() user: UserType,
    @Body() body: ResetEncryptionKeyDto,
  ) {
    return this.userService.resetEncryptionKey(
      user.id,
      body.salt,
      body.verifyToken,
    );
  }

  @Get(ROUTES.USER.GET_ONE)
  @UseGuards(JwtAuthGuard, SelfGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get user by id' })
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Patch(ROUTES.USER.UPDATE)
  @UseGuards(JwtAuthGuard, SelfGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update user' })
  @UseInterceptors(FileInterceptor('image'))
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.userService.update(id, updateUserDto, file);
  }

  @Delete(ROUTES.USER.DELETE)
  @UseGuards(JwtAuthGuard, SelfGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete user' })
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }
}
