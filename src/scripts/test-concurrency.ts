import { db } from "@/db";
import { seats, showtimes } from "@/db/schema";
import { getShowtimeSeatSnapshot, holdSeats, releaseSeats } from "@/lib/seat-holds";
import { redis } from "@/redis";
import assert from "node:assert/strict";

async function runConcurrencyTest() {
    const [showtime] = await db.select().from(showtimes).limit(1);
    assert(showtime, "No showtime found. Run the seed script first.");

    const allSeats = await db.select().from(seats);
    assert(allSeats.length >= 2, "Need at least 2 seats seeded.");

    const targetSeatIds = [allSeats[0].id, allSeats[1].id];
    const allSeatIds = allSeats.map((s) => s.id);

    await redis.del(
        `booked:{${showtime.id}}`,
        ...allSeatIds.map((id) => `hold:{${showtime.id}}:${id}`)
    );

    const N = 25;
    console.log(`Racing ${N} concurrent users for seats:`, targetSeatIds);

    let releaseBarrier!: () => void;
    const barrier = new Promise<void>((resolve) => {
        releaseBarrier = resolve;
    });

    const contenders = Array.from({ length: N }, (_, idx) => {
        const userId = `user_${idx + 1}`;
        return (async () => {
            await barrier;
            const result = await holdSeats({
                showtimeId: showtime.id,
                seatIds: targetSeatIds,
                userId,
                ttlSeconds: 60,
            });
            return { userId, result };
        })();
    });

    releaseBarrier();
    const outcomes = await Promise.all(contenders);

    const winners = outcomes.filter((o) => o.result.ok);
    const losers = outcomes.filter((o) => !o.result.ok);

    console.log(`Winners (${winners.length}):`, winners.map((w) => w.userId));
    console.log(`Losers (${losers.length}):`, losers.length);

    assert.equal(winners.length, 1, `Expected 1 winner, got ${winners.length}`);
    assert.equal(losers.length, N - 1);

    for (const loser of losers) {
        assert(!loser.result.ok);
        assert.deepEqual(loser.result.takenSeats.sort(), [...targetSeatIds].sort());
    }

    const winnerId = winners[0].userId;
    const snapshot = await getShowtimeSeatSnapshot(showtime.id, allSeatIds);
    assert.equal(snapshot.heldSeats[targetSeatIds[0]]?.userId, winnerId);
    assert.equal(snapshot.heldSeats[targetSeatIds[1]]?.userId, winnerId);
    console.log("Snapshot verified:", snapshot.heldSeats);

    const unauthorizedRelease = await releaseSeats({
        showtimeId: showtime.id,
        seatIds: targetSeatIds,
        userId: "intruder_user",
    });
    assert.equal(unauthorizedRelease, 0, "Intruder should not release holds");

    const releasedCount = await releaseSeats({
        showtimeId: showtime.id,
        seatIds: targetSeatIds,
        userId: winnerId,
    });
    assert.equal(releasedCount, 2);

    const nextHold = await holdSeats({
        showtimeId: showtime.id,
        seatIds: targetSeatIds,
        userId: "next_user",
        ttlSeconds: 60,
    });
    assert.equal(nextHold.ok, true, "Seats should be available after release");

    console.log("ALL CONCURRENCY & RELEASE ASSERTIONS PASSED!");
    redis.disconnect();
    process.exit(0);
}

runConcurrencyTest().catch((err) => {
    console.error("Test failed:", err);
    redis.disconnect();
    process.exit(1);
});