import { cn } from '../../lib/utils';

/** 기본 스켈레톤 블록 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn('animate-pulse rounded-lg bg-gray-200/60', className)} />
  );
}

/** 리포트 페이지 전용 스켈레톤 */
export function ReportSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* 헤더 */}
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-3 w-56" />
      </div>

      <div className="lg:flex lg:gap-6">
        {/* 비디오 영역 */}
        <div className="lg:w-[340px] lg:shrink-0 mb-4 lg:mb-0">
          <Skeleton className="aspect-video w-full rounded-2xl" />
        </div>

        {/* 탭 + 콘텐츠 */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* 탭 바 */}
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>

          {/* 카드 1 — 타임라인 */}
          <Skeleton className="h-48 w-full rounded-2xl" />

          {/* 카드 2 — 서머리 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-32 rounded-2xl" />
          </div>

          {/* 카드 3 — 블록 상세 */}
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

/** 분석 페이지 전용 스켈레톤 */
export function AnalyzeSkeleton() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
      <div className="text-center space-y-3">
        <Skeleton className="h-8 w-56 mx-auto" />
        <Skeleton className="h-4 w-72 mx-auto" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="flex justify-center">
        <Skeleton className="h-10 w-32 rounded-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    </div>
  );
}

/** 범용 페이지 스켈레톤 */
export function PageSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-md" />
      <Skeleton className="h-64 w-full rounded-2xl" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}

export default Skeleton;
