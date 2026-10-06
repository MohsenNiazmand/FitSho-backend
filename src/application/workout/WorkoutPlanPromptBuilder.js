import { WorkoutOptionsService } from './WorkoutOptionsService.js';
import {
  buildWeeklyWorkoutSkeleton,
  formatWeeklyWorkoutSkeletonForPrompt,
} from './workoutWeeklySkeleton.js';

export class WorkoutPlanPromptBuilder {
  constructor(workoutOptionsService = new WorkoutOptionsService()) {
    this.workoutOptionsService = workoutOptionsService;
  }

  build({ dietProfile, workoutProfile, allowedExercises, skeleton }) {
    const resolvedSkeleton =
      skeleton ||
      buildWeeklyWorkoutSkeleton({
        profile: workoutProfile,
        allowedExercises,
        durationMin: workoutProfile.sessionMinutes,
      });

    const isCautionMode = Boolean(
      allowedExercises?.cautionMode ?? resolvedSkeleton?.isCautionMode
    );

    const systemPrompt = this._buildSystemPrompt({
      workoutProfile,
      skeleton: resolvedSkeleton,
      isCautionMode,
    });
    const userPrompt = this._buildUserPrompt({
      dietProfile,
      workoutProfile,
      allowedExercises,
      skeleton: resolvedSkeleton,
    });

    return { systemPrompt, userPrompt };
  }

  _getSplitTemplate(styleId, daysPerWeek) {
    switch (styleId) {
      case 'bro_split':
        if (daysPerWeek === 3) {
          return `سبک تفکیکی تک‌عضله‌ای (Bro Split) - ${daysPerWeek} روزه:\n  * جلسه ۱: سینه و پشت‌بازو (Chest & Triceps)\n  * جلسه ۲: پشت، زیربغل و جلوبازو (Back & Biceps)\n  * جلسه ۳: پا و سرشانه (Legs & Shoulders)`;
        }
        if (daysPerWeek === 4) {
          return `سبک تفکیکی تک‌عضله‌ای (Bro Split) - ${daysPerWeek} روزه:\n  * جلسه ۱: سینه و جلوبازو (Chest & Biceps)\n  * جلسه ۲: پا و شکم (Legs & Abs)\n  * جلسه ۳: سرشانه و پشت‌بازو (Shoulders & Triceps)\n  * جلسه ۴: پشت و زیربغل (Back & Lats)`;
        }
        if (daysPerWeek === 5) {
          return `سبک تفکیکی تک‌عضله‌ای (Bro Split) - ${daysPerWeek} روزه:\n  * جلسه ۱: سینه (Chest)\n  * جلسه ۲: پشت و زیربغل (Back)\n  * جلسه ۳: پا (Legs)\n  * جلسه ۴: سرشانه (Shoulders)\n  * جلسه ۵: دست‌ها و شکم (Arms & Abs)`;
        }
        if (daysPerWeek >= 6) {
          return `سبک تفکیکی تک‌عضله‌ای (Bro Split) - ${daysPerWeek} روزه:\n  * جلسه ۱: سینه و شکم (Chest & Abs)\n  * جلسه ۲: پشت و زیربغل (Back)\n  * جلسه ۳: چهارسر و ساق (Quads & Calves)\n  * جلسه ۴: سرشانه و کول (Shoulders & Traps)\n  * جلسه ۵: همسترینگ و باسن (Hamstrings & Glutes)\n  * جلسه ۶: دست‌ها (جلوبازو و پشت‌بازو) (Arms)`;
        }
        return 'سبک تفکیکی تک‌عضله‌ای (Bro Split): هر جلسه روی ۱ تا ۲ گروه عضلانی مجزا با ریکاوری کامل تمرکز کند.';

      case 'push_pull_legs':
        if (daysPerWeek === 3) {
          return 'سبک پوش، پول، لگ (Push / Pull / Legs) - ۳ روزه:\n  * جلسه ۱: پوش (Push) - سینه، سرشانه جلویی و میانی، پشت‌بازو\n  * جلسه ۲: پول (Pull) - پشت، زیربغل، سرشانه پشتی، جلوبازو\n  * جلسه ۳: لگ (Legs) - چهارسر، همسترینگ، باسن، ساق و شکم';
        }
        if (daysPerWeek === 4) {
          return 'سبک پوش، پول، لگ (Push / Pull / Legs) - ۴ روزه:\n  * جلسه ۱: پوش (Push)\n  * جلسه ۲: پول (Pull)\n  * جلسه ۳: لگ (Legs)\n  * جلسه ۴: بالاتنه ترکیبی یا تکرار پوش (Upper Body / Push focus)';
        }
        if (daysPerWeek === 5) {
          return 'سبک پوش، پول، لگ (Push / Pull / Legs) - ۵ روزه:\n  * جلسه ۱: پوش (Push)\n  * جلسه ۲: پول (Pull)\n  * جلسه ۳: لگ (Legs)\n  * جلسه ۴: بالاتنه (Upper Body)\n  * جلسه ۵: پایین‌تنه (Lower Body)';
        }
        if (daysPerWeek >= 6) {
          return 'سبک پوش، پول، لگ (Push / Pull / Legs) - ۶ روزه:\n  * جلسات ۱ تا ۶: چرخه دوگانه Push / Pull / Legs / Push / Pull / Legs با تنوع حرکتی در دور دوم.';
        }
        return 'سبک پوش، پول، لگ: تفکیک حرکات پرسی (Push)، کششی (Pull) و پا (Legs).';

      case 'upper_lower': {
        const lines = [
          `سبک بالاتنه / پایین‌تنه (Upper / Lower) - ${daysPerWeek} روزه (شروع با بالاتنه و تناوب منظم):`,
        ];
        for (let i = 1; i <= (daysPerWeek || 4); i++) {
          const type = i % 2 === 1 ? 'بالاتنه (Upper Body)' : 'پایین‌تنه و کور (Lower Body & Core)';
          lines.push(`  * جلسه ${i}: ${type}`);
        }
        return lines.join('\n');
      }

      case 'phul':
        if (daysPerWeek === 3) {
          return 'سبک قدرت و هیپرتروفی (PHUL) - ۳ روزه:\n  * جلسه ۱: بالاتنه قدرتی (Power Upper)\n  * جلسه ۲: پایین‌تنه قدرتی (Power Lower)\n  * جلسه ۳: فول بادی هیپرتروفی ترکیبی (Hypertrophy Full Body)';
        }
        if (daysPerWeek === 4) {
          return 'سبک قدرت و هیپرتروفی (PHUL) - ۴ روزه:\n  * جلسه ۱: بالاتنه قدرتی (Power Upper)\n  * جلسه ۲: پایین‌تنه قدرتی (Power Lower)\n  * جلسه ۳: بالاتنه هیپرتروفی (Hypertrophy Upper)\n  * جلسه ۴: پایین‌تنه هیپرتروفی (Hypertrophy Lower)';
        }
        if (daysPerWeek >= 5) {
          return `سبک قدرت و هیپرتروفی (PHUL) - ${daysPerWeek} روزه:\n  * جلسه ۱: بالاتنه قدرتی (Power Upper)\n  * جلسه ۲: پایین‌تنه قدرتی (Power Lower)\n  * جلسه ۳: بالاتنه هیپرتروفی (Hypertrophy Upper)\n  * جلسه ۴: پایین‌تنه هیپرتروفی (Hypertrophy Lower)\n  * جلسه ۵: عضلات ضعیف، مفاصل و کور (Weak Points & Core)`;
        }
        return 'سبک قدرت و هیپرتروفی (PHUL): ترکیب روزهای قدرتی با تکرارهای پایین و روزهای هیپرتروفی با تکرارهای متوسط.';

      case 'strength_5x5': {
        const lines = [
          `سبک قدرت ۵×۵ (Strength 5x5) - ${daysPerWeek} روزه (تناوب جلسات فول بادی چندمفصلی A و B):`,
          '  * ساختار A: اسکات، پرس سینه، زیربغل هالتر خم',
          '  * ساختار B: اسکات، پرس سرشانه، ددلیفت',
        ];
        for (let i = 1; i <= (daysPerWeek || 3); i++) {
          const sessionVariant = i % 2 === 1 ? 'A' : 'B';
          lines.push(`  * جلسه ${i}: ساختار ${sessionVariant}`);
        }
        return lines.join('\n');
      }

      case 'full_body':
        return `سبک فول بادی (Full Body) - ${daysPerWeek || 3} روزه:\n  * در هر جلسه کل الگوهای حرکتی اصلی (اسکات، لولا/هینج، پرس و کشش) پوشش داده شود، با حرکات متنوع در هر جلسه تا ریکاوری الگوها به درستی انجام گیرد.`;

      default: {
        const styleConfig = this.workoutOptionsService.getStyleById(styleId);
        return styleConfig
          ? `سبک ${styleConfig.label}: متناسب با اصول و توضیحات سبک (${styleConfig.description}) و تفکیک متوازن جلسات هفتگی (${daysPerWeek} جلسه).`
          : '';
      }
    }
  }

  _buildSplitSection(workoutProfile) {
    const selectedStyleIds = Object.values(workoutProfile?.styles ?? {});
    const daysPerWeek = workoutProfile?.daysPerWeek ?? 3;

    if (selectedStyleIds.length === 0) {
      return '';
    }

    const templates = selectedStyleIds
      .map((sId) => this._getSplitTemplate(sId, daysPerWeek))
      .filter(Boolean);

    return `قالب تفکیک عضلات برای سبک(های) انتخابی:\n${templates.join('\n\n')}`;
  }

  _buildDisciplineCombinationRule(workoutProfile) {
    if (!workoutProfile?.disciplines || workoutProfile.disciplines.length < 2) {
      return '';
    }

    const dObjs = workoutProfile.disciplines
      .map((dId) => this.workoutOptionsService.getDisciplineById(dId))
      .filter(Boolean);
    const dLabels = dObjs.map((d) => d.label).join(' و ');

    const styleEntries = Object.entries(workoutProfile.styles ?? {});
    const sLabels = styleEntries
      .map(([dId, sId]) => {
        const dObj = this.workoutOptionsService.getDisciplineById(dId);
        const sObj = this.workoutOptionsService.getStyleById(sId);
        return `${dObj?.label || dId}: ${sObj?.label || sId}`;
      })
      .join(' | ');

    return `قوانین ترکیب دو رشته ورزشی (${dLabels} - سبک‌های ${sLabels}):
- برنامه تمرینی باید الگوی هر دو سبک انتخابی را به صورت شفاف و مشخص در طول هفته پیاده‌سازی کند.
- جلسات می‌توانند به صورت متناوب بین دو رشته تقسیم شوند (مثلاً جلسات زوج یک رشته و جلسات فرد رشته دیگر) یا به صورت جلسه اصلی به همراه فینیشر رشته دوم در انتهای بخش main طراحی شوند.
- تمرینات اصلاحی یا انعطاف‌پذیری هرگز جایگزین بخش اصلی (اسپلیت اصلی) نمی‌شوند، بلکه به عنوان بخش‌های هدفمند در گرم‌کردن (warmup)، سردکردن (cooldown) یا انتهای بخش main ادغام می‌گردند.`;
  }

  _buildTimeBudgetRule(workoutProfile) {
    const sessionMinutes = workoutProfile?.sessionMinutes || 60;
    const daysPerWeek = workoutProfile?.daysPerWeek || 3;

    return `بودجه زمانی جلسات (${sessionMinutes} دقیقه در هر جلسه، ${daysPerWeek} جلسه در هفته):
- فرمول زمان واقعی هر جلسه: اجرای هر ست ≈ تکرارها × ۳.۵ ثانیه + ۸ ثانیه + زمان استراحت به ثانیه + حدود ۶۰ ثانیه زمان جابجایی بین حرکات اصلی در باشگاه (+۲۰ ثانیه برای حرکات وزن بدن/هوازی/کششی).
- حداقل پرشدگی زمانی: مجموع زمان تخمینی هر جلسه باید حداقل ۷۰٪ و حداکثر ۱۰۰٪ بودجه زمانی (${sessionMinutes} دقیقه) باشد (هرگز بیش از ۱۰۰٪ نشود، و برای یوگا/انعطاف حداقل ۶۵٪).
- دقیقه به ازای حرکت ≈ تعداد ست‌ها × (مدت زمان اجرای هر ست + زمان استراحت به ثانیه) / ۶۰.
- مجموع زمان warmup + main + cooldown در هر جلسه باید دقیقاً درون بودجه زمانی (${sessionMinutes} دقیقه) بگنجد.
- تعداد حرکات بخش اصلی (main) بر اساس بودجه زمانی هر جلسه:
  * تا ۳۰ دقیقه: ۳ تا ۴ حرکت اصلی
  * ۳۱ تا ۴۵ دقیقه: ۴ تا ۵ حرکت اصلی
  * ۴۶ تا ۷۵ دقیقه: ۵ تا ۶ حرکت اصلی
  * بیشتر از ۷۵ دقیقه: ۶ تا ۸ حرکت اصلی
- فیلد durationMin در خروجی هر جلسه باید تخمین زمانی دقیق و محاسبه‌شده بر اساس ست‌ها و استراحت‌ها باشد، نه تکرار صرف عدد ${sessionMinutes}.`;
  }

  _buildStyleExecutionRules(workoutProfile) {
    const disciplines = workoutProfile?.disciplines ?? [];
    const styles = Object.values(workoutProfile?.styles ?? {});
    const allStyles = new Set([...disciplines, ...styles]);

    const rules = [];

    if (allStyles.has('yoga_basic') || allStyles.has('pilates_basic') || allStyles.has('flexibility')) {
      rules.push(`قوانین اجرای یوگا و کشش:
- مدت مکث هر وضعیت (hold): ۴۵ تا ۹۰ ثانیه برای هر وضعیت (در صورت یک‌طرفه بودن، زمان برای هر طرف به طور مجزا شمرده شود).
- زمان استراحت: ۰ تا ۱۵ ثانیه بین وضعیت‌ها.
- ترتیب جریان تمرین: شروع با وضعیت‌های آغازین آرامش‌بخش -> وضعیت‌های ایستاده -> وضعیت‌های تعادلی -> وضعیت‌های خوابیده روی زمین -> وضعیت‌های پایانی رهاسازی.`);
    }

    if (allStyles.has('hiit') || allStyles.has('circuit') || allStyles.has('functional')) {
      rules.push(`قوانین اجرای HIIT و اینتروال:
- نسبت کار به استراحت: الگوهای استانداردی مانند ۳۰:۳۰ یا ۴۰:۲۰ ثانیه در ۳ تا ۵ راند.
- پیاده‌روی (walking) و حرکات توانبخشی هرگز نباید به عنوان حرکت اصلی (main) در HIIT قرار گیرند.`);
    }

    if (allStyles.has('liss') || allStyles.has('walking_progression') || allStyles.has('cardio')) {
      rules.push(`قوانین اجرای LISS و کاردیو مداوم:
- یک بلوک هوازی پیوسته با شدت زون ۲ (RPE ۴ تا ۶) به مدت ۲۰ تا ۵۰ دقیقه با نام مشخص دستگاه/فعالیت.
- حرکات پویایی یا توانبخشی مفاصل هرگز حرکت اصلی LISS نیستند.`);
    }

    if (allStyles.has('corrective') || allStyles.has('knee_care') || allStyles.has('low_back_disc') || allStyles.has('shoulder_care')) {
      rules.push(`قوانین تمرینات اصلاحی:
- اجرا در دامنه حرکتی کاملاً بدون درد، تمرکز بر کنترل و ثبات مفصل و شدت RPE پایین.`);
    }

    return rules.join('\n\n');
  }

  _buildSafetyBlock(workoutProfile, isCautionMode) {
    if (!isCautionMode) return '';

    return `توجه ایمنی ویژه (حالت احتیاط مفاصل پایین‌تنه فعال است):
- حرکات پربرخورد (پلایومتریک، پرش‌ها، کوهنورد و سایه‌زنی) به دلیل آسیب‌دیدگی یا سابقه جراحی کاربر به صورت خودکار از کاتالوگ حذف شده‌اند.
- در بخش notes.safety حتماً توصیه‌های احتیاطی برگرفته از توضیحات آسیب کاربر (مانند تایید پزشک برای بارگذاری پس از جراحی) را درج کنید.
- برای افراد مبتدی دارای آسیب، RPE حرکات نباید از ۶ فراتر رود.`;
  }

  _buildSystemPrompt(options = {}) {
    const workoutProfile = options.workoutProfile ?? options;
    const isCautionMode = Boolean(options.isCautionMode);

    const splitSection = this._buildSplitSection(workoutProfile);
    const disciplineComboRule = this._buildDisciplineCombinationRule(workoutProfile);
    const timeBudgetRule = this._buildTimeBudgetRule(workoutProfile);
    const styleExecutionRules = this._buildStyleExecutionRules(workoutProfile);
    const safetyBlock = this._buildSafetyBlock(workoutProfile, isCautionMode);

    const extraSections = [
      splitSection,
      disciplineComboRule,
      styleExecutionRules,
      safetyBlock,
    ]
      .filter(Boolean)
      .join('\n\n');

    return `شما یک مربی ارشد بدنسازی، متخصص حرکات اصلاحی و فیزیولوژی ورزشی هستید.
وظیفه شما طراحی یک برنامه تمرینی هفتگی تخصصی، علمی و کاملاً ایمن است.

قوانین بسیار مهم که باید بدون استثنا رعایت شوند:
۱. خروجی باید **صرفاً یک ابجکت JSON خام** مطابق با اسکیما باشد (بدون کد بلاک های مارک‌داون یا توضیحات اضافه).
۲. برنامه باید شامل دقیقاً \`daysPerWeek\` جلسه تمرینی باشد (بدون روزهای استراحت و بدون نام روزهای هفته مانند شنبه و یکشنبه).
۳. شناسه جلسات باید دقیقاً به شکل \`session_1\`, \`session_2\` تا \`session_N\` و به صورت مرتب و متوالی باشد.
۴. عناوین جلسات (title) باید کاملاً متمایز و برگرفته از عنوان پیشنهادی در اسکلت ساختاری هر جلسه باشند (از تکرار عنوان‌های یکسان در طول هفته خودداری کنید).
۵. **شما فقط و فقط مجاز هستید از exerciseId های موجود در اسکلت ساختاری و لیست کاندیدها/جایگزین‌ها استفاده کنید.** تحت هیچ شرایطی حرکت جدید یا شناسه ناآشنا اختراع نکنید. هر جایگاه تمرین باید با یکی از کاندیدهای همان جایگاه پر شود.
۶. برای هر جلسه:
   - بخش warmup (۲ تا ۳ حرکت): صرفاً حرکات گرم‌کردن و پویایی مفاصل (ترجیحاً از دسته‌بندی mobility).
   - بخش main (متناسب با جدول بودجه زمانی): تمرینات اصلی و تخصصی قدرتی/اصلاحی متناسب با گروه عضلانی هدف آن جلسه.
   - بخش cooldown (۱ تا ۳ حرکت): صرفاً حرکات کششی ایستا و ریکاوری (از دسته‌بندی flexibility یا کشش‌های مرتبط با عضلات تمرین‌داده‌شده). هرگز حرکات قدرتی یا پلانک را در cooldown قرار ندهید. کشش‌های جلسات مختلف باید متنوع و متناسب با عضلات همان روز باشند.
   - برای هر حرکت مقدار sets (عدد ۱ تا ۱۰)، reps (رشته متنی مثل "8-10" یا "12" یا "AMRAP")، durationSec (در صورت زمان‌محور بودن عدد به ثانیه وگرنه null)، restSec (استراحت بین ست‌ها به ثانیه)، rpe (مقدار ۱ تا ۱۰) و notes (نکته اجرای فارسی کوتاه) را مشخص کنید.
۷. در بخش notes.progression نحوه پیشرفت در ۴ هفته آینده را توضیح دهید. در بخش notes.safety لیست نکات ایمنی مهم کاربر را بگذارید.
۸. اگر کاربر دارای آسیب‌دیدگی ناحیه یا شرایط پزشکی است، از حرکات نامناسب یا سنگین اجتناب کرده و حرکات اصلاحی مجاز را بگنجانید.
۹. یک عضله اصلی را در دو جلسه پشت‌سرهم با شدت بالا تمرین ندهید؛ ریکاوری عضلانی بین جلسات متوالی را رعایت کنید.
۱۰. ${timeBudgetRule}
۱۱. جدول حجم و شدت تمرین بر اساس سطح (بدون استثنا):
    - مبتدی (beginner): ۸ تا ۱۲ ست سخت برای هر گروه عضلانی در هفته | RPE ۶ تا ۷
    - متوسط (intermediate): ۱۲ تا ۱۶ ست سخت برای هر گروه عضلانی در هفته | RPE ۷ تا ۸
    - پیشرفته (advanced): ۱۴ تا ۲۰ ست سخت برای هر گروه عضلانی در هفته | RPE ۷.۵ تا ۹
۱۲. اولویت و تنظیم اهداف تمرینی:
    - هدف اصلی کاربر مبنای اصلی تعیین دامنه تکرارها، زمان استراحت و حجم تمرین است:
      * عضله‌سازی (muscle_gain): ۶ تا ۱۲ تکرار، ۶۰ تا ۹۰ ثانیه استراحت
      * قدرت (strength): ۳ تا ۶ تکرار، ۱۲۰ تا ۱۸۰ ثانیه استراحت
      * چربی‌سوزی و تناسب اندام (fat_loss / general_fitness): ۱۰ تا ۱۵ تکرار یا ساختار دایره‌ای با ۳۰ تا ۶۰ ثانیه استراحت
      * استقامت (endurance): تکرارهای بالای ۱۵ یا بازه‌های زمانی هوازی
      * اصلاحی و انعطاف‌پذیری (pain_relief / posture_correction / flexibility): حرکات با سرعت کنترل‌شده، تمرکز بر ثبات و تکنیک صحیح بدون درد
    - هدف ثانویه (در صورت وجود) صرفاً روی انتخاب حرکات کمکی (accessory) و مکمل‌ها تأثیر می‌گذارد و هرگز چارچوب هدف اصلی را نقض نمی‌کند.
۱۳. حرکات زمان‌محور (کشش، پلانک، هوازی): durationSec عدد به ثانیه و reps برابر null. حرکات تکرارمحور: reps رشته و durationSec برابر null.
۱۴. در یک جلسه یک حرکت را تکرار نکنید.
${extraSections ? `\n${extraSections}` : ''}`;
  }

  _buildGroupedFallbackExercises(allowedExercises = []) {
    const groups = {
      '[سینه]': [],
      '[پشت]': [],
      '[چهارسر]': [],
      '[همسترینگ]': [],
      '[ساق]': [],
      '[سرشانه و کول]': [],
      '[بازو و ساعد]': [],
      '[مرکز بدن]': [],
      '[گرم‌کردن/کشش]': [],
    };

    for (const ex of allowedExercises) {
      const muscle = (ex.primaryMuscle || '').toLowerCase();
      const cat = (ex.category || '').toLowerCase();
      const key = (ex.id || ex.key || '').toLowerCase();
      const pattern = (ex.pattern || '').toLowerCase();

      if (cat === 'mobility' || cat === 'flexibility') {
        groups['[گرم‌کردن/کشش]'].push(ex.id);
      } else if (muscle === 'chest') {
        groups['[سینه]'].push(ex.id);
      } else if (muscle === 'back') {
        groups['[پشت]'].push(ex.id);
      } else if (muscle === 'calves' || key.includes('calf')) {
        groups['[ساق]'].push(ex.id);
      } else if (muscle === 'legs' || muscle === 'glutes') {
        if (key.includes('curl') || key.includes('romanian') || key.includes('good_morning') || pattern === 'hinge') {
          groups['[همسترینگ]'].push(ex.id);
        } else {
          groups['[چهارسر]'].push(ex.id);
        }
      } else if (muscle === 'shoulders') {
        groups['[سرشانه و کول]'].push(ex.id);
      } else if (muscle === 'arms') {
        groups['[بازو و ساعد]'].push(ex.id);
      } else if (muscle === 'core') {
        groups['[مرکز بدن]'].push(ex.id);
      } else {
        groups['[سینه]'].push(ex.id);
      }
    }

    const lines = [];
    for (const [groupName, ids] of Object.entries(groups)) {
      if (ids.length > 0) {
        lines.push(`${groupName}: ${ids.join('، ')}`);
      }
    }
    return lines.join('\n');
  }

  _buildUserPrompt({ dietProfile, workoutProfile, allowedExercises, skeleton }) {
    const { age, gender, heightCm, weightKg, bmi } = dietProfile;

    const disciplineObjs = workoutProfile.disciplines
      .map((dId) => this.workoutOptionsService.getDisciplineById(dId))
      .filter(Boolean);
    const disciplineLabels = disciplineObjs.map((d) => `${d.label} (${d.description})`).join(' + ');

    const styleLabels = Object.entries(workoutProfile.styles ?? {})
      .map(([dId, sId]) => {
        const dObj = this.workoutOptionsService.getDisciplineById(dId);
        const sObj = this.workoutOptionsService.getStyleById(sId);
        const recText = sObj?.recommendedDays ? ` (پیشنهاد استاندارد: ${sObj.recommendedDays} روز)` : '';
        return `${dObj?.label || dId}: ${sObj?.label || sId}${recText} - ${sObj?.description || ''}`;
      })
      .join('\n  - ');

    const primaryGoalObj = this.workoutOptionsService.getGoalById(workoutProfile.primaryGoal);
    const secondaryGoalObj = workoutProfile.secondaryGoal
      ? this.workoutOptionsService.getGoalById(workoutProfile.secondaryGoal)
      : null;
    const levelObj = this.workoutOptionsService.getLevelById(workoutProfile.level);

    const locationLabel = workoutProfile.location === 'gym' ? 'باشگاه ورزشی' : 'خانه';

    const options = this.workoutOptionsService.getOptions();
    const equipmentLabels = (workoutProfile.equipment ?? [])
      .map((eqId) => options.equipment.find((e) => e.id === eqId)?.label || eqId)
      .join('، ');

    const effectiveEquipment =
      workoutProfile.location === 'gym'
        ? (equipmentLabels ? `تمام تجهیزات باشگاهی استاندارد (شامل: ${equipmentLabels})` : 'تمام تجهیزات باشگاهی استاندارد (هالتر، دمبل، دستگاه‌ها، سیم‌کش و وزن بدن)')
        : (equipmentLabels || 'وزن بدن');

    const injuryAreaObjs = (workoutProfile.injuryAreas ?? [])
      .map((injId) => this.workoutOptionsService.getInjuryAreaById(injId))
      .filter(Boolean);
    const injuryAreaLabels =
      injuryAreaObjs.length > 0 ? injuryAreaObjs.map((i) => i.label).join('، ') : 'بدون ناحیه آسیب‌دیده';

    const medicalConditionObjs = (workoutProfile.medicalConditions ?? [])
      .map((medId) => this.workoutOptionsService.getMedicalConditionById(medId))
      .filter(Boolean);
    const medicalConditionLabels =
      medicalConditionObjs.length > 0 ? medicalConditionObjs.map((m) => m.label).join('، ') : 'بدون شرایط پزشکی خاص';

    const skeletonBlueprintText = skeleton
      ? formatWeeklyWorkoutSkeletonForPrompt(skeleton)
      : '';

    const groupedFallbackText = this._buildGroupedFallbackExercises(allowedExercises);

    return `اطلاعات کاربر:
- مشخصات بدنی: سن ${age} سال | جنسیت: ${gender === 'male' ? 'مرد' : 'زن'} | قد: ${heightCm} سانتی‌متر | وزن: ${weightKg} کیلوگرم | BMI: ${bmi ?? 'نامشخص'}
- رشته‌های ورزشی: ${disciplineLabels}
- سبک‌های انتخابی:
  - ${styleLabels}
- هدف اصلی: ${primaryGoalObj?.label || workoutProfile.primaryGoal}
${secondaryGoalObj ? `- هدف ثانویه: ${secondaryGoalObj.label}` : ''}
- سطح آمادگی: ${levelObj?.label || workoutProfile.level} (${levelObj?.description || ''})
- تعداد جلسات در هفته: ${workoutProfile.daysPerWeek} جلسه (دقیقاً ${workoutProfile.daysPerWeek} جلسه طراحی شود؛ روزهای پیشنهادی فقط دیدگاه فنی است و نباید تعداد روز درخواستی کاربر را تغییر دهد)
- مدت زمان هر جلسه: ${workoutProfile.sessionMinutes} دقیقه
- مکان تمرین: ${locationLabel}
- تجهیزات در دسترس: ${effectiveEquipment}
- نواحی آسیب‌دیده: ${injuryAreaLabels}
- شرایط پزشکی: ${medicalConditionLabels}
- سطح درد (۰ تا ۱۰): ${workoutProfile.painLevel}
- توضیحات تکمیلی آسیب کاربر:
"""
${workoutProfile.injuryNotes || 'هیچ توضیحی ثبت نشده است.'}
"""

${skeletonBlueprintText}

فهرست فشرده شناسه‌های کمکی و جایگزین بر اساس نقش عضلانی:
${groupedFallbackText}

ساختار JSON مورد انتظار:
{
  "summary": "خلاصه کوتاه استراتژی برنامه تمرینی",
  "notes": {
    "progression": "راهنمای پیشرفت بار تمرینی در هفته‌های آینده",
    "safety": ["نکته ایمنی ۱", "نکته ایمنی ۲"]
  },
  "sessions": [
    {
      "sessionId": "session_1",
      "sessionNumber": 1,
      "title": "عنوان جلسه (برگرفته از اسکلت)",
      "focus": ["chest", "shoulders"],
      "durationMin": 55,
      "warmup": [
        { "exerciseId": "شناسه از کاندیدهای اسکلت", "sets": 2, "reps": "10-12", "durationSec": null, "restSec": 60, "rpe": 6, "notes": "نکته اجرا" }
      ],
      "main": [
        { "exerciseId": "شناسه از کاندیدهای اسکلت", "sets": 3, "reps": "8-10", "durationSec": null, "restSec": 90, "rpe": 8, "notes": "نکته اجرا" }
      ],
      "cooldown": [
        { "exerciseId": "شناسه از کاندیدهای اسکلت", "sets": 1, "reps": null, "durationSec": 30, "restSec": 30, "rpe": 5, "notes": "نکته کشش" }
      ]
    }
  ]
}

لطفاً برنامه تمرینی را بر اساس موارد فوق تولید کنید.`;
  }
}
