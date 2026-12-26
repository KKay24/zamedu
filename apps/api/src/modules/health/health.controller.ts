import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Health & Observability')
@Controller('health')
export class HealthController {
  private readonly startedAt = Date.now();

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'zamedu-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  async readiness() {
    const t0 = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - t0;
    const mem = process.memoryUsage();
    return {
      status: 'ready',
      service: 'zamedu-api',
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      checks: {
        postgres: { status: 'up', latencyMs: dbLatencyMs },
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async metrics(): Promise<string> {
    const uptimeSeconds = Math.floor((Date.now() - this.startedAt) / 1000);
    const mem = process.memoryUsage();

    const [tenants, institutions, students] = await this.prisma.withPlatformContext((tx) =>
      Promise.all([tx.tenant.count(), tx.institution.count(), tx.student.count()]),
    );

    return [
      '# HELP zamedu_up API liveness status (1 = up)',
      '# TYPE zamedu_up gauge',
      'zamedu_up 1',
      '# HELP zamedu_uptime_seconds Process uptime in seconds',
      '# TYPE zamedu_uptime_seconds counter',
      `zamedu_uptime_seconds ${uptimeSeconds}`,
      '# HELP zamedu_process_resident_memory_bytes Resident memory in bytes',
      '# TYPE zamedu_process_resident_memory_bytes gauge',
      `zamedu_process_resident_memory_bytes ${mem.rss}`,
      '# HELP zamedu_tenants_total Total subscribing organisations',
      '# TYPE zamedu_tenants_total gauge',
      `zamedu_tenants_total ${tenants}`,
      '# HELP zamedu_institutions_total Total active institutions',
      '# TYPE zamedu_institutions_total gauge',
      `zamedu_institutions_total ${institutions}`,
      '# HELP zamedu_students_total Total registered students across platform',
      '# TYPE zamedu_students_total gauge',
      `zamedu_students_total ${students}`,
      '',
    ].join('\n');
  }
}
