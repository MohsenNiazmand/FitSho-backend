import { WorkoutOptionsService } from './WorkoutOptionsService.js';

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
۲. برنامه باید شامل دقیقاً \`daysPerWeek\` جلسه تمرینی باشد (بدون روزهای استراحت و بدون نام روزهای هفته مانند شنبه و یکشنبه).
۳. شناسه جلسات باید دقیقاً به شکل \`session_1\`, \`session_2\` تا \`session_N\` و به صورت مرتب و متوالی باشد.
۴. **شما فقط و فقط مجاز هستید از exerciseId های موجود در لیست "حرکات مجاز" استفاده کنید.** تحت هیچ شرایطی حرکت جدید یا شناسه ناآشنا اختراع نکنید.
۵. برای هر جلسه:
   - بخش warmup (۲ تا ۳ حرکت): صرفاً حرکات گرم‌کردن و پویایی مفاصل (ترجیحاً از دسته‌بندی mobility).
   - بخش main (۳ تا ۶ حرکت): تمرینات اصلی و تخصصی قدرتی/اصلاحی متناسب با گروه عضلانی هدف آن جلسه.
   - بخش cooldown (۱ تا ۳ حرکت): صرفاً حرکات کششی ایستا و ریکاوری (از دسته‌بندی flexibility یا کشش‌های مرتبط با عضلات تمرین‌داده‌شده). هرگز حرکات قدرتی یا پلانک را در cooldown قرار ندهید. کشش‌های جلسات مختلف باید متنوع و متناسب با عضلات همان روز باشند.
   - برای هر حرکت مقدار sets (عدد ۱ تا ۱۰)، reps (رشته متنی مثل "8-10" یا "12" یا "AMRAP")، durationSec (در صورت زمان‌محور بودن عدد به ثانیه وگرنه null)، restSec (استراحت بین ست‌ها به ثانیه)، rpe (مقدار ۱ تا ۱۰) و notes (نکته اجرای فارسی کوتاه) را مشخص کنید.
۶. در بخش notes.progression نحوه پیشرفت در ۴ هفته آینده را توضیح دهید. در بخش notes.safety لیست نکات ایمنی مهم کاربر را بگذارید.
۷. اگر کاربر دارای آسیب‌دیدگی ناحیه یا شرایط پزشکی است، از حرکات نامناسب یا سنگین اجتناب کرده و حرکات اصلاحی مجاز را بگنجانید.
۸. یک عضله اصلی را در دو جلسه پشت‌سرهم با شدت بالا تمرین ندهید؛ ریکاوری عضلانی بین جلسات متوالی را رعایت کنید.
۹. مدت هر جلسه (گرم کردن + تمرین اصلی + سرد کردن با احتساب ست‌ها و استراحت‌ها) نباید از مدت زمان جلسه کاربر (\`sessionMinutes\`) بیشتر شود.
۱۰. حجم تمرین بر اساس سطح: مبتدی ۸ تا ۱۲ ست سخت برای هر عضله در هفته با RPE ۶ تا ۷؛ متوسط ۱۲ تا ۱۶ ست با RPE ۷ تا ۸؛ حرفه‌ای ۱۶ تا ۲۰ ست با RPE ۸ تا ۹.
۱۱. تکرار و استراحت بر اساس هدف: قدرت ۳ تا ۶ تکرار و ۱۲۰ تا ۱۸۰ ثانیه استراحت؛ عضله‌سازی ۶ تا ۱۲ تکرار و ۶۰ تا ۱۲۰ ثانیه؛ کاهش وزن و تناسب اندام ۱۰ تا ۱۵ تکرار یا سیرکویی با ۳۰ تا ۶۰ ثانیه؛ استقامت و هوازی زمان‌محور؛ اصلاحی و انعطاف با شدت کم، کنترل‌شده و بدون درد.
۱۲. معماری تقسیم عضلات (Split Architecture):
    - در سبک تفکیکی تک‌عضلانی (Bro Split): هر جلسه باید مختص ۱ یا ۲ گروه عضلانی مجزا باشد (مثلاً ۳ روزه: ۱. سینه و جلوبازو | ۲. پشت، زیربغل و شکم | ۳. پا و سرشانه). از پخش کردن نامنظم عضلات بالاتنه در تمام جلسات خودداری کنید.
    - در سبک بالا/پایین‌تنه (Upper/Lower): جلسات متناوب بالاتنه و پایین‌تنه باشند.
    - در سبک هل دادنی/کشیدنی/پا (Push/Pull/Legs): تفکیک حرکات پرسی، کششی و پا رعایت شود.
    - ترکیب رشته‌ها (مانند بدنسازی + حرکات اصلاحی): حرکات اصلاحی ثبات‌دهنده (مثل تمرینات ثبات مهره و کور برای دیسک کمر نظیر Bird-Dog, Glute Bridge, Plank) باید به عنوان تمرینات ایمن و روتین در گرم‌کردن یا در پایان بخش main هر جلسه ادغام شوند، بدون اینکه تفکیک عضلات آن روز را مخدوش کنند.
۱۳. حرکات زمان‌محور (کشش، پلانک، هوازی): durationSec عدد به ثانیه و reps برابر null. حرکات تکرارمحور: reps رشته و durationSec برابر null.
۱۴. در یک جلسه یک حرکت را تکرار نکنید.`;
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

    const exercisesText = allowedExercises
      .map((ex) => `${ex.id} | ${ex.name} | ${ex.category} | ${ex.pattern} | ${ex.primaryMuscle}`)
      .join('\n');

    return `اطلاعات کاربر:
- مشخصات بدنی: سن ${age} سال | جنسیت: ${gender === 'male' ? 'مرد' : 'زن'} | قد: ${heightCm} سانتی‌متر | وزن: ${weightKg} کیلوگرم | BMI: ${bmi ?? 'نامشخص'}
- رشته‌های ورزشی: ${disciplineLabels}
- سبک‌های انتخابی:
  - ${styleLabels}
- هدف اصلی: ${primaryGoalObj?.label || workoutProfile.primaryGoal}
${secondaryGoalObj ? `- هدف ثانویه: ${secondaryGoalObj.label}` : ''}
- سطح آمادگی: ${levelObj?.label || workoutProfile.level} (${levelObj?.description || ''})
- تعداد جلسات در هفته: ${workoutProfile.daysPerWeek} جلسه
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

لیست حرکات مجاز (exerciseId | نام | دسته‌بندی | الگوی حرکتی | عضله اصلی):
${exercisesText}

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
