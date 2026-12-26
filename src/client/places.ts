// The parts of countries and waters on the map (scripts/tile-names.txt) in Korean, Russian and Chinese.
const ROWS = `
Northwest Territories|노스웨스트준주|Северо-Западные территории|西北地区
Labrador|래브라도|Лабрадор|拉布拉多
New Brunswick|뉴브런즈윅|Нью-Брансуик|新不伦瑞克
Manitoba|매니토바|Манитоба|马尼托巴
Nunavut|누나부트|Нунавут|努纳武特
Saskatchewan|서스캐처원|Саскачеван|萨斯喀彻温
British Columbia|브리티시컬럼비아|Британская Колумбия|不列颠哥伦比亚
Ontario|온타리오|Онтарио|安大略
Yukon|유콘|Юкон|育空
Quebec|퀘벡|Квебек|魁北克
Banks Island|뱅크스섬|остров Банкс|班克斯岛
Victoria Island|빅토리아섬|остров Виктория|维多利亚岛
Melville Island|멜빌섬|остров Мелвилл|梅尔维尔岛
Prince of Wales Island|프린스오브웨일스섬|остров Принца Уэльского|威尔士亲王岛
Devon Island|데번섬|остров Девон|德文岛
Somerset Island|서머싯섬|остров Сомерсет|萨默塞特岛
Baffin Island|배핀섬|Баффинова Земля|巴芬岛
Ellesmere Island|엘즈미어섬|остров Элсмир|埃尔斯米尔岛
Southampton Island|사우샘프턴섬|остров Саутгемптон|南安普敦岛
Newfoundland|뉴펀들랜드|Ньюфаундленд|纽芬兰
Alaska|알래스카|Аляска|阿拉斯加
Western Alaska|서알래스카|Западная Аляска|阿拉斯加西部
Hawaii|하와이|Гавайи|夏威夷
California|캘리포니아|Калифорния|加利福尼亚
New York|뉴욕|Нью-Йорк|纽约
Texas|텍사스|Техас|得克萨斯
Iowa|아이오와|Айова|艾奥瓦
Kentucky|켄터키|Кентукки|肯塔基
Colorado|콜로라도|Колорадо|科罗拉多
St. Lawrence Island|세인트로렌스섬|остров Святого Лаврентия|圣劳伦斯岛
Karaganda|카라간다|Караганда|卡拉干达
Aktobe|악토베|Актобе|阿克托别
Sumatra|수마트라|Суматра|苏门答腊
Java|자바|Ява|爪哇
Kalimantan|칼리만탄|Калимантан|加里曼丹
Sulawesi|술라웨시|Сулавеси|苏拉威西
Papua|파푸아|Папуа|巴布亚
Río Negro|리오네그로|Рио-Негро|内格罗河省
Buenos Aires|부에노스아이레스|Буэнос-Айрес|布宜诺斯艾利斯
Tierra del Fuego|티에라델푸에고|Огненная Земля|火地岛
Santiago|산티아고|Сантьяго|圣地亚哥
Magallanes|마가야네스|Магальянес|麦哲伦大区
Mato Grosso|마투그로수|Мату-Гросу|马托格罗索
Amazonas|아마조나스|Амазонас|亚马孙州
Pará|파라|Пара|帕拉
Bahia|바이아|Баия|巴伊亚
São Paulo|상파울루|Сан-Паулу|圣保罗
Kaliningrad|칼리닌그라드|Калининград|加里宁格勒
Moscow|모스크바|Москва|莫斯科
Chukotka|추코트카|Чукотка|楚科奇
Mirny|미르니|Мирный|米尔内
Novosibirsk|노보시비르스크|Новосибирск|新西伯利亚
Oymyakon|오이먀콘|Оймякон|奥伊米亚康
Irkutsk|이르쿠츠크|Иркутск|伊尔库茨克
Khanty-Mansi|한티만시|Ханты-Мансийск|汉特-曼西
Norilsk|노릴스크|Норильск|诺里尔斯克
Khabarovsk|하바롭스크|Хабаровск|哈巴罗夫斯克
Kamchatka|캄차카|Камчатка|堪察加
Yakutsk|야쿠츠크|Якутск|雅库茨克
Perm|페름|Пермь|彼尔姆
Krasnoyarsk|크라스노야르스크|Красноярск|克拉斯诺亚尔斯克
Volgograd|볼고그라드|Волгоград|伏尔加格勒
Karelia|카렐리야|Карелия|卡累利阿
Amur|아무르|Амурская область|阿穆尔
Yamal|야말|Ямал|亚马尔
Komi|코미|Коми|科米
Evenkia|에벤키|Эвенкия|埃文基
Magadan|마가단|Магадан|马加丹
Novaya Zemlya|노바야젬랴|Новая Земля|新地岛
New Siberian Islands|노보시비르스크 제도|Новосибирские острова|新西伯利亚群岛
Sakhalin|사할린|Сахалин|萨哈林
Oslo|오슬로|Осло|奥斯陆
Svalbard|스발바르|Шпицберген|斯瓦尔巴
Nuuk|누크|Нуук|努克
Scoresbysund|스코어스비순|Скорсбисунн|斯科斯比松
Thule|툴레|Туле|图勒
French Guiana|기아나|Гвиана|圭亚那
Paris|파리|Париж|巴黎
Delhi|델리|Дели|德里
West Bengal|서벵골|Западная Бенгалия|西孟加拉
Otago|오타고|Отаго|奥塔戈
Auckland|오클랜드|Окленд|奥克兰
Western Australia|웨스턴오스트레일리아|Западная Австралия|西澳大利亚
New South Wales|뉴사우스웨일스|Новый Южный Уэльс|新南威尔士
Northern Territory|노던준주|Северная территория|北领地
South Australia|사우스오스트레일리아|Южная Австралия|南澳大利亚
Queensland|퀸즐랜드|Квинсленд|昆士兰
Heilongjiang|헤이룽장성|Хэйлунцзян|黑龙江
Xinjiang|신장|Синьцзян|新疆
Sichuan|쓰촨성|Сычуань|四川
Qinghai|칭하이성|Цинхай|青海
Shanghai|상하이|Шанхай|上海
Tibet|티베트|Тибет|西藏
Beijing|베이징|Пекин|北京
Luzon|루손|Лусон|吕宋
Mindanao|민다나오|Минданао|棉兰老
Kuala Lumpur|쿠알라룸푸르|Куала-Лумпур|吉隆坡
Sarawak|사라왁|Саравак|砂拉越
Tokyo|도쿄|Токио|东京
Hokkaido|홋카이도|Хоккайдо|北海道
Jan Mayen|얀마옌섬|остров Ян-Майен|扬马延岛
Bear Island|곰섬|остров Медвежий|熊岛
Norway|노르웨이|Норвегия|挪威
Murmansk|무르만스크|Мурманск|摩尔曼斯克
Wrangel Island|브란겔섬|остров Врангеля|弗兰格尔岛
Kodiak Island|코디액섬|остров Кадьяк|科迪亚克岛
Haida Gwaii|하이다과이|Хайда-Гуай|海达瓜依
Iceland|아이슬란드|Исландия|冰岛
Rockall|로콜|Роколл|罗科尔
Pribilof Islands|프리빌로프 제도|острова Прибылова|普里比洛夫群岛
Aleutian Islands|알류샨 열도|Алеутские острова|阿留申群岛
Nova Scotia|노바스코샤|Новая Шотландия|新斯科舍
Grand Banks|그랜드뱅크스|Большая Ньюфаундлендская банка|大浅滩
Flemish Cap|플레미시캡|Флемиш-Кап|弗莱明角
Mid-Atlantic Ridge|대서양 중앙 해령|Срединно-Атлантический хребет|大西洋中脊
Galicia|갈리시아|Галисия|加利西亚
Kuril Islands|쿠릴 열도|Курильские острова|千岛群岛
Emperor Seamounts|엠퍼러 해산군|Императорские горы|天皇海山群
Adak Island|에이댁섬|остров Адак|埃达克岛
Kauai|카우아이섬|остров Кауаи|考艾岛
Pacific Garbage Patch|태평양 쓰레기 지대|Тихоокеанское мусорное пятно|太平洋垃圾带
San Francisco|샌프란시스코|Сан-Франциско|旧金山
Los Angeles|로스앤젤레스|Лос-Анджелес|洛杉矶
Cape Hatteras|해터러스곶|мыс Хаттерас|哈特拉斯角
Bermuda|버뮤다|Бермуды|百慕大
Atlantis Massif|아틀란티스 해산|массив Атлантис|亚特兰蒂斯海山
Azores|아조레스 제도|Азорские острова|亚速尔群岛
Madeira|마데이라|Мадейра|马德拉
Cyprus|키프로스|Кипр|塞浦路斯
Izu Islands|이즈 제도|острова Идзу|伊豆群岛
Honshu|혼슈|Хонсю|本州
Shatsky Rise|샤츠키 해대|возвышенность Шатского|沙茨基海隆
Hess Rise|헤스 해대|возвышенность Хесса|赫斯海隆
Midway Atoll|미드웨이|атолл Мидуэй|中途岛
Johnston Atoll|존스턴 환초|атолл Джонстон|约翰斯顿环礁
Clarion Fracture Zone|클라리온 단열대|разлом Кларион|克拉里恩断裂带
Baja California|바하칼리포르니아|Нижняя Калифорния|下加利福尼亚
Revillagigedo Islands|레비야히헤도 제도|острова Ревилья-Хихедо|雷维亚希赫多群岛
Bahamas|바하마|Багамы|巴哈马
Bermuda Triangle|버뮤다 삼각지대|Бермудский треугольник|百慕大三角
Kane Fracture Zone|케인 단열대|разлом Кейн|凯恩断裂带
Fifteen-Twenty Fracture Zone|15-20 단열대|разлом Зелёного Мыса|十五度二十分断裂带
Cape Verde|카보베르데|Кабо-Верде|佛得角
Oman|오만|Оман|阿曼
Bangladesh|방글라데시|Бангладеш|孟加拉国
Hong Kong|홍콩|Гонконг|香港
Okinawa|오키나와|Окинава|冲绳
Iwo Jima|이오섬|Иводзима|硫磺岛
Minamitorishima|미나미토리섬|Минамитори|南鸟岛
Wake Island|웨이크섬|остров Уэйк|威克岛
Mid-Pacific Mountains|중태평양 해산군|Срединно-Тихоокеанские горы|中太平洋海山群
French Frigate Shoals|프렌치프리깃 모래톱|Френч-Фригат-Шолс|法国军舰礁
Palmyra Atoll|팔미라 환초|атолл Пальмира|巴尔米拉环礁
Kiritimati|키리티마티섬|остров Киритимати|基里蒂马蒂岛
Clarion-Clipperton Zone|클라리온·클리퍼턴 해역|зона Кларион-Клиппертон|克拉里恩-克利珀顿区
Clipperton Fracture Zone|클리퍼턴 단열대|разлом Клиппертон|克利珀顿断裂带
Clipperton Island|클리퍼턴섬|остров Клиппертон|克利珀顿岛
Acapulco|아카풀코|Акапулько|阿卡普尔科
El Salvador|엘살바도르|Сальвадор|萨尔瓦多
Nicaragua|니카라과|Никарагуа|尼加拉瓜
Fortaleza|포르탈레자|Форталеза|福塔莱萨
Sierra Leone|시에라리온|Сьерра-Леоне|塞拉利昂
Socotra|소코트라섬|остров Сокотра|索科特拉岛
Maldives|몰디브|Мальдивы|马尔代夫
Andaman Islands|안다만 제도|Андаманские острова|安达曼群岛
Natuna Islands|나투나 제도|острова Натуна|纳土纳群岛
Borneo|보르네오|Борнео|婆罗洲
Yap|야프섬|остров Яп|雅浦岛
Chuuk|추크 제도|острова Чуук|丘克群岛
Bikini Atoll|비키니 환초|атолл Бикини|比基尼环礁
Marshall Islands|마셜 제도|Маршалловы Острова|马绍尔群岛
Howland Island|하울랜드섬|остров Хауленд|豪兰岛
Line Islands|라인 제도|острова Лайн|莱恩群岛
Caroline Atoll|캐롤라인 환초|атолл Каролайн|卡罗琳环礁
Marquesas Islands|마르키즈 제도|Маркизские острова|马克萨斯群岛
Marquesas Fracture Zone|마르키즈 단열대|Маркизский разлом|马克萨斯断裂带
Galápagos Fracture Zone|갈라파고스 단열대|Галапагосский разлом|加拉帕戈斯断裂带
East Pacific Rise|동태평양 해령|Восточно-Тихоокеанское поднятие|东太平洋海隆
Galápagos Islands|갈라파고스 제도|Галапагосские острова|加拉帕戈斯群岛
Fernando de Noronha|페르난두데노로냐|Фернанду-ди-Норонья|费尔南多-迪诺罗尼亚
Ascension Island|어센션섬|остров Вознесения|阿森松岛
Zanzibar|잔지바르|Занзибар|桑给巴尔
Somalia|소말리아|Сомали|索马里
Seychelles|세이셸|Сейшелы|塞舌尔
Chagos Islands|차고스 제도|архипелаг Чагос|查戈斯群岛
Ninety East Ridge|동경 90도 해령|Восточно-Индийский хребет|东经九十度海岭
Nauru|나우루|Науру|瑙鲁
Tarawa|타라와|Тарава|塔拉瓦
Phoenix Islands|피닉스 제도|острова Феникс|菲尼克斯群岛
Cook Islands|쿡 제도|Острова Кука|库克群岛
Tahiti|타히티|Таити|塔希提
Tuamotu Islands|투아모투 제도|острова Туамоту|土阿莫土群岛
Pukapuka Ridges|푸카푸카 해령|хребты Пукапука|普卡普卡海岭
Garrett Fracture Zone|개럿 단열대|разлом Гаррет|加勒特断裂带
Bauer Basin|바우어 해분|котловина Бауэр|鲍尔海盆
Peru|페루|Перу|秘鲁
Salvador|사우바도르|Салвадор|萨尔瓦多港
Trindade Island|트린다지섬|остров Триндади|特林达迪岛
Saint Helena|세인트헬레나|остров Святой Елены|圣赫勒拿
Madagascar|마다가스카르|Мадагаскар|马达加斯加
Mauritius|모리셔스|Маврикий|毛里求斯
Diego Garcia|디에고가르시아|Диего-Гарсия|迪戈加西亚
Central Indian Basin|중앙 인도양 해분|Центральная котловина|中印度洋海盆
Cocos Islands|코코스 제도|Кокосовые острова|科科斯群岛
Christmas Island|크리스마스섬|остров Рождества|圣诞岛
Great Barrier Reef|대보초|Большой Барьерный риф|大堡礁
Vanuatu|바누아투|Вануату|瓦努阿图
Wallis and Futuna|왈리스 푸투나|Уоллис и Футуна|瓦利斯和富图纳
Tonga|통가|Тонга|汤加
Rarotonga|라로통가섬|остров Раротонга|拉罗汤加
Austral Islands|오스트랄 제도|острова Острал|南方群岛
Gambier Islands|갬비어 제도|острова Гамбье|甘比尔群岛
Pitcairn Island|핏케언섬|остров Питкэрн|皮特凯恩岛
Easter Island|이스터섬|остров Пасхи|复活节岛
Sala y Gómez|살라이고메스섬|остров Сала-и-Гомес|萨拉-戈麦斯岛
Desventuradas Islands|데스벤투라다스 제도|острова Десвентурадас|德斯本图拉达斯群岛
Antofagasta|안토파가스타|Антофагаста|安托法加斯塔
Porto Alegre|포르투알레그리|Порту-Алегри|阿雷格里港
Rio Grande Rise|리오그란데 해대|возвышенность Риу-Гранди|里奥格兰德海隆
Brazil Basin|브라질 해분|Бразильская котловина|巴西海盆
South Atlantic Gyre|남대서양 환류|Южноатлантический круговорот|南大西洋环流
Walvis Ridge|월비스 해령|Китовый хребет|沃尔维斯海岭
Cape Town|케이프타운|Кейптаун|开普敦
Durban|더반|Дурбан|德班
Réunion|레위니옹|Реюньон|留尼汪
Rodrigues|로드리게스섬|остров Родригес|罗德里格斯岛
Central Indian Ridge|중앙 인도양 해령|Центрально-Индийский хребет|中印度洋海岭
Broken Ridge|브로큰 해령|хребет Брокен|破碎海岭
Perth|퍼스|Перт|珀斯
New Caledonia|뉴칼레도니아|Новая Каледония|新喀里多尼亚
Norfolk Island|노퍽섬|остров Норфолк|诺福克岛
Kermadec Islands|케르마덱 제도|острова Кермадек|克马德克群岛
Louisville Ridge|루이빌 해령|хребет Луисвилл|路易斯维尔海岭
Maria Theresa Reef|마리아테레사 암초|риф Мария-Терезия|玛丽亚·特雷西亚礁
Southwest Pacific Basin|남서태평양 해분|Южная котловина|西南太平洋海盆
Agassiz Fracture Zone|아가시 단열대|разлом Агассис|阿加西断裂带
Foundation Seamounts|파운데이션 해산군|горы Фаундейшен|基金会海山群
Roggeveen Basin|로헤베인 해분|котловина Роггевена|罗格芬海盆
Chile Rise|칠레 해령|Чилийское поднятие|智利海隆
Juan Fernández Islands|후안페르난데스 제도|острова Хуан-Фернандес|胡安-费尔南德斯群岛
Valdés Peninsula|발데스반도|полуостров Вальдес|瓦尔德斯半岛
Mar del Plata|마르델플라타|Мар-дель-Плата|马德普拉塔
Zapiola Rise|사피올라 해대|возвышенность Сапиола|萨皮奥拉海隆
Argentine Basin|아르헨티나 해분|Аргентинская котловина|阿根廷海盆
Tristan da Cunha|트리스탄다쿠냐|Тристан-да-Кунья|特里斯坦-达库尼亚
Gough Island|고프섬|остров Гоф|戈夫岛
Cape Basin|케이프 해분|Капская котловина|开普海盆
Cape Agulhas|아굴라스곶|мыс Игольный|厄加勒斯角
Prince Edward Islands|프린스에드워드 제도|острова Принс-Эдуард|爱德华王子群岛
Crozet Islands|크로제 제도|острова Крозе|克罗泽群岛
Southwest Indian Ridge|남서 인도양 해령|Западно-Индийский хребет|西南印度洋海岭
Amsterdam Island|암스테르담섬|остров Амстердам|阿姆斯特丹岛
Saint Paul Island|생폴섬|остров Сен-Поль|圣保罗岛
Diamantina Deep|디아만티나 해연|жёлоб Диамантина|迪亚曼蒂纳海沟
Cape Leeuwin|루윈곶|мыс Луин|卢因角
Kangaroo Island|캥거루섬|остров Кенгуру|袋鼠岛
Tasmania|태즈메이니아|Тасмания|塔斯马尼亚
New Zealand|뉴질랜드|Новая Зеландия|新西兰
Chatham Islands|채텀 제도|острова Чатем|查塔姆群岛
Hikurangi Plateau|히쿠랑이 해대|плато Хикуранги|希库朗伊海台
Bollons Seamount|볼런스 해산|гора Боллонс|博隆斯海山
Udintsev Fracture Zone|우딘체프 단열대|разлом Удинцева|乌金采夫断裂带
Eltanin Fracture Zone|엘타닌 단열대|разлом Элтанин|埃尔塔宁断裂带
Point Nemo|포인트 니모|точка Немо|尼莫点
Pacific-Antarctic Ridge|태평양·남극 해령|Южно-Тихоокеанское поднятие|太平洋-南极海岭
Southeast Pacific Basin|남동태평양 해분|котловина Беллинсгаузена|东南太平洋海盆
Strait of Magellan|마젤란 해협|Магелланов пролив|麦哲伦海峡
Falklands|포클랜드|Фолкленды|福克兰群岛
Falkland Plateau|포클랜드 해대|Фолклендское плато|福克兰海台
South Georgia|사우스조지아|Южная Георгия|南乔治亚
South Sandwich Islands|사우스샌드위치 제도|Южные Сандвичевы острова|南桑威奇群岛
America-Antarctic Ridge|아메리카·남극 해령|Американо-Антарктический хребет|美洲-南极海岭
Bouvet Island|부베섬|остров Буве|布韦岛
Atlantic-Indian Ridge|대서양·인도양 해령|Африканско-Антарктический хребет|大西洋-印度洋海岭
Andrew Bain Fracture Zone|앤드루베인 단열대|разлом Эндрю Бейн|安德鲁·贝恩断裂带
Marion Island|매리언섬|остров Марион|马里恩岛
Possession Island|포제시옹섬|остров Посесьон|波塞申岛
Kerguelen|케르겔렌 제도|Кергелен|凯尔盖朗群岛
Heard Island|허드섬|остров Херд|赫德岛
Kerguelen Plateau|케르겔렌 해대|плато Кергелен|凯尔盖朗海台
Australian-Antarctic Basin|호주·남극 해분|Австрало-Антарктическая котловина|澳大利亚-南极海盆
Southeast Indian Ridge|남동 인도양 해령|Австрало-Антарктическое поднятие|东南印度洋海岭
Australian-Antarctic Discordance|호주·남극 불연속대|Австрало-Антарктический дискорданс|澳大利亚-南极不整合带
South Tasman Rise|남태즈먼 해대|Южно-Тасманово поднятие|南塔斯曼海隆
Macquarie Island|매쿼리섬|остров Маккуори|麦夸里岛
Auckland Islands|오클랜드 제도|острова Окленд|奥克兰群岛
Campbell Island|캠벨섬|остров Кэмпбелл|坎贝尔岛
Antipodes Islands|앤티퍼디스 제도|острова Антиподов|安蒂波德斯群岛
Mallorca|마요르카|Мальорка|马略卡
Malta|몰타|Мальта|马耳他
Florida|플로리다|Флорида|佛罗里达
Cayman Islands|케이맨 제도|Каймановы острова|开曼群岛
Guadeloupe|과들루프|Гваделупа|瓜德罗普
Da Nang|다낭|Дананг|岘港
`;
const SEAS = `
Chukchi Sea|축치해|Чукотское море|楚科奇海
Beaufort Sea|보퍼트해|Море Бофорта|波弗特海
Baffin Bay|배핀만|Море Баффина|巴芬湾
Denmark Strait|덴마크 해협|Датский пролив|丹麦海峡
Greenland Sea|그린란드해|Гренландское море|格陵兰海
Norwegian Sea|노르웨이해|Норвежское море|挪威海
Barents Sea|바렌츠해|Баренцево море|巴伦支海
Kara Sea|카라해|Карское море|喀拉海
Laptev Sea|랍테프해|Море Лаптевых|拉普捷夫海
East Siberian Sea|동시베리아해|Восточно-Сибирское море|东西伯利亚海
Foxe Basin|폭스만|Бассейн Фокса|福克斯湾
Labrador Sea|래브라도해|Море Лабрадор|拉布拉多海
Irminger Sea|이르밍거해|Море Ирмингера|伊尔明厄海
Sargasso Sea|사르가소해|Саргассово море|马尾藻海
Philippine Sea|필리핀해|Филиппинское море|菲律宾海
Andaman Sea|안다만해|Андаманское море|安达曼海
Gulf of Guinea|기니만|Гвинейский залив|几内亚湾
Karimata Strait|카리마타 해협|Пролив Каримата|卡里马塔海峡
Banda Sea|반다해|Море Банда|班达海
Bismarck Sea|비스마르크해|Море Бисмарка|俾斯麦海
Timor Sea|티모르해|Тиморское море|帝汶海
Arafura Sea|아라푸라해|Арафурское море|阿拉弗拉海
Great Australian Bight|그레이트오스트레일리아만|Большой Австралийский залив|大澳大利亚湾
Black Sea|흑해|Чёрное море|黑海
Bay of Biscay|비스케이만|Бискайский залив|比斯开湾
`;
type Lang = 'ko' | 'ru' | 'zh';
const read = (rows: string) => Object.fromEntries(rows.trim().split('\n').map((r) => { const [en, ko, ru, zh] = r.split('|'); return [en, { ko, ru, zh }]; })) as Record<string, Record<Lang, string>>;
const PARTS = read(ROWS), WATERS = read(SEAS);
export const seaIn = (name: string, l: Lang): string | undefined => (Object.hasOwn(WATERS, name) ? WATERS[name][l] : undefined);
/** A part of a country or a sea; "off …" is the water by that coast. */
export function partIn(part: string, l: Lang): string | undefined {
  const off = part.startsWith('off '), k = off ? part.slice(4) : part;
  if (!Object.hasOwn(PARTS, k)) return undefined;
  const x = PARTS[k][l];
  return !off ? x : l === 'ko' ? x + ' 앞바다' : l === 'zh' ? x + '近海' : x;
}
