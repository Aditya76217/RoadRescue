import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readDemoDb, writeDemoDb } from "@/lib/demo-store";

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  provider_accepted: ["provider_on_the_way"],
  provider_on_the_way: ["provider_arrived"],
  provider_arrived: ["in_progress"],
  in_progress: ["completed"],
};

const statusSchema = z.object({
  status: z.enum([
    "provider_on_the_way",
    "provider_arrived",
    "in_progress",
    "completed",
  ]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getCurrentUserProfile();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status payload" }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    const db = readDemoDb();
    const provider = db.service_providers.find(
      (sp) => sp.user_id === session.userId
    );
    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 });
    }
    const reqRow = db.service_requests.find(
      (r) => r.id === id && r.assigned_provider_id === provider.id
    );
    if (!reqRow) {
      return NextResponse.json(
        { error: "Assigned request not found" },
        { status: 404 }
      );
    }

    const allowedNext = ALLOWED_TRANSITIONS[reqRow.status] ?? [];
    if (!allowedNext.includes(parsed.data.status)) {
      return NextResponse.json(
        {
          error: `Cannot transition from ${reqRow.status} to ${parsed.data.status}`,
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    reqRow.status = parsed.data.status;
    reqRow.updated_at = now;
    if (parsed.data.status === "provider_arrived") {
      reqRow.arrived_at = now;
    }
    if (parsed.data.status === "completed") {
      reqRow.completed_at = now;
      if (reqRow.estimated_cost != null) {
        reqRow.final_cost = Number(reqRow.estimated_cost);
      } else {
        const cat = db.service_categories.find(
          (c) => c.slug === reqRow.category_slug
        );
        const dist =
          reqRow.road_distance_km ?? reqRow.straight_line_distance_km ?? 0;
        reqRow.final_cost = cat
          ? Math.round(Number(cat.base_price) + dist * Number(cat.per_km_rate))
          : 499;
      }
      provider.completed_jobs = (provider.completed_jobs ?? 0) + 1;
      provider.updated_at = now;
    }

    const statusLabels: Record<string, string> = {
      provider_on_the_way: `${provider.business_name} is on the way to your breakdown location.`,
      provider_arrived: `${provider.business_name} has arrived at your location.`,
      in_progress: `${provider.business_name} has started roadside repair service.`,
      completed: `Service completed! Final amount ₹${reqRow.final_cost ?? reqRow.estimated_cost}. Please complete payment and rate your provider.`,
    };

    db.notifications.unshift({
      id: crypto.randomUUID(),
      user_id: reqRow.driver_id,
      title: "Assistance Status Updated",
      message: statusLabels[parsed.data.status],
      type: parsed.data.status === "completed" ? "success" : "info",
      related_request_id: id,
      is_read: false,
      created_at: now,
    });

    writeDemoDb(db);
    return NextResponse.json({ request: reqRow });
  }

  const supabase = await createSupabaseServerClient();
  const { data: provider } = await supabase
    .from("service_providers")
    .select("*")
    .eq("user_id", session.userId)
    .single();

  if (!provider) {
    return NextResponse.json({ error: "Provider not found" }, { status: 404 });
  }

  const { data: reqRow } = await supabase
    .from("service_requests")
    .select("*")
    .eq("id", id)
    .eq("assigned_provider_id", provider.id)
    .single();

  if (!reqRow) {
    return NextResponse.json({ error: "Assigned request not found" }, { status: 404 });
  }

  const allowedNext = ALLOWED_TRANSITIONS[reqRow.status] ?? [];
  if (!allowedNext.includes(parsed.data.status)) {
    return NextResponse.json(
      {
        error: `Cannot transition from ${reqRow.status} to ${parsed.data.status}`,
      },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    status: parsed.data.status,
  };

  const admin = createSupabaseAdminClient();

  if (parsed.data.status === "provider_arrived") {
    updates.arrived_at = new Date().toISOString();
  }
  if (parsed.data.status === "completed") {
    updates.completed_at = new Date().toISOString();
    if (reqRow.estimated_cost != null) {
      updates.final_cost = Number(reqRow.estimated_cost);
    } else {
      const { data: cat } = await admin
        .from("service_categories")
        .select("base_price, per_km_rate")
        .eq("slug", reqRow.category_slug)
        .maybeSingle();
      const dist = Number(
        reqRow.road_distance_km ?? reqRow.straight_line_distance_km ?? 0
      );
      updates.final_cost = cat
        ? Math.round(Number(cat.base_price) + dist * Number(cat.per_km_rate))
        : 499;
    }
  }

  const { data: updated, error } = await admin
    .from("service_requests")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (parsed.data.status === "completed") {
    await admin
      .from("service_providers")
      .update({ completed_jobs: (provider.completed_jobs ?? 0) + 1 })
      .eq("id", provider.id);
  }

  const statusLabels: Record<string, string> = {
    provider_on_the_way: `${provider.business_name} is on the way to your breakdown location.`,
    provider_arrived: `${provider.business_name} has arrived at your location.`,
    in_progress: `${provider.business_name} has started roadside repair service.`,
    completed: `Service completed! Final amount ₹${updated.final_cost ?? updated.estimated_cost}. Please complete payment and rate your provider.`,
  };

  await admin.from("notifications").insert({
    user_id: reqRow.driver_id,
    title: "Assistance Status Updated",
    message: statusLabels[parsed.data.status],
    type: parsed.data.status === "completed" ? "success" : "info",
    related_request_id: id,
  });

  return NextResponse.json({ request: updated });
}
