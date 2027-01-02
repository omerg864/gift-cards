import { z } from 'zod';
import { preprocessJson } from '../utils/zod.utils';

export const UserSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  image: z.string().nullable().optional(),
  isVerified: z.boolean().default(false),
  admin: z.boolean().default(false),
  salt: z.string().optional(),
  verifyToken: z.string().optional(),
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
