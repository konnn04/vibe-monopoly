/** Translations of board content, keyed by its English text: en | zh | ja | ko | es. */
const ROWS = `
START|起点|スタート|출발|SALIDA
START STATION|起点站|スタート駅|출발역|SALIDA
HOME PORT|母港|母港|모항|PUERTO BASE
YACHT HARBOR|游艇港|ヨットハーバー|요트 항구|PUERTO DE YATES
LOST ISLAND|荒岛|無人島|무인도|ISLA PERDIDA
JAIL VISIT|荒岛|無人島|무인도|ISLA PERDIDA
QUARANTINE ATOLL|隔离环礁|隔離の環礁|격리 환초|ATOLÓN AISLADO
TURTLE ROCK ISLAND|龟石岛|亀岩島|거북바위섬|ISLA TORTUGA
FESTIVAL ARENA|节庆广场|祭り広場|축제 광장|FESTIVAL
FREE PARKING / EXPO|节庆广场|祭り広場|축제 광장|FESTIVAL
WORLD CHAMPIONSHIP|世界锦标赛|世界選手権|세계 선수권|MUNDIAL
MARITIME REGATTA|帆船赛|ヨットレース|요트 대회|REGATA
TROPICAL FESTIVAL|热带节庆|南国フェス|열대 축제|FIESTA TROPICAL
DOMESTIC FLIGHT|机场|空港|공항|AEROPUERTO
AIRPORT EXPRESS|机场|空港|공항|AEROPUERTO
WORLD TOUR|环球之旅|世界旅行|세계 여행|VUELTA AL MUNDO
SEAPLANE EXPRESS|水上飞机|水上飛行機|수상 비행기|HIDROAVIÓN
ISLAND HELIPAD|直升机场|ヘリポート|헬기장|HELIPUERTO
Community|命运|運命|운명|Suerte
Community Chest|命运|運命|운명|Suerte
Chance|机会|チャンス|찬스|Azar
Resource Tax|资源税|資源税|자원세|Impuesto de recursos
Income Tax|所得税|所得税|소득세|Impuesto a la renta
Excise Tax|消费税|消費税|소비세|Impuesto al consumo
Super Tax|暴利税|超過利得税|초과이득세|Superimpuesto
Ha Long Bay|下龙湾|ハロン湾|하롱베이|Bahía de Ha Long
Ha Long|下龙|ハロン|하롱|Ha Long
Sa Pa|沙坝|サパ|사파|Sa Pa
Fansipan Peak|番西邦峰|ファンシーパン|판시판산|Fansipan
Hanoi Station|河内火车站|ハノイ駅|하노이역|Estación de Hanói
Hanoi Central|河内火车站|ハノイ駅|하노이역|Estación de Hanói
Ninh Binh|宁平|ニンビン|닌빈|Ninh Binh
Hai Phong|海防|ハイフォン|하이퐁|Hai Phong
Hue Citadel|顺化古城|フエ王宮|후에 성채|Ciudadela de Hue
Hoi An|会安|ホイアン|호이안|Hoi An
Da Nang|岘港|ダナン|다낭|Da Nang
Quy Nhon|归仁|クイニョン|꾸이년|Quy Nhon
Nha Trang|芽庄|ニャチャン|냐짱|Nha Trang
Da Lat|大叻|ダラット|달랏|Da Lat
Tien Sa Port|仙沙港|ティエンサ港|띠엔사 항구|Puerto Tien Sa
Vung Tau|头顿|ブンタウ|붕따우|Vung Tau
Can Tho|芹苴|カントー|껀터|Can Tho
Phu Quoc|富国岛|フーコック島|푸꾸옥|Phu Quoc
Ha Noi Capital|首都河内|首都ハノイ|수도 하노이|Hanói
Ho Chi Minh City|胡志明市|ホーチミン市|호찌민시|Ciudad Ho Chi Minh
Cat Ba Island|吉婆岛|カットバ島|깟바섬|Isla Cat Ba
Phong Nha Caves|峰牙洞|フォンニャ洞窟|퐁냐 동굴|Cuevas Phong Nha
Phan Thiet|潘切|ファンティエット|판티엣|Phan Thiet
Mien Tay Station|西部车站|西部バスターミナル|미엔떠이 터미널|Estación Mien Tay
EVN Power Utility|电力公司|電力会社|전력공사|Eléctrica EVN
EVN Electric|电力公司|電力会社|전력공사|Eléctrica EVN
Water Supply|自来水公司|水道会社|상수도|Compañía de agua
Con Dao|昆岛|コンダオ島|꼰다오|Con Dao
Ha Giang|河江|ハザン|하장|Ha Giang
Lang Son|谅山|ランソン|랑선|Lang Son
Thai Nguyen|太原|タイグエン|타이응우옌|Thai Nguyen
Quang Ninh|广宁|クアンニン|꽝닌|Quang Ninh
Hai Phong Port|海防港|ハイフォン港|하이퐁 항구|Puerto de Hai Phong
Thanh Hoa|清化|タインホア|타인호아|Thanh Hoa
Vinh City|荣市|ヴィン|빈|Vinh
Da Nang Port|岘港港|ダナン港|다낭 항구|Puerto de Da Nang
Buon Ma Thuot|邦美蜀|バンメトート|부온마투옷|Buon Ma Thuot
Granada|格拉纳达|グラナダ|그라나다|Granada
Madrid|马德里|マドリード|마드리드|Madrid
Eurostar Express|欧洲之星|ユーロスター|유로스타|Eurostar
Hong Kong|香港|香港|홍콩|Hong Kong
Shanghai|上海|上海|상하이|Shanghái
Venice|威尼斯|ベネチア|베네치아|Venecia
Milan|米兰|ミラノ|밀라노|Milán
Rome|罗马|ローマ|로마|Roma
Hamburg|汉堡|ハンブルク|함부르크|Hamburgo
Cyprus|塞浦路斯|キプロス|키프로스|Chipre
Berlin|柏林|ベルリン|베를린|Berlín
Pacific Cruise|太平洋游轮|太平洋クルーズ|태평양 크루즈|Crucero del Pacífico
London|伦敦|ロンドン|런던|Londres
Sydney|悉尼|シドニー|시드니|Sídney
Dubai|迪拜|ドバイ|두바이|Dubái
Paris|巴黎|パリ|파리|París
New York|纽约|ニューヨーク|뉴욕|Nueva York
Red Sea|红海|紅海|홍해|Mar Rojo
Black Sea|黑海|黒海|흑해|Mar Negro
Persian Gulf|波斯湾|ペルシャ湾|페르시아만|Golfo Pérsico
Aegean Sea|爱琴海|エーゲ海|에게해|Mar Egeo
Adriatic Sea|亚得里亚海|アドリア海|아드리아해|Mar Adriático
North Sea|北海|北海|북해|Mar del Norte
Caribbean Sea|加勒比海|カリブ海|카리브해|Mar Caribe
Coral Sea|珊瑚海|珊瑚海|산호해|Mar del Coral
Gulf of Mexico|墨西哥湾|メキシコ湾|멕시코만|Golfo de México
Strait of Malacca|马六甲海峡|マラッカ海峡|말라카 해협|Estrecho de Malaca
Mediterranean Sea|地中海|地中海|지중해|Mar Mediterráneo
Phuket Island|普吉岛|プーケット島|푸껫|Phuket
Bali Island|巴厘岛|バリ島|발리|Bali
Jeju Island|济州岛|済州島|제주도|Jeju
Okinawa Island|冲绳岛|沖縄|오키나와|Okinawa
Boracay Island|长滩岛|ボラカイ島|보라카이|Boracay
Crete Island|克里特岛|クレタ島|크레타|Creta
Capri Island|卡普里岛|カプリ島|카프리|Capri
Santorini Island|圣托里尼|サントリーニ島|산토리니|Santorini
Hawaii Islands|夏威夷|ハワイ|하와이|Hawái
Tahiti Island|大溪地|タヒチ|타히티|Tahití
Fiji Archipelago|斐济|フィジー|피지|Fiyi
Maldives Atolls|马尔代夫|モルディブ|몰디브|Maldivas
Lan Ha Bay|兰哈湾|ランハ湾|란하베이|Bahía de Lan Ha
Cam Ranh Bay|金兰湾|カムラン湾|깜라인만|Bahía de Cam Ranh
Eurasia Liner|欧亚邮轮|ユーラシア客船|유라시아 여객선|Crucero Eurasia
Sea of Japan|日本海|日本海|동해|Mar del Japón
Atlantic Fleet|大西洋船队|大西洋船団|대서양 선단|Flota atlántica
Con Dao Island|昆岛|コンダオ島|꼰다오|Con Dao
Phu Quy Island|富贵岛|フークイ島|푸꾸이섬|Phu Quy
Island Hydrofoil|海岛快艇|島の高速船|섬 쾌속선|Hidroala
Royal Catamaran|皇家双体船|ロイヤル双胴船|로열 쌍동선|Catamarán real
Bora Bora|波拉波拉|ボラボラ島|보라보라|Bora Bora
Northern Highlands|北部高原|北部高地|북부 고원|Tierras Altas del Norte
Northern Coast|北部沿海|北部海岸|북부 해안|Costa Norte
Central Heritage|中部遗产|中部の遺産|중부 유산|Patrimonio Central
South Coast & Highlands|南部海岸与高原|南部海岸と高原|남부 해안과 고원|Costa Sur
Southern Hub & Delta|南部与三角洲|南部とデルタ|남부와 삼각주|Sur y Delta
National Metropolises|国家大都市|大都市|대도시|Metrópolis
National Transport|交通枢纽|交通|교통|Transporte
National Utilities|公用事业|公共事業|공공시설|Servicios
Northwest Frontier|西北边陲|北西の辺境|북서 변경|Frontera Noroeste
Northeast Gulf|东北海湾|北東の湾|북동만|Golfo Nordeste
Red River Delta|红河三角洲|紅河デルタ|홍강 삼각주|Delta del Río Rojo
North Central Coast|中北沿海|北中部海岸|북중부 해안|Costa Norcentral
South Central Coast|中南沿海|南中部海岸|남중부 해안|Costa Surcentral
Highlands & Delta|高原与三角洲|高原とデルタ|고원과 삼각주|Altiplano y Delta
Golden Metropolises|黄金都市|黄金の都市|황금 도시|Metrópolis Doradas
4 Grand Stations|四大车站|四大駅|4대 역|4 Grandes Estaciones
Power & Water Utilities|水电公司|電気と水道|전기와 수도|Luz y Agua
Vietnam Provinces & Heritage|越南风光|ベトナム各地|베트남 일주|Vietnam
Vietnam 32-Tile Tournament|越南，扩展版|ベトナム 拡張|베트남 확장판|Vietnam ampliado
Vietnam 40-Tile Grand Tour|越南，大型版|ベトナム 大周遊|베트남 대일주|Gran tour de Vietnam
Classic Vietnam Streets|西贡老街|サイゴンの街並み|사이공 옛 거리|Calles de Saigón
World Cities & Resorts|世界名城|世界の都市|세계 도시|Ciudades del mundo
Famous Seas & Bays|著名海域|世界の海|유명한 바다|Mares famosos
World Paradise Islands|天堂群岛|楽園の島々|낙원의 섬|Islas paradisíacas
Advance to Start|前往起点|スタートへ進む|출발점으로|Avanza a la Salida
Advance directly to Start and collect your 200K salary.|直接前往起点并领取 200K。|スタートへ直行し、200K を受け取ります。|출발점으로 바로 이동해 200K를 받습니다.|Ve directo a la Salida y cobra 200K.
Real Estate Dividend|地产分红|不動産の配当|부동산 배당금|Dividendo inmobiliario
The Bank pays you a real estate dividend of +150K.|银行向你发放 150K 分红。|銀行から配当 150K を受け取ります。|은행에서 배당금 150K를 받습니다.|El banco te paga 150K de dividendos.
Host Tourism Festival|举办旅游节|観光祭りを開催|관광 축제 개최|Festival de turismo
Your first unmortgaged property gains a +1x tourism rent multiplier!|你的第一块未抵押土地租金倍数 +1！|抵当に入っていない最初の土地の家賃倍率が +1 になります。|저당 잡히지 않은 첫 번째 땅의 임대료 배수가 +1 됩니다.|Tu primer terreno sin hipoteca suma +1 al multiplicador de alquiler.
Urban Infrastructure Fee|城市基建费|都市整備費|도시 기반 시설비|Tasa de infraestructura
Pay 60K toward urban transport upgrades.|支付 60K 改善城市交通。|交通整備のため 60K を払います。|교통 개선을 위해 60K를 냅니다.|Paga 60K para mejorar el transporte.
Get Out of Island / Jail Free|免费离岛卡|無人島 脱出カード|무인도 탈출권|Sal gratis de la isla
Keep this card to leave Lost Island / Jail for free on your turn.|保留此卡，轮到你时可免费离开荒岛。|自分の番に無料で無人島を出られます。取っておきましょう。|간직해 두었다가 내 차례에 무료로 무인도를 나갑니다.|Guárdala para salir gratis de la isla en tu turno.
Property Inspection & Repairs|房屋检修|建物の点検と修理|건물 점검과 수리|Inspección y reparaciones
Pay 25K per house and 100K per hotel you own.|每栋房子付 25K，每家酒店付 100K。|家1軒につき 25K、ホテル1軒につき 100K を払います。|집 한 채당 25K, 호텔 하나당 100K를 냅니다.|Paga 25K por casa y 100K por hotel.
Regional Export Bonus|出口奖励|輸出ボーナス|수출 보너스|Bono de exportación
Major regional trade success! Collect +200K from the Bank.|贸易大获成功！从银行领取 200K。|貿易が大成功！銀行から 200K を受け取ります。|무역 대성공! 은행에서 200K를 받습니다.|¡Gran éxito comercial! Cobra 200K del banco.
Corporation Anniversary|公司周年庆|会社の創立記念日|회사 창립 기념일|Aniversario de la empresa
Collect 30K from each solvent player.|向每位玩家收取 30K。|ほかのプレイヤー全員から 30K ずつ受け取ります。|다른 플레이어에게서 30K씩 받습니다.|Cobra 30K de cada jugador.
Community Scholarship Fund|社区奖学金|奨学金への寄付|지역 장학금|Fondo de becas
Contribute 80K to the community education fund.|向教育基金捐款 80K。|教育基金に 80K を寄付します。|교육 기금에 80K를 기부합니다.|Aporta 80K al fondo educativo.
Tropical Storm — Stranded on Island|热带风暴|熱帯の嵐|열대 폭풍|Tormenta tropical
Go directly to Lost Island / Jail without collecting Start salary.|直接前往荒岛，不领取起点工资。|無人島へ直行します。スタートの給料はもらえません。|무인도로 바로 이동합니다. 출발점 급여는 없습니다.|Ve directo a la isla sin cobrar en la Salida.
Corporate Tax Refund|企业退税|税金の還付|세금 환급|Devolución de impuestos
Receive a corporate investment tax refund of +100K.|获得 100K 退税。|100K の還付を受け取ります。|세금 100K를 환급받습니다.|Recibe 100K de devolución.
`;

const LOCALES = ['zh', 'ja', 'ko', 'es'] as const;
export const CONTENT: ReadonlyMap<string, Readonly<Record<(typeof LOCALES)[number], string>>> = new Map(
  ROWS.trim()
    .split('\n')
    .map((row) => {
      const [en, zh, ja, ko, es] = row.split('|');
      return [en, { zh, ja, ko, es }] as const;
    })
);
