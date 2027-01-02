import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { User } from '../../../../../shared/types/user.types';

export type UserDocument = HydratedDocument<UserModel>;

/** The login is Vidar's, which keeps its part of a user in the same collection. */
@Schema({ timestamps: true, collection: 'users' })
export class UserModel implements Omit<User, 'id' | 'password'> {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  email: string;

  @Prop()
  image?: string;

  @Prop({ default: false })
  isVerified: boolean;

  @Prop({ default: false })
  admin: boolean;

  @Prop()
  salt?: string;

  @Prop()
  verifyToken?: string;

  /** Names such as "Chrome (macOS)". A login from another one sends an email. */
  @Prop({ type: [String], default: undefined })
  knownDevices?: string[];
}

export const UserSchema = SchemaFactory.createForClass(UserModel);

// A list of what to show, because the same document also holds what Vidar and the old login keep.
UserSchema.set('toJSON', {
  transform: (_, user) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    image: user.image,
    isVerified: user.isVerified,
    admin: user.admin,
    salt: user.salt,
    verifyToken: user.verifyToken,
  }),
});
