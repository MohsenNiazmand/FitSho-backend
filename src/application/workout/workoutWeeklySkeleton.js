import {
  getMainExerciseCounts,
  getVolumeLevers,
  BANNED_MAINS_BY_STYLE,
  UNIVERSAL_EXEMPT_POSES,
  SPLIT_TEMPLATES,
  REPETITION_POLICY_BY_STYLE,
  STYLE_KIND,
} from './workoutStyleConfig.js';
import { buildNonGymMainSlots, createWeekState } from './workoutNonGymTemplates.js';
import { STYLES } from './workoutOptionsConfig.js';
import { classifyImpact } from './workoutSafetyRules.js';

export const STYLE_TITLE_SEEDS = {
  hiit: [
    'HIIT بالاتنه و مرکز بدن',
    'HIIT کل بدن چربی‌سوزی',
    'HIIT تاباتا و استقامت قلبی',
    'HIIT اینتروال هوازی',
  ],
  knee_care: [
    'مراقبت زانو، ثبات و تعادل',
    'مراقبت زانو و تقویت چهارسر',
    'مراقبت زانو و بازتوانی مفصل',
  ],
  liss: [
    'کاردیو یکنواخت (LISS) و هوازی مداوم',
    'کاردیو ریکاوری و تنفسی کم‌فشار',
    'هوازی تداومی و چربی‌سوزی پایه',
  ],
  yoga_basic: [
    'یوگا تعادلی و رهاسازی عضلانی',
    'یوگا کششی و آرامش‌بخش',
    'یوگا انعطاف‌پذیری و تمرکز تنفسی',
  ],
  pilates_basic: [
    'پیلاتس و ثبات مرکزی بدن',
    'پیلاتس، کنترل حرکتی و عضلات عمقی',
    'پیلاتس قدرتی و هماهنگی عصب-عضله',
  ],
  stretching: [
    'کشش عمومی و افزایش دامنه حرکتی',
    'کشش ایستا و پویای مفاصل',
    'رهاسازی جامع عضلات و کاهش فشردگی',
  ],
  mobility: [
    'موبیلیتی مفاصل و پویایی حرکتی',
    'تحرک‌پذیری ستون فقرات و کمربند لگنی',
    'پویایی زنجیره حرکتی بدن',
  ],
  circuit: [
    'تمرین دایره‌ای فول‌بادی و استقامت',
    'تمرین دایره‌ای چربی‌سوزی و توان',
    'تمرین دایره‌ای میان‌تنه و بالاتنه',
  ],
  functional: [
    'فانکشنال تعادلی و ثبات مفصلی',
    'فانکشنال الگوهای حرکتی پایه',
    'فانکشنال قدرتی و چابکی',
  ],
  bodyweight: [
    'کالیستنیکس بالاتنه و کنترل بدن',
    'کالیستنیکس پایین‌تنه و جهشی',
    'کالیستنیکس فول‌بادی و مرکز بدن',
  ],
  cross_training: [
    'کراس ترینینگ قدرتی و توانی',
    'کراس ترینینگ استقامتی و میان‌تنه',
    'کراس ترینینگ هوازی و متابولیک',
  ],
  low_back_disc: [
    'مراقبت دیسک کمر، ثبات ستون فقرات',
    'تقویت زنجیره خلفی و رهایی دیسک',
    'کاهش فشار کمر و کنترل لگن',
  ],
  shoulder_care: [
    'ثبات شانه و روتاتور کاف',
    'تقویت کتف و تحرک‌پذیری کمربند شانه‌ای',
    'بازتوانی مفصل شانه و پاسچر فوقانی',
  ],
  neck_posture: [
    'اصلاح پاسچر گردن و شانه',
    'تقویت عضلات عمقی گردن و رهاسازی ذوزنقه',
  ],
  kyphosis_lordosis: [
    'اصلاح قوز پشتی و گودی کمر',
    'تقویت پشت و تثبیت انحنای ستون فقرات',
  ],
  flat_feet: [
    'تقویت قوس کف پا و مچ پا',
    'ثبات زانو و زنجیره حرکتی تحتانی',
  ],
  walking_progression: [
    'پیاده‌روی پیشرونده و فعال‌سازی هوازی',
    'پیاده‌روی هوازی مداوم و تنفسی',
  ],
  couch_to_5k: [
    'آمادگی دویدن، گام‌های تناوبی',
    'دویدن اینتروال ۵ کیلومتر',
  ],
  interval_cardio: [
    'کاردیو اینتروال سرعتی',
    'کاردیو استقامتی و تنفسی',
  ],
};

function getTitleSeedForStyle(style, occurrenceIdx = 0, sessionNum = 1) {
  const seeds = STYLE_TITLE_SEEDS[style];
  if (seeds && seeds.length > 0) {
    return seeds[occurrenceIdx % seeds.length];
  }
  const styleObj = STYLES.find((s) => s.id === style);
  if (styleObj?.label) {
    return `${styleObj.label} - بخش ${occurrenceIdx + 1}`;
  }
  return `جلسه ${sessionNum}`;
}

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

const BODY_REGION_MUSCLES = [
  ['chest', 'back', 'shoulders', 'arms'],
  ['legs', 'glutes', 'calves'],
  ['core'],
];

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function toFaDigits(n) {
  return String(n).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

/**
 * Strength 5x5: a few heavy lifts at 5 sets x 5 reps with long rests plus one accessory.
 * The number of lifts follows the time budget (a 5x5 lift takes ~15 minutes with 150 s rests),
 * otherwise generic counts overshoot the session budget.
 */
function buildStrengthFiveByFiveTemplate(occurrenceIdx, targetMinutes) {
  const isA = occurrenceIdx % 2 === 0;
  const lifts = Math.min(4, Math.max(2, Math.floor((targetMinutes - 12) / 15.6)));
  const liftPool = isA
    ? [
        { muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
        { muscle: 'chest', pattern: 'push', subTarget: 'mid_chest' },
        { muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row' },
        { muscle: 'back', pattern: 'pull', subTarget: 'vertical_pull' },
      ]
    : [
        { muscle: 'legs', pattern: 'squat', subTarget: 'quads_compound' },
        { muscle: 'shoulders', pattern: 'push', subTarget: 'overhead_press' },
        { muscle: 'glutes', pattern: 'hinge', subTarget: 'hamstrings_hinge' },
        { muscle: 'back', pattern: 'pull', subTarget: 'horizontal_row' },
      ];
  // 150 s rests only fit when the budget is large; a 60-minute 5x5 session uses 120 s to stay within the budget.
  const liftRest = targetMinutes >= 75 ? 150 : 120;
  const slots = liftPool.slice(0, lifts).map((slot) => ({ role: 'main', ...slot, sets: 5, reps: '5', restSec: liftRest }));
  if (targetMinutes >= 45) {
    slots.push({ role: 'main', muscle: 'core', pattern: 'core', subTarget: 'abs', sets: 3, reps: '12-15', restSec: 60 });
  }
  return {
    titleSeed: isA ? 'قدرت ۵×۵ - الگوی A (اسکوات، پرس سینه، پارویی)' : 'قدرت ۵×۵ - الگوی B (اسکوات، پرس سرشانه، ددلیفت)',
    theme: isA ? 'strength_5x5_a' : 'strength_5x5_b',
    slots,
    fixedCount: true,
  };
}

/**
 * Resolves the gym split template for one session of a style (works for single and multi discipline plans).
 */
function resolveGymTemplate(style, daysForStyle, occurrenceIdx, targetMinutes) {
  if (style === 'strength_5x5') return buildStrengthFiveByFiveTemplate(occurrenceIdx, targetMinutes);
  const templatesByDay = SPLIT_TEMPLATES[style];
  if (!templatesByDay) return null;
  const availableDays = Object.keys(templatesByDay).map(Number).sort((a, b) => b - a);
  const matchedDays = availableDays.find((d) => d <= daysForStyle) || availableDays[availableDays.length - 1];
  const templateList = templatesByDay[matchedDays] || [];
  const template = templateList[occurrenceIdx % templateList.length];
  if (!template) return null;
  return {
    titleSeed: template.titleSeed,
    theme: template.theme,
    slots: [...(template.requiredSlots || []), ...(template.extraSlots || [])],
    fixedCount: false,
  };
}

/**
 * Builds the deterministic weekly workout skeleton with candidate shortlists.
 * Supports both signatures:
 *   buildWeeklyWorkoutSkeleton({ profile, allowedExercises, durationMin, rng })
 *   buildWeeklyWorkoutSkeleton(profile, allowedExercises, durationMin, rng)
 */
export function buildWeeklyWorkoutSkeleton(arg1 = {}, arg2, arg3, arg4) {
  let profile = {};
  let allowedExercises = [];
  let durationMin;
  let rng = Math.random;

  if (arg1 && typeof arg1 === 'object' && ('profile' in arg1 || 'allowedExercises' in arg1)) {
    profile = arg1.profile || {};
    allowedExercises = Array.isArray(arg1.allowedExercises) ? arg1.allowedExercises : [];
    durationMin = arg1.durationMin ?? profile.sessionMinutes;
    rng = typeof arg1.rng === 'function' ? arg1.rng : Math.random;
  } else {
    profile = arg1 || {};
    allowedExercises = Array.isArray(arg2) ? arg2 : [];
    durationMin = arg3 ?? profile.sessionMinutes;
    rng = typeof arg4 === 'function' ? arg4 : Math.random;
  }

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
  const weekState = createWeekState(); // cardio modalities / yoga pose usage across the week
  const sessionMainSets = []; // array of Sets of ids per session

  // Determine session plan based on disciplines / templates
  const sessions = [];

  const isMultiDiscipline = disciplines.length > 1;

  // 1. Resolve session templates / themes
  const themeOccurrences = {};
  const titleCounts = new Map();
  for (let sIdx = 0; sIdx < daysPerWeek; sIdx++) {
    const sessionNum = sIdx + 1;
    let sessionTheme = primaryStyle;
    let sessionStyle = primaryStyle;
    let sessionDiscipline = primaryDiscipline;
    let titleSeed = `جلسه ${sessionNum}`;
    let templateSlots = [];
    let fixedSlotCount = false;

    if (isMultiDiscipline) {
      // Dual discipline theme alternation (first discipline gets the extra session when days are odd)
      const d1 = disciplines[0];
      const d2 = disciplines[1];
      const s1 = profile.styles?.[d1] || d1;
      const s2 = profile.styles?.[d2] || d2;
      const isD1 = sIdx % 2 === 0;
      sessionStyle = isD1 ? s1 : s2;
      sessionTheme = sessionStyle;
      sessionDiscipline = isD1 ? d1 : d2;

      themeOccurrences[sessionStyle] = (themeOccurrences[sessionStyle] || 0) + 1;
      const occurrenceIdx = themeOccurrences[sessionStyle] - 1;
      const daysForStyle = isD1 ? Math.ceil(daysPerWeek / 2) : Math.floor(daysPerWeek / 2);

      // Gym styles keep their real split (push/pull/legs, bro split, upper/lower...) inside multi-discipline plans.
      const gymTemplate = resolveGymTemplate(sessionStyle, daysForStyle, occurrenceIdx, targetMinutes);
      if (gymTemplate) {
        titleSeed = gymTemplate.titleSeed;
        sessionTheme = gymTemplate.theme;
        templateSlots = gymTemplate.slots;
        fixedSlotCount = gymTemplate.fixedCount;
      } else {
        titleSeed = getTitleSeedForStyle(sessionStyle, occurrenceIdx, sessionNum);
      }
    } else if (SPLIT_TEMPLATES[primaryStyle] || primaryStyle === 'strength_5x5') {
      const gymTemplate = resolveGymTemplate(primaryStyle, daysPerWeek, sIdx, targetMinutes);
      if (gymTemplate) {
        titleSeed = gymTemplate.titleSeed;
        sessionTheme = gymTemplate.theme;
        templateSlots = gymTemplate.slots;
        fixedSlotCount = gymTemplate.fixedCount;
      }
    } else {
      themeOccurrences[sessionTheme] = (themeOccurrences[sessionTheme] || 0) + 1;
      const occurrenceIdx = themeOccurrences[sessionTheme] - 1;
      titleSeed = getTitleSeedForStyle(sessionTheme, occurrenceIdx, sessionNum);
    }

    // Titles must be unique inside the week (short seed lists would otherwise repeat).
    const usedTitleCount = titleCounts.get(titleSeed) || 0;
    titleCounts.set(titleSeed, usedTitleCount + 1);
    if (usedTitleCount > 0) titleSeed = `${titleSeed} (${toFaDigits(usedTitleCount + 1)})`;

    // 2. Build slots for this session
    // Main slots count bounded by target duration
    const numMains = fixedSlotCount && templateSlots.length > 0 ? templateSlots.length : Math.min(
      Math.max(
        exerciseCounts.min,
        templateSlots.length > 0
          ? Math.min(exerciseCounts.target, templateSlots.length)
          : exerciseCounts.target
      ),
      exerciseCounts.max
    );

    let mainSlots = [];
    const usedInThisSession = new Set();

    const isMobilityFlexibilityFocused = [
      'flexibility',
      'stretching',
      'yoga_basic',
      'pilates_basic',
      'mobility',
      'corrective',
      'posture_correction',
      'neck_posture',
      'knee_care',
      'low_back_disc',
      'shoulder_care',
      'kyphosis_lordosis',
      'flat_feet',
    ].includes(sessionTheme);

    // Multi-discipline exercise pool: prefer exercises matching sessionDiscipline if available
    const disciplineExercises = (isMultiDiscipline && sessionDiscipline)
      ? allowedExercises.filter((e) => (e.disciplines || []).includes(sessionDiscipline))
      : allowedExercises;
    const sessionExerciseSource = disciplineExercises.length >= 6 ? disciplineExercises : allowedExercises;

    // Non-gym styles (cardio block, pose flow, corrective region, circuit) use dedicated templates (W6).
    const sessionKind = STYLE_KIND[sessionTheme] || null;
    if (sessionKind) {
      const built = buildNonGymMainSlots({
        kind: sessionKind,
        theme: sessionTheme,
        allowedExercises,
        targetMinutes,
        level: profile.level,
        isCautionMode,
        exerciseUseCount,
        occurrenceIdx: themeOccurrences[sessionTheme] ? themeOccurrences[sessionTheme] - 1 : sIdx,
        weekState,
        rng,
      });
      mainSlots = built.mainSlots;
      built.usedIds.forEach((id) => {
        usedInThisSession.add(id);
        exerciseUseCount.set(id, (exerciseUseCount.get(id) || 0) + 1);
      });
    }

    // Fill slots from template or generate generic slots for the style
    if (mainSlots.length === 0) {
    for (let slotIdx = 0; slotIdx < numMains; slotIdx++) {
      const slotSpec = templateSlots[slotIdx] || null;
      const targetMuscle = slotSpec?.muscle || null;
      const targetPattern = slotSpec?.pattern || null;
      const targetSubTarget = slotSpec?.subTarget || null;

      // Filter candidates from sessionExerciseSource
      const candidates = sessionExerciseSource.filter((ex) => {
        // Must not be a warmup or cooldown category for mains unless mobility/flexibility focused
        if (!isMobilityFlexibilityFocused) {
          if (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'warmup' || ex.category === 'cooldown') {
            return false;
          }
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
        pool = sessionExerciseSource.filter((ex) => {
          if (!isMobilityFlexibilityFocused && (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'warmup' || ex.category === 'cooldown')) return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          if (usedInThisSession.has(ex.id)) return false;
          return ex.primaryMuscle === targetMuscle;
        });
      }

      // If still empty, stay inside the same body region (upper / lower / core) instead of drawing a random exercise
      // (e.g. injury filters removed every chest press: a hip thrust must not appear on an upper-body day).
      if (pool.length === 0 && targetMuscle) {
        const family = BODY_REGION_MUSCLES.find((group) => group.includes(targetMuscle)) || [targetMuscle];
        pool = sessionExerciseSource.filter((ex) => {
          if (!isMobilityFlexibilityFocused && (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'warmup' || ex.category === 'cooldown')) return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          if (usedInThisSession.has(ex.id)) return false;
          return family.includes(ex.primaryMuscle);
        });
      }

      // A muscle-specific slot with nothing suitable is dropped (the fallback completion fills time if needed).
      if (pool.length === 0 && targetMuscle) continue;

      // If still empty, fall back to any unused main from sessionExerciseSource
      if (pool.length === 0) {
        pool = sessionExerciseSource.filter((ex) => {
          if (!isMobilityFlexibilityFocused && (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'warmup' || ex.category === 'cooldown')) return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          return !usedInThisSession.has(ex.id);
        });
      }

      // If still empty, fall back to allowedExercises pool
      if (pool.length === 0) {
        pool = allowedExercises.filter((ex) => {
          if (!isMobilityFlexibilityFocused && (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'warmup' || ex.category === 'cooldown')) return false;
          if (bannedMains.has(ex.id)) return false;
          if (isCautionMode && classifyImpact(ex) === 'high') return false;
          return true;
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

      const candidatesList = chosenCandidates.length > 0 ? chosenCandidates : (pool[0] ? [pool[0].id] : []);
      const candidateObjects = candidatesList.map((id) => allowedExercises.find((x) => x.id === id || x.key === id)).filter(Boolean);

      const hasSubTargetMatch = targetSubTarget && candidateObjects.some((e) => matchesSubTarget(e, targetSubTarget));
      const resolvedSubTarget = hasSubTargetMatch ? targetSubTarget : undefined;

      const hasMuscleMatch = targetMuscle && candidateObjects.some((e) => e.primaryMuscle === targetMuscle || (targetMuscle === 'legs' && e.primaryMuscle === 'glutes'));
      const resolvedMuscle = hasMuscleMatch ? targetMuscle : (candidateObjects[0]?.primaryMuscle || pool[0]?.primaryMuscle || 'full_body');

      mainSlots.push({
        role: 'main',
        muscle: resolvedMuscle,
        pattern: targetPattern || pool[0]?.pattern || 'compound',
        subTarget: resolvedSubTarget,
        candidates: candidatesList,
        sets: slotSpec?.sets ?? volumeLevers.sets,
        restSec: slotSpec?.restSec ?? volumeLevers.restSec,
        ...(slotSpec?.reps ? { reps: slotSpec.reps } : {}),
      });
    }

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
      style: sessionStyle,
      kind: sessionKind && mainSlots[0]?.kind ? sessionKind : null,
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
    relaxedPoseReuse: weekState.relaxedPoseReuse,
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

    const kindNote = {
      cardio_block: 'این یک جلسه کاردیوی تداومی است: حرکت اصلی اول باید یک بلوک ممتد باشد (sets=1، durationSec بلند، restSec=0). حرکات کمکی فقط کم‌شدت و تثبیتی باشند.',
      pose: 'این یک جلسه جریان یوگا/کششی است: حالت‌ها را به ترتیب انتخاب کنید، sets=1 تا 2 و نگه‌داشتن ۴۵ تا ۹۰ ثانیه (برای حالت‌های یک‌طرفه برای هر طرف)، استراحت ۰ تا ۱۵ ثانیه. حرکت قدرتی یا بازتوانی جایگزین حالت‌ها نکنید.',
      corrective_region: 'این یک جلسه اصلاحی/بازتوانی است: فقط حرکات همان ناحیه، کم‌ضربه، با کنترل و بدون درد.',
      circuit_station: 'این یک جلسه دایره‌ای/اینتروال است: هر ایستگاه با بازه کار و استراحت مشخص و چند دور؛ پیاده‌روی حرکت اصلی نیست.',
    }[session.slots.main.find((sl) => sl.kind && sl.kind !== 'accessory')?.kind];
    if (kindNote) lines.push(kindNote);

    session.slots.main.forEach((slot, idx) => {
      const candidatesStr = slot.candidates.join('، ');
      let header;
      let suggestion = `(پیشنهاد ست: ${slot.sets})`;
      switch (slot.kind) {
        case 'cardio_block':
          if (slot.intervalWorkSec) {
            header = `[بلوک کاردیوی اینتروالی - حدود ${slot.blockMinutes} دقیقه]`;
            suggestion = `(sets=${slot.sets}، durationSec=${slot.intervalWorkSec} ثانیه کار/دویدن، restSec=${slot.intervalEasySec} ثانیه ریکاوری فعال/راه رفتن)`;
          } else {
            header = `[بلوک کاردیوی ممتد - حدود ${slot.blockMinutes} دقیقه]`;
            suggestion = `(sets=1، durationSec=${slot.durationSec}، restSec=0)`;
          }
          break;
        case 'accessory':
          header = `[حرکت کمکی کم‌شدت - ${slot.muscle}]`;
          break;
        case 'pose':
          header = `[وضعیت ${slot.phaseLabel}]`;
          suggestion = slot.reps
            ? `(پیشنهاد: ${slot.sets} ست × ${slot.reps} تکرار، استراحت ${slot.restSec} ثانیه)`
            : `(پیشنهاد: ${slot.sets} ست × ${slot.durationSec} ثانیه، استراحت ${slot.restSec} ثانیه)`;
          break;
        case 'corrective_region':
          header = `[ناحیه اصلاحی: ${slot.regionLabel}]`;
          break;
        case 'circuit_station':
          header = `[ایستگاه: ${slot.stationLabel}]`;
          suggestion = `(پیشنهاد: ${slot.sets} دور × ${slot.durationSec} ثانیه کار، ${slot.restSec} ثانیه استراحت)`;
          break;
        default: {
          const muscleStr = slot.muscle ? `عضله: ${slot.muscle}` : '';
          const subTargetStr = slot.subTarget ? ` - جایگاه: ${slot.subTarget}` : '';
          header = `[${muscleStr}${subTargetStr}]`;
          if (slot.reps) suggestion = `(پیشنهاد: ${slot.sets} ست × ${slot.reps} تکرار، استراحت ${slot.restSec} ثانیه)`;
        }
      }
      lines.push(`  ${idx + 1}. ${header} کاندیدهای مجاز: [${candidatesStr}] ${suggestion}`);
    });

    lines.push('');
  }

  return lines.join('\n');
}
