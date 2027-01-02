import { Environment } from '@omerg864/vidar';
import { z } from 'zod';

export enum NODE_ENV {
  DEVELOPMENT = 'development',
  PRODUCTION = 'production',
  TEST = 'test',
}

/** An empty setting is the same as none. */
const text = z.string().transform((value) => value || undefined);
const optional = text.optional();

export const configurationSchema = z
  .object({
    NODE_ENV: z.enum(NODE_ENV).default(NODE_ENV.DEVELOPMENT),
    /** In development, emails are printed instead of sent. */
    ENVIRONMENT: z.enum(Environment),
    MONGO_URI: z.string().min(1),
    PORT: z.coerce.number().default(3000),
    /** This server and the website, as browsers reach them. */
    SERVER_URL: z.url(),
    CLIENT_URL: z.url(),
    /** Signs logins. */
    VIDAR_SECRET: z.string().min(32),
    HEIMDALL_API_KEY: optional,
    BIFROST_API_KEY: optional,
    /** Lets Odin manage users. */
    ODIN_KEY: optional,
    JOBS_API_KEY: optional,
    /** The header with the visitor's address, on hosts where Vidar does not know it. */
    VISITOR_IP_HEADER: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    CLOUDINARY_CLOUD_NAME: z.string(),
    CLOUDINARY_API_KEY: z.string(),
    CLOUDINARY_API_SECRET: z.string(),
    CLOUDINARY_BASE_FOLDER: z.string().default('gift-cards'),
  })
  .superRefine((settings, context) => {
    const refuse = (name: string, message: string) =>
      context.addIssue({ code: 'custom', path: [name], message });
    if (settings.ENVIRONMENT === Environment.Development) {
      // The links in emails are printed there, which must not happen online.
      if (settings.NODE_ENV === NODE_ENV.PRODUCTION) {
        refuse('ENVIRONMENT', 'Set it to production or staging');
      }
      return;
    }
    for (const name of [
      'ODIN_KEY',
      'HEIMDALL_API_KEY',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
    ] as const) {
      if (!settings[name]) refuse(name, 'Needed outside development');
    }
  });

export type Configuration = z.infer<typeof configurationSchema>;

export default () => {
  const result = configurationSchema.safeParse(process.env);

  if (!result.success) {
    // Names and rules only, never the values.
    console.error(
      '❌ Invalid environment variables:',
      z.prettifyError(result.error),
    );
    throw new Error('Invalid environment variables');
  }

  return result.data;
};
