/**
 * G마켓 외 채널의 상품 상세 링크 패턴.
 * 실제 사이트 구조가 바뀌면 이 파일의 패턴만 고치면 됩니다.
 * 링크 패턴이 맞지 않으면 해당 페이지는 '미발견'으로 표시되고, 임의 데이터는 만들지 않습니다.
 */
const host = (re) => (url) => re.test(new URL(url).hostname);
const AD = '(^|\\s)(AD|광고|Sponsored|파워클릭)(\\s|$)';
const site = (id, name, hostRe, productLinkPattern) => ({ id, name, match: host(hostRe), productLinkPattern, adPattern: AD });

export const OTHER_SITES = [
  site('auction', '옥션', /(^|\.)auction\.co\.kr$/i, '(itemno=|itempage\\d*\\.auction|/n/item|DetailView)'),
  site('11st', '11번가', /(^|\.)11st\.co\.kr$/i, '(/products/\\d|prdNo=)'),
  site('naver', '네이버쇼핑', /(^|\.)naver\.com$/i, '(/products/\\d|/catalog/\\d|nvMid=|nv_mid=)'),
  site('coupang', '쿠팡', /(^|\.)coupang\.com$/i, '(/vp/products/\\d|/products/\\d)'),
  site('ssg', 'SSG', /(^|\.)ssg\.com$/i, '(itemView\\.ssg|itemId=)'),
  site('lotteon', '롯데ON', /(^|\.)lotteon\.com$/i, '(/p/product/|/product/|sitmNo=)'),
  site('kakao', '카카오톡 쇼핑', /(^|\.)kakao\.com$/i, '(/products/\\d)'),
  site('interpark', '인터파크(NOL)', /(^|\.)(interpark\.com|nol\.com)$/i, '(goods|product|/leisure/[^?]*\\d|ticket\\.interpark\\.com/.+\\d)'),
  site('yanolja', '야놀자', /(^|\.)yanolja\.com$/i, '(/leisure/[^?]*\\d|/products?/\\d)'),
  site('yeogi', '여기어때', /(^|\.)(yeogi\.com|goodchoice\.kr)$/i, '(/leisure-ticket/[^?]*\\d|/leisure/[^?]*\\d|/product)'),
  site('klook', '클룩', /(^|\.)klook\.com$/i, '(/activity/\\d)'),
  site('kkday', 'KKday', /(^|\.)kkday\.com$/i, '(/product/\\d)'),
];
