/** G마켓 (www.gmarket.co.kr / gtour.gmarket.co.kr) – 상품 링크 패턴 */
export const gmarket = {
  id: 'gmarket',
  name: 'G마켓',
  match: (url) => /(^|\.)gmarket\.co\.kr$/i.test(new URL(url).hostname),
  // 일반 상품: item.gmarket.co.kr/Item?goodscode=…, www.gmarket.co.kr/n/item?goodscode=…
  // 여행: gtour.gmarket.co.kr 상품 상세(…/Item…, …goods…, …/TravelItem…)
  productLinkPattern: '(goodscode=|item\\.gmarket\\.co\\.kr|/n/item|gtour\\.gmarket\\.co\\.kr/.*(item|goods|product|deal|tour))',
  adPattern: '(^|\\s)(AD|광고)(\\s|$)',
};
