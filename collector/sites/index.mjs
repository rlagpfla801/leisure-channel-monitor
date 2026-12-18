import { generic } from './generic.mjs';
import { gmarket } from './gmarket.mjs';
/** 사이트 모듈 목록 – 새 채널은 여기에 추가 (11번가, 쿠팡 등) */
export const SITES = [gmarket];
export const siteFor = (url) => SITES.find((s) => s.match(url)) ?? generic;
export { extractInPage } from './generic.mjs';
