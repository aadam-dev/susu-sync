import "dotenv/config";
import { prisma } from "@sususync/db";
import { dispatchNotificationJob } from "../providers/notifications";

const MAX_ATTEMPTS = 3;
const POLL_MS = 5000;

async function processBatch(): Promise<number> {
  const now = new Date();
  const jobs = await prisma.notificationJob.findMany({
    where: {
      status: "pending",
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: "asc" },
    take: 200,
  });

  let sent = 0;
  for (const job of jobs) {
    const attempts =
      job.metadata &&
      typeof job.metadata === "object" &&
      "attempts" in job.metadata
        ? Number((job.metadata as { attempts: number }).attempts)
        : 0;

    try {
      await dispatchNotificationJob(job);
      await prisma.notificationJob.update({
        where: { id: job.id },
        data: { status: "sent", sentAt: new Date() },
      });
      sent += 1;
    } catch (error) {
      const nextAttempts = attempts + 1;
      const message = error instanceof Error ? error.message : "send failed";
      if (nextAttempts >= MAX_ATTEMPTS) {
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            metadata: { ...(job.metadata as object), attempts: nextAttempts, message },
          },
        });
      } else {
        const retryAt = new Date(Date.now() + nextAttempts * 60_000);
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: {
            scheduledFor: retryAt,
            metadata: { ...(job.metadata as object), attempts: nextAttempts, message },
          },
        });
      }
    }
  }

  return sent;
}

async function main(): Promise<void> {
  console.info("Notification worker started");
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const count = await processBatch();
      if (count > 0) {
        console.info(`Dispatched ${count} notifications`);
      }
    } catch (error) {
      console.error("Worker batch failed", error);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

void main();
