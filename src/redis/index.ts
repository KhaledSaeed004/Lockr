import { env } from "@/utils/env";
import Redis from "ioredis";

const connString = env.REDIS_URL

const globalForRedis = globalThis as unknown as {
    redis?: Redis
}

export const redis =
    globalForRedis.redis ?? new Redis(connString, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2000
    })

if (env.NODE_ENV !== "production") {
    globalForRedis.redis = redis;
}