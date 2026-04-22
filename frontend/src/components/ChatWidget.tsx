import { useState, useEffect, useRef, useCallback } from 'react';
import { X, Send } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { trigger } from '../lib/tracker/trigger';

interface Message {
  id: string;
  sender_type: 'user' | 'admin';
  message: string;
  created_at: string;
}

interface RoomState {
  id: string;
  status: string;
  admin_typing: boolean;
  admin_email: string | null;
}

const API_URL = import.meta.env.VITE_API_URL || '';

export default function ChatWidget({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roomIdRef = useRef<string | null>(null);

  const isClosed = room?.status === 'closed';

  // roomId ref 동기화 + unmount cleanup
  useEffect(() => { roomIdRef.current = room?.id || null; }, [room?.id]);
  useEffect(() => () => { if (typingTimerRef.current) clearTimeout(typingTimerRef.current); }, []);

  // 방 가져오기 or 생성
  const roomInitRef = useRef(false);
  useEffect(() => {
    if (!user || roomInitRef.current) return;
    roomInitRef.current = true;
    (async () => {
      // 열린 방 찾기
      const { data: rooms } = await supabase
        .from('chat_rooms')
        .select('id, status, admin_typing, admin_email')
        .eq('user_id', user.id)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(1);

      if (rooms && rooms.length > 0) {
        setRoom(rooms[0]);
      } else {
        const { data: newRoom } = await supabase
          .from('chat_rooms')
          .insert({
            user_id: user.id,
            user_email: user.email || '',
            user_name: user.user_metadata?.full_name || user.email?.split('@')[0] || '',
          })
          .select('id, status, admin_typing, admin_email')
          .single();
        if (newRoom) { setRoom(newRoom); trigger('Chat_Open', { room_id: newRoom.id }); }
      }
    })();
  }, [user]);

  // 메시지 로드 + Realtime 구독
  useEffect(() => {
    if (!room) return;
    setLoading(true);

    supabase.from('chat_messages').select('*').eq('room_id', room.id).order('created_at')
      .then(({ data }) => { setMessages(data || []); setLoading(false); });

    // 메시지 구독
    const msgChannel = supabase.channel(`chat-user-msg-${room.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages(prev => prev.some(m => m.id === newMsg.id) ? prev : [...prev, newMsg]);
        })
      .subscribe();

    // 방 상태 구독 (타이핑, 종료)
    const roomChannel = supabase.channel(`chat-user-room-${room.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_rooms', filter: `id=eq.${room.id}` },
        (payload) => {
          const updated = payload.new as any;
          setRoom(prev => prev ? { ...prev, status: updated.status, admin_typing: updated.admin_typing, admin_email: updated.admin_email } : prev);
        })
      .subscribe();

    return () => {
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(roomChannel);
    };
  }, [room?.id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // 타이핑 표시 — 입력 중 user_typing = true, 1.5초 뒤 false
  const setTyping = useCallback((typing: boolean) => {
    const rid = roomIdRef.current;
    if (!rid) return;
    supabase.from('chat_rooms').update({ user_typing: typing }).eq('id', rid);
  }, []);

  const handleInputChange = (val: string) => {
    setInput(val);
    setTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => setTyping(false), 1500);
  };

  // 메시지 전송 + 첫 메시지면 슬랙 알림
  const send = useCallback(async () => {
    if (!input.trim() || !room || !user || isClosed) return;
    const msg = input.trim();
    setInput('');
    setTyping(false);

    trigger('Chat_Message_Send', { room_id: room.id });
    await supabase.from('chat_messages').insert({
      room_id: room.id, sender_type: 'user', sender_id: user.id, message: msg,
    });
    await supabase.from('chat_rooms').update({ last_message_at: new Date().toISOString() }).eq('id', room.id);

    // 슬랙 알림 — 백엔드가 첫 메시지인지 판단
    fetch(`${API_URL}/api/contact/chat-notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room_id: room.id, user_email: user.email || '', user_name: user.user_metadata?.full_name || '', message: msg }),
    }).catch(() => {});
  }, [input, room, user, isClosed]);

  return (
    <div className="fixed bottom-20 right-4 sm:right-6 z-50 w-80 sm:w-96 h-[480px] bg-white rounded-2xl border border-gray-200 shadow-2xl flex flex-col overflow-hidden">
      {/* 헤더 */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-900 text-white">
        <div>
          <p className="text-sm font-semibold">WakaLab 상담</p>
          <p className="text-[10px] text-gray-400">
            {isClosed ? '상담이 종료되었습니다' : room?.admin_email ? `담당: ${room.admin_email.split('@')[0]}` : '보통 수 분 내 답변'}
          </p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 메시지 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <p className="text-xs text-gray-400 text-center py-8">로딩중...</p>
        ) : messages.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-gray-500">안녕하세요!</p>
            <p className="text-xs text-gray-400 mt-1">궁금한 점을 편하게 물어보세요.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.sender_type === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                msg.sender_type === 'user'
                  ? 'bg-gray-900 text-white rounded-br-md'
                  : 'bg-gray-100 text-gray-800 rounded-bl-md'
              }`}>
                {msg.message}
                <p className="text-[9px] mt-0.5 text-gray-400">
                  {new Date(msg.created_at).toLocaleTimeString('ko', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* 어드민 타이핑 표시 — 입력창 바로 위 */}
      {room?.admin_typing && !isClosed && (
        <div className="px-4 py-1.5">
          <span className="text-xs text-gray-400 animate-pulse">담당자가 입력중...</span>
        </div>
      )}

      {/* 종료 상태 */}
      {isClosed && (
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-400">상담이 종료되었습니다.</p>
          <button onClick={onClose} className="mt-2 text-xs text-indigo-500 font-medium hover:text-indigo-700">닫기</button>
        </div>
      )}

      {/* 입력 */}
      {!isClosed && (
        <div className="p-3 border-t border-gray-100">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={e => handleInputChange(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              placeholder="메시지를 입력하세요..."
              className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-sm focus:outline-none focus:border-indigo-300 transition-colors"
            />
            <button onClick={send} disabled={!input.trim()} className="w-9 h-9 rounded-xl bg-gray-900 text-white flex items-center justify-center hover:bg-gray-800 disabled:opacity-30 transition-colors">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
