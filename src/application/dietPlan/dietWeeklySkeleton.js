import { WEEK_DAYS, DAY_LABELS } from './dietPlanConfig.js';
import { resolveRestrictions, findMealRestrictionViolations } from './dietRestrictions.js';
import { DISH_CATALOG, SNACK_CATALOG } from './dietDishCatalog.js';

/**
 * Deterministic weekly "skeleton" of main ingredients for lunch and dinner (carbohydrate source and
 * protein source) plus a breakfast style, built in code and handed to the AI as a binding plan.
 *
 * Why: asking the model to "vary rice/chicken/bread over the week" is ignored (rice appeared 6-7
 * days, red meat 5-6 days). Choosing the staples in code guarantees weekly variety; the AI only
 * invents the actual dishes, amounts and macros.
 */

export const SKELETON_CARBS = [
  { id: 'rice', label: 'برنج (پلو، چلو یا کته)', target: 6, max: 7, minWeekly: 6, proteins: ['chicken', 'meat', 'fish', 'legumes'] },
  { id: 'pasta', label: 'ماکارونی', target: 1, max: 2, proteins: ['chicken', 'meat'] },
  { id: 'potato', label: 'سیب‌زمینی', target: 2, max: 3, proteins: ['chicken', 'meat', 'fish', 'egg', 'legumes'] },
  { id: 'barley', label: 'جو یا بلغور (سوپ، آش یا خوراک)', target: 1, max: 2, proteins: ['chicken', 'meat', 'legumes'] },
  { id: 'bread', label: 'نان (کوکو، ساندویچ یا خوراک همراه با نان)', target: 2, max: 3, proteins: ['egg', 'legumes', 'chicken'] },
  // Only used for low-carb / keto profiles.
  { id: 'veggie', label: 'سبزیجات و سالاد فراوان (بدون نشاسته‌ی اصلی)', target: 6, max: Infinity, proteins: ['chicken', 'meat', 'fish', 'legumes', 'egg'], optional: true },
];

export const SKELETON_PROTEINS = [
  { id: 'chicken', label: 'مرغ', target: 3, max: 5 },
  { id: 'meat', label: 'گوشت قرمز (گوساله یا گوسفند)', target: 2, max: 3 },
  { id: 'fish', label: 'ماهی یا میگو', target: 2, max: 3 },
  { id: 'legumes', label: 'حبوبات (عدس، لوبیا، نخود، لپه)', target: 3, max: 4 },
  { id: 'egg', label: 'تخم‌مرغ', target: 2, max: 3 },
];

export const SKELETON_BREAKFASTS = [
  { id: 'egg_dish', label: 'املت یا غذای تخم‌مرغی (املت، نیمرو، کوکو)', target: 3, max: 3, tags: ['egg'] },
  { id: 'porridge', label: 'غلات گرم (حلیم، فرنی یا جو دوسر)', target: 2, max: 2, tags: ['dairy', 'gluten'] },
  { id: 'bread_cheese', label: 'نان، پنیر و گردو یا کره‌ی بادام‌زمینی', target: 2, max: 3, tags: ['gluten', 'dairy', 'nuts', 'peanut'] },
  { id: 'pancake', label: 'پنکیک یا اسموتی یا ساندویچ سبک', target: 2, max: 2, tags: ['egg', 'gluten', 'dairy'] },
];

const MAIN_SLOTS = ['lunch', 'dinner'];

function filterPools(profile = {}) {
  const prefs = new Set(profile.dietaryPreferences ?? []);
  const lowCarb = prefs.has('low_carb') || prefs.has('keto');
  const restrictions = resolveRestrictions(profile);
  const blockedIds = new Set(restrictions.ids);
  const removedProteins = new Set(restrictions.rules.flatMap((r) => r.removeProteins ?? []));
  // Fish and shellfish share one skeleton slot: when only one of them is forbidden the slot stays
  // with the other one (e.g. allergic to fish but not to shrimp -> shrimp).
  const fishBlocked = blockedIds.has('fish');
  const shellfishBlocked = blockedIds.has('shellfish');
  const seafoodVariant = fishBlocked !== shellfishBlocked ? (fishBlocked ? 'میگو (بدون ماهی)' : 'ماهی (بدون میگو و صدف‌داران)') : null;
  if (seafoodVariant) removedProteins.delete('fish');
  const removedCarbs = new Set(restrictions.rules.flatMap((r) => r.removeCarbs ?? []));

  let carbs = SKELETON_CARBS.filter((c) => (!c.optional || lowCarb) && !removedCarbs.has(c.id)).map((c) => ({ ...c }));
  if (lowCarb) {
    carbs = carbs.filter((c) => c.id !== 'pasta' && c.id !== 'barley');
    for (const c of carbs) {
      if (c.id === 'rice') c.max = 2;
      if (c.id === 'potato') c.max = 1;
      if (c.id === 'bread') c.max = 1;
    }
  }
  if (carbs.length === 0) carbs = [{ ...SKELETON_CARBS.find((c) => c.id === 'veggie'), proteins: SKELETON_PROTEINS.map((p) => p.id) }];

  // Pasta/bread/etc. are only valid together with the proteins that survive the restrictions.
  let proteins = SKELETON_PROTEINS.filter((p) => !removedProteins.has(p.id)).map((p) => ({
    ...p,
    ...(p.id === 'fish' && seafoodVariant ? { label: seafoodVariant, max: Math.min(p.max, 2), target: Math.min(p.target, 1) } : {}),
  }));
  if (proteins.length === 0) proteins = [{ id: 'free', label: 'پروتئین مجاز مطابق محدودیت‌های کاربر', target: 14, max: Infinity }];
  const proteinIds = new Set(proteins.map((p) => p.id));
  carbs = carbs
    .map((c) => ({ ...c, proteins: proteinIds.has('free') ? ['free'] : c.proteins.filter((id) => proteinIds.has(id)) }))
    .filter((c) => c.proteins.length > 0);
  if (carbs.length === 0) carbs = [{ id: 'veggie', label: 'سبزیجات و سالاد فراوان (بدون نشاسته‌ی اصلی)', target: 14, max: Infinity, proteins: proteins.map((p) => p.id) }];

  let breakfasts = SKELETON_BREAKFASTS.filter((b) => !(b.tags ?? []).some((t) => blockedIds.has(t))).map((b) => ({ ...b }));
  if (breakfasts.length === 0) breakfasts = [{ id: 'free', label: 'صبحانه‌ی سبک و متنوع مطابق محدودیت‌های کاربر', target: 7, max: 7 }];

  // With a tiny pool the per-item caps would be unsatisfiable; rotate without caps.
  if (proteins.length <= 2) proteins.forEach((p) => { p.max = Infinity; });
  if (carbs.length <= 2) carbs.forEach((c) => { c.max = Infinity; });
  if (breakfasts.length <= 2) breakfasts.forEach((b) => { b.max = Infinity; });

  const snacks = SNACK_CATALOG.filter((sn) => !sn.tags.some((t) => blockedIds.has(t))).map((sn) => ({ ...sn, target: 2, max: 3 }));
  const seafoodMode = fishBlocked && !shellfishBlocked ? 'shrimp' : shellfishBlocked && !fishBlocked ? 'fish' : 'both';

  return { carbs, proteins, breakfasts, snacks, seafoodMode, rules: restrictions.rules };
}

function scale(item, mealsCount, referenceMeals) {
  return Math.max(0.5, (item.target * mealsCount) / referenceMeals);
}

/**
 * Greedy selection that balances usage against per-item targets, enforcing hard caps and
 * adjacency rules. Rules are relaxed in order (adjacency, same-day, caps) when no candidate is left.
 */
function pickBest(candidates, rng) {
  let best = null;
  for (const candidate of candidates) {
    const score = candidate.score + rng() * 0.3;
    if (!best || score < best.score) best = { ...candidate, score };
  }
  return best;
}

export function buildWeeklyDietSkeleton({ profile = {}, enabledSlots = [], rng = Math.random } = {}) {
  const { carbs, proteins, breakfasts, snacks, seafoodMode, rules } = filterPools(profile);
  const SNACK_SLOTS = ['morning_snack', 'afternoon_snack'];
  const snackSlots = enabledSlots.filter((sl) => SNACK_SLOTS.includes(sl));
  const snackUse = Object.fromEntries(snacks.map((sn) => [sn.id, 0]));
  const dishUse = {};
  // Goals that rely on protein (or active users) need a protein-rich snack each day.
  const needsProteinSnacks = ['muscle_gain', 'weight_loss', 'fitness'].includes(profile.goal) || Boolean(profile.doesExercise);

  // Suggested familiar dishes for a (carb, protein) pair: restriction-safe, seafood-aware, and not
  // suggested earlier in the week while unused alternatives exist.
  const suggestDishes = (carbId, proteinId) => {
    const all = (DISH_CATALOG[`${carbId}:${proteinId}`] ?? []).filter((dish) => {
      if (dish.seafood && seafoodMode !== 'both' && dish.seafood !== seafoodMode) return false;
      return findMealRestrictionViolations({ title: dish.name }, rules).length === 0;
    });
    const fresh = all.filter((dish) => !dishUse[dish.name]);
    const pool = fresh.length >= 3 ? fresh : all;
    const picked = [];
    const remaining = [...pool];
    while (picked.length < 3 && remaining.length > 0) {
      picked.push(remaining.splice(Math.floor(rng() * remaining.length), 1)[0].name);
    }
    picked.forEach((name) => { dishUse[name] = (dishUse[name] ?? 0) + 1; });
    return picked;
  };
  const slots = enabledSlots.filter((s) => MAIN_SLOTS.includes(s));
  const hasBreakfast = enabledSlots.includes('breakfast');
  const mainMeals = slots.length * WEEK_DAYS.length;
  const referenceMeals = 14;

  const carbUse = Object.fromEntries(carbs.map((c) => [c.id, 0]));
  const proteinUse = Object.fromEntries(proteins.map((p) => [p.id, 0]));
  const breakfastUse = Object.fromEntries(breakfasts.map((b) => [b.id, 0]));
  const days = [];

  WEEK_DAYS.forEach((day, dayIndex) => {
    const entry = { day, label: DAY_LABELS[day] };
    const previousDay = dayIndex > 0 ? days[dayIndex - 1] : null;

    for (const slot of slots) {
      const sameDayOther = entry[slot === 'lunch' ? 'dinner' : 'lunch'];
      const previousSame = previousDay?.[slot];

      const buildCandidates = ({ enforceCaps, enforceSameDay, enforceAdjacent }) => {
        const result = [];
        for (const carb of carbs) {
          if (enforceCaps && carbUse[carb.id] >= carb.max) continue;
          for (const proteinId of carb.proteins) {
            const protein = proteins.find((p) => p.id === proteinId);
            if (!protein) continue;
            if (enforceCaps && proteinUse[protein.id] >= protein.max) continue;
            if (enforceSameDay && sameDayOther && ((sameDayOther.carb === carb.id && carb.id !== 'veggie') || sameDayOther.protein === protein.id)) continue;
            if (enforceAdjacent) {
              // Same slot yesterday and the immediately preceding meal (yesterday's dinner for lunch):
              // never the same protein, and never the same carb (rice is exempt: it may repeat with another protein).
              const neighbours = [previousSame, slot === 'lunch' ? previousDay?.dinner : null].filter(Boolean);
              if (neighbours.some((n) => n.protein === protein.id || (n.carb === carb.id && carb.id !== 'rice'))) continue;
            }
            // Rice (Iranian staple) gets a bonus until it reaches its weekly minimum.
            const riceBonus = carb.minWeekly && carbUse[carb.id] < (carb.minWeekly * mainMeals) / referenceMeals ? 1.5 : 0;
            const score =
              carbUse[carb.id] / scale(carb, mainMeals, referenceMeals) +
              proteinUse[protein.id] / scale(protein, mainMeals, referenceMeals) -
              riceBonus;
            result.push({ carb: carb.id, protein: protein.id, score });
          }
        }
        return result;
      };

      const attempts = [
        { enforceCaps: true, enforceSameDay: true, enforceAdjacent: true },
        { enforceCaps: true, enforceSameDay: true, enforceAdjacent: false },
        { enforceCaps: true, enforceSameDay: false, enforceAdjacent: false },
        { enforceCaps: false, enforceSameDay: false, enforceAdjacent: false },
      ];
      let chosen = null;
      for (const rules of attempts) {
        const candidates = buildCandidates(rules);
        if (candidates.length > 0) {
          chosen = pickBest(candidates, rng);
          break;
        }
      }
      if (!chosen) {
        // Pools cannot form any compatible pair (extreme dietary combination): fall back to free choice.
        chosen = { carb: carbs[0].id, protein: carbs[0].proteins[0] ?? proteins[0]?.id ?? null };
      }

      entry[slot] = { carb: chosen.carb, protein: chosen.protein, dishes: suggestDishes(chosen.carb, chosen.protein) };
      carbUse[chosen.carb] += 1;
      if (chosen.protein) proteinUse[chosen.protein] += 1;
    }

    if (hasBreakfast) {
      const previousStyle = previousDay?.breakfast;
      // Avoid an egg-based breakfast on a day whose main meals already use eggs as the protein.
      const eggInMainMeals = slots.some((slot) => entry[slot]?.protein === 'egg');
      const options = (strict) =>
        breakfasts
          .filter((b) => (!strict || breakfastUse[b.id] < b.max) && b.id !== previousStyle && !((b.tags ?? []).includes('egg') && eggInMainMeals))
          .map((b) => ({ style: b.id, score: breakfastUse[b.id] / b.target }));
      let candidates = options(true);
      if (candidates.length === 0) candidates = options(false);
      if (candidates.length === 0) candidates = breakfasts.map((b) => ({ style: b.id, score: breakfastUse[b.id] / b.target }));
      const chosen = pickBest(candidates, rng);
      entry.breakfast = chosen.style;
      breakfastUse[chosen.style] += 1;
    }

    // Protein-aware snacks: for goals that need protein every day gets at least one protein-rich snack.
    let proteinSnackAssigned = false;
    for (const slot of snackSlots) {
      const otherSlot = SNACK_SLOTS.find((x) => x !== slot);
      const isLastSnackSlot = slot === snackSlots[snackSlots.length - 1];
      const needProteinSnack = needsProteinSnacks && !proteinSnackAssigned && isLastSnackSlot;
      const candidates = (strict) =>
        snacks
          .filter((sn) => (!strict || snackUse[sn.id] < sn.max) && sn.id !== previousDay?.[slot] && sn.id !== entry[otherSlot])
          .map((sn) => ({ style: sn.id, score: snackUse[sn.id] / sn.target }));
      let options = candidates(true);
      if (options.length === 0) options = candidates(false);
      if (options.length === 0) options = snacks.map((sn) => ({ style: sn.id, score: snackUse[sn.id] / sn.target }));
      if (needProteinSnack) {
        const proteinRich = options.filter((o) => snacks.find((sn) => sn.id === o.style)?.protein === 'high');
        if (proteinRich.length > 0) options = proteinRich;
      }
      if (options.length > 0) {
        const chosenSnack = pickBest(options, rng);
        entry[slot] = chosenSnack.style;
        snackUse[chosenSnack.style] += 1;
        if (snacks.find((sn) => sn.id === chosenSnack.style)?.protein === 'high') proteinSnackAssigned = true;
      }
    }

    days.push(entry);
  });

  return { days, slots, hasBreakfast, snackSlots, carbs, proteins, breakfasts, snacks, seafoodMode };
}

export function formatWeeklySkeletonForPrompt(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.days) || skeleton.days.length === 0) return null;

  const carbLabel = (id) => skeleton.carbs.find((c) => c.id === id)?.label ?? id;
  const proteinLabel = (id) => skeleton.proteins.find((p) => p.id === id)?.label ?? id;
  const breakfastLabel = (id) => skeleton.breakfasts.find((b) => b.id === id)?.label ?? id;
  const slotLabels = { lunch: 'ناهار', dinner: 'شام' };

  const lines = skeleton.days.map((entry) => {
    const parts = [];
    if (skeleton.hasBreakfast && entry.breakfast) parts.push(`صبحانه ← ${breakfastLabel(entry.breakfast)}`);
    for (const slot of skeleton.slots) {
      const meal = entry[slot];
      if (!meal) continue;
      const protein = meal.protein ? ` | پروتئین اصلی: ${proteinLabel(meal.protein)}` : '';
      const dishes = meal.dishes?.length ? ` | نمونه غذاهای رایج: ${meal.dishes.join('، ')}` : '';
      parts.push(`${slotLabels[slot]} ← کربوهیدرات اصلی: ${carbLabel(meal.carb)}${protein}${dishes}`);
    }
    const snackLabels = { morning_snack: 'میان‌وعده صبح', afternoon_snack: 'میان‌وعده عصر' };
    for (const slot of skeleton.snackSlots ?? []) {
      const snack = skeleton.snacks?.find((sn) => sn.id === entry[slot]);
      if (snack) parts.push(`${snackLabels[slot]} ← ${snack.label}`);
    }
    return `- ${entry.label} (${entry.day}): ${parts.join(' ؛ ')}`;
  });

  return lines.join('\n');
}
