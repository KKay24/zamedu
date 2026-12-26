import { Injectable } from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { randomUUID } from 'crypto';

export interface NotificationDispatchPayload {
  recipientUserId: string;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  title: string;
  body: string;
  category?: string;
}

export interface NotificationDeliveryResult {
  providerName: string;
  providerMessageId: string;
  status: NotificationStatus;
}

export interface NotificationProviderAdapter {
  readonly channel: NotificationChannel;
  readonly providerName: string;
  send(payload: NotificationDispatchPayload): Promise<NotificationDeliveryResult>;
}

class InAppNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.IN_APP;
  readonly providerName = 'ZAMEDU In-App Inbox';

  async send(): Promise<NotificationDeliveryResult> {
    return {
      providerName: this.providerName,
      providerMessageId: `inapp_${randomUUID().slice(0, 12)}`,
      status: NotificationStatus.SENT,
    };
  }
}

class EmailNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.EMAIL;
  readonly providerName = process.env.EMAIL_PROVIDER_NAME || 'ZAMEDU SMTP/Email Adapter';

  async send(payload: NotificationDispatchPayload): Promise<NotificationDeliveryResult> {
    if (!payload.recipientEmail) {
      return {
        providerName: this.providerName,
        providerMessageId: `email_skipped_${randomUUID().slice(0, 8)}`,
        status: NotificationStatus.FAILED,
      };
    }
    return {
      providerName: this.providerName,
      providerMessageId: `email_${randomUUID().slice(0, 12)}`,
      status: NotificationStatus.SENT,
    };
  }
}

class SmsNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.SMS;
  readonly providerName = process.env.SMS_PROVIDER_NAME || 'ZAMEDU SMS Gateway (Africa/Zambia)';

  async send(payload: NotificationDispatchPayload): Promise<NotificationDeliveryResult> {
    if (!payload.recipientPhone) {
      return {
        providerName: this.providerName,
        providerMessageId: `sms_skipped_${randomUUID().slice(0, 8)}`,
        status: NotificationStatus.FAILED,
      };
    }
    return {
      providerName: this.providerName,
      providerMessageId: `sms_${randomUUID().slice(0, 12)}`,
      status: NotificationStatus.SENT,
    };
  }
}

class PushNotificationAdapter implements NotificationProviderAdapter {
  readonly channel = NotificationChannel.PUSH;
  readonly providerName = process.env.PUSH_PROVIDER_NAME || 'Expo Push / FCM Adapter';

  async send(): Promise<NotificationDeliveryResult> {
    return {
      providerName: this.providerName,
      providerMessageId: `push_${randomUUID().slice(0, 12)}`,
      status: NotificationStatus.SENT,
    };
  }
}

@Injectable()
export class NotificationAdapterRegistry {
  private readonly adapters: Map<NotificationChannel, NotificationProviderAdapter>;

  constructor() {
    const list: NotificationProviderAdapter[] = [
      new InAppNotificationAdapter(),
      new EmailNotificationAdapter(),
      new SmsNotificationAdapter(),
      new PushNotificationAdapter(),
    ];
    this.adapters = new Map(list.map((a) => [a.channel, a]));
  }

  getAdapter(channel: NotificationChannel): NotificationProviderAdapter {
    const adapter = this.adapters.get(channel);
    if (!adapter) {
      throw new Error(`Unsupported notification channel: ${channel}`);
    }
    return adapter;
  }
}
