"""Auth dependencies: JWT bearer parsing + RBAC guards."""
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_token
from app.models.models import AuditLog, User

bearer = HTTPBearer(auto_error=False)


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                 db: Session = Depends(get_db)) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    claims = decode_token(creds.credentials)
    if not claims:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    user = db.query(User).filter(User.email == claims["sub"]).first()
    if not user or not user.active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User disabled or unknown")
    return user


def optional_user(creds=Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    if creds is None:
        return None
    claims = decode_token(creds.credentials)
    if not claims:
        return None
    return db.query(User).filter(User.email == claims["sub"]).first()


def require_roles(*roles: str):
    def guard(user: User = Depends(current_user)) -> User:
        if "*" in roles or user.role in roles or "ADMIN" == user.role:
            return user
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            f"Role '{user.role}' lacks permission (requires {roles})")
    return guard


def audit(db: Session, actor: str, action: str, target: str = "", detail: str = ""):
    db.add(AuditLog(actor_email=actor, action=action, target=target, detail=detail))
    db.commit()
