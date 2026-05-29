import { NotificationChannel, NotificationType } from "@prisma/client";
import { prisma } from "@sususync/db";
import { sendPush } from "./push";
import { sendSms } from "./sms";

function notificationCopy(
  type: NotificationType,
  metadata?: Record<string, unknown> | null,
): { title: string; body: string } {
  switch (type) {
    case NotificationType.reminder_t_minus_3:
      return {
        title: "Susu due in 3 days",
        body: "Your group contribution is due in 3 days. Pay early to boost your score.",
      };
    case NotificationType.reminder_t_minus_1:
      return {
        title: "Susu due tomorrow",
        body: "Your contribution is due tomorrow. Tap to pay now.",
      };
    case NotificationType.reminder_t_minus_0:
      return {
        title: "Susu due today",
        body: "Today is contribution day. Complete your payment to stay on track.",
      };
    case NotificationType.payment_received:
      return {
        title: "Payment received",
        body: "A member just paid into your group pot.",
      };
    case NotificationType.payout_sent:
      return {
        title: "Payout sent",
        body: `GHS ${String(metadata?.amount ?? "")} has been sent to your MoMo wallet.`,
      };
    case NotificationType.payout_failed:
      return {
        title: "Payout issue",
        body: `We could not complete your payout. ${String(metadata?.reason ?? "Contact support.")}`,
      };
    default:
      return { title: "SusuSync", body: "You have a new update." };
  }
}

export async function dispatchNotificationJob(job: {
  id: string;
  recipientId: string;
  channel: NotificationChannel;
  type: NotificationType;
  metadata: unknown;
}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: job.recipientId },
    include: { deviceTokens: true },
  });
  if (!user) throw new Error("Recipient not found");

  const meta =
    job.metadata && typeof job.metadata === "object"
      ? (job.metadata as Record<string, unknown>)
      : null;
  const copy = notificationCopy(job.type, meta);

  if (job.channel === NotificationChannel.sms) {
    await sendSms({ to: user.phoneNumber, message: `${copy.title}: ${copy.body}` });
    return;
  }

  if (user.deviceTokens.length === 0) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[push:skip] no device token for user ${user.id}`);
      return;
    }
    throw new Error("No device token registered for push");
  }

  await Promise.all(
    user.deviceTokens.map((device) =>
      sendPush({
        token: device.token,
        title: copy.title,
        body: copy.body,
        data: { type: job.type },
      }),
    ),
  );
}
