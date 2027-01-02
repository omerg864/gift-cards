import { configurationSchema } from './configuration';

const online = {
  NODE_ENV: 'production',
  ENVIRONMENT: 'production',
  MONGO_URI: 'mongodb://db',
  SERVER_URL: 'https://api.example.test',
  CLIENT_URL: 'https://example.test',
  VIDAR_SECRET: 'x'.repeat(32),
  ODIN_KEY: 'y'.repeat(32),
  HEIMDALL_API_KEY: 'key',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  CLOUDINARY_CLOUD_NAME: 'a',
  CLOUDINARY_API_KEY: 'b',
  CLOUDINARY_API_SECRET: 'c',
};
const problems = (changes: object) =>
  configurationSchema
    .safeParse({ ...online, ...changes })
    .error?.issues.map(({ path }) => path[0]);

it('starts online with everything that is needed', () => {
  expect(problems({})).toBeUndefined();
});

it.each([
  'ENVIRONMENT',
  'SERVER_URL',
  'CLIENT_URL',
  'VIDAR_SECRET',
  'ODIN_KEY',
  'HEIMDALL_API_KEY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
])('does not start online without %s', (name) => {
  expect(problems({ [name]: undefined })).toEqual([name]);
  expect(problems({ [name]: '' })).toEqual([name]);
});

it('does not print the links in emails online', () => {
  expect(problems({ ENVIRONMENT: 'development' })).toEqual(['ENVIRONMENT']);
});

it('needs no keys on a developer’s computer', () => {
  expect(
    problems({
      NODE_ENV: undefined,
      ENVIRONMENT: 'development',
      ODIN_KEY: '',
      HEIMDALL_API_KEY: '',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    }),
  ).toBeUndefined();
});
