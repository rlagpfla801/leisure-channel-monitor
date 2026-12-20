import SalesSection from '@/components/SalesSection';

export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <>
      <div className="topbar">
        <div><h1>데일리 판매 실적</h1><p>매일 받는 데일리 판매 파일을 올려 금년·전년 실적을 보고, 같은 날짜의 노출 수집 결과와 나란히 비교합니다.</p></div>
      </div>
      <SalesSection />
    </>
  );
}
