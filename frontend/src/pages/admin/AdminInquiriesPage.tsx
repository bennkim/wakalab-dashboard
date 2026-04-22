import { useState, useEffect, useRef, useCallback } from 'react';
import { Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface Inquiry {
  id: string;
  interest_type: string;
  company_name: string;
  contact_name: string;
  email: string;
  job_title: string | null;
  phone: string | null;
  message: string;
  source: string;
  status: string;
  created_at: string;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  new: { label: '신규', color: 'bg-red-50 text-red-700' },
  contacted: { label: '연락완료', color: 'bg-blue-50 text-blue-700' },
  converted: { label: '전환', color: 'bg-green-50 text-green-700' },
  closed: { label: '종료', color: 'bg-gray-100 text-gray-500' },
};

const INTEREST_LABELS: Record<string, string> = {
  pro: 'Pro',
  enterprise: 'Enterprise',
  api: 'API',
  partnership: '파트너십',
  other: '기타',
};

export default function AdminInquiriesPage() {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Inquiry | null>(null);

  useEffect(() => {
    loadInquiries();
  }, []);

  async function loadInquiries() {
    setLoading(true);
    const { data } = await supabase
      .from('contact_inquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    setInquiries(data ?? []);
    setLoading(false);
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('contact_inquiries').update({ status }).eq('id', id);
    setInquiries((prev) =>
      prev.map((inq) => (inq.id === id ? { ...inq, status } : inq)),
    );
    if (selected?.id === id) {
      setSelected((prev) => prev ? { ...prev, status } : null);
    }
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const [tab, setTab] = useState<'inquiries' | 'chat'>('chat');

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-900 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">문의 관리</h1>
          <p className="text-sm text-gray-500 mt-1">
            총 {inquiries.length}건 · 신규 {inquiries.filter((i) => i.status === 'new').length}건
          </p>
        </div>
        <button
          onClick={loadInquiries}
          className="px-3 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          새로고침
        </button>
      </div>

      {/* 탭 토글 */}
      <div className="flex gap-2 mb-6">
        {(['chat', 'inquiries'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100 hover:bg-gray-100'}`}>
            {t === 'chat' ? '실시간 채팅' : '문의 내역'}
          </button>
        ))}
      </div>

      {tab === 'chat' && <AdminChatPanel />}

      {tab === 'inquiries' && <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* List */}
        <div className="lg:col-span-2 space-y-2">
          {inquiries.length === 0 ? (
            <p className="text-sm text-gray-400 py-10 text-center">문의가 없습니다</p>
          ) : (
            inquiries.map((inq) => {
              const st = STATUS_LABELS[inq.status] ?? STATUS_LABELS.new;
              return (
                <button
                  key={inq.id}
                  onClick={() => setSelected(inq)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    selected?.id === inq.id
                      ? 'border-gray-900 bg-gray-50'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full ${st.color}`}>
                        {st.label}
                      </span>
                      <span className="text-xs text-gray-400">
                        {INTEREST_LABELS[inq.interest_type] ?? inq.interest_type}
                      </span>
                    </div>
                    <span className="text-xs text-gray-400">{formatDate(inq.created_at)}</span>
                  </div>
                  <p className="text-sm font-medium text-gray-900">{inq.company_name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {inq.contact_name} · {inq.email}
                  </p>
                  <p className="text-xs text-gray-400 mt-1 line-clamp-1">{inq.message}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Detail */}
        <div className="lg:col-span-1">
          {selected ? (
            <div className="sticky top-20 rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400">{formatDate(selected.created_at)}</span>
                <span className="text-xs text-gray-400">{selected.source}</span>
              </div>

              <div>
                <p className="text-xs text-gray-400">관심 서비스</p>
                <p className="text-sm font-medium text-gray-900">
                  {INTEREST_LABELS[selected.interest_type] ?? selected.interest_type}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-400">회사명</p>
                <p className="text-sm text-gray-900">{selected.company_name}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-gray-400">이름</p>
                  <p className="text-sm text-gray-900">{selected.contact_name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">직함</p>
                  <p className="text-sm text-gray-900">{selected.job_title || '-'}</p>
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-400">이메일</p>
                <a
                  href={`mailto:${selected.email}`}
                  className="text-sm text-blue-600 hover:underline"
                >
                  {selected.email}
                </a>
              </div>

              {selected.phone && (
                <div>
                  <p className="text-xs text-gray-400">연락처</p>
                  <p className="text-sm text-gray-900">{selected.phone}</p>
                </div>
              )}

              <div>
                <p className="text-xs text-gray-400">문의 내용</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed mt-1">
                  {selected.message}
                </p>
              </div>

              <div className="pt-3 border-t border-gray-100">
                <p className="text-xs text-gray-400 mb-2">상태 변경</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(STATUS_LABELS).map(([key, { label, color }]) => (
                    <button
                      key={key}
                      onClick={() => updateStatus(selected.id, key)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-full transition-colors ${
                        selected.status === key
                          ? color + ' ring-1 ring-current'
                          : 'bg-gray-50 text-gray-400 hover:bg-gray-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
              <p className="text-sm text-gray-400">문의를 선택하세요</p>
            </div>
          )}
        </div>
      </div>}
    </div>
  );
}

/* ── 어드민 채팅 패널 ── */

interface ChatRoom {
  id: string;
  user_email: string;
  user_name: string;
  status: string;
  admin_id: string | null;
  admin_email: string | null;
  user_typing: boolean;
  last_message_at: string;
}

interface ChatMsg {
  id: string;
  sender_type: 'user' | 'admin';
  message: string;
  created_at: string;
}

function AdminChatPanel() {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentRoom = rooms.find(r => r.id === selectedRoom);
  const [adminUser, setAdminUser] = useState<{ id: string; email: string } | null>(null);

  // 현재 어드민 유저 정보
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setAdminUser({ id: data.user.id, email: data.user.email || '' });
    });
  }, []);

  const isJoined = currentRoom?.admin_id === adminUser?.id;
  const isOtherAdmin = currentRoom?.admin_id != null && currentRoom.admin_id !== adminUser?.id;
  const isClosed = currentRoom?.status === 'closed';
  const canSend = isJoined && !isClosed;

  // 채팅방 목록
  useEffect(() => {
    const loadRooms = () => supabase.from('chat_rooms').select('*').order('last_message_at', { ascending: false }).then(({ data }) => setRooms(data || []));
    loadRooms();
    const channel = supabase.channel('admin-rooms-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_rooms' }, () => loadRooms())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // 메시지 로드 + 구독 + 방 상태 구독
  useEffect(() => {
    if (!selectedRoom) return;
    supabase.from('chat_messages').select('*').eq('room_id', selectedRoom).order('created_at').then(({ data }) => setMessages(data || []));

    const msgChannel = supabase.channel(`admin-chat-msg-${selectedRoom}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${selectedRoom}` },
        (payload) => { const m = payload.new as ChatMsg; setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); })
      .subscribe();

    const roomChannel = supabase.channel(`admin-chat-room-${selectedRoom}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_rooms', filter: `id=eq.${selectedRoom}` },
        (payload) => {
          const updated = payload.new as ChatRoom;
          setRooms(prev => prev.map(r => r.id === updated.id ? updated : r));
        })
      .subscribe();

    return () => { supabase.removeChannel(msgChannel); supabase.removeChannel(roomChannel); };
  }, [selectedRoom]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // 참여
  const joinRoom = async () => {
    if (!selectedRoom || !adminUser) return;
    await supabase.from('chat_rooms').update({ admin_id: adminUser.id, admin_email: adminUser.email }).eq('id', selectedRoom);
  };

  // 종료
  const closeRoom = async () => {
    if (!selectedRoom) return;
    await supabase.from('chat_rooms').update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', selectedRoom);
  };

  // 타이핑
  const selectedRoomRef = useRef(selectedRoom);
  useEffect(() => { selectedRoomRef.current = selectedRoom; }, [selectedRoom]);
  useEffect(() => () => { if (typingTimerRef.current) clearTimeout(typingTimerRef.current); }, []);

  const setTyping = useCallback((typing: boolean) => {
    const rid = selectedRoomRef.current;
    if (!rid) return;
    supabase.from('chat_rooms').update({ admin_typing: typing }).eq('id', rid);
  }, []);

  const handleInputChange = (val: string) => {
    setInput(val);
    if (canSend) {
      setTyping(true);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setTyping(false), 1500);
    }
  };

  const send = useCallback(async () => {
    if (!input.trim() || !selectedRoom || !canSend) return;
    const msg = input.trim();
    setInput('');
    setTyping(false);
    await supabase.from('chat_messages').insert({ room_id: selectedRoom, sender_type: 'admin', message: msg });
    await supabase.from('chat_rooms').update({ last_message_at: new Date().toISOString() }).eq('id', selectedRoom);
  }, [input, selectedRoom, canSend]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[calc(100vh-180px)] min-h-[400px]">
      {/* 채팅방 목록 */}
      <div className="bg-white rounded-xl border border-gray-200 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-gray-100 shrink-0">
          <p className="text-sm font-bold text-gray-900">채팅방 ({rooms.length})</p>
        </div>
        <div className="divide-y divide-gray-50 flex-1 overflow-y-auto">
          {rooms.map(room => {
            const statusBadge = room.status === 'closed'
              ? 'bg-gray-100 text-gray-400'
              : room.admin_id ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600';
            const statusLabel = room.status === 'closed' ? '종료' : room.admin_id ? '진행중' : '대기';
            return (
              <button
                key={room.id}
                onClick={() => setSelectedRoom(room.id)}
                className={`w-full text-left p-3 hover:bg-gray-50 transition-colors ${selectedRoom === room.id ? 'bg-indigo-50' : ''}`}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <p className="text-sm font-medium text-gray-900 truncate">{room.user_name || room.user_email}</p>
                  <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded-md ${statusBadge}`}>{statusLabel}</span>
                </div>
                <p className="text-[10px] text-gray-400">{room.user_email}</p>
                {room.admin_email && <p className="text-[10px] text-indigo-400 mt-0.5">담당: {room.admin_email.split('@')[0]}</p>}
                {room.user_typing && room.status === 'open' && <p className="text-[10px] text-indigo-400 animate-pulse mt-0.5">입력중...</p>}
              </button>
            );
          })}
          {rooms.length === 0 && <p className="text-xs text-gray-400 p-4 text-center">채팅방 없음</p>}
        </div>
      </div>

      {/* 채팅 내용 */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 flex flex-col overflow-hidden">
        {selectedRoom && currentRoom ? (
          <>
            {/* 헤더 — 참여/종료 버튼 */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 shrink-0">
              <div>
                <p className="text-sm font-semibold text-gray-900">{currentRoom.user_name || currentRoom.user_email}</p>
                {currentRoom.admin_email && <p className="text-[10px] text-gray-400">담당: {currentRoom.admin_email}</p>}
              </div>
              <div className="flex gap-2">
                {!currentRoom.admin_id && !isClosed && (
                  <button onClick={joinRoom} className="px-3 py-1.5 text-xs font-medium bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 transition-colors">참여</button>
                )}
                {isJoined && !isClosed && (
                  <button onClick={() => setShowCloseConfirm(true)} className="px-3 py-1.5 text-xs font-medium bg-gray-100 text-gray-600 rounded-lg hover:bg-red-50 hover:text-red-600 transition-colors">종료</button>
                )}
                {isClosed && <span className="text-xs text-gray-400">종료됨</span>}
                {isOtherAdmin && <span className="text-xs text-amber-500">다른 담당자 진행중</span>}
              </div>
            </div>

            {/* 메시지 */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.sender_type === 'admin' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[70%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                    msg.sender_type === 'admin' ? 'bg-indigo-500 text-white rounded-br-md' : 'bg-gray-100 text-gray-800 rounded-bl-md'
                  }`}>
                    {msg.message}
                    <p className={`text-[9px] mt-0.5 ${msg.sender_type === 'admin' ? 'text-indigo-200' : 'text-gray-400'}`}>
                      {new Date(msg.created_at).toLocaleTimeString('ko', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* 입력 */}
            {/* 유저 타이핑 표시 — 입력창 바로 위 */}
            {currentRoom?.user_typing && !isClosed && (
              <div className="px-4 py-1.5 shrink-0">
                <span className="text-xs text-gray-400 animate-pulse">상대방이 입력중...</span>
              </div>
            )}
            {canSend ? (
              <div className="p-3 border-t border-gray-100 flex gap-2 shrink-0">
                <input
                  value={input}
                  onChange={e => handleInputChange(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                  placeholder="답변 입력..."
                  className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-sm focus:outline-none focus:border-indigo-300"
                />
                <button onClick={send} disabled={!input.trim()} className="w-9 h-9 rounded-xl bg-indigo-500 text-white flex items-center justify-center disabled:opacity-30">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="p-3 border-t border-gray-100 text-center shrink-0">
                <p className="text-xs text-gray-400">
                  {isClosed ? '종료된 채팅입니다' : isOtherAdmin ? '다른 담당자가 진행중입니다' : '참여 버튼을 눌러 상담을 시작하세요'}
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-gray-400">채팅방을 선택하세요</p>
          </div>
        )}
      </div>

      {/* 종료 확인 모달 */}
      {showCloseConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl p-6 w-80">
            <p className="text-sm font-bold text-gray-900 mb-2">채팅을 종료하시겠습니까?</p>
            <p className="text-xs text-gray-500 mb-5">종료하면 유저에게 상담 종료가 안내되며, 이후 메시지를 보낼 수 없습니다.</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowCloseConfirm(false)}
                className="flex-1 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                취소
              </button>
              <button
                onClick={() => { closeRoom(); setShowCloseConfirm(false); }}
                className="flex-1 py-2 text-sm font-medium text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors"
              >
                종료
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
