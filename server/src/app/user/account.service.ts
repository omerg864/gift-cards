import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { deviceName } from '../../../../shared/utils/device';
import type { Configuration } from '../../config/configuration';
import { CloudinaryService } from '../../lib/cloudinary/cloudinary.service';
import { deleteLogin } from '../auth/vidar';
import { CardService } from '../card/card.service';
import { newDevice } from '../messages/emails';
import { MessagesService } from '../messages/messages.service';
import { SettingsService } from '../settings/settings.service';
import { SupplierService } from '../supplier/supplier.service';
import { UserDocument, UserModel } from './schemas/user.schema';

/** What belongs to an account besides its login, which is Vidar's. */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @InjectModel(UserModel.name) private userModel: Model<UserDocument>,
    private readonly cards: CardService,
    private readonly settings: SettingsService,
    private readonly suppliers: SupplierService,
    private readonly cloudinary: CloudinaryService,
    private readonly messages: MessagesService,
    private readonly config: ConfigService<Configuration, true>,
  ) {}

  /** Adds what Vidar does not know to a new user. */
  async complete(user: { id: string; email: string; name: string }) {
    await this.settings.create({ user: user.id });
    // Google accounts can be without a name.
    if (!user.name) {
      await this.userModel.updateOne(
        { _id: user.id },
        { name: user.email.split('@')[0] },
      );
    }
  }

  /** Sends an email when a user logs in from a browser and system they have not used before. */
  async noticeDevice(
    user: { id: string; email: string },
    userAgent: string | null,
  ): Promise<void> {
    const device = deviceName(userAgent);
    // Together with the check, so that two logins at once send one email.
    const before = await this.userModel.findOneAndUpdate(
      { _id: user.id, knownDevices: { $ne: device } },
      { $addToSet: { knownDevices: device } },
      { new: false },
    );
    // The first login has nothing to compare with.
    if (!before?.knownDevices?.length) return;
    const settings = await this.settings.findByUser(user.id);
    if (settings?.emailOnNewDevice === false) return;
    const website = this.config.get('CLIENT_URL', { infer: true });
    await this.messages.sendEmail(newDevice(user.email, device, website));
  }

  /** The login goes last, so that the user can try again when something fails on the way. */
  async remove(id: string): Promise<{ id: string }> {
    const user = await this.userModel.findById(id);
    await this.cards.removeAllOf(id);
    await this.suppliers.removeAllOf(id);
    await this.settings.removeAllOf(id);
    // A picture from Google is an address, and not ours to delete.
    if (user?.image && !user.image.startsWith('http')) {
      await this.cloudinary
        .deleteImage(user.image)
        .catch(() => this.logger.warn('Could not delete a picture'));
    }
    await deleteLogin(id);
    return { id };
  }
}
