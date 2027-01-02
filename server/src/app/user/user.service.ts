import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { escapeRegExp } from 'lodash';
import { ClientSession, Model, Types } from 'mongoose';
import { v4 as uuid } from 'uuid';
import { ReencryptedCard, User } from '../../../../shared/types/user.types';
import { CloudinaryService } from '../../lib/cloudinary/cloudinary.service';
import { CardDocument, CardModel } from '../card/schemas/card.schema';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserDocument, UserModel } from './schemas/user.schema';

const ENCRYPTED_FIELDS = ['cardNumber', 'cvv'] as const;

// True when the request has exactly the user's encrypted cards, each with exactly
// the encrypted fields that are saved for it.
function matchesSavedCards(
  saved: CardDocument[],
  sent: ReencryptedCard[],
): boolean {
  const encrypted = saved.filter((card) =>
    ENCRYPTED_FIELDS.some((field) => card[field]),
  );
  const sentById = new Map(sent.map((card) => [card.id, card]));
  return (
    sent.length === encrypted.length &&
    encrypted.every((card) => {
      const match = sentById.get(card._id.toString());
      return (
        !!match &&
        ENCRYPTED_FIELDS.every((field) => !card[field] === !match[field])
      );
    })
  );
}

@Injectable()
export class UserService {
  constructor(
    @InjectModel(UserModel.name) private userModel: Model<UserDocument>,
    @InjectModel(CardModel.name) private cardModel: Model<CardDocument>,
    private readonly cloudinaryService: CloudinaryService,
    private readonly configService: ConfigService,
  ) {}

  async create(user: Omit<User, 'id'>): Promise<UserDocument> {
    const createdUser = new this.userModel(user);
    return createdUser.save();
  }

  async findOne(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    if (typeof email !== 'string') return null;
    // The whole address, as plain text: "ana@x.com" must never find "dana@x.com".
    // Not $options: 'i', which also takes some other letters, such as the Kelvin sign, for a "k".
    const address = escapeRegExp(email).replace(
      /[a-z]/gi,
      (letter) => `[${letter.toLowerCase()}${letter.toUpperCase()}]`,
    );
    return this.userModel.findOne({ email: { $regex: `^${address}$` } }).exec();
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    file?: Express.Multer.File,
  ): Promise<UserDocument | null> {
    const user = await this.userModel.findById(id);
    if (!user) return null;

    const changes: { name?: string; image?: string | null } = {
      name: updateUserDto.name,
    };

    if (file) {
      if (user.image) {
        await this.cloudinaryService.deleteImage(user.image);
      }
      const publicId = await this.cloudinaryService.uploadImage(
        file.buffer,
        `${this.configService.get<string>('CLOUDINARY_BASE_FOLDER')}/users`,
        uuid(),
      );
      changes.image = publicId;
    }

    if (updateUserDto.deleteImage && updateUserDto.deleteImage === true) {
      if (user.image) {
        await this.cloudinaryService.deleteImage(user.image);
      }
      changes.image = null;
    }

    return this.userModel.findByIdAndUpdate(id, changes, { new: true }).exec();
  }

  async remove(id: string): Promise<UserDocument | null> {
    return this.userModel.findByIdAndDelete(id).exec();
  }

  async setEncryptionKey(id: string, salt: string, verifyToken: string) {
    // The check is part of the update, so two requests cannot both save a key.
    const missing = { $in: [null, ''] };
    const user = await this.userModel
      .findOneAndUpdate(
        { _id: id, $or: [{ salt: missing }, { verifyToken: missing }] },
        { salt, verifyToken },
        { new: true },
      )
      .exec();
    if (user) return user;
    if (!(await this.userModel.exists({ _id: id }))) {
      throw new NotFoundException('User not found');
    }
    throw new ConflictException('An encryption key is already set.');
  }

  async updateEncryptionKey(
    id: string,
    salt: string,
    verifyToken: string,
    cards: ReencryptedCard[],
  ) {
    return this.saveKeyWithCards(id, salt, verifyToken, async (session) => {
      const saved = await this.cardModel.find({ user: id }, null, { session });
      if (!matchesSavedCards(saved, cards)) {
        throw new ConflictException(
          'The cards do not match the saved cards. Reload and try again.',
        );
      }
      await this.cardModel.bulkWrite(
        cards.map((card) => ({
          updateOne: {
            filter: { _id: new Types.ObjectId(card.id), user: id },
            update: {
              $set: Object.fromEntries(
                ENCRYPTED_FIELDS.filter((field) => card[field]).map((field) => [
                  field,
                  card[field],
                ]),
              ),
            },
          },
        })),
        { session },
      );
    });
  }

  async resetEncryptionKey(id: string, salt: string, verifyToken: string) {
    return this.saveKeyWithCards(id, salt, verifyToken, async (session) => {
      await this.cardModel.updateMany(
        { user: id },
        { cvv: null, last4: null, cardNumber: null },
        { session },
      );
    });
  }

  // One transaction, because cards cannot be read with another key's salt:
  // the key and the cards are saved together or not at all.
  private async saveKeyWithCards(
    id: string,
    salt: string,
    verifyToken: string,
    updateCards: (session: ClientSession) => Promise<void>,
  ) {
    return this.userModel.db.transaction(async (session) => {
      const user = await this.userModel.findByIdAndUpdate(
        id,
        { salt, verifyToken },
        { session },
      );
      if (!user) throw new NotFoundException('User not found');
      await updateCards(session);
      const cards = await this.cardModel.find({ user: id }, null, { session });
      return { success: true, cards };
    });
  }
}
