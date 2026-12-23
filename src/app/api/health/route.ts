import { db } from "@/db"
import { redis } from "@/redis"
import { sql } from "drizzle-orm"
import { NextResponse } from "next/server"

export async function GET() {
    const services = {
        postgres: "error",
        redis: "error",
    }

    try {
        await db.execute(sql`SELECT 1`)
        services.postgres = "ok"
    } catch (err) {
        console.error("Postgres health check failed:", err);
    }

    try {
        const pong = await redis.ping();
        if (pong === "PONG") services.redis = "ok";
    } catch (err) {
        console.error("Redis health check failed:", err);
    }

    const allOk = services.postgres === "ok" && services.redis === "ok";

    return NextResponse.json({
        status: allOk ? "ok" : "degraded",
        timestamp: new Date().toISOString(),
        services,
    }, { status: allOk ? 200 : 503 })
}