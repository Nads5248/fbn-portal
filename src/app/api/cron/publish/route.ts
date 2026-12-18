import { NextResponse, type NextRequest } from 'next/server';
import { publishDue } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}` || !process.env.CRON_SECRET) return new NextResponse('Unauthorized', { status: 401 });
  return NextResponse.json({ published: await publishDue() });
}
