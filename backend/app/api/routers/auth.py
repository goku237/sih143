"""Authentication endpoints (§33, §48)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.api.deps import audit, current_user
from app.core.database import get_db
from app.core.security import create_access_token, verify_password
from app.models.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict

    class Config:
        from_attributes = True


@router.post("/login", response_model=TokenResponse, summary="Login and receive a JWT")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower().strip()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user.email, user.role)
    audit(db, user.email, "login", detail=f"role={user.role}")
    return TokenResponse(access_token=token, user={
        "id": user.id, "email": user.email, "name": user.name, "role": user.role})


@router.get("/me", summary="Current authenticated user")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "email": user.email, "name": user.name,
            "role": user.role, "created_at": user.created_at}
