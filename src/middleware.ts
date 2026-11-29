import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-pathname', request.nextUrl.pathname);

    const bypassParam = request.nextUrl.searchParams.get('bypass_maintenance');

    const response = NextResponse.next({
        request: {
            headers: requestHeaders,
        },
    });

    if (bypassParam) {
        response.cookies.set('gh_maintenance_bypass', bypassParam, {
            path: '/',
            maxAge: 60 * 60 * 24, // 24 heures
            sameSite: 'lax',
        });
    }

    return response;
}

export const config = {
    matcher: [
        /*
         * Match all request paths except static files & images
         */
        '/((?!_next/static|_next/image|favicon.ico|favicon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
};
