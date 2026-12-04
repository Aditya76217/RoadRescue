import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const reviewSchema = z.object({
  request_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(600).optional().nullable(),
});

export async function POST(request: Request) {
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review fields" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const reqRow = db.service_requests.find(
      (r) =>
        r.id === parsed.data.request_id && r.driver_id === session.userId
    );
    if (!reqRow || !reqRow.assigned_provider_id) {
      return NextResponse.json(
        { error: "Completed request with assigned provider not found" },
        { status: 404 }
      );
    }
    if (reqRow.status !== "completed") {
      return NextResponse.json(
        { error: "Reviews can only be submitted after job completion." },
        { status: 400 }
      );
    }
    if (db.reviews.some((r) => r.request_id === reqRow.id)) {
      return NextResponse.json(
        { error: "Review already submitted for this request." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const review = {
      id: crypto.randomUUID(),
      request_id: reqRow.id,
      driver_id: session.userId,
      provider_id: reqRow.assigned_provider_id,
      rating: parsed.data.rating,
      comment: parsed.data.comment?.trim() || null,
      created_at: now,
      updated_at: now,
    };
    db.reviews.unshift(review);

    const provReviews = db.reviews.filter(
      (r) => r.provider_id === reqRow.assigned_provider_id
    );
    const prov = db.service_providers.find(
      (p) => p.id === reqRow.assigned_provider_id
    );
    if (prov && provReviews.length > 0) {
      const avg =
        provReviews.reduce((s, r) => s + r.rating, 0) / provReviews.length;
      prov.rating_avg = Number(avg.toFixed(2));
      prov.total_reviews = provReviews.length;
      prov.updated_at = now;
    }

    writeDemoDb(db);
    return NextResponse.json({ review }, { status: 201 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: reqRow } = await supabase
    .from("service_requests")
    .select("id, driver_id, assigned_provider_id, status")
    .eq("id", parsed.data.request_id)
    .eq("driver_id", session.userId)
    .single();

  if (!reqRow || !reqRow.assigned_provider_id) {
    return NextResponse.json(
      { error: "Completed request with assigned provider not found" },
      { status: 404 }
    );
  }

  if (reqRow.status !== "completed") {
    return NextResponse.json(
      { error: "Reviews can only be submitted after job completion." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("reviews")
    .insert({
      request_id: reqRow.id,
      driver_id: session.userId,
      provider_id: reqRow.assigned_provider_id,
      rating: parsed.data.rating,
      comment: parsed.data.comment?.trim() || null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ review: data }, { status: 201 });
}
