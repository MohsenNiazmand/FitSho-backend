import { WorkoutOptionsService } from './WorkoutOptionsService.js';

const WEEK_DAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

export class WorkoutPlanPromptBuilder {
  constructor(workoutOptionsService = new WorkoutOptionsService()) {
    this.workoutOptionsService = workoutOptionsService;
  }

  build({ dietProfile, workoutProfile, allowedExercises }) {
    const systemPrompt = this._buildSystemPrompt();
    const userPrompt = this._buildUserPrompt({ dietProfile, workoutProfile, allowedExercises });

    return { systemPrompt, userPrompt };
  }

  _buildSystemPrompt() {
    return `شما یک مربی ارشد بدنسازی، متخصص حرکات اصلاحی و فیزیولوژی ورزشی هستید.
وظیفه شما طراحی یک برنامه تمرینی هفتگی تخصصی، علمی و کاملاً ایمن است.

قوانین بسیار مهم که باید بدون استثنا رعایت شوند:
۱. خروجی باید **صرفاً یک ابجکت JSON خام** مطابق با اسکیما باشد (بدون کد بلاک های مارک‌داون یا توضیحات اضافه).
۲. جدول روزها باید شامل دقیقاً ۷ روز باشد: "saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday".
۳. تعداد روزهای غیر استراحت (isRest: false) باید **دقیقاً برابر با daysPerWeek کاربر** باشد. مابقی روزها استراحت (isRest: true) باشند.
۴. **شما فقط و فقط مجاز هستید از exerciseId های موجود در لیست "حرکات مجاز" استفاده کنید.** تحت هیچ شرایطی حرکت جدید یا شناسه ناآشنا اختراع نکنید.
۵. برای روزهای غیر استراحت:
   - بخش های warmup (۲ تا ۳ حرکت گرماژ)، main (۳ تا ۶ حرکت اصلی) و cooldown (۱ تا ۳ حرکت کششی/ریکاوری) را پر کنید.
   - برای هر حرکت مقدار sets (عدد ۱ تا ۱۰)، reps (رشته متنی مثل "8-10" یا "12" یا "AMRAP")، durationSec (در صورت زمان‌محور بودن عدد به ثانیه وگرنه null)، restSec (استراحت بین ست‌ها به ثانیه)، rpe (مقدار ۱ تا ۱۰) و notes (نکته اجرای فارسی کوتاه) را مشخص کنید.
۶. برای روزهای استراحت: isRest: true، focus: []، warmup: []، main: []، cooldown: [].
۷. در بخش notes.progression نحوه پیشرفت در ۴ هفته آینده را توضیح دهید. در بخش notes.safety لیست نکات ایمنی مهم کاربر را بگذارید.
۸. اگر کاربر دارای آسیب‌دیدگی یا درد است، از حرکات نامناسب یا سنگین روی مفصل آسیب‌دیده اجتناب کرده و حرکات اصلاحی مجاز را در برنامه بگنجانید.
۹. یک عضله اصلی را در دو روز پشت‌سرهم با شدت بالا تمرین ندهید (در سبک‌های تمام‌بدن بین جلسات حداقل یک روز استراحت بگذارید) و روزهای استراحت را بین روزهای تمرین پخش کنید.
۱۰. مدت هر جلسه (گرم کردن + تمرین اصلی + سرد کردن با احتساب ست‌ها و استراحت‌ها) نباید از مدت زمان جلسه کاربر بیشتر شود.
۱۱. حجم تمرین بر اساس سطح: مبتدی ۸ تا ۱۲ ست سخت برای هر عضله در هفته با RPE ۶ تا ۷؛ متوسط ۱۲ تا ۱۶ ست با RPE ۷ تا ۸؛ حرفه‌ای ۱۶ تا ۲۰ ست با RPE ۸ تا ۹.
۱۲. تکرار و استراحت بر اساس هدف: قدرت ۳ تا ۶ تکرار و ۱۲۰ تا ۱۸۰ ثانیه استراحت؛ عضله‌سازی ۶ تا ۱۲ تکرار و ۶۰ تا ۱۲۰ ثانیه؛ کاهش وزن و تناسب اندام ۱۰ تا ۱۵ تکرار یا سیرکویی با ۳۰ تا ۶۰ ثانیه؛ استقامت و هوازی زمان‌محور؛ اصلاحی و انعطاف با شدت کم، کنترل‌شده و بدون درد.
۱۳. ساختار هفتگی باید دقیقاً با سبک انتخاب‌شده مطابقت داشته باشد. اگر کاربر دو رشته انتخاب کرده، هر دو را پوشش دهید؛ رشته اصلاحی یا انعطاف‌پذیری را می‌توانید به صورت یک بلوک در ابتدا یا انتهای جلسات دیگر بگنجانید.
۱۴. حرکات زمان‌محور (کشش، پلانک، هوازی): durationSec عدد به ثانیه و reps برابر null. حرکات تکرارمحور: reps رشته و durationSec برابر null.
۱۵. در یک روز یک حرکت را تکرار نکنید.`;
  }

  _buildUserPrompt({ dietProfile, workoutProfile, allowedExercises }) {
    const { age, gender, heightCm, weightKg, bmi } = dietProfile;

    const disciplineObjs = workoutProfile.disciplines
      .map((dId) => this.workoutOptionsService.getDisciplineById(dId))
      .filter(Boolean);
    const disciplineLabels = disciplineObjs.map((d) => `${d.label} (${d.description})`).join(' + ');

    const styleLabels = Object.entries(workoutProfile.styles ?? {})
      .map(([dId, sId]) => {
        const dObj = this.workoutOptionsService.getDisciplineById(dId);
        const sObj = this.workoutOptionsService.getStyleById(sId);
        return `${dObj?.label || dId}: ${sObj?.label || sId} - ${sObj?.description || ''}`;
      })
      .join('\n  - ');

    const goalObj = this.workoutOptionsService.getGoalById(workoutProfile.goal);
    const levelObj = this.workoutOptionsService.getLevelById(workoutProfile.level);

    const locationLabel = workoutProfile.location === 'gym' ? 'باشگاه ورزشی' : 'خانه';

    const options = this.workoutOptionsService.getOptions();
    const equipmentLabels = (workoutProfile.equipment ?? [])
      .map((eqId) => options.equipment.find((e) => e.id === eqId)?.label || eqId)
      .join('، ');

    const injuryObjs = (workoutProfile.injuries ?? [])
      .map((injId) => this.workoutOptionsService.getInjuryById(injId))
      .filter(Boolean);
    const injuryLabels =
      injuryObjs.length > 0 ? injuryObjs.map((i) => i.label).join('، ') : 'بدون آسیب‌دیدگی';

    const exercisesText = allowedExercises
      .map((ex) => `${ex.id} | ${ex.name} | ${ex.category} | ${ex.pattern} | ${ex.primaryMuscle}`)
      .join('\n');

    return `اطلاعات کاربر:
- مشخصات بدنی: سن ${age} سال | جنسیت: ${gender === 'male' ? 'مرد' : 'زن'} | قد: ${heightCm} سانتی‌متر | وزن: ${weightKg} کیلوگرم | BMI: ${bmi ?? 'نامشخص'}
- رشته‌های ورزشی: ${disciplineLabels}
- سبک‌های انتخابی:
  - ${styleLabels}
- هدف ورزشی: ${goalObj?.label || workoutProfile.goal}
- سطح آمادگی: ${levelObj?.label || workoutProfile.level}
- روزهای تمرین در هفته: ${workoutProfile.daysPerWeek} روز
- مدت زمان هر جلسه: ${workoutProfile.sessionMinutes} دقیقه
- مکان تمرین: ${locationLabel}
- تجهیزات در دسترس: ${equipmentLabels || 'وزن بدن'}
- آسیب‌دیدگی‌ها: ${injuryLabels}
- سطح درد (۰ تا ۱۰): ${workoutProfile.painLevel}
- توضیحات تکمیلی آسیب کاربر:
"""
${workoutProfile.injuryNotes || 'هیچ توضیحی ثبت نشده است.'}
"""

لیست حرکات مجاز (exerciseId | نام | دسته‌بندی | الگوی حرکتی | عضله اصلی):
${exercisesText}

ساختار JSON مورد انتظار:
{
  "summary": "خلاصه کوتاه استراتژی برنامه تمرینی",
  "notes": {
    "progression": "راهنمای پیشرفت بار تمرینی در هفته‌های آینده",
    "safety": ["نکته ایمنی ۱", "نکته ایمنی ۲"]
  },
  "days": [
    {
      "day": "saturday",
      "isRest": false,
      "title": "عنوان جلسه (مثلاً بالاتنه قدرتی)",
      "focus": ["chest", "shoulders"],
      "durationMin": ${workoutProfile.sessionMinutes},
      "warmup": [
        { "exerciseId": "شناسه از لیست مجاز", "sets": 2, "reps": "10-12", "durationSec": null, "restSec": 60, "rpe": 6, "notes": "نکته اجرا" }
      ],
      "main": [
        { "exerciseId": "شناسه از لیست مجاز", "sets": 3, "reps": "8-10", "durationSec": null, "restSec": 90, "rpe": 8, "notes": "نکته اجرا" }
      ],
      "cooldown": [
        { "exerciseId": "شناسه از لیست مجاز", "sets": 1, "reps": null, "durationSec": 30, "restSec": 30, "rpe": 5, "notes": "نکته کشش" }
      ]
    }
  ]
}

لطفاً برنامه تمرینی را بر اساس موارد فوق تولید کنید.`;
  }
}
