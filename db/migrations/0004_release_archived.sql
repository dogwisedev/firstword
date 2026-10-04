-- Contacts left "active" in sequences that were deleted (archived) before deleting
-- stopped them. They were blocked from joining other sequences; this frees them.
UPDATE "enrollments" SET "status" = 'stopped', "ended_at" = now(), "end_reason" = 'Sequence deleted', "next_send_at" = NULL
WHERE "status" IN ('active', 'paused')
  AND "campaign_id" IN (SELECT "id" FROM "campaigns" WHERE "status" = 'archived');
