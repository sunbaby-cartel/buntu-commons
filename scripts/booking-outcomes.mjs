export async function collectBookingCreates(requests, createdIds) {
  const outcomes = await Promise.allSettled(requests);
  const results = outcomes
    .filter((x) => x.status === "fulfilled")
    .map((x) => x.value);
  for (const r of results)
    if (r.status === 201 && typeof r.data?.id === "string")
      createdIds.add(r.data.id);
  if (outcomes.some((x) => x.status === "rejected"))
    throw Error(
      "Concurrent request failed; returned synthetic booking IDs retained for cleanup",
    );
  return results;
}
