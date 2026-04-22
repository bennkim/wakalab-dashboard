import { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, ChevronLeft, ChevronRight, X, Play } from 'lucide-react';
import { fetchContentLibrary, fetchContentFilters, fetchContentDetail } from '../../lib/admin';

interface ContentRow {
  result_id: string;
  job_id: string;
  video_name: string;
  thumbnail_url: string | null;
  video_url: string | null;
  user_email: string;
  user_id: string;
  platform: string | null;
  category: string | null;
  created_at: string;
}

interface ContentDetail {
  video_url: string | null;
  thumbnail_url: string | null;
  summary: string;
  hook: { strength: string; reason: string };
  dynamics_score: number | null;
  overall_score: number | null;
  category: string | null;
  platform: string | null;
  coaching: {
    strengths: string[];
    improvements: string[];
  };
}

const PAGE_SIZE = 50;

export default function AdminContentPage() {
  const [items, setItems] = useState<ContentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);

  // Filters
  const [category, setCategory] = useState('');
  const [platform, setPlatform] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Filter options
  const [categories, setCategories] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>([]);

  // Modal
  const [modalItem, setModalItem] = useState<ContentRow | null>(null);
  const [detail, setDetail] = useState<ContentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const openModal = async (item: ContentRow) => {
    setModalItem(item);
    setDetail(null);
    setDetailLoading(true);
    try {
      const data = await fetchContentDetail(item.result_id);
      setDetail(data);
    } catch {
      /* ignore */
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchContentFilters().then(({ categories: cats, platforms: plats }) => {
      setCategories(cats);
      setPlatforms(plats);
    });
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchContentLibrary({
        category,
        platform,
        userSearch,
        offset: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setItems(data);
    } catch (err) {
      console.error('Content load error:', err);
    } finally {
      setLoading(false);
    }
  }, [category, platform, userSearch, page]);

  useEffect(() => {
    const debounce = setTimeout(loadItems, 300);
    return () => clearTimeout(debounce);
  }, [loadItems]);

  // Reset page when filters change
  useEffect(() => {
    setPage(0);
  }, [category, platform, userSearch]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">콘텐츠 라이브러리</h1>
        <button onClick={loadItems} disabled={loading} className="p-2 text-gray-400 hover:text-gray-600">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="사용자 이메일 검색..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-200"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none"
        >
          <option value="">전체 카테고리</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none"
        >
          <option value="">전체 플랫폼</option>
          {platforms.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Content Table */}
      <div className="bg-white rounded-xl border border-gray-200/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500 w-12"></th>
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500">영상 제목</th>
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500">사용자</th>
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500">플랫폼</th>
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500">카테고리</th>
                <th className="text-left py-2.5 px-3 text-xs font-medium text-gray-500">분석일</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && !loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-gray-400">콘텐츠 없음</td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.result_id}
                    onClick={() => openModal(item)}
                    className="border-b border-gray-50 cursor-pointer hover:bg-gray-50 transition-colors"
                  >
                    <td className="py-2 px-3">
                      {item.thumbnail_url ? (
                        <img
                          src={item.thumbnail_url}
                          alt=""
                          className="w-10 h-14 rounded object-contain bg-black"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-gray-100 flex items-center justify-center text-xs text-gray-400">
                          N/A
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-gray-900 font-medium truncate max-w-[250px]">
                      {item.video_name || '(제목 없음)'}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 text-xs truncate max-w-[180px]">
                      {item.user_email}
                    </td>
                    <td className="py-2.5 px-3">
                      {item.platform ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          {item.platform}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {item.category ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">
                          {item.category}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-300">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 text-xs whitespace-nowrap">
                      {new Date(item.created_at).toLocaleDateString('ko-KR')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <div className="text-xs text-gray-400">
          {items.length > 0 && `${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + items.length}건`}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-600">{page + 1}</span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={items.length < PAGE_SIZE}
            className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Analysis Modal */}
      {modalItem && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setModalItem(null)}>
          <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{modalItem.video_name || '(제목 없음)'}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {modalItem.user_email} · {modalItem.platform || '-'} · {new Date(modalItem.created_at).toLocaleDateString('ko-KR')}
                </p>
              </div>
              <button onClick={() => setModalItem(null)} className="p-1.5 rounded-lg hover:bg-gray-100 shrink-0 ml-3">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            {/* Body: 2-column (video left, analysis right) */}
            <div className="flex flex-col md:flex-row overflow-y-auto max-h-[calc(90vh-110px)]">
              {/* Video */}
              <div className="md:w-[320px] shrink-0 bg-black flex items-center justify-center">
                <div className="aspect-[9/16] w-full max-h-[60vh] md:max-h-none flex items-center justify-center">
                  {detailLoading ? (
                    <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : detail?.video_url ? (
                    <video src={detail.video_url} controls autoPlay className="w-full h-full object-contain" />
                  ) : (
                    <div className="text-white/50 text-sm flex flex-col items-center gap-2">
                      <Play className="w-8 h-8" />
                      <span>영상을 불러올 수 없습니다</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Analysis */}
              <div className="flex-1 p-5 space-y-5 overflow-y-auto">
                {detailLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-600 rounded-full animate-spin" />
                  </div>
                ) : detail ? (
                  <>
                    {/* Summary */}
                    {detail.summary && (
                      <div>
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">영상 요약</h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{detail.summary}</p>
                      </div>
                    )}

                    {/* Hook */}
                    {(detail.hook.strength || detail.hook.reason) && (
                      <div>
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">훅 분석</h3>
                        <div className="flex items-center gap-2 mb-1">
                          {detail.hook.strength && (
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              detail.hook.strength === '강력' ? 'bg-green-100 text-green-700'
                                : detail.hook.strength === '보통' ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}>
                              {detail.hook.strength}
                            </span>
                          )}
                        </div>
                        {detail.hook.reason && (
                          <p className="text-xs text-gray-500 leading-relaxed">{detail.hook.reason}</p>
                        )}
                      </div>
                    )}

                    {/* Key Metrics */}
                    {(detail.dynamics_score != null || detail.overall_score != null || detail.category) && (
                      <div>
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">핵심 지표</h3>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="text-center p-2.5 bg-gray-50 rounded-lg">
                            <div className="text-lg font-bold text-gray-900">
                              {detail.dynamics_score != null ? detail.dynamics_score : '-'}
                            </div>
                            <div className="text-[10px] text-gray-400">시각 변화량</div>
                          </div>
                          <div className="text-center p-2.5 bg-gray-50 rounded-lg">
                            <div className="text-lg font-bold text-gray-900">
                              {detail.overall_score != null ? detail.overall_score : '-'}
                            </div>
                            <div className="text-[10px] text-gray-400">전체 점수</div>
                          </div>
                          <div className="text-center p-2.5 bg-gray-50 rounded-lg">
                            <div className="text-sm font-medium text-gray-700 mt-0.5">
                              {detail.category || '-'}
                            </div>
                            <div className="text-[10px] text-gray-400">카테고리</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Coaching */}
                    {(detail.coaching.strengths.length > 0 || detail.coaching.improvements.length > 0) && (
                      <div>
                        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">코칭 요약</h3>
                        {detail.coaching.strengths.length > 0 && (
                          <div className="mb-2">
                            <p className="text-xs font-medium text-green-600 mb-1">강점</p>
                            <ul className="space-y-1">
                              {detail.coaching.strengths.map((s, i) => (
                                <li key={i} className="text-xs text-gray-600 pl-3 relative before:content-[''] before:absolute before:left-0 before:top-1.5 before:w-1.5 before:h-1.5 before:bg-green-400 before:rounded-full">
                                  {s}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {detail.coaching.improvements.length > 0 && (
                          <div>
                            <p className="text-xs font-medium text-amber-600 mb-1">개선점</p>
                            <ul className="space-y-1">
                              {detail.coaching.improvements.map((s, i) => (
                                <li key={i} className="text-xs text-gray-600 pl-3 relative before:content-[''] before:absolute before:left-0 before:top-1.5 before:w-1.5 before:h-1.5 before:bg-amber-400 before:rounded-full">
                                  {s}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-gray-400 text-center py-8">분석 데이터를 불러올 수 없습니다</div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-gray-100 flex gap-2">
              <button
                onClick={() => window.open(`/app/results/${modalItem.result_id}`, '_blank')}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-800"
              >
                전체 리포트 보기
              </button>
              <button
                onClick={() => setModalItem(null)}
                className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
