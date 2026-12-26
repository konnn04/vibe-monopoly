import { ItemSlot } from '../character/look';
import { LocaleCode } from '../packages/game-core/types';

/** Names of the wardrobe items, in the same order as character/garments.ts. */
const NAMES: Record<ItemSlot, Record<LocaleCode, string>> = {
  top: {
    vi: 'Áo thun|Áo thun sọc|Áo polo|Áo ba lỗ|Áo sơ mi|Sơ mi ca rô|Áo hoodie|Áo len|Áo cổ lọ|Áo vest|Áo bomber|Áo khoác bò|Áo gi lê phao|Áo măng tô|Áo dài|Áo bà ba|Áo bóng đá|Áo hoa Hawaii|Áo mưa|Áo tay phồng',
    en: 'T-shirt|Striped tee|Polo shirt|Tank top|Dress shirt|Flannel shirt|Hoodie|Knit sweater|Turtleneck|Suit jacket|Bomber jacket|Denim jacket|Puffer vest|Trench coat|Ao dai|Ao ba ba|Football shirt|Hawaiian shirt|Raincoat|Puff-sleeve blouse',
    zh: 'T恤|条纹T恤|Polo衫|背心|衬衫|格子衬衫|连帽衫|针织毛衣|高领衫|西装外套|飞行员夹克|牛仔外套|羽绒马甲|风衣|越南奥黛|越南三婆衫|足球衫|夏威夷衬衫|雨衣|泡泡袖上衣',
    ja: 'Tシャツ|ボーダーT|ポロシャツ|タンクトップ|シャツ|チェックシャツ|パーカー|ニット|タートルネック|スーツ|ボンバージャケット|デニムジャケット|ダウンベスト|トレンチコート|アオザイ|アオババ|サッカーシャツ|アロハシャツ|レインコート|パフスリーブ',
    ko: '티셔츠|줄무늬 티|폴로 셔츠|민소매|셔츠|체크 셔츠|후드티|니트|터틀넥|정장 재킷|항공 점퍼|청재킷|패딩 조끼|트렌치코트|아오자이|아오바바|축구 유니폼|하와이안 셔츠|비옷|퍼프 블라우스',
    es: 'Camiseta|Camiseta a rayas|Polo|Sin mangas|Camisa|Camisa de cuadros|Sudadera|Jersey|Cuello alto|Traje|Chaqueta bomber|Chaqueta vaquera|Chaleco acolchado|Gabardina|Ao dai|Ao ba ba|Camiseta de fútbol|Camisa hawaiana|Chubasquero|Blusa abullonada',
  },
  bottom: {
    vi: 'Quần jean|Jean rách bó|Quần túi hộp|Quần kaki|Quần thể thao|Quần nỉ|Quần ống rộng|Quần ống loe|Quần tây|Quần short|Short bò|Short bóng rổ|Quần bơi|Váy xếp ly|Váy dài|Váy múa|Váy tennis|Váy ca rô|Quần yếm|Quần lụa',
    en: 'Jeans|Ripped skinnies|Cargo pants|Chinos|Track pants|Sweatpants|Wide-leg pants|Bell-bottoms|Suit trousers|Shorts|Denim shorts|Basketball shorts|Swim shorts|Pleated skirt|Long skirt|Tutu|Tennis skirt|Tartan skirt|Dungarees|Silk trousers',
    zh: '牛仔裤|破洞紧身裤|工装裤|卡其裤|运动裤|卫裤|阔腿裤|喇叭裤|西裤|短裤|牛仔短裤|篮球短裤|泳裤|百褶裙|长裙|芭蕾裙|网球裙|格子裙|背带裤|丝绸裤',
    ja: 'ジーンズ|ダメージスキニー|カーゴパンツ|チノパン|トラックパンツ|スウェット|ワイドパンツ|ベルボトム|スラックス|ショートパンツ|デニムショート|バスパン|海パン|プリーツスカート|ロングスカート|チュチュ|テニススカート|チェックスカート|オーバーオール|シルクパンツ',
    ko: '청바지|찢어진 스키니|카고 바지|치노 바지|트랙 팬츠|조거 팬츠|와이드 팬츠|나팔바지|정장 바지|반바지|청반바지|농구 반바지|수영 바지|주름치마|긴 치마|튀튀|테니스 스커트|체크 치마|멜빵바지|실크 바지',
    es: 'Vaqueros|Pitillo roto|Pantalón cargo|Chinos|Pantalón deportivo|Chándal|Pantalón ancho|Campana|Pantalón de traje|Pantalón corto|Corto vaquero|Corto de baloncesto|Bañador|Falda plisada|Falda larga|Tutú|Falda de tenis|Falda escocesa|Peto|Pantalón de seda',
  },
  shoes: {
    vi: 'Giày thể thao|Giày cổ cao|Giày chạy bộ|Giày lười|Giày tây|Bốt công nhân|Ủng đi mưa|Bốt cao bồi|Dép quai hậu|Dép xỏ ngón|Giày cao gót|Giày búp bê|Dép thỏ bông|Giày trượt patin',
    en: 'Sneakers|High-tops|Running shoes|Loafers|Oxfords|Work boots|Rain boots|Cowboy boots|Sandals|Flip-flops|High heels|Ballet flats|Bunny slippers|Roller skates',
    zh: '运动鞋|高帮鞋|跑鞋|乐福鞋|牛津鞋|工装靴|雨靴|牛仔靴|凉鞋|人字拖|高跟鞋|芭蕾平底鞋|兔子拖鞋|轮滑鞋',
    ja: 'スニーカー|ハイカット|ランニングシューズ|ローファー|革靴|ワークブーツ|長靴|ウエスタンブーツ|サンダル|ビーチサンダル|ハイヒール|バレエシューズ|うさぎスリッパ|ローラースケート',
    ko: '운동화|하이탑|러닝화|로퍼|옥스퍼드화|워커|장화|카우보이 부츠|샌들|쪼리|하이힐|플랫 슈즈|토끼 슬리퍼|롤러스케이트',
    es: 'Zapatillas|Botines altos|Para correr|Mocasines|Zapatos Oxford|Botas de trabajo|Botas de agua|Botas vaqueras|Sandalias|Chanclas|Tacones|Bailarinas|Pantuflas de conejo|Patines',
  },
  hair: {
    vi: 'Đầu trọc|Rẽ ngôi lệch|Đầu đinh|Tóc dựng|Mái bát|Tóc bob|Tóc dài thẳng|Tóc dài xoăn|Đuôi ngựa|Hai bím|Búi cao|Hai búi|Tóc xoăn|Tóc xù|Mào gà|Bím lệch',
    en: 'Bald|Side part|Buzz cut|Spiky|Bowl cut|Bob|Long straight|Long wavy|Ponytail|Pigtails|Top knot|Space buns|Curly|Afro|Mohawk|Side braid',
    zh: '光头|偏分|寸头|刺猬头|蘑菇头|波波头|长直发|长卷发|马尾|双马尾|丸子头|双丸子头|卷发|爆炸头|莫西干|侧编发',
    ja: 'スキンヘッド|サイド分け|丸刈り|ツンツン|マッシュ|ボブ|ロング|ウェーブロング|ポニーテール|ツインテール|おだんご|ダブルおだんご|くせ毛|アフロ|モヒカン|サイド三つ編み',
    ko: '민머리|옆 가르마|반삭|뾰족 머리|바가지 머리|단발|긴 생머리|긴 웨이브|포니테일|양 갈래|똥머리|양쪽 당고|곱슬머리|아프로|모히칸|옆 땋기',
    es: 'Calvo|Raya al lado|Rapado|En punta|Tazón|Melena corta|Largo liso|Largo ondulado|Coleta|Dos coletas|Moño alto|Dos moños|Rizado|Afro|Cresta|Trenza lateral',
  },
  hat: {
    vi: 'Không đội|Mũ lưỡi trai|Mũ đội ngược|Mũ tai bèo|Nón lá|Mũ rơm|Mũ len|Mũ chóp cao|Vương miện|Vương miện nhỏ|Mũ cao bồi|Mũ nồi|Mũ đầu bếp|Mũ bảo hộ|Băng đô|Tai mèo|Tai nghe|Vòng hoa|Mũ cử nhân|Mũ sinh nhật',
    en: 'None|Cap|Backwards cap|Bucket hat|Conical hat|Straw hat|Beanie|Top hat|Crown|Tiara|Cowboy hat|Beret|Chef hat|Hard hat|Sweatband|Cat ears|Headphones|Flower crown|Graduation cap|Party hat',
    zh: '不戴|棒球帽|反戴帽|渔夫帽|斗笠|草帽|毛线帽|礼帽|皇冠|小皇冠|牛仔帽|贝雷帽|厨师帽|安全帽|运动头带|猫耳|耳机|花环|学士帽|派对帽',
    ja: 'なし|キャップ|後ろかぶり|バケットハット|ノンラー|麦わら帽子|ニット帽|シルクハット|王冠|ティアラ|カウボーイハット|ベレー帽|コック帽|ヘルメット|ヘアバンド|ねこ耳|ヘッドホン|花かんむり|学士帽|パーティー帽',
    ko: '없음|야구 모자|뒤로 쓴 모자|벙거지|논라|밀짚모자|비니|실크해트|왕관|티아라|카우보이 모자|베레모|요리사 모자|안전모|헤어밴드|고양이 귀|헤드폰|화관|학사모|고깔모자',
    es: 'Ninguno|Gorra|Gorra al revés|Sombrero de pescador|Sombrero cónico|Sombrero de paja|Gorro de lana|Chistera|Corona|Tiara|Sombrero vaquero|Boina|Gorro de chef|Casco de obra|Cinta deportiva|Orejas de gato|Auriculares|Corona de flores|Birrete|Gorro de fiesta',
  },
  face: {
    vi: 'Không đeo|Kính tròn|Kính vuông|Kính râm|Kính trái tim|Kính ngôi sao|Kính một mắt|Bịt mắt|Ria mép|Râu quai nón|Khẩu trang|Mũi hề',
    en: 'None|Round glasses|Square glasses|Sunglasses|Heart glasses|Star glasses|Monocle|Eye patch|Moustache|Beard|Face mask|Clown nose',
    zh: '不戴|圆框眼镜|方框眼镜|墨镜|爱心眼镜|星星眼镜|单片眼镜|眼罩|小胡子|络腮胡|口罩|小丑鼻',
    ja: 'なし|丸めがね|四角めがね|サングラス|ハートめがね|星めがね|片めがね|眼帯|口ひげ|あごひげ|マスク|ピエロの鼻',
    ko: '없음|동그란 안경|네모 안경|선글라스|하트 안경|별 안경|외알 안경|안대|콧수염|턱수염|마스크|광대 코',
    es: 'Nada|Gafas redondas|Gafas cuadradas|Gafas de sol|Gafas de corazón|Gafas de estrella|Monóculo|Parche|Bigote|Barba|Mascarilla|Nariz de payaso',
  },
  neck: {
    vi: 'Không đeo|Dây chuyền|Vòng ngọc trai|Khăn quàng|Nơ|Cà vạt|Vòng hoa cổ|Huy chương|Ba lô|Áo choàng|Đôi cánh|Đàn ghi ta',
    en: 'None|Chain|Pearls|Scarf|Bow tie|Tie|Flower garland|Medal|Backpack|Cape|Wings|Guitar',
    zh: '不戴|项链|珍珠项链|围巾|领结|领带|花环项链|奖牌|双肩包|披风|翅膀|吉他',
    ja: 'なし|ネックレス|パール|マフラー|蝶ネクタイ|ネクタイ|花のレイ|メダル|リュック|マント|つばさ|ギター',
    ko: '없음|목걸이|진주 목걸이|목도리|나비넥타이|넥타이|꽃목걸이|메달|배낭|망토|날개|기타',
    es: 'Nada|Cadena|Perlas|Bufanda|Pajarita|Corbata|Collar de flores|Medalla|Mochila|Capa|Alas|Guitarra',
  },
  ring: {
    vi: 'Không đeo|Nhẫn trơn|Nhẫn đá quý|Kim cương lớn|Nhẫn xếp tầng|Nhẫn mặt vuông|Nhẫn hoa|Lắc tay và nhẫn',
    en: 'None|Plain band|Gem ring|Big diamond|Stacked rings|Signet ring|Flower ring|Bracelet and ring',
    zh: '不戴|素圈|宝石戒指|大钻戒|叠戴戒指|印章戒指|花朵戒指|手镯与戒指',
    ja: 'なし|シンプル|宝石の指輪|大粒ダイヤ|重ねづけ|印台リング|花の指輪|腕輪と指輪',
    ko: '없음|민무늬 반지|보석 반지|큰 다이아|겹반지|인장 반지|꽃반지|팔찌와 반지',
    es: 'Nada|Aro liso|Con gema|Gran diamante|Anillos apilados|Sello|Anillo de flor|Pulsera y anillo',
  },
};

export const itemNames = (slot: ItemSlot, lang: LocaleCode): string[] => NAMES[slot][lang].split('|');
