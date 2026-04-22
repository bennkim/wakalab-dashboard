#!/usr/bin/env python3
"""기존 분석 결과에 임베딩 백필."""
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__)), "backend"))
from app.services.embedding import backfill_embeddings

backfill_embeddings()
