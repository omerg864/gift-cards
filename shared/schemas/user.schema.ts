import { z } from 'zod';
import { preprocessJson } from '../utils/zod.utils';
import { DeviceSchema } from './device.schema';

export const UserSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  image: z.string().nullable().optional(),
  isVerified: z.boolean().default(false),
  verificationToken: z.string().optional(),
  resetPasswordTokenExpiry: z.date().optional(),
  admin: z.boolean().default(false),
  salt: z.string().optional(),
  verifyToken: z.string().optional(),
  tokens: z.array(
    z.object({
      token: z.string(),
      device_id: z.string(),
      createdAt: z.date().default(() => new Date()),
      name: z.string(),
      type: z.string(),
      unique: z.string(),
    })
  ).optional(),
});

export const CreateUserSchema = UserSchema.pick({
  name: true,
  email: true,
  password: true,
});

export const LoginUserSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  device: DeviceSchema,
});

// Not the email: whoever can change it can also reset the password.
// Not the image: it is uploaded as a file, and the server chooses its address.
export const UpdateUserSchema = preprocessJson(UserSchema.pick({
  name: true,
}).partial());

const NewEncryptionKeySchema = z.object({
  salt: z.string().min(1),
  verifyToken: z.string().min(1),
});

// Only the encrypted fields: a new key changes nothing else on a card.
export const ReencryptedCardSchema = z.object({
  id: z.string(),
  cardNumber: z.string().nullish(),
  cvv: z.string().nullish(),
});

export const UpdateEncryptionKeySchema = NewEncryptionKeySchema.extend({
  cards: z.array(ReencryptedCardSchema),
});

export const SetEncryptionKeySchema = NewEncryptionKeySchema;

export const ResetEncryptionKeySchema = NewEncryptionKeySchema;
