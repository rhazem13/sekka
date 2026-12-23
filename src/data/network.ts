// The whole network in one place. Facts only; geometry lives in geo.json.
// Every group of facts has an entry in `sources` at the bottom: where it came from and when it was checked.
import type { Bi, Fare, Line, LineId, Network, Source, Station, SystemId, Walk } from './types.ts';

const b = (ar: string, en: string): Bi => ({ ar, en });

// Step-free access, only where the operator, the ministry or a station report says so.
const lrtAccess = { step_free: true, note: b('المحطة مجهزة، حسب الشركة المشغلة', 'Accessible, says the operator'), url: 'https://www.mobilitycairo.com/en/travel-information/lines/line-commuter-train-lrt' };
const monoAccess = { step_free: true, note: b('أسانسيرات جوه وبره المحطة، وممرات للكراسي المتحركة', 'Lifts inside and outside, paths for wheelchairs'), url: 'https://www.dostor.org/5544682' };
const m3Access = { step_free: true, note: b('في المحطة أسانسيرات لكبار السن وذوي الهمم', 'Lifts for older and disabled passengers'), url: 'https://www.cairo24.com/1873599' };

const stations: Record<string, Station> = {
  // Metro line 1
  'helwan': { ar: 'حلوان', en: 'Helwan', near: [b('الحديقة اليابانية', 'Japanese Garden'), b('محكمة حلوان', 'Helwan Court')] },
  'ain-helwan': { ar: 'عين حلوان', en: 'Ain Helwan', near: [b('عيون حلوان', 'Helwan springs')] },
  'capital-univ': { ar: 'جامعة العاصمة', en: 'Capital University', old: b('جامعة حلوان', 'Helwan University'), near: [b('جامعة العاصمة (حلوان سابقًا)', 'Capital University (formerly Helwan University)')] },
  'wadi-hof': { ar: 'وادي حوف', en: 'Wadi Hof' },
  'hadayek-helwan': { ar: 'حدائق حلوان', en: 'Hadayek Helwan', alias: ['Helwan Gardens'] },
  'maasara': { ar: 'المعصرة', en: 'El Maasara' },
  'tora-asmant': { ar: 'طرة الأسمنت', en: 'Tora El Asmant', alias: ['Tora Cement'] },
  'kozzika': { ar: 'كوتسيكا', en: 'Kozzika', alias: ['Kotsika', 'كوزيكا'] },
  'tora-balad': { ar: 'طرة البلد', en: 'Tora El Balad' },
  'sakanat-maadi': { ar: 'ثكنات المعادي', en: 'Sakanat El Maadi', alias: ['Thakanat El Maadi'], near: [b('مبرة المعادي', 'Maadi Mabarra Hospital'), b('شارع ٩', 'Road 9')] },
  'maadi': { ar: 'المعادي', en: 'Maadi', near: [b('شارع ٩', 'Road 9')] },
  'hadayek-maadi': { ar: 'حدائق المعادي', en: 'Hadayek El Maadi', alias: ['Maadi Gardens'], near: [b('مستشفى المعادي للقوات المسلحة', 'Maadi Armed Forces Hospital')] },
  'dar-salam': { ar: 'دار السلام', en: 'Dar El Salam' },
  'zahraa': { ar: 'الزهراء', en: 'El Zahraa', near: [b('مركز درب ١٧١٨ الثقافي', 'Darb 1718 arts centre')] },
  'mar-girgis': { ar: 'مار جرجس', en: 'Mar Girgis', alias: ['Saint George'], near: [b('الكنيسة المعلقة', 'Hanging Church'), b('كنيسة مار جرجس', 'Church of St George'), b('جامع عمرو بن العاص', 'Mosque of Amr ibn al-As')] },
  'malek-saleh': { ar: 'الملك الصالح', en: 'El Malek El Saleh', near: [b('كنيسة أبي سيفين', 'Church of Abu Sefein'), b('المعهد القومي للأورام', 'National Cancer Institute')] },
  'sayeda-zeinab': { ar: 'السيدة زينب', en: 'El Sayeda Zeinab', near: [b('مسجد السيدة زينب', 'Sayeda Zeinab Mosque'), b('مستشفى أبو الريش للأطفال', "Abu El Rish Children's Hospital"), b('مستشفى قصر العيني', 'Kasr El Ainy Hospital'), b('مستشفى سرطان الأطفال ٥٧٣٥٧', "Children's Cancer Hospital 57357")] },
  'saad-zaghloul': { ar: 'سعد زغلول', en: 'Saad Zaghloul', alias: ['لاظوغلي', 'Lazoghly'], near: [b('مستشفى المنيرة العام', 'Mounira General Hospital')] },
  'sadat': { ar: 'السادات', en: 'Sadat', alias: ['التحرير', 'ميدان التحرير', 'Tahrir', 'Tahrir Square', 'أنور السادات', 'Anwar El Sadat'], near: [b('ميدان التحرير', 'Tahrir Square'), b('المتحف المصري بالتحرير', 'Egyptian Museum, Tahrir'), b('مجمع التحرير', 'Tahrir Complex'), b('الجامعة الأمريكية بالتحرير', 'American University, Tahrir')] },
  'nasser': { ar: 'جمال عبد الناصر', en: 'Nasser', alias: ['ناصر', 'الإسعاف', 'Esaaf', 'Gamal Abdel Nasser'], near: [b('دار القضاء العالي', 'High Court'), b('مستشفى الجلاء التعليمي', 'El Galaa Teaching Hospital'), b('معهد الموسيقى العربية', 'Arab Music Institute'), b('شارع ٢٦ يوليو', '26th of July Street')] },
  'orabi': { ar: 'عرابي', en: 'Orabi', alias: ['أحمد عرابي', 'Ahmed Orabi'], near: [b('مستشفى السكة الحديد', 'Railway Hospital'), b('مستشفى الهلال الأحمر', 'Red Crescent Hospital')] },
  'shohadaa': { ar: 'الشهداء', en: 'Al Shohadaa', old: b('مبارك', 'Mubarak'), alias: ['رمسيس', 'ميدان رمسيس', 'Ramses', 'Ramsis', 'محطة مصر', 'Martyrs'], near: [b('محطة قطارات مصر (رمسيس)', 'Ramses Railway Station'), b('مسجد الفتح', 'Al Fath Mosque'), b('موقف أحمد حلمي', 'Ahmed Helmy bus station')] },
  'ghamra': { ar: 'غمرة', en: 'Ghamra', near: [b('مستشفى غمرة العسكري', 'Ghamra Military Hospital')] },
  'demerdash': { ar: 'الدمرداش', en: 'El Demerdash', near: [b('مستشفى الدمرداش', 'El Demerdash Hospital'), b('الكاتدرائية المرقسية بالعباسية', "St Mark's Cathedral, Abbassiya"), b('مسجد النور', 'El Nour Mosque')] },
  'manshiet-sadr': { ar: 'منشية الصدر', en: 'Manshiet El Sadr', near: [b('جامعة عين شمس', 'Ain Shams University'), b('قصر الزعفران', 'Zaafaran Palace')] },
  'kobri-qobba': { ar: 'كوبري القبة', en: 'Kobri El Qobba', near: [b('مستشفى كوبري القبة العسكري', 'Kobri El Qobba Military Hospital'), b('مسجد قبة يشبك', 'Yashbak Dome Mosque')] },
  'hammamat-qobba': { ar: 'حمامات القبة', en: 'Hammamat El Qobba', near: [b('مستشفى منشية البكري العام', 'Manshiet El Bakry General Hospital')] },
  'saray-qobba': { ar: 'سراي القبة', en: 'Saray El Qobba', near: [b('قصر القبة', 'Koubbeh Palace'), b('مستشفى منشية البكري العام', 'Manshiet El Bakry General Hospital')] },
  'hadayek-zaitoun': { ar: 'حدائق الزيتون', en: 'Hadayek El Zaitoun', near: [b('كنيسة العذراء بالزيتون', 'Virgin Mary Church, Zeitoun')] },
  'helmeyet-zaitoun': { ar: 'حلمية الزيتون', en: 'Helmeyet El Zaitoun', near: [b('مستشفى الحلمية العسكري', 'Helmeya Military Hospital')] },
  'matareya': { ar: 'المطرية', en: 'El Matareya', near: [b('مسلة المطرية', 'Matareya Obelisk'), b('شجرة مريم', "Virgin Mary's Tree"), b('مركز بحوث الصحراء', 'Desert Research Center')] },
  'ain-shams': { ar: 'عين شمس', en: 'Ain Shams' },
  'ezbet-nakhl': { ar: 'عزبة النخل', en: 'Ezbet El Nakhl' },
  'marg': { ar: 'المرج', en: 'El Marg' },
  'new-marg': { ar: 'المرج الجديدة', en: 'New El Marg' },

  // Metro line 2
  'mounib': { ar: 'المنيب', en: 'El Mounib', near: [b('موقف المنيب', 'El Mounib bus station')] },
  'sakiat-mekky': { ar: 'ساقية مكي', en: 'Sakiat Mekky', near: [b('مستشفى الصدر بالجيزة', 'Giza Chest Hospital')] },
  'omm-masryeen': { ar: 'أم المصريين', en: 'Omm El Masryeen', old: b('ضواحي الجيزة', 'Giza Suburbs'), near: [b('مستشفى أم المصريين العام', 'Omm El Masryeen General Hospital')] },
  'giza': { ar: 'الجيزة', en: 'Giza', near: [b('محطة قطارات الجيزة', 'Giza Railway Station'), b('ميدان الجيزة', 'Giza Square'), b('محكمة الجيزة', 'Giza Court')] },
  'faisal': { ar: 'فيصل', en: 'Faisal', near: [b('مستشفى طلبة جامعة القاهرة', 'Cairo University Students Hospital')] },
  'cairo-univ': { ar: 'جامعة القاهرة', en: 'Cairo University', near: [b('جامعة القاهرة', 'Cairo University'), b('حديقة الحيوان', 'Giza Zoo'), b('حديقة الأورمان', 'Orman Garden'), b('مستشفى بولاق الدكرور العام', 'Bulaq El Dakrour General Hospital')] },
  'bohooth': { ar: 'البحوث', en: 'El Bohooth', near: [b('المركز القومي للبحوث', 'National Research Centre'), b('مركز بحوث الإسكان والبناء', 'Housing and Building Research Center')] },
  'dokki': { ar: 'الدقي', en: 'Dokki', near: [b('ميدان الدقي', 'Dokki Square'), b('المركز الثقافي الروسي', 'Russian Cultural Centre'), b('مستشفى الشبراويشي', 'El Shabrawishi Hospital')] },
  'opera': { ar: 'الأوبرا', en: 'Opera', near: [b('دار الأوبرا المصرية', 'Cairo Opera House'), b('برج القاهرة', 'Cairo Tower'), b('النادي الأهلي', 'Al Ahly Club'), b('مركز شباب الجزيرة', 'Gezira Youth Centre')] },
  'naguib': { ar: 'محمد نجيب', en: 'Mohamed Naguib', near: [b('قصر عابدين', 'Abdeen Palace'), b('مسرح الجمهورية', 'El Gomhouria Theatre'), b('محكمة عابدين', 'Abdeen Court')] },
  'attaba': { ar: 'العتبة', en: 'Attaba', near: [b('المسرح القومي', 'National Theatre'), b('سور الأزبكية للكتب', 'Azbakeya book market'), b('الموسكي', 'El Mosky market')] },
  'massara': { ar: 'مسرة', en: 'Massara', near: [b('شارع شبرا', 'Shubra Street'), b('مستشفى شبرا العام', 'Shubra General Hospital')] },
  'rod-farag': { ar: 'روض الفرج', en: 'Rod El Farag', near: [b('مسجد الخازندارة', 'El Khazindara Mosque')] },
  'st-teresa': { ar: 'سانت تريزا', en: 'Saint Theresa', alias: ['سانتا تريزا', 'St. Teresa', 'Santa Teresa'], near: [b('كنيسة سانت تريزا', 'Church of St Therese'), b('مستشفى الساحل التعليمي', 'El Sahel Teaching Hospital')] },
  'khalafawy': { ar: 'الخلفاوي', en: 'Khalafawy', near: [b('معهد ناصر', 'Nasser Institute'), b('أبراج أغاخان', 'Agha Khan Towers')] },
  'mezallat': { ar: 'المظلات', en: 'Mezallat', near: [b('موقف عبود', 'Abboud bus station'), b('نادي إسكو', 'ESCO Club')] },
  'kolleyet-zeraa': { ar: 'كلية الزراعة', en: 'Kolleyet El Zeraa', alias: ['Faculty of Agriculture'], near: [b('كلية الزراعة جامعة عين شمس', 'Ain Shams Faculty of Agriculture'), b('قصر محمد علي بشبرا', 'Mohamed Ali Palace, Shubra')] },
  'shubra-kheima': { ar: 'شبرا الخيمة', en: 'Shubra El Kheima', near: [b('ميدان المؤسسة', 'El Moassasa Square'), b('محطة قطار شبرا الخيمة', 'Shubra El Kheima Railway Station'), b('مستشفى النيل', 'El Nil Hospital')] },

  // Metro line 3
  'adly-mansour': { ar: 'عدلي منصور', en: 'Adly Mansour' },
  'haykestep': { ar: 'الهايكستب', en: 'El Haykestep', alias: ['Huckstep', 'هاكستب'], near: [b('منطقة الحرفيين', 'El Herafeyeen')] },
  'omar-khattab': { ar: 'عمر بن الخطاب', en: 'Omar Ibn El Khattab', near: [b('نادي الشرطة', 'Police Sports Club'), b('معهد السلام العالي للهندسة', 'El Salam Higher Institute of Engineering')] },
  'qobaa': { ar: 'قباء', en: 'Qobaa', near: [b('المستشفى السعودي الألماني', 'Saudi German Hospital')] },
  'hesham-barakat': { ar: 'هشام بركات', en: 'Hesham Barakat', near: [b('حديقة بدر', 'Badr Park')] },
  'nozha': { ar: 'النزهة', en: 'El Nozha', near: [b('نادي النخيل', 'Palm Club'), b('مستشفى الأمل', 'El Amal Hospital')] },
  'shams-club': { ar: 'نادي الشمس', en: 'El Shams Club', near: [b('نادي الشمس', 'El Shams Club'), b('محطة الزهراء للخيول العربية', 'El Zahraa Arabian Horse Stud')] },
  'alf-maskan': { ar: 'ألف مسكن', en: 'Alf Maskan', near: [b('ميدان ألف مسكن', 'Alf Maskan Square'), b('مستشفى هليوبوليس التخصصي', 'Heliopolis Specialized Hospital')] },
  'heliopolis': { ar: 'هليوبوليس', en: 'Heliopolis', alias: ['ميدان هليوبوليس', 'Heliopolis Square'], near: [b('مستشفى هليوبوليس', 'Heliopolis Hospital'), b('مستشفى الدعاة', 'El Doaah Hospital')] },
  'haroun': { ar: 'هارون', en: 'Haroun', near: [b('ميدان المحكمة', 'El Mahkama Square'), b('نادي الغابة', 'El Ghaba Club'), b('نادي النصر', 'El Nasr Club')] },
  'ahram': { ar: 'الأهرام', en: 'Al Ahram', near: [b('الكوربة والبازيليك', 'Korba and the Basilica'), b('قصر الاتحادية', 'Ittihadia Palace'), b('مستشفى كليوباترا', 'Cleopatra Hospital')] },
  'koleyet-banat': { ar: 'كلية البنات', en: 'Koleyet El Banat', near: [b('كلية البنات جامعة عين شمس', 'Ain Shams Faculty of Girls'), b('قصر البارون', 'Baron Empain Palace'), b('مستشفى الميرغني', 'El Merghany Hospital')] },
  'stadium': { ar: 'الاستاد', en: 'Stadium', alias: ['استاد القاهرة', 'Cairo Stadium'], near: [b('استاد القاهرة الدولي', 'Cairo International Stadium'), b('نادي الزهور', 'El Zohour Club')] },
  'fair-zone': { ar: 'أرض المعارض', en: 'Fair Zone', alias: ['Exhibition Ground', 'Fairground'], near: [b('أرض المعارض بمدينة نصر', 'Cairo International Fairground'), b('بانوراما أكتوبر', 'October Panorama'), b('الكلية الفنية العسكرية', 'Military Technical College'), b('مستشفى العباسية للصحة النفسية', 'Abbassiya Mental Health Hospital')] },
  'abbassiya': { ar: 'العباسية', en: 'Abbassiya', near: [b('ميدان العباسية', 'Abbassiya Square'), b('مسجد النور', 'El Nour Mosque'), b('جامعة عين شمس', 'Ain Shams University'), b('مجلس الدولة', 'State Council courts')] },
  'abdou-pasha': { ar: 'عبده باشا', en: 'Abdou Pasha', near: [b('كلية الهندسة جامعة عين شمس', 'Ain Shams Faculty of Engineering')] },
  'geish': { ar: 'الجيش', en: 'El Geish', near: [b('قصر السكاكيني', 'Sakakini Palace'), b('مسجد الظاهر بيبرس', 'Mosque of Al-Zahir Baybars')] },
  'bab-shaariya': { ar: 'باب الشعرية', en: 'Bab El Shaariya', near: [b('ميدان باب الشعرية', 'Bab El Shaariya Square'), b('شارع المعز', 'El Moez Street')] },
  'maspero': { ar: 'ماسبيرو', en: 'Maspero', near: [b('مبنى الإذاعة والتلفزيون', 'Radio and TV Building'), b('متحف المركبات الملكية', 'Royal Carriages Museum'), b('مسجد السلطان أبو العلا', 'Sultan Abu El Ela Mosque')] },
  'safaa-hegazy': { ar: 'صفاء حجازي', en: 'Safaa Hegazy', alias: ['الزمالك', 'Zamalek'], near: [b('مجمع الفنون (قصر عائشة فهمي)', 'Aisha Fahmy Palace arts centre'), b('كلية الفنون الجميلة', 'Faculty of Fine Arts'), b('ساقية الصاوي', 'El Sawy Culturewheel'), b('مستشفى بولاق أبو العلا', 'Bulaq General Hospital')] },
  'kit-kat': { ar: 'الكيت كات', en: 'Kit Kat', near: [b('ميدان الكيت كات', 'Kit Kat Square'), b('معهد القلب', 'Heart Institute'), b('مسرح البالون', 'Balloon Theatre')] },
  'sudan': { ar: 'السودان', en: 'Sudan', access: m3Access },
  'imbaba': { ar: 'إمبابة', en: 'Imbaba', access: m3Access },
  'bohy': { ar: 'البوهي', en: 'El Bohy', access: m3Access },
  'qawmeya': { ar: 'القومية', en: 'El Qawmeya', alias: ['القومية العربية', 'El Qawmeya El Arabeya'], access: m3Access },
  'ring-road': { ar: 'الطريق الدائري', en: 'Ring Road', access: m3Access },
  'rod-farag-axis': { ar: 'محور روض الفرج', en: 'Rod El Farag Axis', alias: ['Rod El Farag Corridor'] },
  'tawfikeya': { ar: 'التوفيقية', en: 'El Tawfikeya' },
  'wadi-nil': { ar: 'وادي النيل', en: 'Wadi El Nil' },
  'gamaet-dowal': { ar: 'جامعة الدول العربية', en: 'Gamaet El Dowal', alias: ['جامعة الدول', 'Gamet El Dowel'] },
  'bulaq-dakrour': { ar: 'بولاق الدكرور', en: 'Bulaq El Dakrour' },

  // Metro line 4 (under construction)
  'm4-hadayek-ashgar': { ar: 'حدائق الأشجار', en: 'Hadayek El Ashgar', building: true },
  'm4-hadayek-ahram': { ar: 'حدائق الأهرام', en: 'Hadayek El Ahram', building: true },
  'm4-nasr': { ar: 'النصر', en: 'El Nasr', building: true },
  'm4-gem': { ar: 'المتحف المصري الكبير', en: 'Grand Egyptian Museum', building: true },
  'm4-remaya': { ar: 'الرماية', en: 'El Remaya', alias: ['ميدان الرماية', 'Remaya Square'], building: true },
  'm4-pyramids': { ar: 'الأهرامات', en: 'Pyramids', building: true },
  'm4-maryoteya': { ar: 'المريوطية', en: 'Maryoteya', building: true },
  'm4-arish': { ar: 'العريش', en: 'El Arish', building: true },
  'm4-matbaa': { ar: 'المطبعة', en: 'El Matbaa', building: true },
  'm4-talbeya': { ar: 'الطالبية', en: 'Talbeya', building: true },
  'm4-madkour': { ar: 'مدكور', en: 'Madkour', building: true },
  'm4-mesaha': { ar: 'المساحة', en: 'El Mesaha', building: true },
  'm4-giza-square': { ar: 'ميدان الجيزة', en: 'Giza Square', building: true },
  'm4-manial': { ar: 'الروضة', en: 'El Rawda', old: b('المنيل', 'El Manial'), building: true },
  'm4-fustat': { ar: 'الفسطاط', en: 'El Fustat', building: true },

  // LRT
  'lrt-obour': { ar: 'العبور', en: 'El Obour', near: [b('جامعة مصر الدولية', 'Misr International University')], access: lrtAccess },
  'lrt-mostakbal': { ar: 'المستقبل', en: 'El Mostakbal', alias: ['Future'], access: lrtAccess },
  'lrt-shorouk': { ar: 'الشروق', en: 'El Shorouk', access: lrtAccess },
  'lrt-new-heliopolis': { ar: 'هليوبوليس الجديدة', en: 'New Heliopolis', alias: ['نيو هليوبوليس'], near: [b('المركز الطبي العالمي', 'International Medical Center')], access: lrtAccess },
  'lrt-badr': { ar: 'بدر', en: 'Badr', access: lrtAccess },
  'lrt-industrial': { ar: 'المنطقة الصناعية', en: 'Industrial Park', near: [b('المنطقة الصناعية بالعاشر من رمضان', '10th of Ramadan industrial zone')], access: lrtAccess },
  'lrt-knowledge': { ar: 'مدينة المعرفة', en: 'Knowledge City', alias: ['العبور الجديدة', 'New Obour'], near: [b('جامعة الزقازيق الأهلية', 'Zagazig National University')], access: lrtAccess },
  'lrt-west-ramadan': { ar: 'غرب العاشر', en: 'West of 10th of Ramadan', alias: ['غرب رمضان'], building: true },
  'lrt-ramadan': { ar: 'العاشر من رمضان', en: '10th of Ramadan', building: true },
  'lrt-ramadan-center': { ar: 'مركز المدينة', en: 'City Center', alias: ['وسط المدينة'], building: true },
  'lrt-robaiky': { ar: 'الروبيكي', en: 'El Robaiky', near: [b('مدينة الروبيكي للجلود', 'Robaiky Leather City')], access: lrtAccess },
  'lrt-hadayek': { ar: 'حدائق العاصمة', en: 'Hadayek El Assema', alias: ['Capital Gardens'], access: lrtAccess },
  'lrt-airport': { ar: 'مطار العاصمة', en: 'Capital Airport', access: lrtAccess },
  'arts-culture': { ar: 'مدينة الفنون والثقافة', en: 'Arts and Culture City', near: [b('دار أوبرا العاصمة', 'Capital Opera House')], access: monoAccess },
  // Announced as open around 20 March 2026, but on no timetable or ticket list since: see `stations-lrt` in sources.
  'lrt-cathedral': { ar: 'كاتدرائية الميلاد', en: 'Nativity Cathedral', building: true },
  'lrt-command': { ar: 'القيادة الإستراتيجية', en: 'Strategic Command', alias: ['الأوكتاجون', 'Octagon'], building: true },
  'lrt-sports': { ar: 'المدينة الرياضية الدولية', en: 'International Sports City', building: true },
  'lrt-central': { ar: 'العاصمة المركزية', en: 'Central Capital', building: true },

  // Monorail, east of the Nile
  'mre-stadium': { ar: 'استاد القاهرة', en: 'Cairo Stadium', near: [b('استاد القاهرة الدولي', 'Cairo International Stadium'), b('نادي الزهور', 'El Zohour Club')], access: monoAccess },
  'mre-hesham-barakat': { ar: 'هشام بركات', en: 'Hesham Barakat', near: [b('مستشفى دار الفؤاد', 'Dar Al Fouad Hospital'), b('مستشفى التأمين الصحي', 'Health Insurance Hospital')], access: monoAccess },
  'mre-azhar': { ar: 'جامعة الأزهر', en: 'Al Azhar University', near: [b('جامعة الأزهر', 'Al Azhar University')], access: monoAccess },
  'mre-7th': { ar: 'الحي السابع', en: '7th District', near: [b('محكمة مدينة نصر', 'Nasr City Court'), b('مستشفى الشرطة', 'Police Hospital')], access: monoAccess },
  'mre-ahmed-ismail': { ar: 'المشير أحمد إسماعيل', en: 'Marshal Ahmed Ismail', access: monoAccess },
  'mre-jehan': { ar: 'جيهان السادات', en: 'Jehan El Sadat', access: monoAccess },
  'mre-tantawi': { ar: 'المشير طنطاوي', en: 'Marshal Tantawi', near: [b('مركز المنارة للمؤتمرات', 'Al Manara Conference Centre')], access: monoAccess },
  'mre-one-ninety': { ar: 'وان ناينتي', en: 'One Ninety', access: monoAccess },
  'mre-air-force': { ar: 'المستشفى الجوي', en: 'Air Force Hospital', near: [b('المستشفى الجوي التخصصي', 'Air Force Specialized Hospital')], access: monoAccess },
  'mre-narges': { ar: 'النرجس', en: 'El Narges', access: monoAccess },
  'mre-investors': { ar: 'المستثمرين', en: 'Investors', near: [b('جامعة المستقبل', 'Future University')], access: monoAccess },
  'mre-lotus': { ar: 'اللوتس', en: 'El Lotus', access: monoAccess },
  'mre-golden': { ar: 'جولدن سكوير', en: 'Golden Square', access: monoAccess },
  'mre-beit-watan': { ar: 'بيت الوطن', en: 'Beit El Watan', access: monoAccess },
  'mre-fattah': { ar: 'مسجد الفتاح العليم', en: 'Al Fattah Al Aleem Mosque', near: [b('مسجد الفتاح العليم', 'Al Fattah Al Aleem Mosque')], access: monoAccess },
  'mre-r1': { ar: 'حي R1', en: 'R1', access: monoAccess },
  'mre-r2': { ar: 'حي R2', en: 'R2', access: monoAccess },
  'mre-cbd': { ar: 'حي المال والأعمال', en: 'Central Business District', old: b('منطقة الأعمال المركزية', 'Central Business District'), alias: ['CBD', 'الحي المالي'], near: [b('البرج الأيقوني', 'Iconic Tower')], access: monoAccess },
  'mre-gov': { ar: 'الحي الحكومي', en: 'Government District', near: [b('مجلس الوزراء والوزارات', 'Cabinet and ministries')], access: monoAccess },
  'mre-masr-mosque': { ar: 'مسجد مصر', en: 'Misr Mosque', near: [b('مسجد مصر', 'Misr Mosque')], access: monoAccess },
  'mre-justice': { ar: 'مدينة العدالة', en: 'Justice City', access: monoAccess },

  // Monorail, west of the Nile (under construction)
  'mrw-new-october': { ar: 'أكتوبر الجديدة', en: 'New October', building: true },
  'mrw-industrial': { ar: 'جامعة الأهرام الكندية', en: 'Ahram Canadian University', old: b('المنطقة الصناعية', 'Industrial Zone'), building: true },
  'mrw-sadat': { ar: 'السادات', en: 'Sadat', building: true },
  'mrw-city-authority': { ar: 'جامعة ٦ أكتوبر', en: 'October 6 University', old: b('جهاز مدينة ٦ أكتوبر', '6th of October City Authority'), building: true },
  'mrw-engineers': { ar: 'نادي نقابة المهندسين', en: 'Engineers Syndicate Club', building: true },
  'mrw-nile-univ': { ar: 'مول مصر', en: 'Mall of Egypt', old: b('جامعة النيل', 'Nile University'), building: true },
  'mrw-hyper-one': { ar: 'الشيخ زايد', en: 'Sheikh Zayed', old: b('هايبر وان', 'Hyper One'), building: true },
  'mrw-desert-road': { ar: 'طريق الإسكندرية الصحراوي', en: 'Alexandria Desert Road', building: true },
  'mrw-mansoureya': { ar: 'المنصورية', en: 'Mansoureya', building: true },
  'mrw-maryoteya': { ar: 'المريوطية', en: 'Maryoteya', building: true },
  'mrw-ring-road': { ar: 'الطريق الدائري', en: 'Ring Road', building: true },
  'mrw-bashteel': { ar: 'بشتيل', en: 'Bashteel', building: true },

  // BRT on the ring road
  'brt-alex-agri': { ar: 'الإسكندرية الزراعي', en: 'Alexandria Agricultural Road', alias: ['الزراعي', 'نزلة قليوب'] },
  'brt-ahmed-abdelrahim': { ar: 'العقيد أحمد عبد الرحيم', en: 'Col. Ahmed Abdel Rahim', alias: ['الشرقاوية'] },
  'brt-shubra-banha': { ar: 'شبرا بنها', en: 'Shubra–Banha' },
  'brt-bahtim': { ar: 'بهتيم', en: 'Bahtim' },
  'brt-mostorod': { ar: 'مسطرد', en: 'Mostorod' },
  'brt-khosous': { ar: 'الخصوص', en: 'El Khosous' },
  'brt-marg': { ar: 'المرج', en: 'El Marg' },
  'brt-naguib': { ar: 'القلج', en: 'El Qalag', old: b('محمد نجيب', 'Mohamed Naguib') },
  'brt-zakah': { ar: 'مؤسسة الزكاة', en: 'Moassaset El Zakah' },
  'brt-orabi': { ar: 'الفريق إبراهيم عرابي', en: 'Gen. Ibrahim Orabi', alias: ['عرابي', 'Orabi'] },
  'brt-salam': { ar: 'السلام', en: 'El Salam', near: [b('استاد السلام', 'El Salam Stadium'), b('موقف السلام', 'El Salam bus station')] },
  'brt-suez': { ar: 'طريق السويس', en: 'Suez Road' },
  'brt-academy': { ar: 'أكاديمية الشرطة', en: 'Police Academy', alias: ['الأكاديمية'], near: [b('أكاديمية الشرطة', 'Police Academy')] },
  'brt-tantawi': { ar: 'المشير طنطاوي', en: 'Marshal Tantawi' },
  'brt-golf': { ar: 'الجولف', en: 'Golf' },
  'brt-sokhna': { ar: 'طريق العين السخنة', en: 'Ain Sokhna Road' },
  'brt-maadi': { ar: 'المعادي', en: 'Maadi' },
  'brt-zahraa-maadi': { ar: 'زهراء المعادي', en: 'Zahraa El Maadi', building: true },
  'brt-mokattam': { ar: 'المقطم', en: 'Mokattam' },
  'brt-autostrad': { ar: 'الأوتوستراد', en: 'Autostrad', building: true },
  'brt-algeria': { ar: 'الجزائر', en: 'Algeria', alias: ['محور الجزائر', 'شارع الجزائر', 'Algeria Street'] },
  'brt-imamein': { ar: 'الإمامين', en: 'El Imamein' },
  'brt-zahraa': { ar: 'الزهراء', en: 'El Zahraa' },
  'brt-bahr-aazam': { ar: 'البحر الأعظم', en: 'El Bahr El Aazam', near: [b('شارع البحر الأعظم', 'El Bahr El Aazam Street'), b('موقف المنيب', 'El Mounib bus station')] },
  'brt-omraneya': { ar: 'العمرانية', en: 'El Omraneya' },
  'brt-talbeya': { ar: 'الطالبية', en: 'El Talbeya' },
  'brt-maryoteya': { ar: 'المريوطية', en: 'El Maryoteya' },
  'brt-mansoureya': { ar: 'المنصورية', en: 'El Mansoureya', building: true },
  'brt-sun-capital': { ar: 'صن كابيتال', en: 'Sun Capital' },
};

const lines: Record<LineId, Line> = {
  m1: {
    ar: 'الخط الأول', en: 'Line 1', system: 'metro', color: '#00518F',
    speedKmh: 33, // 44 km in 79 min
    headway: { peak: 4, offPeak: 4 },
    hours: { first: '05:15', last: '23:40', note: b('مواعيد الشتاء. آخر تغيير بين الخط الأول والتاني: ١٢:٢٥ بعد نص الليل في السادات، و١٢ في جمال عبد الناصر.', 'Winter timetable. The last change between lines 1 and 2 is at 12:25 am at Sadat and midnight at Nasser.') },
    patterns: [
      { status: 'open', stations: [
        'helwan', 'ain-helwan', 'capital-univ', 'wadi-hof', 'hadayek-helwan', 'maasara', 'tora-asmant',
        'kozzika', 'tora-balad', 'sakanat-maadi', 'maadi', 'hadayek-maadi', 'dar-salam', 'zahraa',
        'mar-girgis', 'malek-saleh', 'sayeda-zeinab', 'saad-zaghloul', 'sadat', 'nasser', 'orabi',
        'shohadaa', 'ghamra', 'demerdash', 'manshiet-sadr', 'kobri-qobba', 'hammamat-qobba', 'saray-qobba',
        'hadayek-zaitoun', 'helmeyet-zaitoun', 'matareya', 'ain-shams', 'ezbet-nakhl', 'marg', 'new-marg',
      ] },
    ],
  },
  m2: {
    ar: 'الخط الثاني', en: 'Line 2', system: 'metro', color: '#C13038',
    speedKmh: 34, // 21.6 km in 38 min
    headway: { peak: 3, offPeak: 3 },
    hours: { first: '05:15', last: '23:55', note: b('مواعيد الشتاء. آخر قطر من شبرا الخيمة ١١:٥٥ بالليل، ومن المنيب ١٢:٠٥ بعد نص الليل.', 'Winter timetable. The last train leaves Shubra El Kheima at 11:55 pm and El Mounib at 12:05 am.') },
    patterns: [
      { status: 'open', stations: [
        'mounib', 'sakiat-mekky', 'omm-masryeen', 'giza', 'faisal', 'cairo-univ', 'bohooth', 'dokki',
        'opera', 'sadat', 'naguib', 'attaba', 'shohadaa', 'massara', 'rod-farag', 'st-teresa', 'khalafawy',
        'mezallat', 'kolleyet-zeraa', 'shubra-kheima',
      ] },
    ],
  },
  m3: {
    ar: 'الخط الثالث', en: 'Line 3', system: 'metro', color: '#00AA91',
    speedKmh: 35, // Adly Mansour to Cairo University: 41.2 km in all, less the 6.6 km axis branch = 34.6 km in 60 min
    headway: { peak: 4, offPeak: 5.5 }, // up to Kit Kat; each branch gets every second train
    hours: { first: '05:15', last: '23:29', note: b('مواعيد الشتاء. من عدلي منصور: آخر قطر لمحور روض الفرج ١١:٢٩ بالليل، ولجامعة القاهرة ١١:٣٣. وفي الراجع: من جامعة القاهرة ١١:٥٢ ومن محور روض الفرج ١١:٥٥.', 'Winter timetable. From Adly Mansour the last train to Rod El Farag Axis is at 11:29 pm and to Cairo University at 11:33 pm. The other way: 11:52 pm from Cairo University, 11:55 pm from Rod El Farag Axis.') },
    patterns: [
      { status: 'open', stations: [
        'adly-mansour', 'haykestep', 'omar-khattab', 'qobaa', 'hesham-barakat', 'nozha', 'shams-club',
        'alf-maskan', 'heliopolis', 'haroun', 'ahram', 'koleyet-banat', 'stadium', 'fair-zone',
        'abbassiya', 'abdou-pasha', 'geish', 'bab-shaariya', 'attaba', 'nasser', 'maspero', 'safaa-hegazy',
        'kit-kat', 'sudan', 'imbaba', 'bohy', 'qawmeya', 'ring-road', 'rod-farag-axis',
      ] },
      { status: 'open', stations: [
        'adly-mansour', 'haykestep', 'omar-khattab', 'qobaa', 'hesham-barakat', 'nozha', 'shams-club',
        'alf-maskan', 'heliopolis', 'haroun', 'ahram', 'koleyet-banat', 'stadium', 'fair-zone',
        'abbassiya', 'abdou-pasha', 'geish', 'bab-shaariya', 'attaba', 'nasser', 'maspero', 'safaa-hegazy',
        'kit-kat', 'tawfikeya', 'wadi-nil', 'gamaet-dowal', 'bulaq-dakrour', 'cairo-univ',
      ] },
    ],
  },
  m4: {
    ar: 'الخط الرابع', en: 'Line 4', system: 'metro', color: '#F4A300',
    speedKmh: 33, headway: { peak: 5, offPeak: 5 }, // estimates, nothing is published before it opens
    hours: { first: '05:15', last: '23:30', note: b('لسه ما اشتغلش.', 'Not running yet.') },
    patterns: [
      { status: 'building', stations: [
        'm4-hadayek-ashgar', 'm4-hadayek-ahram', 'm4-nasr', 'm4-gem', 'm4-remaya', 'm4-pyramids',
        'm4-maryoteya', 'm4-arish', 'm4-matbaa', 'm4-talbeya', 'm4-madkour', 'm4-mesaha', 'giza',
        'm4-giza-square', 'm4-manial', 'malek-saleh', 'm4-fustat',
      ] },
    ],
  },
  lrt: {
    ar: 'القطار الكهربائي الخفيف', en: 'LRT', system: 'lrt', color: '#8C2131',
    speedKmh: 60, // estimate: no timetable gives an end-to-end time
    headway: { peak: 8, offPeak: 15 },
    hours: { first: '06:00', last: '23:20', note: b('مواعيد الشتاء. قطر كل ٢٠ دقيقة بعد ٩ بالليل ومعظم يوم الجمعة. من بدر لمدينة المعرفة: من ٦:٢٥ الصبح لحد ١١:٣٠ بالليل. قطر ١١:٤٠ بالليل بيوصل لحد بدر بس.', 'Winter timetable. A train every 20 min after 9 pm and most of Friday. Badr to Knowledge City runs from 6:25 am to 11:30 pm. The 11:40 pm train only goes as far as Badr.') },
    patterns: [
      // The Knowledge City branch is a shuttle: change at Badr.
      { status: 'open', stations: ['lrt-badr', 'lrt-industrial', 'lrt-knowledge'] },
      { status: 'open', stations: [
        'adly-mansour', 'lrt-obour', 'lrt-mostakbal', 'lrt-shorouk', 'lrt-new-heliopolis', 'lrt-badr',
        'lrt-robaiky', 'lrt-hadayek', 'lrt-airport', 'arts-culture',
      ] },
      { status: 'building', stations: [
        'lrt-knowledge', 'lrt-west-ramadan', 'lrt-ramadan', 'lrt-ramadan-center',
      ] },
      { status: 'building', stations: [
        'arts-culture', 'lrt-cathedral', 'lrt-command', 'lrt-sports', 'lrt-central',
      ] },
    ],
  },
  mre: {
    ar: 'مونوريل شرق النيل', en: 'East Nile Monorail', system: 'monorail', color: '#7A3E9D',
    speedKmh: 52, // 56.5 km in 60 to 70 min
    headway: { peak: 9, offPeak: 12 },
    hours: { first: '06:00', last: '22:15', far: { beyond: 'mre-beit-watan', last: '19:15' }, note: b('بعد بيت الوطن لحد العاصمة الجديدة ومدينة العدالة، آخر قطر ٧:١٥ بالليل من الناحيتين. من الاستاد لبيت الوطن: ١٠:١٥ بالليل.', 'Beyond Beit El Watan, to the New Capital and Justice City, the last train is at 7:15 pm in both directions. Stadium to Beit El Watan runs until 10:15 pm.') },
    patterns: [
      { status: 'open', stations: [
        'mre-stadium', 'mre-hesham-barakat', 'mre-azhar', 'mre-7th', 'mre-ahmed-ismail', 'mre-jehan',
        'mre-tantawi', 'mre-one-ninety', 'mre-air-force', 'mre-narges', 'mre-investors', 'mre-lotus',
        'mre-golden', 'mre-beit-watan', 'mre-fattah', 'mre-r1', 'mre-r2', 'mre-cbd', 'arts-culture',
        'mre-gov', 'mre-masr-mosque', 'mre-justice',
      ] },
    ],
  },
  mrw: {
    ar: 'مونوريل غرب النيل', en: 'West Nile Monorail', system: 'monorail', color: '#C2417C',
    speedKmh: 52, headway: { peak: 9, offPeak: 12 }, // estimates, copied from the east line
    hours: { first: '06:00', last: '22:15', note: b('لسه ما اشتغلش.', 'Not running yet.') },
    patterns: [
      { status: 'building', stations: [
        'mrw-new-october', 'mrw-industrial', 'mrw-sadat', 'mrw-city-authority', 'mrw-engineers',
        'mrw-nile-univ', 'mrw-hyper-one', 'mrw-desert-road', 'mrw-mansoureya', 'mrw-maryoteya',
        'mrw-ring-road', 'mrw-bashteel', 'wadi-nil',
      ] },
    ],
  },
  brt: {
    ar: 'الأتوبيس الترددي', en: 'BRT', system: 'brt', color: '#E8590C',
    speedKmh: 35, // Police Academy to Alexandria Agricultural Road: 35 km in about an hour
    // Published: every 1.5 min to Mokattam, every 5 min to Sun Capital. 2.5 on the trunk gives Sun Capital its 5.
    headway: { peak: 1.5, offPeak: 2.5 },
    hours: { first: '05:00', last: '23:00', far: { beyond: 'brt-mokattam', last: '21:00' }, note: b('بعد المقطم لحد صن كابيتال: آخر أتوبيس من الإسكندرية الزراعي ٩ بالليل، ومن صن كابيتال ١٠ بالليل (وأول أتوبيس منها ٦ الصبح).', 'Beyond Mokattam to Sun Capital: the last bus leaves Alexandria Agricultural Road at 9 pm and Sun Capital at 10 pm (the first one there is at 6 am).') },
    patterns: [
      // Two services since 15 Nov 2026: a frequent one to Mokattam and one to Sun Capital.
      { status: 'open', stations: [
        'brt-alex-agri', 'brt-ahmed-abdelrahim', 'brt-shubra-banha', 'brt-bahtim', 'brt-mostorod',
        'brt-khosous', 'brt-marg', 'brt-naguib', 'brt-zakah', 'brt-orabi', 'brt-salam', 'adly-mansour',
        'brt-suez', 'brt-academy', 'brt-tantawi', 'brt-golf', 'brt-sokhna', 'brt-maadi',
        'brt-zahraa-maadi', 'brt-mokattam',
      ] },
      { status: 'open', stations: [
        'brt-alex-agri', 'brt-ahmed-abdelrahim', 'brt-shubra-banha', 'brt-bahtim', 'brt-mostorod',
        'brt-khosous', 'brt-marg', 'brt-naguib', 'brt-zakah', 'brt-orabi', 'brt-salam', 'adly-mansour',
        'brt-suez', 'brt-academy', 'brt-tantawi', 'brt-golf', 'brt-sokhna', 'brt-maadi',
        'brt-zahraa-maadi', 'brt-mokattam', 'brt-autostrad', 'brt-algeria', 'brt-imamein', 'brt-zahraa',
        'brt-bahr-aazam', 'brt-omraneya', 'brt-talbeya', 'brt-maryoteya', 'brt-mansoureya',
        'brt-sun-capital',
      ] },
    ],
  },
};

// The BRT stop Marshal Tantawi is next to the monorail stop One Ninety, not the monorail stop of the same name (1.7 km away).
const walks: Walk[] = [
  { a: 'stadium', b: 'mre-stadium', meters: 300, minutes: 4, official: true },
  { a: 'mre-one-ninety', b: 'brt-tantawi', meters: 900, minutes: 12, official: false },
  { a: 'zahraa', b: 'brt-zahraa', meters: 700, minutes: 10, official: true },
  { a: 'new-marg', b: 'brt-marg', meters: 300, minutes: 4, official: true },
  { a: 'mounib', b: 'brt-bahr-aazam', meters: 700, minutes: 10, official: false },
];

const fares: Record<SystemId, Fare> = {
  metro: { countsBoarding: true, tiers: [{ upTo: 9, egp: 10 }, { upTo: 16, egp: 12 }, { upTo: 23, egp: 15 }, { upTo: 99, egp: 20 }] },
  lrt: { countsBoarding: true, tiers: [{ upTo: 3, egp: 10 }, { upTo: 7, egp: 15 }, { upTo: 99, egp: 20 }] },
  monorail: { countsBoarding: true, note: b('المونوريل بنص التمن يوم الجمعة والسبت والإجازات الرسمية.', 'The monorail is half price on Fridays, Saturdays and public holidays.'), tiers: [{ upTo: 5, egp: 20 }, { upTo: 10, egp: 40 }, { upTo: 15, egp: 55 }, { upTo: 99, egp: 80 }] },
  brt: { countsBoarding: false, countsClosed: true, tiers: [{ upTo: 4, egp: 5 }, { upTo: 10, egp: 10 }, { upTo: 14, egp: 15 }, { upTo: 18, egp: 20 }, { upTo: 22, egp: 25 }, { upTo: 26, egp: 30 }, { upTo: 99, egp: 35 }] },
};

// Estimates: no source publishes changing times. At arts-culture the LRT and monorail platforms are about 1 km apart by street.
const changeMinutes: Record<string, number> = { default: 4, 'sadat': 5, 'shohadaa': 5, 'attaba': 5, 'nasser': 6, 'cairo-univ': 6, 'adly-mansour': 6, 'arts-culture': 12 };

const checked = '2026-12-22';
const sources: Record<string, Source> = {
  'stations-metro': { title: b('محطات المترو المفتوحة', 'Open metro stations'), checked, confirmed: true,
    urls: ['https://files2.mobilitycairo.com/s3fs-public/documents/Cairo%20Network%20Map%20-%20V2024.05.09.pdf', 'https://en.wikipedia.org/wiki/List_of_Cairo_Metro_stations', 'https://www.propertyfinder.eg/blog/%D8%A3%D9%82%D8%B1%D8%A8-%D9%85%D8%AD%D8%B7%D8%A9-%D9%85%D8%AA%D8%B1%D9%88/'],
    note: 'No report of a closed station found in December 2026.' },
  'stations-lrt': { title: b('محطات القطار الخفيف المفتوحة', 'Open LRT stations'), checked, confirmed: false,
    urls: ['https://www.mobilitycairo.com/en/travel-information/lines/line-commuter-train-lrt', 'https://www.alwafd.news/6027218', 'https://shofnews.com/157384/%D8%AF%D9%84%D9%8A%D9%84-%D9%85%D9%88%D8%A7%D8%B9%D9%8A%D8%AF-%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D8%B1-%D8%A7%D9%84%D9%83%D9%87%D8%B1%D8%A8%D8%A7%D8%A6%D9%8A-%D8%A7%D9%84%D8%AE%D9%81%D9%8A%D9%81-lrt/', 'https://www.cairo24.com/2391631', 'https://www.cairo24.com/2392189', 'https://www.egyin.com/article/15836/'],
    note: 'Twelve open stations are confirmed. Nativity Cathedral and Strategic Command were announced as opening for passengers around 20 March 2026, but the operator page and every timetable since June list only the twelve, so they are shown as not open.' },
  'stations-monorail': { title: b('محطات المونوريل المفتوحة', 'Open monorail stations'), checked, confirmed: true,
    urls: ['https://www.youm7.com/story/2026/6/27/%D8%A7%D9%84%D9%86%D9%82%D9%84-%D8%AA%D8%B4%D8%BA%D9%84-%D8%A7%D9%84%D9%85%D8%B1%D8%AD%D9%84%D8%A9-%D8%A7%D9%84%D8%AB%D8%A7%D9%86%D9%8A%D8%A9-%D9%84%D9%85%D9%88%D9%86%D9%88%D8%B1%D9%8A%D9%84-%D8%B4%D8%B1%D9%82-%D8%A7%D9%84%D9%86%D9%8A%D9%84-%D8%AA%D9%86%D8%B7%D9%84%D9%82-%D9%85%D9%86-%D8%A7%D9%84%D8%A7%D8%B3%D8%AA%D8%A7%D8%AF/7462637', 'https://www.elzmannews.com/536051', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D9%85%D9%88%D9%86%D9%88%D8%B1%D9%8A%D9%84/', 'https://gate.ahram.org.eg/News/5967362.aspx', 'https://www.egyin.com/article/160852/'],
    note: 'All 22 stations of the east line since 27 June 2026. The west line is planned for the second quarter of 2027.' },
  'stations-brt': { title: b('محطات الأتوبيس الترددي المفتوحة', 'Open BRT stations'), checked, confirmed: true,
    urls: ['https://www.shorouknews.com/news/view.aspx?cdate=26092026&id=8c360354-237f-4d75-bb7c-62f14f97237e', 'https://www.cairo24.com/2501301', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D8%A7%D8%AA%D9%88%D8%A8%D9%8A%D8%B3-%D8%A7%D9%84%D8%AA%D8%B1%D8%AF%D8%AF%D9%8A/', 'https://www.56w6-mwa9lat.com/2026/05/brt.html', 'https://www.masrawy.com/news/news_egypt/details/2026/10/5/3058358/x'],
    note: '27 of 30 are open. Zahraa El Maadi, Autostrad and Mansoureya are still to come. Phase 3 has 18 stations with no published names.' },
  'line-4': { title: b('الخط الرابع للمترو', 'Metro line 4'), checked, confirmed: true,
    urls: ['https://www.cairomubasher.com/258963', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D8%AE%D8%B7-%D8%A7%D9%84%D8%B1%D8%A7%D8%A8%D8%B9-%D9%84%D9%84%D9%85%D8%AA%D8%B1%D9%88/', 'https://www.youm7.com/story/2026/12/21/%D8%A8%D8%B4%D8%B1%D9%89-%D9%84%D8%B3%D9%83%D8%A7%D9%86-%D8%A7%D9%84%D9%87%D8%B1%D9%85-%D9%88%D8%A3%D9%83%D8%AA%D9%88%D8%A8%D8%B1-%D8%AA%D8%B4%D8%BA%D9%8A%D9%84-%D8%A7%D9%84%D9%85%D8%B1%D8%AD%D9%84%D8%A9-%D8%A7%D9%84%D8%A3%D9%88%D9%84%D9%89-%D9%84%D8%AE%D8%B7-%D8%A7%D9%84%D9%85%D8%AA%D8%B1%D9%88-%D8%A7%D9%84%D8%B1%D8%A7%D8%A8%D8%B9/7660939'],
    note: 'Not open. Hadayek El Ashgar to El Mesaha is planned for the end of 2027, the rest for the first half of 2028.' },
  'names': { title: b('أسماء المحطات', 'Station names'), checked, confirmed: false,
    urls: ['https://www.masrawy.com/news/news_egypt/details/2026/8/31/3041377/x', 'https://www.propertyfinder.eg/blog/%D8%A3%D9%82%D8%B1%D8%A8-%D9%85%D8%AD%D8%B7%D8%A9-%D9%85%D8%AA%D8%B1%D9%88/', 'https://www.masrawy.com/news/news_egypt/details/2026/10/5/3058358/x', 'https://www.elbalad.news/7202624', 'https://www.banker.news/161398', 'https://www.egyin.com/article/160852/', 'https://cairopresseg.com/west-nile-monorail/', 'https://www.cairomubasher.com/258963'],
    note: 'Sources disagree on one BRT station: El Qalag in most recent lists, Mohamed Naguib in others. Both names can be searched.' },
  'fares-metro': { title: b('أسعار تذاكر المترو', 'Metro fares'), checked, confirmed: true,
    urls: ['https://www.elbalad.news/6916941', 'https://www.elwatannews.com/news/details/8345471', 'https://www.mobilitycairo.com/en/tickets/choose-your-ticket/single-use-ticket/9-station-ticket', 'https://www.cairometro.gov.eg/images/1774850315.jpg'],
    note: 'Since 27 March 2026. The boarding station counts. Half price from age 60, 5 EGP for passengers with disabilities.' },
  'fares-lrt': { title: b('أسعار تذاكر القطار الخفيف', 'LRT fares'), checked, confirmed: false,
    urls: ['https://www.mobilitycairo.com/en/tickets/choose-your-ticket/single-use-ticket/capital-train-3-stations-ticket', 'https://www.mobilitycairo.com/en/tickets/choose-your-ticket/single-use-ticket/capital-train-7-stations-ticket', 'https://www.mobilitycairo.com/en/tickets/choose-your-ticket/capital-train-more-7-stations-ticket', 'https://aboutmsr.com/%D8%AA%D8%A8%D8%AF%D8%A3-%D9%85%D9%86-10-%D8%AC%D9%86%D9%8A%D9%87%D8%A7%D8%AA-%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1-%D8%AA%D8%B0%D8%A7%D9%83%D8%B1-%D9%82%D8%B7%D8%A7%D8%B1-%D8%A7%D9%84%D8%B9%D8%A7%D8%B5/'],
    note: 'Prices are confirmed. Whether the boarding station counts is not published; it is counted here, as on the metro, so the price shown should not be too low.' },
  'fares-monorail': { title: b('أسعار تذاكر المونوريل', 'Monorail fares'), checked, confirmed: true,
    urls: ['https://www.elwatannews.com/news/details/8309523', 'https://www.egypttelegraph.com/article/256180/', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D9%85%D9%88%D9%86%D9%88%D8%B1%D9%8A%D9%84/'],
    note: 'Full weekday price; the boarding station counts. Half price on Fridays, Saturdays and public holidays, and for over-60s and passengers with disabilities.' },
  'fares-brt': { title: b('أسعار تذاكر الأتوبيس الترددي', 'BRT fares'), checked, confirmed: true,
    urls: ['https://shbabbek.com/show/288276', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D8%A7%D8%AA%D9%88%D8%A8%D9%8A%D8%B3-%D8%A7%D9%84%D8%AA%D8%B1%D8%AF%D8%AF%D9%8A/', 'https://www.youlyou.com/94923', 'https://www.dostor.org/5722630'],
    note: 'Unlike the metro, the boarding station does not count. The published table also counts the stations that are still closed.' },
  'tickets': { title: b('تذكرة لكل وسيلة', 'One ticket per system'), checked, confirmed: true,
    urls: ['https://www.elwatannews.com/news/details/8322824', 'https://www.cairo24.com/2520049', 'https://www.elwatannews.com/news/details/8385600'],
    note: 'The three metro lines share one ticket. LRT, monorail and BRT each need their own; a single card is still being prepared.' },
  'hours': { title: b('أول وآخر رحلة', 'First and last trains'), checked, confirmed: true,
    urls: ['https://khalfelhadth.com/160244', 'https://www.propertyfinder.eg/blog/%D8%A3%D9%82%D8%B1%D8%A8-%D9%85%D8%AD%D8%B7%D8%A9-%D9%85%D8%AA%D8%B1%D9%88/', 'https://shofnews.com/157384/%D8%AF%D9%84%D9%8A%D9%84-%D9%85%D9%88%D8%A7%D8%B9%D9%8A%D8%AF-%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D8%B1-%D8%A7%D9%84%D9%83%D9%87%D8%B1%D8%A8%D8%A7%D8%A6%D9%8A-%D8%A7%D9%84%D8%AE%D9%81%D9%8A%D9%81-lrt/', 'https://www.elbalad.news/7204445', 'https://www.baladnaelyoum.com/1163851', 'https://www.cairomubasher.com/248069', 'https://www.baladnaelyoum.com/1163386'],
    note: 'Winter timetable since 29 October 2026, monorail since 6 December. Hours change in Ramadan and with summer time. No last bus is published for the BRT service that ends at Mokattam; the Golf time is used.' },
  'headways': { title: b('الوقت بين الرحلات', 'Time between trains'), checked, confirmed: false,
    urls: ['https://cairometro.gov.eg/operations/1', 'https://cairometro.gov.eg/operations/2', 'https://www.cairomubasher.com/250564', 'https://www.elwatannews.com/news/details/8205884', 'https://www.elbalad.news/7098183', 'https://www.cairo24.com/2541692', 'https://www.propertyfinder.eg/blog/%D8%A7%D9%84%D9%85%D9%88%D9%86%D9%88%D8%B1%D9%8A%D9%84/', 'https://www.banker.news/161398', 'https://www.youlyou.com/94923'],
    note: 'Line 1: the operator says 4 minutes, the ministry 4.5. Line 3: 4 minutes at rush hour is published, 5.5 outside it is older. Monorail: 12 minutes is reported, 9 was ordered from 14 September. No separate figure for the Badr to Knowledge City train.' },
  'speeds': { title: b('زمن الرحلة', 'Travel times'), checked, confirmed: false,
    urls: ['https://cairometro.gov.eg/operations/1', 'https://cairometro.gov.eg/operations/2', 'https://www.elwatannews.com/news/details/7297162', 'https://www.cairo24.com/1873599', 'https://www.youlyou.com/112772', 'https://www.youm7.com/story/2025/6/4/x/7011671', 'https://english.ahram.org.eg/NewsParis/467686.aspx'],
    note: 'Average speeds worked out from one published end-to-end time per line. The LRT figure is an estimate.' },
  'walks': { title: b('التغيير سيرًا بين الخطوط', 'Changing lines on foot'), checked, confirmed: false,
    urls: ['https://shbabbek.com/show/288276', 'https://www.elwatannews.com/news/details/8322824', 'https://www.shorouknews.com/news/view.aspx?cdate=26092026&id=8c360354-237f-4d75-bb7c-62f14f97237e', 'https://www.elwatannews.com/news/details/8365500', 'https://www.dostor.org/5733144'],
    note: 'Distances come from a passenger guide, the stadium one from OpenStreetMap. By street some are longer: One Ninety to BRT Marshal Tantawi about 1.4 km, El Mounib to El Bahr El Aazam about 1.1 km. The ministry calls Marshal Tantawi the interchange between BRT and monorail, but the monorail stop of that name is 1.7 km away; One Ninety is the near one.' },
  'near': { title: b('أماكن قريبة من المحطات', 'Places near stations'), checked, confirmed: false,
    urls: ['https://cairometro.gov.eg/ar', 'https://www.mobilitycairo.com/en/travel-information/maps', 'https://www.propertyfinder.eg/blog/%D8%A3%D9%82%D8%B1%D8%A8-%D9%85%D8%AD%D8%B7%D8%A9-%D9%85%D8%AA%D8%B1%D9%88/', 'https://www.elzmannews.com/536051', 'https://www.elwatannews.com/news/details/8365500', 'https://www.openstreetmap.org/copyright'],
    note: 'From the operators\' station pages and maps, partly checked against OpenStreetMap.' },
  'access': { title: b('محطات مجهزة لذوي الهمم', 'Step-free stations'), checked, confirmed: false,
    urls: ['https://www.mobilitycairo.com/en/travel-information/lines/line-commuter-train-lrt', 'https://www.youm7.com/7404292', 'https://www.dostor.org/5544682', 'https://www.cairo24.com/1873599', 'https://www.shorouknews.com/news/view.aspx?cdate=05072026&id=53805321-7580-421a-b7f8-92a0fe05e2bf'],
    note: 'LRT, monorail and five line 3 stations only. Nothing reliable per station for lines 1 and 2, the rest of line 3 or the BRT, so nothing is shown there. Lifts can be out of service.' },
  'change-times': { title: b('زمن التغيير داخل المحطة', 'Changing time inside a station'), checked, confirmed: false, urls: [],
    note: 'Estimates. No source publishes them. Arts and Culture City is long because the LRT and monorail platforms are about 1 km apart by street.' },
  'colours': { title: b('ألوان الخطوط', 'Line colours'), checked, confirmed: false,
    urls: ['https://files2.mobilitycairo.com/s3fs-public/documents/Cairo%20Network%20Map%20-%20V2024.05.09.pdf', 'https://files2.mobilitycairo.com/s3fs-public/documents/V2024.05.09_Lot05_Line%20Map_Static%20-%203C.pdf', 'https://cairometro.gov.eg/Maps'],
    note: 'Lines 1 to 3 and the LRT follow the operators\' maps. No official colour was found for line 4, the monorails or the BRT; those are our choice.' },
};

export const network: Network = { checked, stations, lines, walks, fares, changeMinutes, sources };
