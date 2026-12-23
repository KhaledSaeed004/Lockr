import Redis from "ioredis";

const connString = process.env.REDIS_URL!

const globalForRedis = globalThis as unknown as {
    redis?: Redis
}

export const redis =
    globalForRedis.redis ?? new Redis(connString, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2000
    })

if (process.env.NODE_ENV !== "production") {
    globalForRedis.redis = redis;
}