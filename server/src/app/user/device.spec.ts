import { deviceName } from '../../../../shared/utils/device';

const mac =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X)';

it.each([
  [
    `${mac} (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36`,
    'Chrome (macOS)',
  ],
  [
    `${mac} (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36`,
    'Chrome (macOS)',
  ],
  [`${mac} Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0`, 'Edge (macOS)'],
  [`${mac} Version/20.0 Safari/605.1.15`, 'Safari (macOS)'],
  [`${iphone} Version/20.0 Mobile/15E148 Safari/604.1`, 'Safari (iPhone)'],
  [`${iphone} CriOS/150.0 Mobile/15E148 Safari/604.1`, 'Chrome (iPhone)'],
  [
    'Mozilla/5.0 (Linux; Android 16; SM-S931B) Chrome/150.0 Mobile Safari/537.36',
    'Chrome (Android)',
  ],
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0',
    'Firefox (Windows)',
  ],
  ['curl/8.0', 'Unknown device'],
  ['', 'Unknown device'],
  [null, 'Unknown device'],
])('%s is %s', (userAgent, name) => {
  expect(deviceName(userAgent)).toBe(name);
});
