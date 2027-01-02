import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Card } from '../../../../shared/types/card.types';
import { dayOf } from '../../lib/utils/date.utils';
import { CardDocument, CardModel } from './schemas/card.schema';

@Injectable()
export class CardService {
  constructor(
    @InjectModel(CardModel.name) private cardModel: Model<CardDocument>,
  ) {}

  async create(card: Omit<Partial<Card>, 'id'>): Promise<CardDocument> {
    const createdCard = new this.cardModel(card);
    return createdCard.save();
  }

  async findAll(userId: string): Promise<CardDocument[]> {
    return this.cardModel.find({ user: userId }).exec();
  }

  async findOne(id: string): Promise<CardDocument | null> {
    return this.cardModel.findById(id).exec();
  }

  async update(
    id: string,
    updatedCard: Partial<Card>,
  ): Promise<CardDocument | null> {
    const before = await this.cardModel.findById(id).lean();
    // With another date, the card gets its reminders again.
    const moved =
      updatedCard.expiry && dayOf(updatedCard.expiry) !== dayOf(before?.expiry);
    const reminders = moved
      ? { notified1Month: false, notified2Month: false }
      : {};
    return this.cardModel
      .findByIdAndUpdate(id, { ...updatedCard, ...reminders }, { new: true })
      .exec();
  }

  async removeAllOf(userId: string): Promise<void> {
    await this.cardModel.deleteMany({ user: userId }).exec();
  }

  async remove(id: string): Promise<CardDocument | null> {
    return this.cardModel.findByIdAndDelete(id).exec();
  }
}
