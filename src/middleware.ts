import NextAuth from 'next-auth';
import { authConfig } from '@/lib/auth.config';

export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/scan/:path*',
    '/finance/:path*',
    '/entries/:path*',
    '/dorm/:path*',
    '/billing/:path*',
    '/login',
    '/register',
  ],
};
