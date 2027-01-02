import { z } from 'zod';
import { UserSchema, ReencryptedCardSchema } from '../schemas/user.schema';

export type User = z.infer<typeof UserSchema>;
export type ReencryptedCard = z.infer<typeof ReencryptedCardSchema>;
