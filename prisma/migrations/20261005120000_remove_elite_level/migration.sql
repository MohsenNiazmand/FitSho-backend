-- 1. Exercise.levels: elite -> advanced, de-duplicated, order preserved (beginner < intermediate < advanced)
UPDATE "Exercise"
SET levels = ARRAY(
  SELECT lv FROM (
    SELECT DISTINCT CASE WHEN l = 'elite' THEN 'advanced' ELSE l END AS lv
    FROM unnest(levels) AS l
  ) s
  ORDER BY CASE lv WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2 WHEN 'advanced' THEN 3 ELSE 4 END
)
WHERE 'elite' = ANY(levels);

-- 2. WorkoutProfile.level
UPDATE "WorkoutProfile" SET level = 'advanced' WHERE level = 'elite';

-- 3. WorkoutPlan snapshot
UPDATE "WorkoutPlan"
SET "profileSnapshot" = jsonb_set("profileSnapshot"::jsonb, '{level}', '"advanced"')
WHERE "profileSnapshot"->>'level' = 'elite';

-- 4. Metadata row + version bump
DELETE FROM "AppMetadataItem" WHERE type = 'difficulty_level' AND key = 'elite';
UPDATE "AppMetadataVersion" SET version = version + 1;
