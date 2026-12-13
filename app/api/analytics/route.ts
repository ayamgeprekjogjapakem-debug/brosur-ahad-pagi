import { NextResponse, NextRequest } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { deviceId, userAgent, appVersion, deviceInfo, location: clientLocation, ipAddress: clientIp } = body;

    const supabase = createAdminClient();

    // Extract IP address (Cloudflare, Vercel, Reverse Proxy)
    const cfIp = request.headers.get('cf-connecting-ip');
    const forwardedFor = request.headers.get('x-forwarded-for');
    const realIp = request.headers.get('x-real-ip');
    let ipAddress = cfIp || (forwardedFor ? forwardedFor.split(',')[0].trim() : (realIp || 'unknown'));

    if (ipAddress === '::1' || ipAddress === '127.0.0.1' || ipAddress === 'unknown') {
      ipAddress = (typeof clientIp === 'string' && clientIp.trim() && clientIp !== 'Unknown')
        ? clientIp.trim()
        : '127.0.0.1';
    }

    // Extract Location (Cloudflare -> Vercel -> ip-api.com fallback)
    const city = request.headers.get('cf-ipcity') || request.headers.get('x-vercel-ip-city');
    const region = request.headers.get('cf-region') || request.headers.get('x-vercel-ip-country-region');
    const country = request.headers.get('cf-ipcountry') || request.headers.get('x-vercel-ip-country');
    let location = (typeof clientLocation === 'string' && clientLocation.trim() && !clientLocation.includes('Unknown'))
      ? clientLocation.trim()
      : 'Unknown';

    if (location === 'Unknown') {
      if (city && region) {
        location = `${city}, ${region}, ${country || 'ID'}`;
      } else if (city) {
        location = `${city}, ${country || 'ID'}`;
      } else if (ipAddress !== '127.0.0.1' && ipAddress !== 'unknown') {
        try {
          const geoRes = await fetch(`http://ip-api.com/json/${ipAddress}`);
          const geoData = await geoRes.json();
          if (geoData.status === 'success') {
            location = `${geoData.city}, ${geoData.regionName}, ${geoData.country}`;
          }
        } catch (e) {
          console.error("=> [API] Failed to fetch geo data", e);
        }
      }
    }

    const { error: insertError } = await supabase.from('access_logs').insert({
      ip_address: ipAddress,
      app_version: (typeof appVersion === 'string' && appVersion.trim()) ? appVersion.trim() : 'Web',
      device_info: (typeof deviceInfo === 'string' && deviceInfo.trim()) ? deviceInfo.trim() : (userAgent || 'Web Browser'),
      location: location
    });

    if (insertError) {
      console.error('Analytics Insert Error:', insertError);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Analytics Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

