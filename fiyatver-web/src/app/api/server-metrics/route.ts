import { NextResponse } from 'next/server';
import os from 'os';
import { requireAdminUser } from '@/lib/admin-guard';

export async function GET() {
  const adminCheck = await requireAdminUser();
  if (!adminCheck.ok) {
    return adminCheck.response;
  }

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const memPct = Math.round((usedMem / totalMem) * 100);

  // CPU usage: sample over 100ms
  const cpuPct = await getCpuUsage();

  const uptimeSec = os.uptime();
  const cpus = os.cpus();

  return NextResponse.json(
    {
      cpu: {
        pct: cpuPct,
        cores: cpus.length,
        model: cpus[0]?.model ?? 'Unknown',
      },
      memory: {
        totalMb: Math.round(totalMem / 1024 / 1024),
        usedMb: Math.round(usedMem / 1024 / 1024),
        freeMb: Math.round(freeMem / 1024 / 1024),
        pct: memPct,
      },
      uptime: {
        seconds: Math.floor(uptimeSec),
      },
      platform: os.platform(),
      nodeVersion: process.version,
      loadAvg: os.loadavg(),
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

function getCpuUsage(): Promise<number> {
  return new Promise(resolve => {
    const start = os.cpus();
    setTimeout(() => {
      const end = os.cpus();
      let idle = 0, total = 0;
      for (let i = 0; i < start.length; i++) {
        const s = start[i].times;
        const e = end[i].times;
        const dIdle = e.idle - s.idle;
        const dTotal =
          (e.user - s.user) + (e.nice - s.nice) +
          (e.sys - s.sys) + (e.irq - s.irq) +
          (e.idle - s.idle);
        idle += dIdle;
        total += dTotal;
      }
      const pct = total === 0 ? 0 : Math.round((1 - idle / total) * 100);
      resolve(Math.max(0, Math.min(100, pct)));
    }, 150);
  });
}
