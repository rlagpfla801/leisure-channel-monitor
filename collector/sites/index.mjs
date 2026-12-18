import { generic } from './generic.mjs';
import { gmarket } from './gmarket.mjs';
import { OTHER_SITES } from './others.mjs';
/** 사이트 모듈 목록 – 새 채널은 others.mjs 에 추가 */
export const SITES = [gmarket, ...OTHER_SITES];
export const siteFor = (url) => SITES.find((s) => s.match(url)) ?? generic;
export { extractInPage } from './generic.mjs';
