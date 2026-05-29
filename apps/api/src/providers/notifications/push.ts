export async function sendPush(params: {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  const serverKey = process.env.FCM_SERVER_KEY;
  if (!serverKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[push:dev] token=${params.token} title=${params.title}`);
      return;
    }
    throw new Error("FCM_SERVER_KEY is not configured");
  }

  const response = await fetch("https://fcm.googleapis.com/fcm/send", {
    method: "POST",
    headers: {
      Authorization: `key=${serverKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: params.token,
      notification: {
        title: params.title,
        body: params.body,
      },
      data: params.data,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`FCM push failed: ${text}`);
  }
}
