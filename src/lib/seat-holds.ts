import { redis } from "@/redis";

export type HoldResult =
    | { ok: true; expiresAt: number }
    | { ok: false; takenSeats: string[] }

const holdKey = (showtimeId: string, seatId: string) => `hold:{${showtimeId}}:${seatId}`;

const bookedSetKey = (showtimeId: string) => `booked:{${showtimeId}}`;

/**
 * KEYS[1] = booked:{showtimeId} (Redis Set of permanently booked seatIds)
 * KEYS[2..N+1] = hold:{showtimeId}:{seatId}
 * ARGV[1] = userId
 * ARGV[2] = ttlSeconds
 * ARGV[3..N+2] = seatIds (matching KEYS[2..N+1])
 */
const HOLD_SEATS_LUA = `
local bookedKey = KEYS[1]
local userId = ARGV[1]
local ttl = tonumber(ARGV[2])
local taken = {}

for i = 2, #KEYS do
  local seatId = ARGV[i + 1]
  local isBooked = redis.call("SISMEMBER", bookedKey, seatId)
  if isBooked == 1 then
    table.insert(taken, seatId)
  else
    local holder = redis.call("GET", KEYS[i])
    if holder and holder ~= userId then
      table.insert(taken, seatId)
    end
  end
end

if #taken > 0 then
  return {0, taken}
end

for i = 2, #KEYS do
  redis.call("SET", KEYS[i], userId, "EX", ttl)
end

return {1, {}}
`;

/**
 * Atomically releases holds only if owned by userId.
 * KEYS[1..N] = hold:{showtimeId}:{seatId}
 * ARGV[1] = userId
 */
const RELEASE_SEATS_LUA = `
local userId = ARGV[1]
local released = 0

for i = 1, #KEYS do
  local holder = redis.call("GET", KEYS[i])
  if holder == userId then
    redis.call("DEL", KEYS[i])
    released = released + 1
  end
end

return released
`;

export async function holdSeats(params: {
    showtimeId: string;
    seatIds: string[];
    userId: string;
    ttlSeconds?: number;
}): Promise<HoldResult> {
    const { showtimeId, seatIds, userId, ttlSeconds = 300 } = params
    if (seatIds.length === 0) {
        return { ok: true, expiresAt: Date.now() }
    }

    const keys = [
        bookedSetKey(showtimeId),
        ...seatIds.map((id) => holdKey(showtimeId, id)),
    ];
    const args = [userId, String(ttlSeconds), ...seatIds];

    const raw = (await redis.eval(
        HOLD_SEATS_LUA,
        keys.length,
        ...keys,
        ...args
    )) as [number, string[]];

    if (raw[0] === 1) {
        return {
            ok: true,
            expiresAt: Date.now() + ttlSeconds * 1000,
        }
    }

    return {
        ok: false,
        takenSeats: raw[1],
    };
}

export async function releaseSeats(params: {
    showtimeId: string;
    seatIds: string[];
    userId: string;
}): Promise<number> {
    const { showtimeId, seatIds, userId } = params
    if (seatIds.length === 0) return 0;

    const keys = seatIds.map((id) => holdKey(showtimeId, id));
    const released = (await redis.eval(
        RELEASE_SEATS_LUA,
        keys.length,
        ...keys,
        userId
    )) as number;

    return released;
}

export async function getShowtimeSeatSnapshot(showtimeId: string, allSeatIds: string[]):
    Promise<{
        bookedSeatIds: string[];
        heldSeats: Record<string, { userId: string; ttlMs: number }>
    }> {
    const pipeline = redis.pipeline();
    pipeline.smembers(bookedSetKey(showtimeId));

    for (const seatId of allSeatIds) {
        const key = holdKey(showtimeId, seatId);
        pipeline.get(key);
        pipeline.pttl(key);
    }

    const results = await pipeline.exec();
    if (!results) {
        return { bookedSeatIds: [], heldSeats: {} }
    }

    const bookedSeatIds = (results[0]?.[1] as string[]) ?? [];
    const heldSeats: Record<string, { userId: string; ttlMs: number }> = {};

    allSeatIds.forEach((seatId, idx) => {
        const userId = results[1 + idx * 2]?.[1] as string | null;
        const ttlMs = results[1 + idx * 2 + 1]?.[1] as number;
        if (userId && ttlMs > 0) {
            heldSeats[seatId] = { userId, ttlMs };
        }
    })

    return { bookedSeatIds, heldSeats };
}