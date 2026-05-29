export async function sendSms(params: {
  to: string;
  message: string;
}): Promise<void> {
  const arkeselKey = process.env.ARKESL_API_KEY;
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM_NUMBER;
  const smsFallback = process.env.FLAG_SMS_FALLBACK_ENABLED !== "false";

  if (arkeselKey) {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        "api-key": arkeselKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: process.env.ARKESL_SENDER_ID ?? "SusuSync",
        message: params.message,
        recipients: [params.to.replace(/^\+/, "")],
      }),
    });
    if (response.ok) return;
  }

  if (smsFallback && twilioSid && twilioToken && twilioFrom) {
    const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
    const body = new URLSearchParams({
      To: params.to,
      From: twilioFrom,
      Body: params.message,
    });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      },
    );
    if (response.ok) return;
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`[sms:dev] to=${params.to} message=${params.message}`);
    return;
  }

  throw new Error("No SMS provider configured");
}

export async function sendOtpSms(phone: string, otp: string): Promise<void> {
  await sendSms({
    to: phone,
    message: `Your SusuSync verification code is ${otp}. Valid for 5 minutes.`,
  });
}
