import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROUTES } from '../../../../shared/constants/routes';
import { User } from '../../lib/common/decorators/user.decorator';
import { LoggedIn, type LoggedInUser } from '../auth/vidar';
import { UpdateSettingsDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@Controller(ROUTES.SETTINGS.BASE)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get(ROUTES.SETTINGS.GET_ALL)
  @UseGuards(LoggedIn)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get user settings' })
  getSettings(@User() user: LoggedInUser) {
    return this.settingsService.findByUser(user.id);
  }

  @Put(ROUTES.SETTINGS.UPDATE)
  @UseGuards(LoggedIn)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update user settings' })
  @ApiBody({ type: UpdateSettingsDto })
  updateSettings(
    @User() user: LoggedInUser,
    @Body() updateSettingsDto: UpdateSettingsDto,
  ) {
    return this.settingsService.updateByUser(user.id, updateSettingsDto);
  }
}
