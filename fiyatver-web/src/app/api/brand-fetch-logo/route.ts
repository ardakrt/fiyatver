import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

const BRANDFETCH_API_KEY = process.env.BRANDFETCH_API_KEY || '';
const LOGO_CACHE_HEADER = 'public, s-maxage=86400, stale-while-revalidate=604800';
const SLUG_PATTERN = /^[a-z0-9-]{2,40}$/;

// Domain overrides for problematic slugs
const DOMAIN_OVERRIDES: Record<string, string> = {
    'togg': 'togg.com.tr',
    'byd': 'byd.com',
    'chery': 'cheryinternational.com',
    'mercedes-benz': 'mercedes-benz.com',
    'citroen': 'citroen.com',
    'mg': 'mg.co.uk',
    'ssangyong': 'kg-mobility.com',
    'dacia': 'dacia.com',
    'skoda': 'skoda-auto.com',
    'seat': 'seat.com',
    'cupra': 'cupraofficial.com',
    'ds': 'dsautomobiles.com',
    'alfa-romeo': 'alfaromeo.com',
    'land-rover': 'landrover.com',
};

// Hardcoded logo overrides for specific brands that have issues with Brandfetch
const LOGO_OVERRIDES: Record<string, string> = {
    'citro-n': 'https://cdn.brandfetch.io/idC1Do3U6t/w/250/h/239/theme/dark/logo.png?c=1bxid64Mup7aczewSAYMX&t=1667576659718',
    'citroen': 'https://cdn.brandfetch.io/idC1Do3U6t/w/250/h/239/theme/dark/logo.png?c=1bxid64Mup7aczewSAYMX&t=1667576659718',
};

interface LogoFormat {
    src: string;
    format: string;
}

interface Logo {
    type: string;
    theme: string;
    formats: LogoFormat[];
}

interface BrandfetchData {
    logos: Logo[];
}

function createJsonResponse(body: object, status = 200) {
    return NextResponse.json(body, {
        status,
        headers: {
            'Cache-Control': LOGO_CACHE_HEADER,
        },
    });
}

async function resolveBrandDomain(slug: string): Promise<string | null> {
    const brand = await prisma.brand.findUnique({
        where: { slug },
        select: { id: true },
    });

    if (!brand) {
        return null;
    }

    return DOMAIN_OVERRIDES[slug] || `${slug.replace(/-/g, '')}.com`;
}

export async function GET(request: NextRequest) {
    const ip = getClientIp(request);
    if (!rateLimit.check(ip, 10, 'api:brand-fetch-logo')) {
        return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const slug = request.nextUrl.searchParams.get('slug')?.trim().toLowerCase();

    if (!slug) {
        return NextResponse.json({ error: 'Slug is required' }, { status: 400 });
    }

    if (!SLUG_PATTERN.test(slug)) {
        return NextResponse.json({ error: 'Invalid slug' }, { status: 400 });
    }

    // Check if we have a hardcoded override for this slug
    if (LOGO_OVERRIDES[slug]) {
        return createJsonResponse({ url: LOGO_OVERRIDES[slug] });
    }

    if (!BRANDFETCH_API_KEY) {
        console.error('Brandfetch API key is missing.');
        return NextResponse.json({ error: 'Logo provider is unavailable' }, { status: 503 });
    }

    const domain = await resolveBrandDomain(slug);
    if (!domain) {
        return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
    }

    try {
        const response = await fetch(`https://api.brandfetch.io/v2/brands/${domain}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${BRANDFETCH_API_KEY}`,
            },
            next: { revalidate: 86400 }
        });

        if (!response.ok) {
            console.error(`Brandfetch API error for ${domain}: ${response.status}`);
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }

        const data = await response.json() as BrandfetchData;

        // Find the best logo
        // Priority: icon (dark > light > auto) -> logo (dark > light -> auto)
        const logos = data.logos || [];
        let bestLogo: Logo | null = null;

        // Try to find icon type first
        const icons = logos.filter((l: Logo) => l.type === 'icon');
        if (icons.length > 0) {
            // Prefer dark theme (usually light colored for dark backgrounds) if available, or just take first
            bestLogo = icons.find((l: Logo) => l.theme === 'dark') || icons[0];
        } else {
            // Fallback to standard logos
            const standardLogos = logos.filter((l: Logo) => l.type === 'logo');
            bestLogo = standardLogos.find((l: Logo) => l.theme === 'dark') || standardLogos[0];
        }

        if (!bestLogo) {
            // Absolute fallback to first available
            bestLogo = logos[0];
        }

        if (!bestLogo || !bestLogo.formats || bestLogo.formats.length === 0) {
            return NextResponse.json({ error: 'No logo format found' }, { status: 404 });
        }

        // Prefer SVG if available, otherwise PNG
        const format = bestLogo.formats.find((f: LogoFormat) => f.format === 'svg') || bestLogo.formats[0];

        return createJsonResponse({ url: format.src });
    } catch (error) {
        console.error('Brandfetch internal error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
