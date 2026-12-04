import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isRazorpayConfigured, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const cashSchema = z.object({
  action: z.literal("cash"),
  request_id: z.string().uuid(),
});

const razorpayOrderSchema = z.object({
  action: z.literal("razorpay_order"),
  request_id: z.string().uuid(),
});

const razorpayVerifySchema = z.object({
  action: z.literal("razorpay_verify"),
  request_id: z.string().uuid(),
  razorpay_order_id: z.string().min(3),
  razorpay_payment_id: z.string().min(3),
  razorpay_signature: z.string().min(6),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const action = body?.action;

  if (!isSupabaseConfigured()) {
    if (action === "cash") {
      const parsed = cashSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid cash payment request" },
          { status: 400 }
        );
      }

      const db = readDemoDb();
      const reqRow = db.service_requests.find(
        (r) =>
          r.id === parsed.data.request_id && r.driver_id === session.userId
      );
      if (!reqRow) {
        return NextResponse.json({ error: "Request not found" }, { status: 404 });
      }
      if (reqRow.status !== "completed") {
        return NextResponse.json(
          { error: "Payment is enabled after service completion." },
          { status: 400 }
        );
      }

      const now = new Date().toISOString();
      const amount = Number(reqRow.final_cost ?? reqRow.estimated_cost ?? 499);
      const existingIdx = db.payments.findIndex(
        (p) => p.request_id === reqRow.id
      );
      const payment = {
        id: existingIdx >= 0 ? db.payments[existingIdx].id : crypto.randomUUID(),
        request_id: reqRow.id,
        driver_id: session.userId,
        provider_id: reqRow.assigned_provider_id,
        amount,
        currency: "INR",
        method: "cash" as const,
        status: "paid" as const,
        razorpay_order_id: null,
        razorpay_payment_id: null,
        paid_at: now,
        created_at:
          existingIdx >= 0 ? db.payments[existingIdx].created_at : now,
        updated_at: now,
      };
      if (existingIdx >= 0) db.payments[existingIdx] = payment;
      else db.payments.unshift(payment);

      writeDemoDb(db);
      return NextResponse.json({ payment });
    }

    if (action === "razorpay_order" && !isRazorpayConfigured()) {
      return NextResponse.json(
        {
          configured: false,
          error:
            "Razorpay test keys (NEXT_PUBLIC_RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured in .env.local. Use Cash Payment or configure Razorpay test keys.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Razorpay requires .env.local test keys." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (action === "cash") {
    const parsed = cashSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid cash payment request" }, { status: 400 });
    }

    const { data: reqRow } = await supabase
      .from("service_requests")
      .select("*")
      .eq("id", parsed.data.request_id)
      .eq("driver_id", session.userId)
      .single();

    if (!reqRow) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    if (reqRow.status !== "completed") {
      return NextResponse.json(
        { error: "Payment is enabled after service completion." },
        { status: 400 }
      );
    }

    const amount = Number(reqRow.final_cost ?? reqRow.estimated_cost ?? 499);
    const { data: payment, error } = await admin
      .from("payments")
      .upsert(
        {
          request_id: reqRow.id,
          driver_id: session.userId,
          provider_id: reqRow.assigned_provider_id,
          amount,
          currency: "INR",
          method: "cash",
          status: "paid",
          paid_at: new Date().toISOString(),
        },
        { onConflict: "request_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ payment });
  }

  if (action === "razorpay_order") {
    const parsed = razorpayOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order request" }, { status: 400 });
    }

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        {
          configured: false,
          error:
            "Razorpay test keys (NEXT_PUBLIC_RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured in .env.local. Use Cash Payment or configure Razorpay test keys.",
        },
        { status: 503 }
      );
    }

    const { data: reqRow } = await supabase
      .from("service_requests")
      .select("*")
      .eq("id", parsed.data.request_id)
      .eq("driver_id", session.userId)
      .single();

    if (!reqRow) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    const amountInr = Number(reqRow.final_cost ?? reqRow.estimated_cost ?? 499);
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!;
    const keySecret = process.env.RAZORPAY_KEY_SECRET!;
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: "INR",
        receipt: `rr_${reqRow.id.slice(0, 12)}`,
      }),
    });

    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok) {
      return NextResponse.json(
        { error: rzpOrder?.error?.description ?? "Razorpay order creation failed" },
        { status: 502 }
      );
    }

    await admin.from("payments").upsert(
      {
        request_id: reqRow.id,
        driver_id: session.userId,
        provider_id: reqRow.assigned_provider_id,
        amount: amountInr,
        currency: "INR",
        method: "razorpay",
        status: "pending",
        razorpay_order_id: rzpOrder.id,
      },
      { onConflict: "request_id" }
    );

    return NextResponse.json({
      configured: true,
      key_id: keyId,
      order: rzpOrder,
    });
  }

  if (action === "razorpay_verify") {
    const parsed = razorpayVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid Razorpay verification payload" }, { status: 400 });
    }

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay keys not configured" },
        { status: 503 }
      );
    }

    const expectedSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`)
      .digest("hex");

    if (expectedSig !== parsed.data.razorpay_signature) {
      return NextResponse.json({ error: "Invalid Razorpay signature" }, { status: 400 });
    }

    const { data: payment, error } = await admin
      .from("payments")
      .update({
        status: "paid",
        razorpay_payment_id: parsed.data.razorpay_payment_id,
        paid_at: new Date().toISOString(),
      })
      .eq("request_id", parsed.data.request_id)
      .eq("driver_id", session.userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ payment });
  }

  return NextResponse.json({ error: "Unsupported payment action" }, { status: 400 });
}
