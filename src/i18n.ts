import { useEffect, useState } from 'react'

export type Language = 'ar' | 'en'

const translations: Record<string, string> = Object.fromEntries([
  ['القائمة الرئيسية', 'Main menu'],
  ['نظرة عامة', 'Overview'],
  ['كل المعاملات', 'All cases'],
  ['معاملة جديدة', 'New case'],
  ['الوثائق', 'Documents'],
  ['الإدارة', 'Administration'],
  ['الموظفون', 'Employees'],
  ['الحسابات', 'Accounts'],
  ['إعدادات النظام', 'System settings'],
  ['مدير النظام', 'System administrator'],
  ['مدير', 'Manager'],
  ['موظف', 'Employee'],
  ['تسجيل الخروج', 'Sign out'],
  ['العمليات', 'Operations'],
  ['المعاملات', 'Cases'],
  ['الإشعارات', 'Notifications'],
  ['إدارة معاملات الفيزا،', 'Visa case management,'],
  ['بصورة أوضح.', 'made clearer.'],
  ['منصة داخلية لمتابعة معاملات التأشيرات والوثائق والـ Pipelines.', 'An internal platform to track visa applications, documents, and pipelines.'],
  ['البريد الإلكتروني', 'Email address'],
  ['كلمة المرور', 'Password'],
  ['جارٍ تسجيل الدخول...', 'Signing in...'],
  ['تسجيل الدخول', 'Sign in'],
  ['دخول مخصص لموظفي Blue Line Travel', 'For Blue Line Travel staff only'],
  ['كل معاملة', 'Every application'],
  ['إلها مسار واضح.', 'has a clear path.'],
  ['متابعة منظمة من أول تواصل إلى صدور القرار.', 'Organized tracking from first contact to final decision.'],
  ['ملف مستقل لكل طلب', 'A separate file for every application'],
  ['Pipelines واضحة', 'Clear pipelines'],
  ['صلاحيات حسب الدور', 'Role-based access'],
  ['أهلاً ', 'Welcome, '],
  ['هذا ملخص حركة معاملات الفيزا.', 'Here is your visa operations summary.'],
  ['إدارة بيانات الدول وأنواع التأشيرات والـ Pipelines.', 'Manage countries, visa types, and pipelines.'],
  ['رفع ومراجعة مستندات كل معاملة ضمن مساحة تخزين خاصة.', 'Upload and review each case document in private storage.'],
  ['إجمالي المعاملات', 'Total cases'],
  ['كل الملفات المسجلة', 'All registered files'],
  ['قيد الإجراء', 'In progress'],
  ['معاملات مفتوحة حالياً', 'Currently open cases'],
  ['متجاوزة الموعد', 'Overdue'],
  ['تحتاج إلى متابعة', 'Need follow-up'],
  ['مكتملة', 'Completed'],
  ['تم إنهاء إجراءاتها', 'Successfully processed'],
  ['آخر المعاملات', 'Recent cases'],
  ['أحدث الملفات التي تم إنشاؤها', 'Latest created files'],
  ['عرض الكل', 'View all'],
  ['توزيع الملفات حسب Pipeline', 'Cases grouped by pipeline'],
  ['أضف Pipelines من إعدادات النظام حتى تظهر هنا.', 'Add pipelines in system settings to see them here.'],
  ['تظهر المعاملات داخل Pipeline المخصصة لها.', 'Applications appear inside their assigned pipeline.'],
  ['سجل المعاملات', 'Case register'],
  ['ملف', 'files'],
  ['ابحث بالاسم أو رقم المعاملة...', 'Search by name or case number...'],
  ['طريقة عرض المعاملات', 'Case display mode'],
  ['عرض جدولي', 'Table view'],
  ['جدول', 'Table'],
  ['عرض كانبان', 'Kanban view'],
  ['نظام متابعة معاملات التأشيرات · إصدار أولي', 'Visa case tracking system · Initial release'],
  ['جارٍ تحميل بيانات النظام...', 'Loading system data...'],
  ['رقم المعاملة', 'Case number'],
  ['اسم العميل', 'Customer name'],
  ['الأولوية', 'Priority'],
  ['الحالة', 'Status'],
  ['تاريخ الإنشاء', 'Created date'],
  ['ماكو معاملات لحد الآن', 'No cases yet'],
  ['أنشئ أول معاملة حتى تبدأ المتابعة.', 'Create the first case to start tracking.'],
  ['بدون رقم', 'No number'],
  ['بدون رقم هاتف', 'No phone number'],
  ['بدون رقم', 'No number'],
  ['عاجل', 'Urgent'],
  ['مرتفع', 'High'],
  ['منخفض', 'Low'],
  ['اعتيادي', 'Normal'],
  ['معلقة', 'On hold'],
  ['ملغاة', 'Cancelled'],
  ['قيد الإجراء', 'In progress'],
  ['لا توجد معاملات', 'No cases'],
  ['إنشاء معاملة جديدة', 'Create a new case'],
  ['كل طلب يُحفظ كملف مستقل للعميل.', 'Each application is saved as a separate customer file.'],
  ['اسم العميل', 'Customer name'],
  ['الاسم الكامل', 'Full name'],
  ['رقم الهاتف', 'Phone number'],
  ['الدولة', 'Country'],
  ['اختر الدولة', 'Select country'],
  ['نوع الفيزا', 'Visa type'],
  ['اختر النوع', 'Select type'],
  ['Pipeline', 'Pipeline'],
  ['اختر Pipeline', 'Select pipeline'],
  ['إلغاء', 'Cancel'],
  ['جارٍ الحفظ...', 'Saving...'],
  ['حفظ المعاملة', 'Save case'],
  ['باقي ربط إعدادات الدخول', 'Finish connecting sign-in settings'],
  ['واجهة النظام جاهزة. أضف بيانات Supabase العامة إلى متغيرات البيئة حتى نفعّل تسجيل الدخول.', 'The application is ready. Add your public Supabase environment values to enable sign-in.'],
  ['استخدم anon / publishable key فقط. لا تضع service role key في الواجهة.', 'Use only the anon / publishable key. Never put the service role key in the frontend.'],
  ['الدول', 'Countries'],
  ['أنواع التأشيرات', 'Visa types'],
  ['Pipelines', 'Pipelines'],
  ['تم الحفظ بنجاح', 'Saved successfully'],
  ['اسم الدولة', 'Country name'],
  ['ISO2 (اختياري)', 'ISO2 (optional)'],
  ['إضافة دولة', 'Add country'],
  ['لا توجد دول مضافة بعد', 'No countries added yet'],
  ['مثال: سياحية / عمل / دراسة', 'Example: Tourist / Work / Study'],
  ['إضافة نوع', 'Add type'],
  ['لا توجد أنواع تأشيرات', 'No visa types'],
  ['اسم Pipeline', 'Pipeline name'],
  ['إضافة Pipeline', 'Add Pipeline'],
  ['لا توجد معاملات بعد', 'No cases yet'],
  ['أنشئ معاملة أولاً حتى تتمكن من إرفاق وثائقها.', 'Create a case first to attach its documents.'],
  ['وثائق المعاملة', 'Case documents'],
  ['الملفات محفوظة في مخزن خاص ولا تُعرض بروابط عامة.', 'Files are stored privately and are not exposed through public links.'],
  ['تحديث', 'Refresh'],
  ['اختر المعاملة', 'Select case'],
  ['رقم المعاملة غير متوفر', 'Case number unavailable'],
  ['ملف مرفوع', 'uploaded files'],
  ['جارٍ تحميل الوثائق...', 'Loading documents...'],
  ['نوع مستند غير معروف', 'Unknown document type'],
  ['مطلوب', 'Required'],
  ['اختياري', 'Optional'],
  ['مرفوع', 'Uploaded'],
  ['بانتظار الرفع', 'Awaiting upload'],
  ['مقبول', 'Approved'],
  ['مرفوض', 'Rejected'],
  ['بانتظار المراجعة', 'Pending review'],
  ['تنزيل الملف', 'Download file'],
  ['جارٍ الرفع...', 'Uploading...'],
  ['رفع نسخة جديدة', 'Upload new version'],
  ['رفع المستند', 'Upload document'],
  ['ماكو متطلبات وثائق معرفة لهذا النوع', 'No document requirements defined for this type'],
  ['أضف أنواع المستندات ومتطلباتها من إعدادات النظام، وبعدها راح تظهر هنا تلقائياً.', 'Add document types and requirements in system settings; they will appear here automatically.'],
  ['الحد الأعلى للملف الواحد 20 MB. الأنواع المدعومة: PDF، الصور، Word وExcel.', 'Maximum file size: 20 MB. Supported formats: PDF, images, Word, and Excel.'],
  ['حجم الملف يتجاوز الحد المسموح (20 MB).', 'File exceeds the maximum allowed size (20 MB).'],
  ['نوع الملف غير مدعوم. ارفع PDF أو صورة أو ملف Word/Excel.', 'Unsupported file type. Upload a PDF, image, Word, or Excel file.'],
  ['تعذر إنشاء رابط التنزيل.', 'Could not create download link.'],
  ['إدارة الوثائق', 'Document management'],
  ['نظام متابعة معاملات التأشيرات', 'Visa application tracking system'],
  ['إغلاق القائمة', 'Close menu'],
  ['VISA OPERATIONS / 01', 'VISA OPERATIONS / 01'],
  ['عمليات التأشيرات', 'Visa operations'],
  ['إدارة معاملات الفيزا،', 'Visa case management,'],
  ['مستخدم', 'User'],
  ['كل المعاملات', 'All cases'],
  ['إجمالي المعاملات', 'Total cases'],
  ['بدون رقم هاتف', 'No phone number'],
  ['NEW APPLICATION', 'NEW APPLICATION'],
  ['إنشاء معاملة جديدة', 'Create a new case'],
  ['رقم الهاتف', 'Phone number'],
  ['اسم العميل', 'Customer name'],
  ['اختر النوع', 'Select type'],
  ['اختر الدولة', 'Select country'],
  ['اختر Pipeline', 'Select pipeline'],
  ['الاسم الكامل', 'Full name'],
  ['كل طلب يُحفظ كملف مستقل للعميل.', 'Each application is saved as a separate customer file.'],
  ['ماكو معاملات لحد الآن', 'No cases yet'],
  ['ماكو متطلبات وثائق معرفة لهذا النوع', 'No document requirements defined for this type'],
  ['أنشئ أول معاملة حتى تبدأ المتابعة.', 'Create the first case to start tracking.'],
  ['أضف أنواع المستندات ومتطلباتها من إعدادات النظام، وبعدها راح تظهر هنا تلقائياً.', 'Add document types and requirements in system settings; they will appear here automatically.'],
  ['تم رفع «', 'Uploaded “'],
  ['» بنجاح.', '” successfully.'],
  ['تم رفع الملف لكن تعذر تسجيله في المعاملة: ', 'The file was uploaded but could not be recorded on the case: '],
  ['لا توجد معاملات بعد', 'No cases yet'],
  ['أنشئ معاملة أولاً حتى تتمكن من إرفاق وثائقها.', 'Create a case first to attach its documents.'],
  ['رقم المعاملة غير متوفر', 'Case number unavailable'],
  ['حجم الملف يتجاوز الحد المسموح (20 MB).', 'File exceeds the maximum allowed size (20 MB).'],
  ['نوع الملف غير مدعوم. ارفع PDF أو صورة أو ملف Word/Excel.', 'Unsupported file type. Upload a PDF, image, Word, or Excel file.'],
  ['تعذر إنشاء رابط التنزيل.', 'Could not create download link.'],
  ['تم رفع الملف', 'File uploaded'],
  ['الملفات محفوظة في مخزن خاص ولا تُعرض بروابط عامة.', 'Files are stored privately and are not exposed through public links.'],
  ['ISO2 (اختياري)', 'ISO2 (optional)'],
  ['مثال: سياحية / عمل / دراسة', 'Example: Tourist / Work / Study'],
  ['لا توجد دول مضافة بعد', 'No countries added yet'],
  ['لا توجد أنواع تأشيرات', 'No visa types'],
  ['لا توجد Pipelines', 'No pipelines'],
  ['صلاحيات حسب الدور', 'Role-based access'],
['اسم Pipeline', 'Pipeline name'],
  ['اسم Pipeline جديد', 'New pipeline name'],
  ['جارٍ الإنشاء...', 'Creating...'],
  ['إضافة Pipeline', 'Add Pipeline'],
  ['ماكو Pipelines بعد', 'No pipelines yet'],
  ['أنشئ أول Pipeline حتى تبدأ بتنظيم طلبات الفيزا.', 'Create the first pipeline to start organizing visa applications.'],
  ['ما تم إنشاء Pipelines لحد الآن.', 'Pipelines have not been created yet.'],
  ['نقل إلى Pipeline', 'Move to pipeline'],
  ['اسحب الطلب إلى هنا', 'Drag an application here'],
  ['عمليات التأشيرات / 01', 'VISA OPERATIONS / 01'],
  ['كل رحلة', 'Every journey'],
  ['تبدأ بمسار واضح.', 'starts with a clear path.'],
  ['إدارة متكاملة لمعاملات التأشيرات، من أول تواصل إلى القرار النهائي.', 'Seamless visa operations, from first contact to final decision.'],
  ['ملف مستقل لكل معاملة', 'A separate file for every application'],
  ['تابع كل مرحلة بسهولة', 'Track every stage'],
  ['صلاحيات حسب دور الموظف', 'Role-based access'],
  ['الدول', 'Countries'],
  ['اسم الدولة', 'Country name'],
  ['ISO2 (اختياري)', 'ISO2 (optional)'],
  ['إضافة دولة', 'Add country'],
  ['لا توجد دول مضافة بعد', 'No countries have been added yet'],
  ['أنواع التأشيرات', 'Visa types'],
  ['اختر الدولة', 'Select country'],
  ['مثال: سياحية / عمل / دراسة', 'Example: Tourist / Work / Study'],
  ['إضافة نوع', 'Add type'],
  ['لا توجد أنواع تأشيرات', 'No visa types have been added'],
  ['اسم Pipeline', 'Pipeline name'],
  ['إضافة Pipeline', 'Add pipeline'],
  ['لا توجد Pipelines', 'No pipelines'],
  ['غير متصل', 'Disconnected'],
  ['فشل الاتصال بالخدمة', 'Service connection failed'],
  ['تعذر تحميل الإعدادات', 'Could not load settings'],
  ['تم الاتصال بـ Gemini وجلب ', 'Connected to Gemini and retrieved '],
  [' موديل متاح.', ' available models.'],
  ['تعذر جلب الموديلات', 'Could not retrieve models'],
  ['تم حفظ إعدادات Gemini بنجاح. الموديل النشط: ', 'Gemini settings saved. Active model: '],
  ['تعذر حفظ الإعدادات', 'Could not save settings'],
  ['إعدادات الذكاء الاصطناعي', 'AI settings'],
  ['إدارة مفتاح API واختيار موديل قراءة الجوازات', 'Manage the API key and passport recognition model'],
  ['متصل', 'Connected'],
  ['غير مضبوط', 'Not configured'],
  ['جارٍ تحميل إعدادات Gemini...', 'Loading Gemini settings...'],
  ['مفتاح محفوظ — اكتب مفتاحاً جديداً للاستبدال', 'Key saved — enter a new key to replace it'],
  ['ألصق Gemini API Key هنا', 'Paste Gemini API key here'],
  ['الموديل النشط', 'Active model'],
  ['سريع واقتصادي', 'Fast and cost-efficient'],
  ['جلب الموديلات', 'Fetch models'],
  ['جارٍ الحفظ والاختبار...', 'Saving and testing...'],
  ['اختبار الاتصال وحفظ الإعدادات', 'Test connection and save settings'],
  ['المفتاح محفوظ على السيرفر ولا يظهر للموظفين.', 'The key is stored on the server and is hidden from staff.'],
  ['حجم الملف يتجاوز الحد المسموح (20 MB).', 'File exceeds the maximum allowed size (20 MB).'],
  ['نوع الملف غير مدعوم. ارفع PDF أو صورة أو ملف Word/Excel.', 'Unsupported file type. Upload a PDF, image, or Word/Excel file.'],
  ['تم رفع الملف لكن تعذر تسجيله في المعاملة: ', 'The file was uploaded but could not be linked to the case: '],
  ['تم رفع «', 'Uploaded “'],
  ['» بنجاح.', '” successfully.'],
  ['تعذر إنشاء رابط التنزيل.', 'Could not create download link.'],
  ['لا توجد معاملات بعد', 'No applications yet'],
  ['أنشئ معاملة أولاً حتى تتمكن من إرفاق وثائقها.', 'Create an application first to attach its documents.'],
  ['وثائق المعاملة', 'Application documents'],
  ['الملفات محفوظة في مخزن خاص ولا تُعرض بروابط عامة.', 'Files are stored privately and are not exposed through public links.'],
  ['تحديث', 'Refresh'],
  ['اختر المعاملة', 'Select application'],
  ['رقم المعاملة غير متوفر', 'Application number unavailable'],
  ['ملف مرفوع', 'Uploaded files'],
  ['جارٍ تحميل الوثائق...', 'Loading documents...'],
  ['نوع مستند غير معروف', 'Unknown document type'],
  ['مطلوب', 'Required'],
  ['اختياري', 'Optional'],
  ['مرفوع', 'Uploaded'],
  ['بانتظار الرفع', 'Awaiting upload'],
  ['مقبول', 'Approved'],
  ['مرفوض', 'Rejected'],
  ['بانتظار المراجعة', 'Pending review'],
  ['تنزيل الملف', 'Download file'],
  ['جارٍ الرفع...', 'Uploading...'],
  ['رفع نسخة جديدة', 'Upload new version'],
  ['رفع المستند', 'Upload document'],
  ['ماكو متطلبات وثائق معرفة لهذا النوع', 'No document requirements are defined for this type'],
  ['أضف أنواع المستندات ومتطلباتها من إعدادات النظام، وبعدها راح تظهر هنا تلقائياً.', 'Add document types and requirements in system settings; they will appear here automatically.'],
  ['الحد الأعلى للملف الواحد 20 MB. الأنواع المدعومة: PDF، الصور، Word وExcel.', 'Maximum file size: 20 MB. Supported formats: PDF, images, Word, and Excel.'],
  ['تعذر إنشاء Pipeline', 'Could not create pipeline'],
  ['تعذر حذف Pipeline', 'Could not delete pipeline'],
  ['تعذر نقل الطلب', 'Could not move application'],
  ['لا يمكن حذف Pipeline تحتوي على معاملات. انقل المعاملات أولاً.', 'This pipeline contains applications and cannot be deleted. Move the applications first.'],
  ['تأكيد حذف Pipeline', 'Confirm pipeline deletion'],
  ['لا يمكن حذفها إذا تحتوي على معاملات.', 'It cannot be deleted while it contains applications.'],
  ['ارفع صورة JPG أو PNG أو WEBP أو ملف PDF فقط.', 'Upload a JPG, PNG, WEBP, or PDF file only.'],
  ['حتى يقدر Gemini يقرأ الجواز، خلي حجم ملف القراءة أقل من 4 MB. تگدر ترفعه كمرفق عادي لحد 20 MB.', 'For Gemini to read the passport, keep the scan under 4 MB. You can upload regular attachments up to 20 MB.'],
  ['تعذر قراءة الملف', 'Could not read file'],
  ['تعذر الاتصال بخدمة قراءة الجواز.', 'Could not connect to the passport recognition service.'],
  ['لم يتم استخراج بيانات من الملف.', 'No data could be extracted from the file.'],
  ['تمت قراءة البيانات بواسطة Gemini. راجع الحقول وصحّح أي معلومة قبل الحفظ.', 'Gemini extracted the data. Review the fields and correct any details before saving.'],
  ['فشلت قراءة الجواز بواسطة Gemini.', 'Gemini could not read the passport.'],
  ['أدخل الاسم الأول واسم العائلة.', 'Enter the first and last name.'],
  ['تعذر إنشاء المعاملة', 'Could not create application'],
  ['يتجاوز 20 MB.', 'exceeds 20 MB.'],
  ['غير مدعوم. ارفع PDF أو صورة.', 'is unsupported. Upload a PDF or image.'],
  ['تم تحديث مرفقات المعاملة.', 'Application attachments updated.'],
  ['تعذر فتح الملف', 'Could not open file'],
  ['إضافة مرفقات', 'Add attachments'],
  ['لا توجد مرفقات لهذه المعاملة بعد.', 'There are no attachments for this application yet.'],
  ['جارٍ رفع المرفقات...', 'Uploading attachments...'],
  ['إغلاق', 'Close'],
  ['معاينة الجواز', 'Passport preview'],
  ['اسحب صورة الجواز أو ملف PDF هنا', 'Drop a passport image or PDF here'],
  ['ستظهر المعاينة هنا بحجم كبير حتى تتأكد من البيانات بعينك', 'A large preview will appear here so you can visually verify the details'],
  ['تغيير ملف الجواز', 'Change passport file'],
  ['اختيار صورة الجواز', 'Choose passport image'],
  ['جاري تحليل الجواز بواسطة Gemini...', 'Gemini is analyzing the passport...'],
  ['ملف مرفق', 'Attachment'],
  ['إزالة المرفق', 'Remove attachment'],
  ['أي صورة أو PDF تضيفه كمرفق راح تظهر معاينته هنا.', 'Any image or PDF attachment you add will be previewed here.'],
  ['صور أو ملفات PDF · الحد الأعلى 20 MB لكل ملف', 'Images or PDFs · 20 MB maximum per file'],
  ['جارٍ الحفظ والرفع...', 'Saving and uploading...'],
  ['جاري قراءة الجواز...', 'Reading passport...'],
  ['إجمالي المعاملات', 'Total applications'],
  ['عدد الملفات داخل كل Pipeline', 'Number of applications in each pipeline'],
  ['أضف Pipeline حتى تظهر هنا.', 'Add a pipeline to see it here.'],
  ['إغلاق القائمة', 'Close menu'],
  ['الإشعارات', 'Notifications'],
  ['تسجيل الخروج', 'Sign out'],
  ['مستخدم', 'User'],
])

const englishToArabic: Record<string, string> = Object.fromEntries(
  Object.entries(translations)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([ar, en]) => [en, ar])
)

function replaceDictionary(value: string, dictionary: Record<string, string>) {
  let result = value
  for (const [source, target] of Object.entries(dictionary)) {
    if (source) result = result.replaceAll(source, target)
  }
  return result
}

function translate(value: string) {
  return replaceDictionary(value, translations)
}

function translateToArabic(value: string) {
  return replaceDictionary(value, englishToArabic)
}

export function useLanguage() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('blueline-language') === 'en' ? 'en' : 'ar' } catch { return 'ar' }
  })
  const isEnglish = language === 'en'

  useEffect(() => {
    const root = document.documentElement
    root.lang = language
    root.dir = isEnglish ? 'ltr' : 'rtl'
    try { localStorage.setItem('blueline-language', language) } catch { /* storage may be unavailable */ }

    const originalText = new WeakMap<Text, { source: string; rendered: string }>()
    const originalAttrs = new WeakMap<Element, Map<string, { source: string; rendered: string }>>()
    const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const scan = () => {
      textWalker.currentNode = document.body
      let node: Node | null
      while ((node = textWalker.nextNode())) {
        const text = node as Text
        const current = text.data
        let record = originalText.get(text)
        if (!record || current !== record.rendered) record = { source: current, rendered: current }
        const rendered = isEnglish ? translate(record.source) : translateToArabic(record.source)
        if (current !== rendered) text.data = rendered
        originalText.set(text, { source: record.source, rendered })
      }
      document.querySelectorAll<HTMLElement>('[placeholder],[title],[aria-label]').forEach(element => {
        const records = originalAttrs.get(element) ?? new Map()
        for (const attr of ['placeholder','title','aria-label']) {
          const current = element.getAttribute(attr)
          if (current === null) continue
          let record = records.get(attr)
          if (!record || current !== record.rendered) record = { source: current, rendered: current }
          const rendered = isEnglish ? translate(record.source) : record.source
          if (current !== rendered) element.setAttribute(attr, rendered)
          records.set(attr, { source: record.source, rendered })
        }
        originalAttrs.set(element, records)
      })
    }
    scan()
    const observer = new MutationObserver(() => scan())
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder','title','aria-label'] })
    return () => observer.disconnect()
  }, [language, isEnglish])

  return { language, isEnglish, toggleLanguage: () => setLanguage(current => current === 'ar' ? 'en' : 'ar') }
}
