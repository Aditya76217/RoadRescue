import { isSmsConfigured } from "@/lib/env";

export interface SmsDispatchResult {
  configured: boolean;
  sentCount: number;
  statusMessage: string;
}

/**
 * SMS integration-ready adapter.
 * Never claims SMS messages were sent unless actual provider credentials are configured.
 */
export async function sendEmergencySmsToContacts(
  phones: string[],
  message: string
): Promise<SmsDispatchResult> {
  if (phones.length === 0) {
    return {
      configured: isSmsConfigured(),
      sentCount: 0,
      statusMessage: "No trusted contact phone numbers configured.",
    };
  }

  if (!isSmsConfigured()) {
    return {
      configured: false,
      sentCount: 0,
      statusMessage:
        "SMS gateway not configured (SMS_PROVIDER=none). Emergency record logged in database; use direct SMS/Call buttons to alert contacts.",
    };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const from = process.env.TWILIO_FROM_NUMBER!;
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");

  let sentCount = 0;
  for (const to of phones) {
    try {
      const form = new URLSearchParams({ To: to, From: from, Body: message });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      if (res.ok) sentCount += 1;
    } catch {
      // Continue trying remaining contacts
    }
  }

  return {
    configured: true,
    sentCount,
    statusMessage:
      sentCount > 0
        ? `Dispatched SMS alert to ${sentCount}/${phones.length} trusted contact(s).`
        : "SMS gateway configured, but delivery failed. Please call or SMS contacts directly.",
  };
}

