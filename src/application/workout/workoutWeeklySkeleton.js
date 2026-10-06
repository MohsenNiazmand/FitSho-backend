import {
  getMainExerciseCounts,
  getVolumeLevers,
  BANNED_MAINS_BY_STYLE,
  UNIVERSAL_EXEMPT_POSES,
  SPLIT_TEMPLATES,
  REPETITION_POLICY_BY_STYLE,
} from './workoutStyleConfig.js';
import { classifyImpact } from './workoutSafetyRules.js';

/**
 * Shuffles an array deterministically using provided rng function.
 */
function shuffleWithRng(array, rng = Math.random) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Helper to check whether an exercise matches a specific subTarget.
 */
function matchesSubTarget(ex, subTarget) {
  const key = (ex.key || ex.id || '').toLowerCase();
  const muscle = (ex.primaryMuscle || '').toLowerCase();
  const pattern = (ex.pattern || '').toLowerCase();

  switch (subTarget) {
    case 'leg_extension':
      return key.includes('extension') && muscle === 'legs';
    case 'leg_curl':
      return key.includes('curl') && muscle === 'legs';
    case 'traps_shrug':
      return key.includes('shrug') || (muscle === 'shoulders' && pattern === 'pull');
    case 'forearms':
      return key.includes('wrist') || key.includes('forearm') || (muscle === 'arms' && key.includes('reverse'));
    case 'abs':
    case 'abs_accessory':
      return muscle === 'core';
    case 'upper_chest':
      return muscle === 'chest' && key.includes('incline');
    case 'mid_chest':
      return muscle === 'chest' && (key.includes('bench') || key.includes('press') || key.includes('push_up')) && !key.includes('incline');
    case 'fly':
      return muscle === 'chest' && (key.includes('fly') || key.includes('crossover') || key.includes('pec_deck'));
    case 'chest_accessory':
      return muscle === 'chest';
    case 'triceps_compound':
      return muscle === 'arms' && (key.includes('dip') || key.includes('close_grip') || pattern === 'push');
    case 'triceps_isolation':
    case 'triceps_accessory':
      return muscle === 'arms' && (key.includes('pushdown') || key.includes('extension') || key.includes('kickback'));
    case 'biceps':
    case 'biceps_variation':
    case 'biceps_accessory':
      return muscle === 'arms' && key.includes('curl') && !key.includes('leg');
    case 'vertical_pull':
      return muscle === 'back' && (key.includes('lat') || key.includes('pull_up') || key.includes('chin_up') || pattern === 'pull');
    case 'horizontal_row':
      return muscle === 'back' && (key.includes('row') || key.includes('cable_row'));
    case 'lower_back':
      return (muscle === 'back' || muscle === 'glutes') && (key.includes('hyperextension') || key.includes('deadlift') || key.includes('good_morning') || pattern === 'hinge');
    case 'rear_delt_row':
    case 'rear_delt':
      return (muscle === 'shoulders' || muscle === 'back') && (key.includes('rear') || key.includes('face_pull') || key.includes('reverse_fly'));
    case 'back_accessory':
      return muscle === 'back';
    case 'quads_compound':
      return muscle === 'legs' && (key.includes('squat') || key.includes('press') || key.includes('hack'));
    case 'quads_lunge':
      return muscle === 'legs' && key.includes('lunge');
    case 'hamstrings_hinge':
      return (muscle === 'glutes' || muscle === 'legs') && (key.includes('romanian') || key.includes('deadlift') || key.includes('good_morning') || pattern === 'hinge');
    case 'calves':
    case 'calves_variation':
      return muscle === 'calves' || key.includes('calf');
    case 'overhead_press':
      return muscle === 'shoulders' && (key.includes('overhead') || key.includes('press') || key.includes('military'));
    case 'lateral_raise':
      return muscle === 'shoulders' && (key.includes('lateral') || key.includes('side'));
    default:
      return true;
  }
}

/**
 * Builds the deterministic weekly workout skeleton with candidate shortlists.
 */
export function buildWeeklyWorkoutSkeleton({
  profile = {},
  allowedExercises = [],
  durationMin,
  rng = Math.random,
} = {}) {
  const disciplines = Array.isArray(profile.disciplines) && profile.disciplines.length > 0
    ? profile.disciplines
    : ['bodybuilding'];

  const primaryDiscipline = disciplines[0];
  const primaryStyle = (profile.styles && profile.styles[primaryDiscipline])
    ? profile.styles[primaryDiscipline]
    : primaryDiscipline;

  const daysPerWeek = Number(profile.daysPerWeek) || 3;
  const targetMinutes = Number(durationMin || profile.sessionMinutes || 60);
  const exerciseCounts = getMainExerciseCounts(targetMinutes);
  const volumeLevers = getVolumeLevers(targetMinutes, primaryStyle);

  // Determine banned mains for the primary style
  const bannedMains = new Set(BANNED_MAINS_BY_STYLE[primaryStyle] || []);

  // Check caution mode from profile / allowedExercises
  const isCautionMode = allowedExercises.cautionMode ?? false;

  // Track exercise appearances across the week
  const exerciseUseCount = new Map(); // id -> count
  const sessionMainSets = []; // array of Sets of ids per session

  // Determine session plan based on disciplines / templates
  const sessions = [];

  const isMultiDiscipline = disciplines.length > 1;
  const hasYoga = disciplines.includes('yoga_basic') || primaryStyle === 'yoga_basic';
  const hasHIIT = disciplines.includes('hiit') || primaryStyle === 'hiit';
  const hasKneeCare = disciplines.includes('knee_care') || primaryStyle === 'knee_care';
  const hasLISS = disciplines.includes('liss') || primaryStyle === 'liss';

  // 1. Resolve session templates / themes
  const themeOccurrences = {};
  for (let sIdx = 0; sIdx < daysPerWeek; sIdx++) {
    const sessionNum = sIdx + 1;
    let sessionTheme = primaryStyle;
    let titleSeed = `جلسه ${sessionNum}`;
    let templateSlots = [];

    if (isMultiDiscipline) {
      // Dual discipline theme alternation
      const d1 = disciplines[0];
      const d2 = disciplines[1];
      const s1 = profile.styles?.[d1] || d1;
      const s2 = profile.styles?.[d2] || d2;
      const isD1 = sIdx % 2 === 0;
      sessionTheme = isD1 ? s1 : s2;

      themeOccurrences[sessionTheme] = (themeOccurrences[sessionTheme] || 0) + 1;
      const occurrenceIdx = themeOccurrences[sessionTheme] - 1;

      if (sessionTheme === 'hiit') {
        const hiitSeeds = [
          'HIIT بالاتنه و مرکز بدن',
          'HIIT کل بدن چربی‌سوزی',
          'HIIT تاباتا و استقامت قلبی',
          'HIIT اینتروال هوازی',
        ];
        titleSeed = hiitSeeds[occurrenceIdx % hiitSeeds.length];
      } else if (sessionTheme === 'knee_care') {
        const kneeSeeds = [
          'مراقبت زانو، ثبات و تعادل',
          'مراقبت زانو و تقویت چهارسر',
          'مراقبت زانو و بازتوانی مفصل',
        ];
        titleSeed = kneeSeeds[occurrenceIdx % kneeSeeds.length];
      } else if (sessionTheme === 'liss') {
        titleSeed = 'کاردیو یکنواخت (LISS) و هوازی مداوم';
      } else if (sessionTheme === 'yoga_basic') {
        const yogaSeeds = ['یوگا تعادلی و رهاسازی عضلانی', 'یوگا کششی و آرامش‌بخش'];
        titleSeed = yogaSeeds[occurrenceIdx % yogaSeeds.length];
      }
    } else if (SPLIT_TEMPLATES[primaryStyle]) {
      const templatesByDay = SPLIT_TEMPLATES[primaryStyle];
      const availableDays = Object.keys(templatesByDay).map(Number).sort((a, b) => b - a);
      const matchedDays = availableDays.find((d) => d <= daysPerWeek) || availableDays[availableDays.length - 1];
      const templateList = templatesByDay[matchedDays] || [];
      const sessionTemplate = templateList[sIdx % templateList.length];

      if (sessionTemplate) {
        titleSeed = sessionTemplate.titleSeed;
        sessionTheme = sessionTemplate.theme;
        templateSlots = [
          ...(sessionTemplate.requiredSlots || []),
          ...(sessionTemplate.extraSlots || []),
        ];
      }
    } else {
      titleSeed = `جلسه ${sessionNum} (${primaryStyle})`;
    }

    // 2. Build slots for this session
    // Main slots count
    const numMains = Math.min(
      Math.max(exerciseCounts.min, templateSlots.length || exerciseCounts.target),
      exerciseCounts.max
    );

    const mainSlots = [];
    const usedInThisSession = new Set();

    // Fill slots from template or generate generic slots for the style
    for (let slotIdx = 0; slotIdx < numMains; slotIdx++) {
      const slotSpec = templateSlots[slotIdx] || null;
      const targetMuscle = slotSpec?.muscle || null;
      const targetPattern = slotSpec?.pattern || null;
      const targetSubTarget = slotSpec?.subTarget || null;

      // Filter candidates from allowedExercises
      const candidates = allowedExercises.filter((ex) => {
        // Must not be a warmup or cooldown category for mains
        if (ex.category === 'mobility' || ex.category === 'flexibility') {
          return false;
        }

        // Banned mains check
        if (bannedMains.has(ex.id)) {
          return false;
        }

        // Caution mode check: no high-impact
        if (isCautionMode && classifyImpact(ex) === 'high') {
          return false;
        }

        // Style specific category checks
        if (sessionTheme === 'hiit') {
          if (['brisk_walking', 'nordic_walking', 'stationary_cycling_rom'].includes(ex.id)) {
            return false;
          }
        }
        if (sessionTheme === 'liss') {
          if (ex.id === 'stationary_cycling_rom') return false;
        }

        // Already used in this session?
        if (usedInThisSession.has(ex.id)) {
          return false;
        }

        // Repetition policy across sessions
        const prevUses = exerciseUseCount.get(ex.id) || 0;
        const repPolicy = REPETITION_POLICY_BY_STYLE[primaryStyle] || 'single_occurrence';

        if (repPolicy === 'single_occurrence') {
          if (prevUses >= 1) return false;
        } else if (repPolicy === 'distinct_poses') {
          if (prevUses >= 1 && !UNIVERSAL_EXEMPT_POSES.has(ex.id)) {
            return false;
          }
        } else if (repPolicy === 'circuit_variation_40_pct') {
          // Max 3 appearances in week
          if (prevUses >= 3) return false;
        }

        // Match muscle & pattern & subTarget if slot specifies them
        if (targetSubTarget) {
          if (!matchesSubTarget(ex, targetSubTarget)) {
            return false;
          }
        } else if (targetMuscle) {
          if (ex.primaryMuscle !== targetMuscle) {
            return false;
          }
          if (targetPattern && ex.pattern && ex.pattern !== targetPattern) {
            // Soft pattern match
          }
        }

        return true;
      });

      // If no candidates found with strict subTarget, relax subTarget and match by muscle
      let pool = candidates;
      if (pool.length === 0 && targetMuscle) {
        pool = allowedExercises.filter((ex) => {
          if (ex.category === 'mobility' || ex.category === 'flexibility') return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          if (usedInThisSession.has(ex.id)) return false;
          return ex.primaryMuscle === targetMuscle;
        });
      }

      // If still empty, fall back to any unused main from allowedExercises
      if (pool.length === 0) {
        pool = allowedExercises.filter((ex) => {
          if (ex.category === 'mobility' || ex.category === 'flexibility') return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          return !usedInThisSession.has(ex.id);
        });
      }

      // Shuffle and take top 3-5 candidates
      const shuffled = shuffleWithRng(pool, rng);
      const chosenCandidates = shuffled.slice(0, 5).map((e) => e.id);

      // Record first candidate as selected for repetition tracking
      const selectedId = chosenCandidates[0] || pool[0]?.id;
      if (selectedId) {
        usedInThisSession.add(selectedId);
        exerciseUseCount.set(selectedId, (exerciseUseCount.get(selectedId) || 0) + 1);
      }

      mainSlots.push({
        role: 'main',
        muscle: targetMuscle || pool[0]?.primaryMuscle || 'full_body',
        pattern: targetPattern || pool[0]?.pattern || 'compound',
        subTarget: targetSubTarget || undefined,
        candidates: chosenCandidates.length > 0 ? chosenCandidates : (pool[0] ? [pool[0].id] : []),
        sets: volumeLevers.sets,
        restSec: volumeLevers.restSec,
      });
    }

    sessionMainSets.push(usedInThisSession);

    // Warm-up slots (2-3)
    const warmupPool = allowedExercises.filter((e) => e.category === 'mobility');
    const shuffledWarmup = shuffleWithRng(warmupPool, rng);
    const warmupSlots = [
      {
        role: 'warmup',
        candidates: shuffledWarmup.slice(0, 3).map((e) => e.id),
      },
      {
        role: 'warmup',
        candidates: shuffledWarmup.slice(3, 6).map((e) => e.id),
      },
    ];

    // Cool-down slots (1-3)
    const cooldownPool = allowedExercises.filter((e) => e.category === 'flexibility');
    const shuffledCooldown = shuffleWithRng(cooldownPool, rng);
    const cooldownSlots = [
      {
        role: 'cooldown',
        candidates: shuffledCooldown.slice(0, 3).map((e) => e.id),
      },
      {
        role: 'cooldown',
        candidates: shuffledCooldown.slice(3, 6).map((e) => e.id),
      },
    ];

    sessions.push({
      sessionId: `session_${sessionNum}`,
      sessionNumber: sessionNum,
      titleSeed,
      theme: sessionTheme,
      targetMinutes,
      slots: {
        warmup: warmupSlots,
        main: mainSlots,
        cooldown: cooldownSlots,
      },
    });
  }

  return {
    primaryStyle,
    daysPerWeek,
    targetMinutes,
    isCautionMode,
    sessions,
  };
}

/**
 * Formats the skeleton into structured Persian text for the AI prompt.
 */
export function formatWeeklyWorkoutSkeletonForPrompt(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.sessions)) {
    return '';
  }

  const lines = [
    '### اسکلت ساختاری و کاندیدهای تمرین (الزام اکید)',
    'برنامه تمرینی هفتگی باید دقیقا بر اساس چارچوب جلسات زیر تدوین شود. برای هر جایگاه تمرین، حرکت اصلی را حتما از کاندیدهای مشخص‌شده انتخاب کنید:',
    '',
  ];

  for (const session of skeleton.sessions) {
    lines.push(`#### جلسه ${session.sessionNumber}: ${session.titleSeed} (زمان هدف: ${session.targetMinutes} دقیقه)`);
    lines.push('حرکات اصلی (Main Workouts):');

    session.slots.main.forEach((slot, idx) => {
      const candidatesStr = slot.candidates.join('، ');
      const muscleStr = slot.muscle ? `عضله: ${slot.muscle}` : '';
      const subTargetStr = slot.subTarget ? ` - جایگاه: ${slot.subTarget}` : '';
      lines.push(`  ${idx + 1}. [${muscleStr}${subTargetStr}] کاندیدهای مجاز: [${candidatesStr}] (پیشنهاد ست: ${slot.sets})`);
    });

    lines.push('');
  }

  return lines.join('\n');
}
