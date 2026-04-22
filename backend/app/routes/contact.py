"""Contact inquiry + signup notification endpoints with Slack webhook."""
import os
import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.limiter import limiter

from ..services.storage import _supabase

router = APIRouter()

SLACK_WEBHOOK_URL = os.getenv("SLACK_WEBHOOK_URL", "")

INTEREST_LABELS = {
    "pro": "WakaLab Pro",
    "enterprise": "Enterprise",
    "api": "API 연동",
    "partnership": "파트너십",
    "other": "기타",
}


async def _send_slack(text: str):
    """Send a message to Slack via webhook."""
    if not SLACK_WEBHOOK_URL:
        return
    try:
        async with httpx.AsyncClient() as client:
            await client.post(SLACK_WEBHOOK_URL, json={"text": text}, timeout=5)
    except (ConnectionError, TimeoutError, httpx.RequestError) as e:
        import logging
        logging.warning(f"Failed to send Slack notification: {e}")
        pass


class ContactRequest(BaseModel):
    interest_type: str
    company_name: str
    contact_name: str
    email: str
    job_title: str | None = None
    phone: str | None = None
    message: str
    source: str = "landing"


@router.post("/contact")
@limiter.limit("5/minute")
async def submit_contact(request: Request, body: ContactRequest):
    sb = _supabase()
    row = body.model_dump()
    result = sb.table("contact_inquiries").insert(row).execute()
    if not result.data:
        raise HTTPException(500, "문의 저장에 실패했습니다.")

    label = INTEREST_LABELS.get(body.interest_type, body.interest_type)
    text = (
        f"📩 *새 문의 접수!*\n\n"
        f"• 유형: {label}\n"
        f"• 회사: {body.company_name}\n"
        f"• 이름: {body.contact_name}\n"
        f"• 이메일: {body.email}\n"
    )
    if body.job_title:
        text += f"• 직함: {body.job_title}\n"
    if body.phone:
        text += f"• 연락처: {body.phone}\n"
    text += f"\n💬 {body.message}"
    await _send_slack(text)

    return {"ok": True}


class SignupNotify(BaseModel):
    email: str
    name: str = ""
    provider: str = "google"


@router.post("/notify-signup")
async def notify_signup(body: SignupNotify):
    text = f"👤 *새 회원가입!*\n\n"
    if body.name:
        text += f"• 이름: {body.name}\n"
    text += f"• 이메일: {body.email}\n• 방식: {body.provider}"
    await _send_slack(text)
    return {"ok": True}


class ChatNotifyBody(BaseModel):
    room_id: str
    user_email: str = ""
    user_name: str = ""
    message: str = ""


@router.post("/chat-notify")
async def chat_notify(body: ChatNotifyBody):
    """채팅 메시지 → Slack 알림 (해당 방의 첫 메시지일 때만)."""
    # DB에서 해당 방의 메시지 수 확인
    try:
        result = _supabase().table("chat_messages").select("id", count="exact").eq("room_id", body.room_id).execute()
        msg_count = result.count if result.count is not None else 0
    except Exception:
        msg_count = 0

    # 첫 메시지(방금 insert된 1개)일 때만 슬랙 발송
    if msg_count <= 1:
        text = f"💬 *새 실시간 채팅*\n• 유저: {body.user_name or '이름없음'} ({body.user_email})\n• 메시지: {body.message[:200]}"
        await _send_slack(text)

    return {"ok": True}
