export const DISCIPLINES = [
  {
    id: 'bodybuilding',
    label: 'بدنسازی',
    description: 'توسعه حجم عضلانی، هیپرتروفی و افزایش قدرت ساختاری بدن با وزنه‌های آزاد و دستگاه‌ها.',
  },
  {
    id: 'fitness',
    label: 'فیتنس و تناسب اندام',
    description: 'بهبود ترکیب بدنی، چربی‌سوزی، تقویت استقامت عضلانی و تناسب اندام عمومی.',
  },
  {
    id: 'corrective',
    label: 'حرکات اصلاحی',
    description: 'اصلاح پاسچر، برطرف کردن ناهنجاری‌های قامتی و کاهش دردهای عضلانی-اسکلتی.',
  },
  {
    id: 'cardio',
    label: 'کاردیو و سلامت قلب',
    description: 'بهبود ظرفیت هوازی، تقویت سلامت قلب و عروق و چربی‌سوزی.',
  },
  {
    id: 'flexibility',
    label: 'انعطاف‌پذیری و تحرک‌پذیری',
    description: 'افزایش دامنه حرکتی مفاصل، کاهش خشکی عضلانی و بهبود ریکاوری.',
  },
];

export const STYLES = [
  // Bodybuilding styles
  {
    id: 'full_body',
    disciplineId: 'bodybuilding',
    label: 'فول بادی (Full Body)',
    description: 'تمرین کل گروه‌های عضلانی اصلی در هر جلسه. مناسب افراد مبتدی تا متوسط.',
    minDays: 2,
    maxDays: 4,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate'],
  },
  {
    id: 'upper_lower',
    disciplineId: 'bodybuilding',
    label: 'بالاتنه / پایین‌تنه (Upper / Lower)',
    description: 'تفکیک برنامه به جلسات مجزای بالاتنه و پایین‌تنه.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 4,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'push_pull_legs',
    disciplineId: 'bodybuilding',
    label: 'پوش، پول، لگ (Push / Pull / Legs)',
    description: 'تفکیک حرکات بر اساس الگوی هل‌دادن (پوش)، کشش (پول) و عضلات پا (لگ).',
    minDays: 3,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['intermediate', 'advanced'],
  },
  {
    id: 'bro_split',
    disciplineId: 'bodybuilding',
    label: 'تفکیکی تک‌عضله‌ای (Bro Split)',
    description: 'تمرین کامل یک یا دو گروه عضلانی خاص در هر جلسه تمرینی.',
    minDays: 3,
    maxDays: 6,
    recommendedDays: 5,
    levels: ['intermediate', 'advanced'],
  },
  {
    id: 'phul',
    disciplineId: 'bodybuilding',
    label: 'قدرت و هیپرتروفی (PHUL)',
    description: 'ترکیب روزهای تمرین قدرتی سنگین با روزهای تمرین حجم‌دهی و هیپرتروفی.',
    minDays: 3,
    maxDays: 5,
    recommendedDays: 4,
    levels: ['intermediate', 'advanced'],
  },
  {
    id: 'strength_5x5',
    disciplineId: 'bodybuilding',
    label: 'قدرت ۵×۵ (Strength 5x5)',
    description: 'تمرینات چندمفصلی سنگین با ۵ ست و ۵ تکرار برای افزایش حداکثر قدرت پایه.',
    minDays: 2,
    maxDays: 4,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },

  // Fitness styles
  {
    id: 'hiit',
    disciplineId: 'fitness',
    label: 'اینتروال پرشدت (HIIT)',
    description: 'تناوب بین بازه‌های فعالیت شدید و استراحت کوتاه برای چربی‌سوزی سریع.',
    minDays: 2,
    maxDays: 4,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'circuit',
    disciplineId: 'fitness',
    label: 'تمرین دایره‌ای (Circuit Training)',
    description: 'مجموعه‌ای از حرکات متوالی با حداقل استراحت بین ایستگاه‌ها.',
    minDays: 2,
    maxDays: 5,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'functional',
    disciplineId: 'fitness',
    label: 'فانکشنال (Functional Fitness)',
    description: 'تمرینات کاربردی برای تعادل، چابکی و تقویت الگوی حرکتی روزمره.',
    minDays: 2,
    maxDays: 5,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'bodyweight',
    disciplineId: 'fitness',
    label: 'کالیستنیکس و وزن بدن (Bodyweight)',
    description: 'تمرینات بدون تجهیزات و متکی بر وزن بدن برای تقویت کنترل بدنی.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'cross_training',
    disciplineId: 'fitness',
    label: 'کراس ترینینگ (Cross Training)',
    description: 'ترکیب تمرینات قدرتی، استقامتی و هوازی برای آمادگی همه‌جانبه.',
    minDays: 3,
    maxDays: 5,
    recommendedDays: 4,
    levels: ['intermediate', 'advanced'],
  },

  // Corrective styles
  {
    id: 'low_back_disc',
    disciplineId: 'corrective',
    label: 'مراقبت دیسک و کمر',
    description: 'تمرینات ثبات‌دهنده کور و ستون فقرات برای کاهش فشار بر دیسک کمر.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'knee_care',
    disciplineId: 'corrective',
    label: 'تقویت و مراقبت زانو',
    description: 'تقویت عضلات چهارسر و همسترینگ جهت ثبات مفصل زانو.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'shoulder_care',
    disciplineId: 'corrective',
    label: 'ثبات و مراقبت شانه',
    description: 'تقویت روتاتور کاف و عضلات ثبات‌دهنده کتف برای رفع درد شانه.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'neck_posture',
    disciplineId: 'corrective',
    label: 'اصلاح پاسچر گردن و شانه',
    description: 'اصلاح سندرم سر به جلو و گردپشتی شانه.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'kyphosis_lordosis',
    disciplineId: 'corrective',
    label: 'اصلاح کایفوز و لوردوز',
    description: 'اصلاح قوس‌های غیرطبیعی ستون فقرات (قوز پشتی و گودی کمر).',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'flat_feet',
    disciplineId: 'corrective',
    label: 'تقویت قوس کف پا',
    description: 'تمرینات تقویت عضلات کف پا و بهبود ثبات مچ پا.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },

  // Cardio styles
  {
    id: 'walking_progression',
    disciplineId: 'cardio',
    label: 'پیاده‌روی پیشرونده',
    description: 'برنامه پیاده‌روی هوازی تدریجی برای مبتدیان و سلامت عمومی.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate'],
  },
  {
    id: 'couch_to_5k',
    disciplineId: 'cardio',
    label: 'آمادگی دویدن (Couch to 5K)',
    description: 'برنامه تدریجی تناوب پیاده‌روی و دویدن برای رسیدن به ۵ کیلومتر.',
    minDays: 3,
    maxDays: 4,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate'],
  },
  {
    id: 'liss',
    disciplineId: 'cardio',
    label: 'هوازی شدت پایین تداومی (LISS)',
    description: 'تمرینات هوازی مداوم با شدتی یکنواخت و ملایم.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'interval_cardio',
    disciplineId: 'cardio',
    label: 'کاردیو اینتروال',
    description: 'تناوب بین بازه‌های سرعت بالا و بازه‌های ریکاوری.',
    minDays: 2,
    maxDays: 5,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },

  // Flexibility styles
  {
    id: 'stretching',
    disciplineId: 'flexibility',
    label: 'کشش عمومی',
    description: 'تمرینات کششی ایستا و پویا برای افزایش انعطاف کلی بدن.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'mobility',
    disciplineId: 'flexibility',
    label: 'تحرک‌پذیری مفاصل (Mobility)',
    description: 'تمرینات اختصاصی روان‌سازی مفاصل و افزایش دامنه حرکتی.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'yoga_basic',
    disciplineId: 'flexibility',
    label: 'یوگا پایه',
    description: 'تمرینات پایه یوگا برای انعطاف، تعادل و تمرکز ذهن و بدن.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
  {
    id: 'pilates_basic',
    disciplineId: 'flexibility',
    label: 'پیلاتس پایه',
    description: 'تمرینات کنترل بدنی و تقویت عضلات عمقی کور.',
    minDays: 2,
    maxDays: 6,
    recommendedDays: 3,
    levels: ['beginner', 'intermediate', 'advanced'],
  },
];

export const GOALS = [
  {
    id: 'muscle_gain',
    label: 'افزایش حجم عضلانی (هیپرتروفی)',
    compatibleDisciplines: ['bodybuilding', 'fitness'],
  },
  {
    id: 'fat_loss',
    label: 'کاهش چربی و وزن',
    compatibleDisciplines: ['bodybuilding', 'fitness', 'cardio'],
  },
  {
    id: 'strength',
    label: 'افزایش حداکثر قدرت عضلانی',
    compatibleDisciplines: ['bodybuilding', 'fitness'],
  },
  {
    id: 'general_fitness',
    label: 'آمادگی جسمانی و سلامت عمومی',
    compatibleDisciplines: ['bodybuilding', 'fitness', 'cardio', 'flexibility'],
  },
  {
    id: 'endurance',
    label: 'افزایش استقامت قلبی-عروقی',
    compatibleDisciplines: ['fitness', 'cardio'],
  },
  {
    id: 'pain_relief',
    label: 'کاهش درد و بازتوانی عضلانی',
    compatibleDisciplines: ['corrective', 'flexibility'],
  },
  {
    id: 'posture_correction',
    label: 'اصلاح پاسچر و ساختار قامتی',
    compatibleDisciplines: ['corrective', 'flexibility'],
  },
  {
    id: 'flexibility',
    label: 'افزایش انعطاف‌پذیری و تحرک‌پذیری',
    compatibleDisciplines: ['flexibility', 'corrective'],
  },
];

export const LEVELS = [
  {
    id: 'beginner',
    label: 'مبتدی',
    description: 'کمتر از ۶ ماه سابقه',
  },
  {
    id: 'intermediate',
    label: 'متوسط',
    description: '۶ ماه تا ۲ سال سابقه',
  },
  {
    id: 'advanced',
    label: 'پیشرفته',
    description: 'بیش از ۲ سال سابقه',
  },
  {
    id: 'elite',
    label: 'حرفه‌ای',
    description: 'ورزشکار حرفه‌ای و باسابقه',
  },
];

export const MIN_SESSION_MINUTES = 10;
export const MAX_SESSION_MINUTES = 180;
export const SESSION_MINUTES = [20, 30, 45, 60, 75, 90];

export const LOCATIONS = [
  { id: 'gym', label: 'باشگاه ورزشی' },
  { id: 'home', label: 'خانه' },
];

export const EQUIPMENT = [
  { id: 'none', label: 'وزن بدن (بدون ابزار)' },
  { id: 'dumbbell', label: 'دمبل' },
  { id: 'barbell', label: 'هالتر' },
  { id: 'kettlebell', label: 'کتل‌بل' },
  { id: 'resistance_band', label: 'کش مقاومت / کش کششی' },
  { id: 'pull_up_bar', label: 'میله بارفیکس' },
  { id: 'bench', label: 'نیمکت ورزشی' },
  { id: 'machine', label: 'دستگاه بدنسازی' },
  { id: 'cable', label: 'دستگاه سیم‌کش' },
  { id: 'mat', label: 'مت ورزشی' },
  { id: 'treadmill', label: 'تردمیل' },
  { id: 'stationary_bike', label: 'دوچرخه ثابت' },
  { id: 'jump_rope', label: 'طناب زدن' },
];

export const INJURY_AREAS = [
  {
    id: 'low_back_disc',
    label: 'دیسک کمر',
    description: 'درد یا سابقه آسیب دیسک در ناحیه فیله و کمر',
  },
  {
    id: 'low_back_pain',
    label: 'کمردرد عمومی',
    description: 'کوفتگی یا گرفتگی عمومی عضلات فیله کمر',
  },
  {
    id: 'neck_disc',
    label: 'آسیب یا دیسک گردن',
    description: 'درد یا محدودیت حرکتی در ناحیه گردن',
  },
  {
    id: 'knee',
    label: 'آسیب مفصل زانو',
    description: 'درد زانو، منیسک یا رباط‌ها',
  },
  {
    id: 'shoulder',
    label: 'آسیب مفصل شانه',
    description: 'درد شانه، روتاتور کاف یا گیرافتادگی',
  },
  {
    id: 'elbow',
    label: 'آسیب آرنج',
    description: 'درد آرنج (تنس‌بازان یا گلف‌بازان)',
  },
  {
    id: 'wrist',
    label: 'آسیب مچ دست',
    description: 'درد مچ دست یا سندروم تونل کارپال',
  },
  {
    id: 'ankle',
    label: 'آسیب مچ پا',
    description: 'پیچ‌خوردگی یا ضعف مچ پا',
  },
  {
    id: 'hip',
    label: 'آسیب مفصل ران و لگن',
    description: 'محدودیت یا درد در مفصل ران و لگن',
  },
];

export const MEDICAL_CONDITIONS = [
  {
    id: 'heart_condition',
    label: 'عارضه قلبی-عروقی',
    description: 'سابقه عارضه یا بیماری قلبی ثبت‌شده',
    requiresReferral: true,
  },
  {
    id: 'hypertension',
    label: 'فشار خون بالا',
    description: 'فشار خون کنترل‌نشده یا تحت درمان',
    requiresReferral: false,
  },
  {
    id: 'pregnancy',
    label: 'بارداری',
    description: 'دوران بارداری',
    requiresReferral: true,
  },
  {
    id: 'recent_surgery',
    label: 'جراحی اخیر',
    description: 'عمل جراحی در شش ماه گذشته',
    requiresReferral: true,
  },
];

export const INJURIES = [...INJURY_AREAS, ...MEDICAL_CONDITIONS];

export const MAX_DISCIPLINES = 2;
export const MIN_DAYS_PER_WEEK = 2;
export const MAX_DAYS_PER_WEEK = 6;
