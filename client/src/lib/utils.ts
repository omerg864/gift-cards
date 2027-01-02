import { clsx, type ClassValue } from 'clsx';
import { toast } from 'react-toastify';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

export const toastError = (error: unknown) => {
	if (error instanceof Error) {
		toast.error(error.message);
	} else {
		toast.error('Login failed due to an unexpected error.');
	}
};

export const generatePath = ({
  route,
  query,
  params,
}: {
  route: string[];
  query?: Record<string, any>;
  params?: Record<string, string>;
}) => {
  let path = route.join('');

  // 1. Replace Params
  if (params) {
    Object.keys(params).forEach((key) => {
      path = path.replace(`:${key}`, params[key]);
    });
  }

  // 2. Clean up double slashes (e.g., "//" -> "/")
  path = path.replace(/\/+/g, '/');

  // 3. Remove trailing slash (unless the path is exactly "/")
  if (path.endsWith('/') && path !== '/') {
    path = path.slice(0, -1);
  }

  // 4. Append Query String
  if (query) {
    const queryString = new URLSearchParams(query).toString();
    if (queryString) {
      path += `?${queryString}`;
    }
  }

  return path;
};

export const getCloudinaryUrl = (publicId: string | null | undefined) => {
	if (!publicId) return '';
	if (publicId.startsWith('http') || publicId.startsWith('blob:')) return publicId;
	return `https://res.cloudinary.com/omerg/image/upload/f_webp/${publicId}`;
};
