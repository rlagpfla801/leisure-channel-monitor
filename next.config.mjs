/** @type {import('next').NextConfig} */
const nextConfig = {
  // 판매 페이지 이미지는 여러 쇼핑몰 CDN에서 오므로 <img>로 직접 표시합니다.
  reactStrictMode: true,
  // Playwright는 번들하지 않고 Node에서 직접 불러옵니다 (PC 실행용 노출 수집)
  serverExternalPackages: ['playwright', 'playwright-core'],
};
export default nextConfig;
