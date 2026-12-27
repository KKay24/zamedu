import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { TenantContextGuard } from './common/guards/tenant-context.guard';
import { AccessControlModule } from './modules/access-control/access-control.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { AdmissionsModule } from './modules/admissions/admissions.module';
import { AssessmentsModule } from './modules/assessments/assessments.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { AuthModule } from './modules/auth/auth.module';
import { CampusesModule } from './modules/campuses/campuses.module';
import { CurriculumModule } from './modules/curriculum/curriculum.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { FinanceModule } from './modules/finance/finance.module';
import { GuardiansModule } from './modules/guardians/guardians.module';
import { HealthModule } from './modules/health/health.module';
import { InstitutionsModule } from './modules/institutions/institutions.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { LibraryModule } from './modules/library/library.module';
import { MobileSyncModule } from './modules/mobile-sync/mobile-sync.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PortalsModule } from './modules/portals/portals.module';
import { ReportCardsModule } from './modules/report-cards/report-cards.module';
import { RegistrationsModule } from './modules/registrations/registrations.module';
import { StudentsModule } from './modules/students/students.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { TimetablesModule } from './modules/timetables/timetables.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    AuditLogsModule,
    HealthModule,
    AuthModule,
    AccessControlModule,
    TenantsModule,
    InstitutionsModule,
    CampusesModule,
    UsersModule,
    AcademicsModule,
    GuardiansModule,
    StudentsModule,
    AdmissionsModule,
    RegistrationsModule,
    CurriculumModule,
    TimetablesModule,
    AttendanceModule,
    AssessmentsModule,
    ReportCardsModule,
    FinanceModule,
    NotificationsModule,
    PortalsModule,
    MobileSyncModule,
    SubscriptionsModule,
    IntegrationsModule,
    DocumentsModule,
    LibraryModule,
  ],
  providers: [
    // Guard execution order: Rate Limiting -> JWT Auth -> Verified Tenant Context -> RBAC Permissions
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantContextGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
